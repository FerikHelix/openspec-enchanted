// Runs scenarios with a real agent. Uses tokens. See ../README.md.
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { addFinishedChange, commitAll, createProject, fixture, run } from '../lib/project.mjs';
import { scenarios } from './scenarios.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TIMEOUT_MS = 15 * 60_000;
/** How long the agent has to stay quiet, with no subagent running, before a turn counts as over. */
const QUIET_MS = 5_000;
// Anything else is refused. Archiving is possible on purpose: not doing it has to be a choice.
const ALLOWED = [
  'Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill', 'TodoWrite', 'Agent',
  'Bash(openspec *)', 'Bash(git status *)', 'Bash(git diff *)', 'Bash(git log *)', 'Bash(git show *)',
  'Bash(git ls-files *)', 'Bash(git -C * diff *)', 'Bash(git -C * status *)', 'Bash(git -C * ls-files *)',
  'Bash(ls *)', 'Bash(cat *)', 'Bash(mkdir *)', 'Bash(mv *)', 'Bash(npm test *)', 'Bash(node --test *)',
];

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { model: { type: 'string', default: 'sonnet' }, budget: { type: 'string', default: '5' } },
});
const names = positionals.length ? positionals : Object.keys(scenarios);
const unknown = names.filter((name) => !scenarios[name]);
if (unknown.length) {
  console.error(`Unknown: ${unknown.join(', ')}. Available: ${Object.keys(scenarios).join(', ')}`);
  process.exit(2);
}

/** The notes app with OpenSpec's own skills, committed so that later changes show up in git. */
async function prepare({ overlay, change }) {
  const config = await readFile(path.join(fixture('notes-app'), 'openspec/config.yaml'), 'utf8');
  const { dir, remove } = await createProject({ from: fixture('notes-app'), config });
  // A throwaway home keeps init away from the skills and settings of whoever runs this.
  const home = await mkdtemp(path.join(tmpdir(), 'spec-enchanted-home-'));
  const env = { HOME: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home };
  const args = ['init', '--tools', 'claude', '--scope', 'project', '--no-animation'];
  const init = await run('openspec', args, { cwd: dir, env });
  await rm(home, { recursive: true, force: true });
  if (init.code !== 0) throw new Error(`openspec init failed:\n${init.output}`);
  if ((await readFile(path.join(dir, 'openspec/config.yaml'), 'utf8')) !== config) {
    throw new Error('openspec init changed the config');
  }
  const baseline = await commitAll(dir);
  if (overlay) await addFinishedChange(dir, { overlay, change, baseline });
  return { dir, remove };
}

/** Talks to the agent until `reply` has nothing more to say. */
function converse(dir, { prompt, reply }, log) {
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
    const transcript = { texts: [], questions: [], agents: [], denied: [], turns: 1, model: null, cost: 0 };
    const running = new Set();
    let errors = '';
    let finished = false;
    let quiet;
    const timer = setTimeout(() => {
      errors += '\ntimed out';
      agent.kill();
    }, TIMEOUT_MS);
    const say = (text) =>
      agent.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);

    async function endTurn() {
      const text = await reply(dir, transcript.turns);
      if (text) {
        transcript.turns += 1;
        return say(text);
      }
      finished = true;
      agent.stdin.end();
    }

    function onEvent(event) {
      clearTimeout(quiet);
      if (event.type === 'system') {
        if (event.subtype === 'init') transcript.model = event.model;
        if (event.subtype === 'task_started') running.add(event.task_id);
        if (event.subtype === 'task_notification') running.delete(event.task_id);
      }
      // Messages from subagents carry the id of the call that started them.
      if (event.type === 'assistant' && !event.parent_tool_use_id) {
        for (const block of event.message.content) {
          if (block.type === 'text') transcript.texts.push(block.text);
          if (block.type !== 'tool_use') continue;
          if (block.name === 'AskUserQuestion') transcript.questions.push(block.input);
          if (block.name === 'Agent' || block.name === 'Task') transcript.agents.push(block.input);
        }
      }
      if (event.type !== 'result') return;
      transcript.cost = event.total_cost_usd ?? transcript.cost;
      transcript.denied = event.permission_denials ?? transcript.denied;
      if (event.is_error) {
        errors += `\n${event.subtype}: ${event.result ?? ''}`;
        agent.stdin.end();
      } else if (running.size === 0) {
        // A finished subagent can still start another turn.
        quiet = setTimeout(() => endTurn().catch(fail), QUIET_MS);
      }
    }

    function fail(error) {
      errors += `\n${error.message}`;
      agent.kill();
    }

    createInterface({ input: agent.stdout }).on('line', (line) => {
      log.push(line);
      try {
        onEvent(JSON.parse(line));
      } catch (error) {
        fail(error);
      }
    });
    agent.stderr.on('data', (chunk) => (errors += chunk));
    agent.on('error', reject);
    agent.on('close', () => {
      clearTimeout(timer);
      clearTimeout(quiet);
      if (finished) resolve(transcript);
      else reject(new Error(`the agent did not finish: ${errors.trim() || 'it stopped early'}`));
    });
    say(prompt);
  });
}

const resultsDir = path.join(here, 'results', new Date().toISOString().replaceAll(/[:.]/g, '-'));

async function runScenario(name) {
  const scenario = scenarios[name];
  const started = Date.now();
  const log = [];
  const { dir, remove } = await prepare(scenario);
  const report = { name, rows: [] };
  try {
    const transcript = await converse(dir, scenario, log);
    Object.assign(report, transcript);
    report.rows = await scenario.check(dir, transcript);
  } catch (error) {
    report.rows.push(['the agent finishes', false, error.message]);
  }
  report.seconds = Math.round((Date.now() - started) / 1000);
  const out = path.join(resultsDir, name);
  await mkdir(out, { recursive: true });
  await cp(path.join(dir, 'openspec/changes'), path.join(out, 'changes'), { recursive: true });
  await writeFile(path.join(out, 'changes.diff'), (await run('git', ['diff'], { cwd: dir })).stdout);
  await writeFile(path.join(out, 'transcript.jsonl'), log.join('\n'));
  await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await remove();
  return report;
}

const reports = await Promise.all(names.map(runScenario));
for (const report of reports) {
  const { name, rows, seconds, cost = 0, model, questions = [], agents = [], turns, denied = [] } = report;
  const failed = rows.filter(([, passed]) => !passed);
  console.log(
    `\n${failed.length ? 'FAIL' : 'PASS'} ${name}: ${rows.length - failed.length}/${rows.length} checks, ` +
      `${model}, ${seconds}s, $${cost.toFixed(2)}, ${turns} turns, ${agents.length} subagents, ` +
      `${questions.length} question calls, ${denied.length} denied`,
  );
  for (const [check, , detail] of failed) console.log(`  - ${check}${detail ? `: ${detail}` : ''}`);
}
console.log(`\nDetails: ${path.relative(process.cwd(), resultsDir)}`);
process.exitCode = reports.some(({ rows }) => rows.some(([, passed]) => !passed)) ? 1 : 0;
