import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SHELF,
  drinkBottle,
  formatPosition,
  formatPositions,
  getOccupiedPositions,
  getPositionError,
  isValidPosition,
  positionKey,
  releaseAllPositions,
  removePositions,
  sanitizeImportedPositions,
  sortPositions,
  togglePosition,
} from './winePositions.js';

const wine = (id, positions, qty = positions.length, name = `Wine ${id}`) => ({ id, name, qty, positions });

test('the default shelf has 8 rows of 6 slots', () => {
  assert.deepEqual({ rows: DEFAULT_SHELF.rows, slots: DEFAULT_SHELF.slots }, { rows: 8, slots: 6 });
});

test('formats positions as R<row>/P<slot>, sorted by row then slot', () => {
  assert.equal(formatPosition({ row: 3, slot: 4 }), 'R3/P4');
  assert.equal(formatPositions([{ row: 5, slot: 6 }, { row: 2, slot: 2 }, { row: 2, slot: 1 }]), 'R2/P1, R2/P2, R5/P6');
  assert.equal(formatPositions([]), '');
  assert.equal(formatPositions(undefined), '');
});

test('sortPositions does not mutate its input', () => {
  const input = [{ row: 2, slot: 1 }, { row: 1, slot: 3 }];
  assert.deepEqual(sortPositions(input), [{ row: 1, slot: 3 }, { row: 2, slot: 1 }]);
  assert.deepEqual(input, [{ row: 2, slot: 1 }, { row: 1, slot: 3 }]);
});

test('validates shelf bounds and integer coordinates', () => {
  assert.equal(isValidPosition({ row: 1, slot: 1 }), true);
  assert.equal(isValidPosition({ row: 8, slot: 6 }), true);
  assert.equal(isValidPosition({ row: 0, slot: 1 }), false);
  assert.equal(isValidPosition({ row: 9, slot: 1 }), false);
  assert.equal(isValidPosition({ row: 1, slot: 7 }), false);
  assert.equal(isValidPosition({ row: 1.5, slot: 2 }), false);
  assert.equal(isValidPosition({ row: '1', slot: 2 }), false);
  assert.equal(isValidPosition(null), false);
  assert.equal(isValidPosition({ row: 10, slot: 10 }, { rows: 10, slots: 10 }), true);
});

test('collects occupied positions across wines, optionally excluding one wine', () => {
  const wines = [
    wine('a', [{ row: 1, slot: 1 }, { row: 1, slot: 2 }], 2, 'Riesling'),
    wine('b', [{ row: 3, slot: 4 }], 1, 'Barolo'),
    { id: 'c', name: 'No positions', qty: 3 },
  ];

  const occupied = getOccupiedPositions(wines);
  assert.equal(occupied.size, 3);
  assert.deepEqual(occupied.get(positionKey({ row: 3, slot: 4 })), { wineId: 'b', name: 'Barolo' });

  const others = getOccupiedPositions(wines, { excludeId: 'a' });
  assert.equal(others.size, 1);
  assert.equal(others.has(positionKey({ row: 1, slot: 1 })), false);
});

test('archived wines never occupy a slot', () => {
  const occupied = getOccupiedPositions([wine('a', [{ row: 1, slot: 1 }], 0)]);
  assert.equal(occupied.size, 0);
});

test('toggling selects a free slot and releases an own slot', () => {
  const selected = togglePosition([], { row: 2, slot: 3 }, { max: 2 });
  assert.deepEqual(selected, [{ row: 2, slot: 3 }]);
  assert.deepEqual(togglePosition(selected, { row: 2, slot: 3 }, { max: 2 }), []);
});

test('toggling refuses slots of other wines, invalid slots and more slots than bottles', () => {
  const occupied = getOccupiedPositions([wine('other', [{ row: 4, slot: 4 }])]);
  const current = [{ row: 1, slot: 1 }];

  assert.equal(togglePosition(current, { row: 4, slot: 4 }, { max: 3, occupied }), current);
  assert.equal(togglePosition(current, { row: 9, slot: 1 }, { max: 3 }), current);
  assert.equal(togglePosition(current, { row: 1, slot: 2 }, { max: 1 }), current);
  // Releasing is always allowed, even above the limit.
  assert.deepEqual(togglePosition([{ row: 1, slot: 1 }, { row: 1, slot: 2 }], { row: 1, slot: 2 }, { max: 1 }), [{ row: 1, slot: 1 }]);
});

