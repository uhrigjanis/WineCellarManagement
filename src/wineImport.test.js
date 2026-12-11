import test from 'node:test';
import assert from 'node:assert/strict';
import { importWinesFromJson, reconcileImportedWines } from './wineImport.js';
import { serializeWinesAsJson } from './wineExport.js';

const validWine = {
  name: 'Château Margaux',
  producer: 'Château Margaux',
  region: 'Bordeaux',
  country: 'France',
  style: 'red',
  qty: 12,
  price: 89.99,
  vintage: 2015,
  rating: 4.8,
  grapes: [
    { name: 'Cabernet Sauvignon', pct: 75 },
    { name: 'Merlot', pct: 25 },
  ],
};

test('imports multiple valid wines and maps them to cellar records', () => {
  const result = importWinesFromJson(JSON.stringify([validWine, { ...validWine, name: 'Second Wine' }]), [], () => 'generated-id');

  assert.equal(result.wines.length, 2);
  assert.equal(result.errors.length, 0);
  assert.equal(result.wines[0].id, 'generated-id');
  assert.equal(result.wines[0].type, 'red');
  assert.deepEqual(result.wines[0].grapes, validWine.grapes);
});

test('rejects malformed JSON with an actionable error', () => {
  const result = importWinesFromJson('{not-json}', [], () => 'id');

  assert.equal(result.wines.length, 0);
  assert.match(result.errors[0], /valid JSON/i);
});

test('reports missing fields without importing the invalid entry', () => {
  const incompleteWine = { ...validWine };
  delete incompleteWine.grapes;

  const result = importWinesFromJson(JSON.stringify([incompleteWine]), [], () => 'id');

  assert.equal(result.wines.length, 0);
  assert.match(result.errors[0], /grapes/i);
});

test('skips duplicate entries while preserving existing cellar data', () => {
  const existing = [{ id: 'existing-id', name: validWine.name, producer: validWine.producer, vintage: validWine.vintage }];
  const result = importWinesFromJson(JSON.stringify([validWine]), existing, () => 'new-id');

  assert.deepEqual(result.wines, []);
  assert.equal(result.skipped, 1);
  assert.match(result.messages[0], /duplicate/i);
});

test('reports invalid field types instead of throwing', () => {
  const result = importWinesFromJson(JSON.stringify([{ ...validWine, name: 42 }]), [], () => 'id');

  assert.equal(result.wines.length, 0);
  assert.match(result.errors[0], /text values/i);
});

test('rejects numeric values supplied as strings', () => {
  const result = importWinesFromJson(JSON.stringify([{ ...validWine, qty: '12' }]), [], () => 'id');

  assert.equal(result.wines.length, 0);
  assert.match(result.errors[0], /numeric values/i);
});

test('reimports a complete app wine export with its metadata and supported type field', () => {
  const cellarWine = {
    id: 'exported-id',
    name: 'Château Margaux',
    producer: 'Château Margaux',
    region: 'Bordeaux',
    country: 'France',
    type: 'red',
    qty: 12,
    price: 89.99,
    vintage: 2015,
    rating: 4.8,
    grapes: [{ id: 'grape-1', name: 'Cabernet Sauvignon', pct: 75 }],
    alcohol: '13.5',
    cellar: 'Keller 2',
    drinkFrom: '2025',
    drinkUntil: '2040',
    notes: 'Excellent',
    image: 'data:image/png;base64,abc',
    imageCrop: { x: 40, y: 25, zoom: 1.6, fit: 'cover' },
    tags: ['favorite'],
    addedAt: '2024-03-04T05:06:07.000Z',
  };
  const result = importWinesFromJson(serializeWinesAsJson([cellarWine]), [], () => 'new-id');

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.wines, [{ ...cellarWine, id: 'new-id', positions: [] }]);
});

test('keeps valid shelf positions from a JSON import', () => {
  const result = importWinesFromJson(JSON.stringify([
    { ...validWine, qty: 2, positions: [{ row: 2, slot: 1 }, { row: 5, slot: 6 }] },
  ]), [], () => 'new-id');

  assert.deepEqual(result.wines[0].positions, [{ row: 2, slot: 1 }, { row: 5, slot: 6 }]);
  assert.deepEqual(result.messages, []);
});

test('drops invalid, occupied and surplus positions on import and reports them', () => {
  const existing = [{ id: 'old', name: 'Barolo', producer: 'X', vintage: 2010, qty: 1, positions: [{ row: 1, slot: 1 }] }];
  const result = importWinesFromJson(JSON.stringify([
    { ...validWine, qty: 1, positions: [{ row: 1, slot: 1 }, { row: 9, slot: 9 }, { row: 3, slot: 3 }, { row: 3, slot: 4 }] },
    { ...validWine, name: 'Second', positions: [{ row: 3, slot: 3 }] },
  ]), existing, () => 'new-id');

  assert.deepEqual(result.wines[0].positions, [{ row: 3, slot: 3 }]);
  assert.deepEqual(result.wines[1].positions, [], 'slots taken earlier in the same file are occupied');
  const report = result.messages.join(' ');
  assert.match(report, /Château Margaux/);
  assert.match(report, /R1\/P1 \(occupied\)/);
  assert.match(report, /invalid/);
  assert.match(report, /R3\/P4 \(more positions than bottles\)/);
  assert.match(report, /Second: .*R3\/P3 \(occupied\)/);
  assert.equal(result.skipped, 0, 'position notes are not counted as skipped duplicates');
});

