import assert from 'node:assert/strict';
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createProject, openspec, openspecJson, SCHEMA, schemaDir } from '../lib/project.mjs';

const GATE = /^- \[ \] (\d+\.1) Review the change following/m;
const template = (name) => readFile(path.join(schemaDir, 'templates', name), 'utf8');

const SPEC = `# Spec Delta

## Purpose

Greets a person by name on the command line, for use in these tests.

## ADDED Requirements

### Requirement: Greets by name
The system SHALL print a greeting with the given name.

#### Scenario: Name given
- **WHEN** the user runs \`greet Ana\`
- **THEN** the output is \`Hello, Ana\`
`;

/** A temporary project that is removed after the test. */
async function project(t, options) {
  const { dir, remove } = await createProject(options);
  t.after(remove);
  return dir;
}

/** A change whose plan is complete and whose tasks come from the template. */
async function plannedChange(t) {
  const dir = await project(t);
  assert.equal((await openspec(dir, 'new', 'change', 'demo')).code, 0);
  const root = path.join(dir, 'openspec/changes/demo');
  await mkdir(path.join(root, 'specs/greeting'), { recursive: true });
  await writeFile(path.join(root, 'specs/greeting/spec.md'), SPEC);
  for (const name of ['proposal.md', 'design.md', 'tasks.md']) {
    await writeFile(path.join(root, name), await template(name));
  }
  return { dir, root };
}

/** Checks off tasks whose line matches. */
async function checkOff(root, matches) {
  const file = path.join(root, 'tasks.md');
  const lines = (await readFile(file, 'utf8')).split('\n');
  await writeFile(file, lines.map((l) => (matches(l) ? l.replace('- [ ]', '- [x]') : l)).join('\n'));
}

const exists = (file) => access(file).then(() => true, () => false);

describe('schema', { concurrency: 4 }, () => {
  it('is valid and offers its artifacts in order', async (t) => {
    const dir = await project(t);
    const validation = await openspec(dir, 'schema', 'validate', SCHEMA);
    assert.equal(validation.code, 0, validation.output);
    await openspec(dir, 'new', 'change', 'demo');
    const status = await openspecJson(dir, 'status', '--change', 'demo');
    assert.equal(status.schemaName, SCHEMA);
    assert.deepEqual(
      status.artifacts.map(({ id }) => id),
      ['proposal', 'specs', 'design', 'tasks', 'review'],
    );
    assert.deepEqual(status.applyRequires, ['tasks']);
  });

  it('serves instructions and a template for every artifact', async (t) => {
    const dir = await project(t);
    await openspec(dir, 'new', 'change', 'demo');
    const served = await Promise.all(
      ['proposal', 'specs', 'design', 'tasks', 'review'].map((id) =>
        openspecJson(dir, 'instructions', id, '--change', 'demo'),
      ),
    );
    for (const { artifactId, instruction, template: text } of served) {
      assert.ok(instruction?.length > 100, `${artifactId} has no instructions`);
      assert.ok(text?.startsWith('# '), `${artifactId} has no template`);
    }
  });

  it('ships no unused templates', async () => {
    const schema = await readFile(path.join(schemaDir, 'schema.yaml'), 'utf8');
    const used = [...schema.matchAll(/^ {4}template: (.+)$/gm)].map((match) => match[1]).sort();
    assert.deepEqual((await readdir(path.join(schemaDir, 'templates'))).sort(), used);
  });

  it('shows archive guidance that OpenSpec can read', async (t) => {
    const schema = await readFile(path.join(schemaDir, 'schema.yaml'), 'utf8');
    const block = /^( +)```yaml\n([\s\S]*?)^\1```/m.exec(schema);
    assert.ok(block, 'the proposal instructions have no yaml example');
    const example = block[2].replaceAll(new RegExp(`^${block[1]}`, 'gm'), '');
    const dir = await project(t, { config: `schema: ${SCHEMA}\n${example}` });
    await openspec(dir, 'new', 'change', 'demo');
    const archive = await openspecJson(dir, 'instructions', 'archive', '--change', 'demo');
    assert.equal(archive.context.trim(), '<approved draft>');
    assert.equal(archive.operationGuidance.length, 2);
    assert.match(archive.operationGuidance.join('\n'), /review\.md[\s\S]*--yes/);
  });
});

describe('review gate', { concurrency: 4 }, () => {
  it('is the last task in the template and in the example', async () => {
    const schema = await readFile(path.join(schemaDir, 'schema.yaml'), 'utf8');
    const example = schema.slice(schema.indexOf('      # Tasks\n')).split('```')[0].replaceAll(/^ {6}/gm, '');
    for (const tasks of [await template('tasks.md'), example]) {
      const all = tasks.match(/^- \[ \] .*$/gm);
      assert.match(all.at(-1), GATE);
      assert.equal(all.filter((line) => GATE.test(line)).length, 1);
    }
  });

  it('keeps apply unfinished until it is checked', async (t) => {
    const { dir, root } = await plannedChange(t);
    const apply = () => openspecJson(dir, 'instructions', 'apply', '--change', 'demo');
    await checkOff(root, (line) => !GATE.test(line));
    const before = await apply();
    assert.equal(before.state, 'ready');
    assert.equal(before.progress.remaining, 1);
    assert.match(before.instruction, /Review gate/);
    await checkOff(root, () => true);
    assert.equal((await apply()).state, 'all_done');
  });

  it('stops an archive that nobody confirms', async (t) => {
    const { dir, root } = await plannedChange(t);
    await checkOff(root, (line) => !GATE.test(line));
    const archive = await openspec(dir, 'archive', 'demo');
    assert.notEqual(archive.code, 0);
    assert.match(archive.output, /1 incomplete task/);
    assert.ok(await exists(root), 'the change was moved');
  });

  it('lets a reviewed change be archived with its specs', async (t) => {
    const { dir, root } = await plannedChange(t);
    await checkOff(root, () => true);
    await writeFile(path.join(root, 'review.md'), await template('review.md'));
    const archive = await openspec(dir, 'archive', 'demo', '--yes');
    assert.equal(archive.code, 0, archive.output);
    assert.ok(!(await exists(root)), 'the change was not moved');
    const spec = await readFile(path.join(dir, 'openspec/specs/greeting/spec.md'), 'utf8');
    assert.match(spec, /### Requirement: Greets by name/);
  });
});
