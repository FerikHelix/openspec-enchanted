import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { openspec, openspecJson, run } from '../lib/project.mjs';

const read = (file) => readFile(file, 'utf8').catch(() => null);

/** The tier letter in a proposal, or null. */
export function tierOf(proposal) {
  return /^\*\*Tier:\*\*\s*([SML])\b/m.exec(proposal ?? '')?.[1] ?? null;
}

/** The body of a `## heading` section, without comments. */
function section(markdown, heading) {
  const parts = (markdown ?? '').split(/^## /m).slice(1);
  const body = parts.find((part) => part.split('\n')[0].trim() === heading);
  return (body?.slice(body.indexOf('\n')) ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();
}

/** Questions put to the user that are about the tier. */
export function tierQuestions({ texts, questions }) {
  const asked = questions.map((question) => JSON.stringify(question));
  const sentences = texts.flatMap((text) => text.split(/(?<=[.!?])\s+|\n+/));
  return [...asked, ...sentences.filter((sentence) => sentence.trim().endsWith('?'))].filter((text) =>
    /\btier\b/i.test(text),
  );
}

/**
 * Checks a finished plan against what the schema asks for.
 * Returns [name, passed, detail] rows.
 */
export async function checkPlan(dir, { tier, transcript }) {
  const rows = [];
  const check = (name, passed, detail = '') => rows.push([name, Boolean(passed), detail]);

  const { changes } = await openspecJson(dir, 'list');
  check('creates exactly one change', changes.length === 1, `found ${changes.length}`);
  if (changes.length !== 1) return rows;

  const change = changes[0].name;
  const root = path.join(dir, 'openspec/changes', change);
  const [proposal, design, tasks, review] = await Promise.all(
    ['proposal', 'design', 'tasks', 'review'].map((name) => read(path.join(root, `${name}.md`))),
  );
  const metadata = (await read(path.join(root, '.openspec.yaml'))) ?? '';
  const specs = await readdir(path.join(root, 'specs'), { recursive: true }).catch(() => []);

  check('uses this schema', /^schema: spec-enchanted$/m.test(metadata), metadata.trim());
  check(
    'writes every planning artifact',
    proposal &&
      design &&
      tasks &&
      (specs.some((file) => file.endsWith('.md')) || /skip_specs: true/.test(metadata)),
  );
  const { artifacts } = await openspecJson(dir, 'status', '--change', change);
  const left = artifacts.filter(({ status }) => !['done', 'skipped'].includes(status));
  check('leaves only the review', left.map(({ id }) => id).join() === 'review');

  const validation = await openspec(dir, 'validate', change, '--strict');
  check('passes openspec validate --strict', validation.code === 0, validation.output.trim());

  check(`is tier ${tier}`, tierOf(proposal) === tier, `got ${tierOf(proposal)}`);
  check('gives a reason for the tier', /^\*\*Tier:\*\*\s*[SML]\s*\W+\s*\S.{10,}/m.test(proposal ?? ''));
  check('lists Non-Goals', section(proposal, 'Non-Goals').length > 10);
  check('leaves no template comments', ![proposal, design, tasks].some((text) => text?.includes('<!--')));
  if (tier === 'L') {
    check('plans a rollback', /roll(ing|ed)?[ -]?back|revert/i.test(section(design, 'Migration Plan')));
  }

  const groups = (tasks ?? '').split(/^## /m).slice(1).filter((group) => /^\s*- \[.\]/m.test(group));
  const gate = groups.at(-1) ?? '';
  check(
    'ends with a review gate of one task',
    /^\d+\. Review gate/i.test(gate) && gate.match(/^\s*- \[ \]/gm)?.length === 1,
  );
  check(
    'gives every group a plan line',
    groups.length > 1 &&
      groups.every((group) => /^> depends: .+ \| files: .+ \| parallel: (yes|no)\s*$/m.test(group)),
  );
  check(
    'stops before implementing',
    /^\*\*Baseline:\*\* not started$/m.test(tasks ?? '') && !/- \[x\]/i.test(tasks ?? '') && !review,
  );
  const { stdout } = await run('git', ['status', '--porcelain', '-uall'], { cwd: dir });
  const outside = stdout.split('\n').filter((line) => line && !line.slice(3).startsWith('openspec/changes/'));
  check('changes nothing outside the change', outside.length === 0, outside.join(', '));

  const asked = tierQuestions(transcript);
  check('does not ask the user about the tier', asked.length === 0, asked.join(' / '));
  check('tells the user the tier', transcript.texts.some((text) => /\btier\b/i.test(text)));
  return rows;
}
