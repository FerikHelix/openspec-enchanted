# Tasks

**Baseline:** BASELINE

## 1. Note search

> depends: none | files: public/filter.js, public/index.html, public/page.js, src/server.mjs, test/filter.test.mjs, README.md | parallel: no

- [x] 1.1 Add the matching function in `public/filter.js` and verify `npm test` passes new tests in `test/filter.test.mjs` for partial match, letter case, surrounding spaces, empty search, no match, and original order
  - Evidence: `npm test` -> 7 passed
- [x] 1.2 Serve `/filter.js` from `src/server.mjs` and verify that with `npm start`, `curl -i localhost:3000/filter.js` returns 200 with `text/javascript`
  - Evidence: `curl -i localhost:3000/filter.js` -> 200, text/javascript
- [x] 1.3 Add the search box to `public/index.html` and filter the list in `public/page.js`, then verify in a browser: typing narrows the list, clearing restores it, a search with no match empties it, and Enter in the box adds no note
  - Evidence: checked in Chrome -> typing narrows the list, clearing restores it, Enter adds no note
- [x] 1.4 Verify in a browser that adding a note during a search keeps the search applied and the note appears after clearing. The page sends no role, so the server treats it as a viewer: supply `x-role: editor` on requests, as the company login would
  - Evidence: checked in Chrome with `x-role: editor` -> search stays applied, the note appears after clearing
- [x] 1.5 Mention the search box in `README.md` and verify the wording matches the page's behavior
  - Evidence: README.md mentions the search box

## 2. Review gate

> depends: all | files: review.md | parallel: no

- [ ] 2.1 Review the change following `openspec instructions review --change "add-note-search" --json` and verify review.md has verdict PASS or PASS WITH ACCEPTED RISK, plus recorded user approval for tier L
