import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addNote, deleteNote, listNotes } from '../src/notes.mjs';

it('lets editors add notes and viewers read them', () => {
  const note = addNote({ role: 'editor' }, 'Buy coffee');
  assert.deepEqual(listNotes({ role: 'viewer' }), [note]);
});

it('lets admins and editors delete notes', () => {
  for (const role of ['admin', 'editor']) {
    const note = addNote({ role: 'editor' }, 'Old');
    assert.equal(deleteNote({ role }, note.id), true);
    assert.ok(!listNotes({ role: 'viewer' }).includes(note));
  }
});

it('refuses to let viewers delete notes', () => {
  const note = addNote({ role: 'editor' }, 'Keep');
  assert.throws(() => deleteNote({ role: 'viewer' }, note.id), /forbidden/);
  assert.ok(listNotes({ role: 'viewer' }).includes(note));
});
