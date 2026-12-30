# Design

## Context

Permissions are a role-to-actions table in `src/auth.mjs`. `deleteNote` in `src/notes.mjs` is the only check for `delete`, and `DELETE /notes/<id>` is its only route. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Grant the permission in the existing table, with tests for all three roles.

**Non-Goals:**
- Changes to `src/notes.mjs`, `src/server.mjs`, or the page.

## Decisions

- Add `'delete'` to the `editor` entry. A separate role check in `deleteNote` was rejected because it would split permission rules across two places.

## Risks / Trade-offs

- [An editor deletes someone else's note, and there is no undo] → Accepted by the scope of this change as assumed in proposal.md; confirm at plan review.
- [Editors and admins now have identical permissions] → Keep both roles, so they can diverge again without reassigning users.

## Migration Plan

1. Deploy the updated code and restart the server. Notes live in memory, so **a restart erases all existing notes**; copy any that must be kept first.
2. Rollback: revert the commit and restart. This removes editors' delete permission, but does not bring back deleted notes, and the restart erases notes again.