test('imports wines without positions as having no shelf slots', () => {
  const result = importWinesFromJson(JSON.stringify([validWine]), [], () => 'new-id');
  assert.deepEqual(result.wines[0].positions, []);
});

test('archived wines are imported without shelf slots', () => {
  const result = importWinesFromJson(JSON.stringify([{ ...validWine, qty: 0, positions: [{ row: 1, slot: 1 }] }]), [], () => 'id');
  assert.deepEqual(result.wines[0].positions, []);
  assert.match(result.messages.join(' '), /more positions than bottles/);
});

test('exported positions survive a JSON round trip', () => {
  const source = [{ ...validWine, id: 'w1', type: 'red', qty: 2, positions: [{ row: 4, slot: 2 }] }];
  const result = importWinesFromJson(serializeWinesAsJson(source), [], () => 'new-id');
  assert.deepEqual(result.wines[0].positions, [{ row: 4, slot: 2 }]);
});

test('checks imported positions against the configured shelf', () => {
  const json = JSON.stringify([{ ...validWine, qty: 2, positions: [{ row: 2, slot: 2 }, { row: 7, slot: 1 }] }]);

  const small = importWinesFromJson(json, [], () => 'id', { shelf: { rows: 3, slots: 3 } });
  assert.deepEqual(small.wines[0].positions, [{ row: 2, slot: 2 }]);
  assert.match(small.messages.join(' '), /R7\/P1 \(invalid\)/);

  const none = importWinesFromJson(json, [], () => 'id', { shelf: null });
  assert.deepEqual(none.wines[0].positions, []);
  assert.match(none.messages.join(' '), /no wine rack is set up/);
});

test('keeps a valid image crop through a JSON export and import', () => {
  const imageCrop = { x: 50, y: 30, zoom: 1.4, fit: 'cover' };
  const exported = serializeWinesAsJson([{ ...validWine, image: 'data:image/jpeg;base64,AAAA', imageCrop }]);
  const result = importWinesFromJson(exported, [], () => 'id');

  assert.deepEqual(result.wines[0].imageCrop, imageCrop);
  assert.deepEqual(result.messages, []);
});

test('drops invalid image crops on import and reports them', () => {
  const wines = [
    { ...validWine, name: 'Bad Crop', image: 'data:image/jpeg;base64,AAAA', imageCrop: { x: 500, y: 30, zoom: 1, fit: 'cover' } },
    { ...validWine, name: 'No Image', imageCrop: { x: 50, y: 30, zoom: 1, fit: 'cover' } },
  ];
  const result = importWinesFromJson(JSON.stringify(wines), [], () => 'id');

  assert.equal(result.wines.length, 2);
  assert.equal(result.wines[0].imageCrop, null);
  assert.equal(result.wines[1].imageCrop, null);
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0], /image crop.*Bad Crop/i);
});

test('imports wines without an image crop as uncropped', () => {
  const result = importWinesFromJson(JSON.stringify([validWine]), [], () => 'id');
  assert.equal(result.wines[0].imageCrop, null);
});

test('ignores image references from other devices but keeps inline pictures', () => {
  const image = 'data:image/jpeg;base64,cGl4ZWxz';
  const json = JSON.stringify([{ ...validWine, image, imageId: 'from-another-device' }]);
  const [wine] = importWinesFromJson(json, [], () => 'generated-id').wines;
  assert.equal(wine.image, image);
  assert.equal('imageId' in wine, false);
});

test('re-checks imported wines against wines added or moved while pictures were stored', () => {
  const imported = importWinesFromJson(JSON.stringify([
    { ...validWine, qty: 2, positions: [{ row: 1, slot: 1 }, { row: 1, slot: 2 }] },
    { ...validWine, name: 'Second', positions: [{ row: 2, slot: 1 }] },
  ]), [], () => crypto.randomUUID()).wines;
  const now = [
    { id: 'a', name: 'Barolo', producer: 'X', vintage: 2010, qty: 1, positions: [{ row: 1, slot: 1 }] },
    { id: 'b', name: 'Second', producer: validWine.producer, vintage: validWine.vintage, qty: 1, positions: [] },
  ];

  const result = reconcileImportedWines(imported, now);

  assert.equal(result.wines.length, 1);
  assert.deepEqual(result.wines[0].positions, [{ row: 1, slot: 2 }]);
  assert.deepEqual(result.dropped.map(({ name }) => name), ['Second']);
  assert.match(result.messages.join(' '), /Château Margaux: R1\/P1 \(occupied\)/);
  assert.match(result.messages.join(' '), /Skipped duplicate wine: Second/);
});

test('leaves imported wines unchanged when nothing conflicts', () => {
  const imported = importWinesFromJson(JSON.stringify([{ ...validWine, qty: 1, positions: [{ row: 1, slot: 1 }] }]), [], () => 'id').wines;
  const result = reconcileImportedWines(imported, []);
  assert.equal(result.wines[0], imported[0]);
  assert.deepEqual(result.messages, []);
});

test('imports notes as text', () => {
  const result = importWinesFromJson(JSON.stringify([
    { ...validWine, notes: 1995 },
    { ...validWine, name: 'Second', notes: null },
  ]), [], () => crypto.randomUUID());
  assert.equal(result.wines[0].notes, '1995');
  assert.equal(result.wines[1].notes, '');
});
