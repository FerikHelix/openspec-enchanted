const list = document.querySelector('#notes');
const form = document.querySelector('#add');

async function showNotes() {
  const notes = await (await fetch('/notes')).json();
  list.replaceChildren(
    ...notes.map(({ text }) => Object.assign(document.createElement('li'), { textContent: text })),
  );
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await fetch('/notes', { method: 'POST', body: JSON.stringify({ text: form.elements.text.value }) });
  form.reset();
  await showNotes();
});

await showNotes();
