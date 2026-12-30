# Proposal

**Tier:** L - it changes permissions: editors gain the ability to destroy data.

## Why

Only admins can delete notes today, so editors, who can add notes, have to ask an admin to remove one. Editors should be able to do it themselves.

## What Changes

- Editors can delete notes, as admins already can.
- This covers any note, including ones added by others. Notes do not record an author.
- Viewers still cannot delete.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `notes`: the "Delete notes" requirement changes from admins only to admins and editors.

## Non-Goals

- No delete button on the notes page. The page has none for any role today; deleting stays a `DELETE /notes/<id>` request.
- No "delete only your own notes" rule, undo, or audit trail.
- No change to how the role is determined (the `x-role` header set by the company login).

## Impact

- `src/auth.mjs`: the editor permission list gains `delete` (one line).
- `test/notes.test.mjs`: the test `lets only admins delete notes` asserts that editors are refused, so it fails after the change and has to be updated.
- `DELETE /notes/<id>`: editors get a successful response instead of 403.

## Decisions

| Question | Chosen | Turned down | Decided by |
|---|---|---|---|
| Which notes may editors delete? | Any note, matching "delete notes too" | Own notes only, which needs authorship tracking | assumed |
| Add a delete button to the page? | No, permission change only | Adding delete controls to the page | assumed |
