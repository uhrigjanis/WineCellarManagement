import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHELF_LIMITS,
  findPositionsOutsideShelf,
  getShelfSettingsError,
  parseShelfSettings,
  shelfFromSettings,
} from './shelfSettings.js';

test('an unconfigured or unreadable setting means the setup has not been done', () => {
  assert.equal(parseShelfSettings(null), undefined);
  assert.equal(parseShelfSettings('{not json'), undefined);
  assert.equal(parseShelfSettings('{"enabled":true,"rows":0,"slots":6}'), undefined);
  assert.equal(parseShelfSettings('"yes"'), undefined);
});

test('reads a stored shelf or the choice to have none', () => {
  assert.deepEqual(parseShelfSettings('{"enabled":true,"rows":4,"slots":10}'), { enabled: true, rows: 4, slots: 10 });
  assert.deepEqual(parseShelfSettings('{"enabled":false}'), { enabled: false });
});

test('validates rows and slots against the limits', () => {
  assert.equal(getShelfSettingsError({ enabled: false }), '');
  assert.equal(getShelfSettingsError({ enabled: true, rows: 8, slots: 6 }), '');
  assert.equal(getShelfSettingsError({ enabled: true, rows: 0, slots: 6 }), 'rows');
  assert.equal(getShelfSettingsError({ enabled: true, rows: SHELF_LIMITS.rows.max + 1, slots: 6 }), 'rows');
  assert.equal(getShelfSettingsError({ enabled: true, rows: 2.5, slots: 6 }), 'rows');
  assert.equal(getShelfSettingsError({ enabled: true, rows: 8, slots: SHELF_LIMITS.slots.max + 1 }), 'slots');
  assert.equal(getShelfSettingsError({ enabled: true, rows: 8, slots: '' }), 'slots');
});

test('turns settings into the shelf used by the grid, or null without a shelf', () => {
  assert.deepEqual(shelfFromSettings({ enabled: true, rows: 3, slots: 4 }), { id: 'default', rows: 3, slots: 4 });
  assert.equal(shelfFromSettings({ enabled: false }), null);
  assert.equal(shelfFromSettings(undefined), null);
});

test('lists positions that would no longer fit a smaller shelf', () => {
  const wines = [
    { id: 'a', name: 'Barolo', qty: 2, positions: [{ row: 1, slot: 1 }, { row: 8, slot: 6 }] },
    { id: 'b', name: 'Riesling', qty: 1, positions: [{ row: 2, slot: 5 }] },
    { id: 'c', name: 'Archived', qty: 0, positions: [{ row: 8, slot: 6 }] },
  ];

  assert.deepEqual(findPositionsOutsideShelf(wines, { rows: 4, slots: 4 }), [
    { wineId: 'a', name: 'Barolo', position: { row: 8, slot: 6 } },
    { wineId: 'b', name: 'Riesling', position: { row: 2, slot: 5 } },
  ]);
  assert.deepEqual(findPositionsOutsideShelf(wines, { rows: 8, slots: 6 }), []);
});

test('without a shelf every assigned position is affected', () => {
  const wines = [{ id: 'a', name: 'Barolo', qty: 1, positions: [{ row: 1, slot: 1 }] }];
  assert.equal(findPositionsOutsideShelf(wines, null).length, 1);
});
