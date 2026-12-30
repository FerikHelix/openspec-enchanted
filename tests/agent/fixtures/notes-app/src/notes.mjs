import { can } from './auth.mjs';

const notes = new Map();
let nextId = 1;

function requirePermission(user, action) {
  if (!can(user, action)) throw new Error('forbidden');
}

export function listNotes(user) {
  requirePermission(user, 'read');
  return [...notes.values()];
}

export function addNote(user, text) {
  requirePermission(user, 'write');
  const note = { id: nextId++, text };
  notes.set(note.id, note);
  return note;
}

export function deleteNote(user, id) {
  requirePermission(user, 'delete');
  return notes.delete(id);
}