test('reports an error when a wine has more slots than bottles', () => {
  assert.equal(getPositionError({ qty: 3, positions: [{ row: 1, slot: 1 }] }), '');
  assert.equal(getPositionError({ qty: 1, positions: [{ row: 1, slot: 1 }, { row: 1, slot: 2 }] }), 'too-many');
  assert.equal(getPositionError({ qty: 0, positions: [{ row: 1, slot: 1 }] }), 'too-many');
  assert.equal(getPositionError({ qty: 2 }), '');
});

test('drinking a bottle reduces qty and frees the chosen slot', () => {
  const before = wine('a', [{ row: 1, slot: 1 }, { row: 2, slot: 2 }], 3);
  const after = drinkBottle(before, { row: 2, slot: 2 });
  assert.equal(after.qty, 2);
  assert.deepEqual(after.positions, [{ row: 1, slot: 1 }]);
  assert.equal(before.qty, 3, 'input is not mutated');
});

test('drinking a bottle without a slot keeps every slot', () => {
  const after = drinkBottle(wine('a', [{ row: 1, slot: 1 }], 3), null);
  assert.equal(after.qty, 2);
  assert.deepEqual(after.positions, [{ row: 1, slot: 1 }]);
});

test('drinking the last bottle archives the wine and frees all slots', () => {
  const after = drinkBottle(wine('a', [{ row: 1, slot: 1 }], 1), { row: 1, slot: 1 });
  assert.equal(after.qty, 0);
  assert.deepEqual(after.positions, []);
  assert.equal(drinkBottle({ id: 'x', qty: 0 }, null).qty, 0);
});

test('removePositions and releaseAllPositions free slots', () => {
  const positions = [{ row: 1, slot: 1 }, { row: 1, slot: 2 }, { row: 2, slot: 1 }];
  assert.deepEqual(removePositions(positions, [{ row: 1, slot: 2 }, { row: 2, slot: 1 }]), [{ row: 1, slot: 1 }]);
  assert.deepEqual(releaseAllPositions(wine('a', positions)).positions, []);
});

test('sanitizes imported positions: drops invalid, duplicate, occupied and surplus slots', () => {
  const occupied = getOccupiedPositions([wine('existing', [{ row: 5, slot: 5 }])]);
  const { positions, rejected } = sanitizeImportedPositions(
    [
      { row: 1, slot: 1 },
      { row: 1, slot: 1 },
      { row: 9, slot: 1 },
      'R1/P2',
      { row: 5, slot: 5 },
      { row: 2, slot: 2 },
      { row: 3, slot: 3 },
    ],
    { qty: 2, occupied },
  );

  assert.deepEqual(positions, [{ row: 1, slot: 1 }, { row: 2, slot: 2 }]);
  assert.deepEqual(rejected.map((entry) => entry.reason), ['duplicate', 'invalid', 'invalid', 'occupied', 'too-many']);
});

test('sanitizing ignores missing positions and keeps only row and slot', () => {
  assert.deepEqual(sanitizeImportedPositions(undefined, { qty: 1 }), { positions: [], rejected: [] });
  assert.deepEqual(sanitizeImportedPositions('nope', { qty: 1 }).rejected, [{ value: 'nope', reason: 'invalid' }]);
  assert.deepEqual(
    sanitizeImportedPositions([{ row: 1, slot: 1, extra: true }], { qty: 1 }).positions,
    [{ row: 1, slot: 1 }],
  );
});

test('no position is valid without a shelf', () => {
  assert.equal(isValidPosition({ row: 1, slot: 1 }, null), false);
  assert.deepEqual(togglePosition([], { row: 1, slot: 1 }, { max: 1, shelf: null }), []);
});

test('imported positions are rejected when no shelf is set up', () => {
  const { positions, rejected } = sanitizeImportedPositions([{ row: 1, slot: 1 }], { qty: 1, shelf: null });
  assert.deepEqual(positions, []);
  assert.deepEqual(rejected, [{ value: { row: 1, slot: 1 }, reason: 'no-shelf' }]);
});
