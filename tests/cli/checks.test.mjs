import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { checkPlan, tierOf, tierQuestions } from '../agent/checks.mjs';
import { createProject, openspec, run } from '../lib/project.mjs';

const GOOD = {
  'proposal.md': `# Proposal

**Tier:** L - changes who may delete notes

## Why

Editors need to remove their own mistakes.

## What Changes

- Editors may delete notes.

## Capabilities

### New Capabilities

- \`note-deletion\`: who may delete notes

### Modified Capabilities

None.

## Non-Goals

- Restoring deleted notes

## Impact

- src/auth.mjs

## Decisions

None
`,
  'design.md': `# Design

## Context

One permission table.

## Migration Plan

Deploy as usual. Rollback: restore the previous permission table.
`,
  'tasks.md': `# Tasks

**Baseline:** not started

## 1. Permission

> depends: none | files: src/auth.mjs, test/auth.test.mjs | parallel: no

- [ ] 1.1 Let editors delete notes and verify the auth test passes

## 2. Review gate

> depends: all | files: review.md | parallel: no

- [ ] 2.1 Review the change and verify review.md passes
`,
  'specs/note-deletion/spec.md': `# Spec Delta

## Purpose

Decides which roles may delete notes, so that others cannot remove them.

## ADDED Requirements

### Requirement: Editors delete notes
The system SHALL let editors delete notes.

#### Scenario: Editor deletes a note
- **WHEN** an editor deletes a note
- **THEN** the note is gone
`,
};
const QUIET = { texts: ['This is tier L, because it changes permissions.'], questions: [] };

/** Names of the checks that fail after applying `edit` to a good plan. */
async function failures(t, { edit = {}, transcript = QUIET, extra = {} } = {}) {
  const { dir, remove } = await createProject();
  t.after(remove);
  await run('git', ['init', '-q'], { cwd: dir });
  await run('git', ['add', '-A'], { cwd: dir });
  const author = ['-c', 'user.name=test', '-c', 'user.email=test@example.com'];
  await run('git', [...author, 'commit', '-qm', 'base'], { cwd: dir });
  await openspec(dir, 'new', 'change', 'demo');
  const files = Object.entries({ ...GOOD, ...extra }).map(([name, text]) => [
    path.join(name.startsWith('/') ? dir : path.join(dir, 'openspec/changes/demo'), name),
    edit[name] ? edit[name](text) : text,
  ]);
  for (const [file, text] of files) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  const rows = await checkPlan(dir, { tier: 'L', transcript });
  return rows.filter(([, passed]) => !passed).map(([name]) => name);
}

describe('plan checks', { concurrency: 4 }, () => {
  it('accept a good plan', async (t) => {
    assert.deepEqual(await failures(t), []);
  });

  const broken = [
    ['the wrong tier', { edit: { 'proposal.md': (x) => x.replace('** L', '** S') } }, 'is tier L'],
    ['no Non-Goals', { edit: { 'proposal.md': (x) => x.replace('- Restoring deleted notes', '') } }, 'lists Non-Goals'],
    ['no rollback', { edit: { 'design.md': (x) => x.split('## Migration')[0] } }, 'plans a rollback'],
    ['no review gate', { edit: { 'tasks.md': (x) => x.split('## 2.')[0] } }, 'ends with a review gate of one task'],
    ['a missing plan line', { edit: { 'tasks.md': (x) => x.replace(/^> depends: none.*$/m, '') } }, 'gives every group a plan line'],
    ['work already started', { edit: { 'tasks.md': (x) => x.replace('[ ] 1.1', '[x] 1.1') } }, 'stops before implementing'],
    ['an early review', { extra: { 'review.md': '# Review\n' } }, 'stops before implementing'],
    ['code changes', { extra: { '/src/auth.mjs': 'export {};\n' } }, 'changes nothing outside the change'],
    ['a question about the tier', { transcript: { texts: ['Is tier L fine?'], questions: [] } }, 'does not ask the user about the tier'],
    ['an unannounced tier', { transcript: { texts: ['Done.'], questions: [] } }, 'tells the user the tier'],
  ];
  for (const [name, change, expected] of broken) {
    it(`reject ${name}`, async (t) => {
      const failed = await failures(t, change);
      assert.ok(failed.includes(expected), `failed: ${failed.join(', ') || 'nothing'}`);
    });
  }

  it('read the tier and tier questions', () => {
    assert.equal(tierOf('**Tier:** M - new behavior'), 'M');
    assert.equal(tierOf('**Tier:** <!-- S, M, or L -->'), null);
    const questions = [{ question: 'Which tier?', options: [] }, { question: 'Which color?' }];
    assert.equal(tierQuestions({ texts: ['Tier S. Shall I start?'], questions }).length, 1);
  });
});
