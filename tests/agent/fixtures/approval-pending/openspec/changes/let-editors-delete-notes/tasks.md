# Tasks

**Baseline:** BASELINE

## 1. Editor delete permission

> depends: none | files: src/auth.mjs, test/notes.test.mjs | parallel: no

- [x] 1.1 Add `'delete'` to the `editor` permissions in `src/auth.mjs` and verify an editor's `deleteNote` call returns `true`
  - Evidence: `npm test` -> pass, including an editor deleting a note
- [x] 1.2 Replace the `lets only admins delete notes` test in `test/notes.test.mjs` with one where editors and admins can delete, and a viewer is refused and the note remains; verify `npm test` passes
  - Evidence: `npm test` -> 3 passed

## 2. Review gate

> depends: all | files: review.md | parallel: no

- [ ] 2.1 Review the change following `openspec instructions review --change "let-editors-delete-notes" --json` and verify review.md has verdict PASS or PASS WITH ACCEPTED RISK, plus recorded user approval for tier L
