import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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
      env: { ...process.env, OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1', NO_COLOR: '1', ...env },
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
