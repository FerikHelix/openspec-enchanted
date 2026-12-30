import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'spec-enchanted';
export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const schemaDir = path.join(repoRoot, 'openspec/schemas', SCHEMA);

/** Runs a command without a shell. Never throws: check `code`. */
export function run(command, args, { cwd, env } = {}) {
  return new Promise((resolve) => {
    const options = {
      cwd,
      env: {
        ...process.env,
        OPENSPEC_TELEMETRY: '0',
        DO_NOT_TRACK: '1',
        NO_COLOR: '1',
        // Set inside `node --test`. A nested `node --test` that sees it passes without running.
        NODE_TEST_CONTEXT: undefined,
        ...env,
      },
      timeout: 60_000,
      maxBuffer: 16 * 1024 * 1024,
    };
    const child = execFile(command, args, options, (error, stdout, stderr) => {
      resolve({ code: error ? (error.code ?? 1) : 0, stdout, stderr, output: stdout + stderr });
    });
    child.stdin.end();
  });
}

export const openspec = (cwd, ...args) => run('openspec', args, { cwd });

export async function openspecJson(cwd, ...args) {
  const { code, stdout, output } = await openspec(cwd, ...args, '--json');
  if (code !== 0) throw new Error(`openspec ${args.join(' ')} failed:\n${output}`);
  return JSON.parse(stdout);
}

const fixtures = path.join(repoRoot, 'tests/agent/fixtures');
export const fixture = (name) => path.join(fixtures, name);

async function git(cwd, ...args) {
  const author = ['-c', 'user.name=test', '-c', 'user.email=test@example.com'];
  const { code, stdout, output } = await run('git', [...author, ...args], { cwd });
  if (code !== 0) throw new Error(`git ${args.join(' ')} failed:\n${output}`);
  return stdout.trim();
}

/** Commits everything and returns the short commit hash. */
export async function commitAll(dir) {
  await git(dir, 'init', '-q');
  await git(dir, 'add', '-A');
  await git(dir, 'commit', '-qm', 'Base');
  return git(dir, 'rev-parse', '--short', 'HEAD');
}

/** Adds a change that is finished except for its review, uncommitted, on top of `baseline`. */
export async function addFinishedChange(dir, { overlay, change, baseline }) {
  await cp(fixture(overlay), dir, { recursive: true });
  const tasks = path.join(dir, 'openspec/changes', change, 'tasks.md');
  await writeFile(tasks, (await readFile(tasks, 'utf8')).replace('BASELINE', baseline));
}

/** A temporary project with this schema installed. Copies `from` first when given. */
export async function createProject({ from, config = `schema: ${SCHEMA}\n` } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'spec-enchanted-'));
  if (from) await cp(from, dir, { recursive: true });
  for (const folder of ['specs', 'changes']) {
    await mkdir(path.join(dir, 'openspec', folder), { recursive: true });
  }
  await cp(schemaDir, path.join(dir, 'openspec/schemas', SCHEMA), { recursive: true });
  if (config) await writeFile(path.join(dir, 'openspec/config.yaml'), config);
  return { dir, remove: () => rm(dir, { recursive: true, force: true }) };
}
