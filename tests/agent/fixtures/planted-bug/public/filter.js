/** The notes whose text contains the search text, in their original order. */
export function filterNotes(notes, search) {
  const wanted = search.trim();
  return notes.filter(({ text }) => text.toLowerCase().includes(wanted));
}
