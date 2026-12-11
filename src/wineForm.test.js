import test from 'node:test';
import assert from 'node:assert/strict';
import { getWineFormError, hasTastingNotes } from './wineForm.js';

test('reports missing required wine fields instead of silently refusing to save', () => {
  assert.match(getWineFormError({ name: 'Cabernet', producer: '', region: '' }), /producer, region/i);
  assert.equal(getWineFormError({ name: 'Cabernet', producer: 'Winery', region: 'Bordeaux' }), '');
});

test('treats missing or whitespace-only tasting notes as empty', () => {
  assert.equal(hasTastingNotes(undefined), false);
  assert.equal(hasTastingNotes(null), false);
  assert.equal(hasTastingNotes(''), false);
  assert.equal(hasTastingNotes('  \n\t '), false);
  assert.equal(hasTastingNotes('Kirsche, Tabak'), true);
  assert.equal(hasTastingNotes('  Kirsche  '), true);
  assert.equal(hasTastingNotes(1995), true, 'numbers from older imports are shown');
  assert.equal(hasTastingNotes(0), true);
  assert.equal(hasTastingNotes({}), false);
});
