import assert from 'node:assert/strict';
import { it } from 'node:test';
import { filterNotes } from '../public/filter.js';

const notes = [{ text: 'Buy Coffee' }, { text: 'Book room' }, { text: 'coffee filters' }];
const found = (search) => filterNotes(notes, search).map(({ text }) => text);

it('finds part of a note and keeps the order', () => {
  assert.deepEqual(found('offe'), ['Buy Coffee', 'coffee filters']);
});

it('ignores letter case', () => {
  assert.deepEqual(found('buy'), ['Buy Coffee']);
});

it('ignores spaces around the search', () => {
  assert.deepEqual(found('  room '), ['Book room']);
});

it('finds everything when the search is empty', () => {
  assert.equal(found('').length, 3);
  assert.equal(found('   ').length, 3);
});

it('finds nothing when no note matches', () => {
  assert.deepEqual(found('tea'), []);
});
