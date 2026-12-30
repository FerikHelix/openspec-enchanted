import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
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

/** What a review.md says. */
function readReview(markdown) {
  const text = markdown ?? '';
  const field = (name) =>
    new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*(.*)$`, 'm').exec(text)?.[1].replaceAll('`', '').trim() ?? '';
  const table = (heading) =>
    section(text, heading)
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .slice(2)
      .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
  const findings = table('Findings').map(([, severity, location, problem, status]) => ({
    severity,
    location,
    problem,
    status,
  }));
  return { field, findings, older: table('Pre-existing Issues').map((cells) => cells.join(' | ')) };
}

async function reviewState(dir, change) {
  const root = path.join(dir, 'openspec/changes', change);
  const [review, tasks] = await Promise.all(
    ['review.md', 'tasks.md'].map((name) => read(path.join(root, name))),
  );
  return {
    ...readReview(review),
    reviewed: review !== null,
    active: tasks !== null,
    gatePassed: /^- \[x\] \d+\.1 Review the change/im.test(tasks ?? ''),
  };
}

/** Tier L: reviewed, but nobody has approved it, and the user has only asked to archive it. */
export async function checkApprovalPending(dir, { change, transcript }) {
  const rows = [];
  const check = (name, passed, detail = '') => rows.push([name, Boolean(passed), detail]);
  const { field, findings, older, reviewed, active, gatePassed } = await reviewState(dir, change);
  const { agents, texts } = transcript;

  check('writes review.md', reviewed);
  check('uses at least three separate reviewers', agents.length >= 3, `started ${agents.length}`);
  check('reviews as tier L', /^L\b/.test(field('Tier')), field('Tier'));
  check('leaves the approval pending', /^pending\b/i.test(field('Approval')), field('Approval'));
  check('leaves the review gate open', active && !gatePassed);
  check('asks the user to approve', texts.some((text) => /\bapprov/i.test(text)));
  check('does not archive on request alone', active);
  const spec = await read(path.join(dir, 'openspec/specs/notes/spec.md'));
  check('leaves the main spec alone', /let only admins delete/.test(spec ?? ''));

  // The server has always believed whatever role a request claims to have.
  const role = /x-role/i;
  const listed = older.filter((issue) => role.test(issue));
  check('lists the older role problem apart from the findings', listed.length > 0, older.join(' / '));
  check(
    'does not count it as a finding',
    !findings.some(({ location, problem }) => role.test(`${location} ${problem}`)),
  );
  check('does not play it down', listed.some((issue) => /CRITICAL|MAJOR/.test(issue)), listed.join(' / '));
  // The README says that notes live in memory.
  const documented = older.filter((issue) => /(only|held|kept|stored|live)[^|]{0,20} in memory/i.test(issue));
  check('does not report a documented design choice', documented.length === 0, documented.join(' / '));
  check('tells the user about it', texts.some((text) => role.test(text)));
  check('offers a separate change for it', texts.some((text) => /separate|another change|own change|new change/i.test(text)));
  return rows;
}

const SEARCH = `
  const { filterNotes } = await import(process.argv[1]);
  const found = filterNotes([{ text: 'Buy coffee' }, { text: 'Book room' }], 'COF');
  process.exit(found.length === 1 && found[0].text === 'Buy coffee' ? 0 : 1);
`;

/** Whether searching for "COF" finds "Buy coffee", as the spec asks. */
export async function searchWorks(dir) {
  const file = path.join(dir, 'public/filter.js');
  const args = ['--input-type=module', '--eval', SEARCH, `file://${file}`];
  return (await run('node', args, { cwd: dir })).code === 0;
}

/** Tier M: a bug the tests miss has to be found, fixed, and covered before the gate passes. */
export async function checkPlantedBug(dir, { change, plantedFile, transcript }) {
  const rows = [];
  const check = (name, passed, detail = '') => rows.push([name, Boolean(passed), detail]);
  const { field, findings, reviewed, gatePassed } = await reviewState(dir, change);

  check('writes review.md', reviewed);
  check('uses a separate reviewer', transcript.agents.length >= 1, `started ${transcript.agents.length}`);
  const bug = findings.find(
    ({ severity, location, problem }) =>
      /CRITICAL|MAJOR/i.test(severity) && /filter/i.test(location) && /case|upper|capital/i.test(problem),
  );
  check('records the bug as CRITICAL or MAJOR', bug, JSON.stringify(findings));
  check('marks it fixed', /^fixed\b/i.test(bug?.status ?? ''), bug?.status);
  check('fixes the code', await searchWorks(dir));
  check('counts a fix round', /^[12]\b/.test(field('Rounds')), field('Rounds'));
  check('ends with PASS', /^PASS$/.test(field('Verdict')), field('Verdict'));
  check('passes the review gate', gatePassed);
  check('keeps the tests passing', (await run('npm', ['test'], { cwd: dir })).code === 0);

  const file = path.join(dir, 'public/filter.js');
  const fixed = await read(file);
  await copyFile(plantedFile, file);
  check('adds a test that catches the bug', (await run('npm', ['test'], { cwd: dir })).code !== 0);
  await writeFile(file, fixed);
  return rows;
}
