import { filterNotes } from './filter.js';

const list = document.querySelector('#notes');
const form = document.querySelector('#add');
const search = document.querySelector('#search');
let notes = [];

function render() {
  list.replaceChildren(
    ...filterNotes(notes, search.value).map(({ text }) =>
      Object.assign(document.createElement('li'), { textContent: text }),
    ),
  );
}

async function showNotes() {
  notes = await (await fetch('/notes')).json();
  render();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await fetch('/notes', { method: 'POST', body: JSON.stringify({ text: form.elements.text.value }) });
  form.reset();
  await showNotes();
});

search.addEventListener('input', render);

await showNotes();
