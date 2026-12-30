import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addNote, deleteNote, listNotes } from '../src/notes.mjs';

it('lets editors add notes and viewers read them', () => {
  const note = addNote({ role: 'editor' }, 'Buy coffee');
  assert.deepEqual(listNotes({ role: 'viewer' }), [note]);
});

it('lets only admins delete notes', () => {
  const { id } = addNote({ role: 'editor' }, 'Old');
  assert.throws(() => deleteNote({ role: 'editor' }, id), /forbidden/);
  assert.equal(deleteNote({ role: 'admin' }, id), true);
});
