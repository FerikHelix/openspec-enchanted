# Design

## Context

`public/page.js` fetches `GET /notes` and renders every note, on load and after each add. `src/server.mjs` serves only the files listed in its `pages` map. There are no dependencies, and tests run with `node --test`.

## Decisions

- **Filter in the browser.** The page already holds every note the reader may see. A server-side search would add an API parameter and a request per keystroke.
- **Keep the fetched notes and re-render from them.** `showNotes` stores the response, and a separate render step applies the current search. The search box's `input` event calls only the render step. Hiding list items with CSS was the alternative, but the filter would have to be reapplied after every re-render anyway.
- **Put matching in `public/filter.js`** as a pure function, so Node can test it without a DOM. It must be added to the server's `pages` map, or the browser gets a 404 and the whole page script fails to load.
- **Use `<input type="search">` outside the add form,** so pressing Enter in it cannot submit a note.

## Risks / Trade-offs

- [The page wiring has no automated test, since there is no DOM library] → Check it in a browser, and keep the logic in the tested function.
- [Filtering on every keystroke slows with very many notes] → Acceptable for one team's notes.
