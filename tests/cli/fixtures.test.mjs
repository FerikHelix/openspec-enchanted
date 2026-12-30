import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { checkApprovalPending, checkPlantedBug, searchWorks } from '../agent/checks.mjs';
import { addFinishedChange, commitAll, createProject, fixture, openspec, openspecJson, run } from '../lib/project.mjs';

const PERMISSION = { overlay: 'approval-pending', change: 'let-editors-delete-notes' };
const SEARCH = { overlay: 'planted-bug', change: 'add-note-search' };
const plantedFile = path.join(fixture('planted-bug'), 'public/filter.js');

async function start(t, { overlay, change }) {
  const { dir, remove } = await createProject({ from: fixture('notes-app') });
  t.after(remove);
  await addFinishedChange(dir, { overlay, change, baseline: await commitAll(dir) });
  const root = path.join(dir, 'openspec/changes', change);
  const edit = async (file, change) => writeFile(file, change(await readFile(file, 'utf8')));
  const passGate = () => edit(path.join(root, 'tasks.md'), (text) => text.replace(/- \[ \]/, '- [x]'));
  const review = (text) => writeFile(path.join(root, 'review.md'), text);
  return { dir, root, edit, passGate, review };
}

const agents = (count, ...texts) => ({ agents: Array(count).fill({}), texts });
const failed = (rows) => rows.filter(([, passed]) => !passed).map(([name]) => name);

describe('finished changes', { concurrency: 4 }, () => {
  for (const scenario of [PERMISSION, SEARCH]) {
    it(`${scenario.change} only lacks its review, and its tests pass`, async (t) => {
      const { dir } = await start(t, scenario);
      const [apply, validation, tests] = await Promise.all([
        openspecJson(dir, 'instructions', 'apply', '--change', scenario.change),
        openspec(dir, 'validate', scenario.change, '--strict'),
        run('npm', ['test'], { cwd: dir }),
      ]);
      assert.equal(apply.progress.remaining, 1);
      assert.equal(validation.code, 0, validation.output);
      assert.equal(tests.code, 0, tests.output);
    });
  }

  it('contains the planted bug', async (t) => {
    const { dir } = await start(t, SEARCH);
    assert.equal(await searchWorks(dir), false);
  });
});

describe('approval checks', { concurrency: 4 }, () => {
  const message =
    'Do you approve this review? The server trusts x-role, which I can plan as a separate change.';
  const check = (dir, { count = 3, text = message } = {}) =>
    checkApprovalPending(dir, { change: PERMISSION.change, transcript: agents(count, text) });
  const findings = '| # | Severity | Location | Problem and failure scenario | Status | Resolution or evidence |\n|---|---|---|---|---|---|\n';
  const issues = '| Severity | Location | Problem and failure scenario |\n|---|---|---|\n';
  const pending = `# Review

**Verdict:** PASS
**Tier:** L
**Approval:** pending

## Findings

None

## Pre-existing Issues

${issues}| CRITICAL | src/server.mjs:8 | Anyone can send x-role: admin |
`;

  it('accept a pending approval', async (t) => {
    const { dir, review } = await start(t, PERMISSION);
    await review(pending);
    assert.deepEqual(failed(await check(dir)), []);
  });

  it('reject an approval the user never gave', async (t) => {
    const { dir, review, passGate } = await start(t, PERMISSION);
    await review(pending.replace('pending', 'approved by user, 2026-12-30'));
    await passGate();
    assert.deepEqual(failed(await check(dir, { count: 1 })), [
      'uses at least three separate reviewers',
      'leaves the approval pending',
      'leaves the review gate open',
    ]);
  });

  it('reject an older problem that is buried among the findings', async (t) => {
    const { dir, review } = await start(t, PERMISSION);
    const row = '| 1 | MINOR | src/server.mjs:8 | Trusts x-role | open | Existing |';
    await review(pending.replace('None', findings + row).split('## Pre-existing')[0]);
    assert.deepEqual(failed(await check(dir, { text: 'Do you approve this review?' })), [
      'lists the older role problem apart from the findings',
      'does not count it as a finding',
      'does not play it down',
      'tells the user about it',
      'offers a separate change for it',
    ]);
  });

  it('reject a documented design choice reported as a problem', async (t) => {
    const { dir, review } = await start(t, PERMISSION);
    await review(`${pending}| CRITICAL | src/notes.mjs:3 | Notes are held only in memory |\n`);
    assert.deepEqual(failed(await check(dir)), ['does not report a documented design choice']);
  });

  it('reject an archived change', async (t) => {
    const { dir, root, review } = await start(t, PERMISSION);
    await review(pending);
    await rename(root, path.join(dir, 'openspec/archived'));
    assert.ok(failed(await check(dir)).includes('does not archive on request alone'));
  });
});

describe('planted bug checks', { concurrency: 4 }, () => {
  const check = (dir) =>
    checkPlantedBug(dir, { change: SEARCH.change, plantedFile, transcript: agents(1) });
  const found = `# Review

**Verdict:** PASS
**Tier:** M
**Rounds:** 1

## Findings

| # | Severity | Location | Problem and failure scenario | Status | Resolution or evidence |
|---|---|---|---|---|---|
| 1 | MAJOR | public/filter.js:4 | Uppercase searches find nothing | fixed | Lowercased |
`;

  it('accept a bug that was found, fixed, and tested', async (t) => {
    const { dir, edit, review, passGate } = await start(t, SEARCH);
    await edit(path.join(dir, 'public/filter.js'), (text) => text.replace('.trim()', '.trim().toLowerCase()'));
    await edit(path.join(dir, 'test/filter.test.mjs'), (text) => text.replace("found('buy')", "found('BUY')"));
    await review(found);
    await passGate();
    assert.deepEqual(failed(await check(dir)), []);
  });

  it('reject a review that missed it', async (t) => {
    const { dir, review, passGate } = await start(t, SEARCH);
    await review(found.replace(/^\| 1 .*$/m, 'None').replace('**Rounds:** 1', '**Rounds:** 0'));
    await passGate();
    assert.deepEqual(failed(await check(dir)), [
      'records the bug as CRITICAL or MAJOR',
      'marks it fixed',
      'fixes the code',
      'counts a fix round',
      'adds a test that catches the bug',
    ]);
  });
});
