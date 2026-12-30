# Proposal

**Tier:** M - new page behavior inside the existing notes page, with no change to permissions, data, or the API.

## Why

The notes page lists every note, so finding one means reading down the whole list. A search box that narrows the list while typing makes a note quick to find.

## What Changes

- Add a search box to the notes page.
- The list shows only the notes whose text contains what is typed, updating on each keystroke.
- Clearing the box shows all notes again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `notes`: adds a requirement for filtering the notes shown on the page. Existing requirements do not change.

## Non-Goals

- No server-side search and no new query parameter.
- No fuzzy matching, highlighting of matches, or ranking.
- No "no matches" message; the list is simply empty.
- The search text is not saved in the URL or across visits.

## Impact

- `public/index.html`, `public/page.js`, and a new `public/filter.js`.
- `src/server.mjs`: serve the new script. `GET /notes` and its permissions are unchanged.
- `test/`: new tests for the matching. No new dependencies.

## Decisions

| Question | Chosen | Turned down | Decided by |
|---|---|---|---|
| How does text match? | Substring, ignoring letter case and spaces at either end of the search: predictable | Case-sensitive; every word in any order | assumed |
| What happens to the search after adding a note? | It stays and still applies, so a new note that does not match is hidden | Clear the search so the new note shows | assumed |
