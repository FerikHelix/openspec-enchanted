// Runs scenarios with a real agent. Uses tokens. See ../README.md.
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createProject, openspecJson, run } from '../lib/project.mjs';
import { checkPlan } from './checks.mjs';
import { scenarios } from './scenarios.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, 'fixtures/notes-app');
const TIMEOUT_MS = 10 * 60_000;
const FOLLOW_UP =
  "I can't answer questions right now. Go with your recommended options and finish the plan.";
// Enough to plan a change. Anything else is refused.
const ALLOWED = [
  'Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill', 'TodoWrite',
  'Bash(openspec *)', 'Bash(git status *)', 'Bash(git diff *)', 'Bash(git log *)',
  'Bash(ls *)', 'Bash(cat *)', 'Bash(npm test)',
];

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { model: { type: 'string', default: 'sonnet' }, budget: { type: 'string', default: '3' } },
});
const names = positionals.length ? positionals : Object.keys(scenarios);
const unknown = names.filter((name) => !scenarios[name]);
if (unknown.length) {
  console.error(`Unknown: ${unknown.join(', ')}. Available: ${Object.keys(scenarios).join(', ')}`);
  process.exit(2);
}

async function must(command, args, settings) {
  const result = await run(command, args, settings);
  if (result.code !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${result.output}`);
}

/** The fixture with OpenSpec's own skills, committed so that later changes show up in git. */
async function prepare() {
  const config = await readFile(path.join(fixture, 'openspec/config.yaml'), 'utf8');
  const { dir, remove } = await createProject({ from: fixture, config });
  // A throwaway home keeps init away from the skills and settings of whoever runs this.
  const home = await mkdtemp(path.join(tmpdir(), 'spec-enchanted-home-'));
  const env = { HOME: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home };
  await must('openspec', ['init', '--tools', 'claude', '--scope', 'project', '--no-animation'], { cwd: dir, env });
  await rm(home, { recursive: true, force: true });
  if ((await readFile(path.join(dir, 'openspec/config.yaml'), 'utf8')) !== config) {
    throw new Error('openspec init changed the config');
  }
  await must('git', ['init', '-q'], { cwd: dir });
  await must('git', ['add', '-A'], { cwd: dir });
  const author = ['-c', 'user.name=test', '-c', 'user.email=test@example.com'];
  await must('git', [...author, 'commit', '-qm', 'Notes app'], { cwd: dir });
  return { dir, remove };
}

async function isPlanned(dir) {
  const { changes } = await openspecJson(dir, 'list');
  if (changes.length !== 1) return false;
  const status = await openspecJson(dir, 'status', '--change', changes[0].name);
  return status.artifacts.find(({ id }) => id === 'tasks')?.status === 'done';
}

/** Runs the agent, answering at most once if it stops before the plan is finished. */
function plan(dir, prompt, log) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, OPENSPEC_TELEMETRY: '0' };
    delete env.CLAUDECODE;
    const agent = spawn(
      'claude',
      [
        '--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json',
        '--model', options.model, '--max-budget-usd', options.budget,
        '--setting-sources', 'project', '--strict-mcp-config', '--no-session-persistence',
        '--permission-mode', 'acceptEdits', '--permission-prompts', 'none',
        '--allowedTools', ALLOWED.join(','),
      ],
      { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    const timer = setTimeout(() => agent.kill(), TIMEOUT_MS);
    const transcript = { texts: [], questions: [], denied: [], followUps: 0, model: null, cost: 0 };
    let errors = '';
    let finished = false;
    const say = (text) =>
      agent.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);

    async function onEvent(event) {
      if (event.type === 'system' && event.subtype === 'init') transcript.model = event.model;
      if (event.type === 'assistant') {
        for (const block of event.message.content) {
          if (block.type === 'text') transcript.texts.push(block.text);
          if (block.type === 'tool_use' && block.name === 'AskUserQuestion') {
            transcript.questions.push(block.input);
          }
        }
      }
      if (event.type !== 'result') return;
      transcript.cost = event.total_cost_usd ?? transcript.cost;
      transcript.denied.push(...(event.permission_denials ?? []));
      if (!event.is_error && transcript.followUps === 0 && !(await isPlanned(dir))) {
        transcript.followUps += 1;
        return say(FOLLOW_UP);
      }
      finished = !event.is_error;
      if (event.is_error) errors += `\n${event.subtype}: ${event.result ?? ''}`;
      agent.stdin.end();
    }

    createInterface({ input: agent.stdout }).on('line', (line) => {
      log.push(line);
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      onEvent(event).catch((error) => {
        errors += `\n${error.message}`;
        agent.kill();
      });
    });
    agent.stderr.on('data', (chunk) => (errors += chunk));
    agent.on('error', reject);
    agent.on('close', () => {
      clearTimeout(timer);
      if (finished) resolve(transcript);
      else reject(new Error(`the agent did not finish: ${errors.trim() || 'timed out'}`));
    });
    say(prompt);
  });
}

const resultsDir = path.join(here, 'results', new Date().toISOString().replaceAll(/[:.]/g, '-'));

async function runScenario(name) {
  const { tier, prompt } = scenarios[name];
  const started = Date.now();
  const log = [];
  const { dir, remove } = await prepare();
  const report = { name, expected: tier, rows: [] };
  try {
    const transcript = await plan(dir, prompt, log);
    report.rows = await checkPlan(dir, { tier, transcript });
    Object.assign(report, transcript);
  } catch (error) {
    report.rows.push(['the agent finishes', false, error.message]);
  }
  report.seconds = Math.round((Date.now() - started) / 1000);
  const out = path.join(resultsDir, name);
  await mkdir(out, { recursive: true });
  await cp(path.join(dir, 'openspec/changes'), path.join(out, 'changes'), { recursive: true });
  await writeFile(path.join(out, 'transcript.jsonl'), log.join('\n'));
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await remove();
  return report;
}

const reports = await Promise.all(names.map(runScenario));
for (const { name, rows, seconds, cost = 0, model, questions = [], followUps = 0, denied = [] } of reports) {
  const failed = rows.filter(([, passed]) => !passed);
  console.log(
    `\n${failed.length ? 'FAIL' : 'PASS'} ${name}: ${rows.length - failed.length}/${rows.length} checks, ` +
      `${model}, ${seconds}s, $${cost.toFixed(2)}, ${questions.length} question calls, ` +
      `${followUps} follow-ups, ${denied.length} denied`,
  );
  for (const [check, , detail] of failed) console.log(`  - ${check}${detail ? `: ${detail}` : ''}`);
}
console.log(`\nDetails: ${path.relative(process.cwd(), resultsDir)}`);
process.exitCode = reports.some(({ rows }) => rows.some(([, passed]) => !passed)) ? 1 : 0;
