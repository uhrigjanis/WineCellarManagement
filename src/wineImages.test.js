import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { createImageStore } from './imageStore.js';
import {
  blobToDataUrl,
  dataUrlToBlob,
  embedImages,
  getImageIds,
  moveInlineImages,
  needsImageMove,
  removeOrphanImages,
} from './wineImages.js';

const DATA_URL = 'data:image/jpeg;base64,cGl4ZWxz'; // "pixels"
const createStore = () => createImageStore({ indexedDB: new IDBFactory() });
const idsFrom = (...ids) => {
  const queue = [...ids];
  return () => queue.shift();
};
const quotaError = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
const failingStore = (store, error = quotaError()) => ({ ...store, saveImage: () => Promise.reject(error) });

test('converts between data URLs and blobs', async () => {
  const blob = dataUrlToBlob(DATA_URL);
  assert.equal(blob.type, 'image/jpeg');
  assert.equal(await blob.text(), 'pixels');
  assert.equal(await blobToDataUrl(blob), DATA_URL);
  assert.throws(() => dataUrlToBlob('https://example.com/a.jpg'), TypeError);
});

test('converts large blobs to data URLs', async () => {
  const bytes = new Uint8Array(300_000).map((_, index) => index % 256);
  const dataUrl = await blobToDataUrl(new Blob([bytes], { type: 'image/png' }));
  const roundTrip = new Uint8Array(await dataUrlToBlob(dataUrl).arrayBuffer());
  assert.deepEqual(roundTrip, bytes);
});

test('moves inline images to the image store and keeps only a reference', async () => {
  const store = createStore();
  const wines = [
    { id: 'w1', name: 'Riesling', image: DATA_URL, imageCrop: { x: 10, y: 20, zoom: 2, fit: 'cover' } },
    { id: 'w2', name: 'Pinot', image: '' },
    { id: 'w3', name: 'Merlot', imageId: 'existing' },
  ];

  const result = await moveInlineImages(wines, store, idsFrom('img-1'));

  assert.equal(result.moved, 1);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.wines, [
    { id: 'w1', name: 'Riesling', imageId: 'img-1', imageCrop: { x: 10, y: 20, zoom: 2, fit: 'cover' } },
    { id: 'w2', name: 'Pinot', imageCrop: null },
    { id: 'w3', name: 'Merlot', imageId: 'existing' },
  ]);
  assert.equal(await (await store.loadImage('img-1')).text(), 'pixels');
  assert.equal(wines[0].image, DATA_URL, 'input is not changed');
});

test('keeps the inline image when it cannot be stored, so nothing is lost', async () => {
  const wines = [{ id: 'w1', name: 'Riesling', image: DATA_URL }];
  const result = await moveInlineImages(wines, failingStore(createStore()), idsFrom('img-1'));
  assert.equal(result.moved, 0);
  assert.deepEqual(result.failed, [{ id: 'w1', name: 'Riesling', quota: true }]);
  assert.deepEqual(result.wines, wines);
});

test('can drop images that cannot be stored', async () => {
  const wines = [{ id: 'w1', name: 'Riesling', image: DATA_URL, imageCrop: { x: 1, y: 1, zoom: 1, fit: 'cover' } }];
  const result = await moveInlineImages(wines, failingStore(createStore(), new Error('x')), idsFrom('img-1'), { dropFailed: true });
  assert.deepEqual(result.failed, [{ id: 'w1', name: 'Riesling', quota: false }]);
  assert.deepEqual(result.wines, [{ id: 'w1', name: 'Riesling', imageCrop: null }]);
});

test('drops inline values that are not images, with their crop', async () => {
  const store = createStore();
  const crop = { x: 1, y: 1, zoom: 1, fit: 'cover' };
  const result = await moveInlineImages([{ id: 'w1', name: 'A', image: 'javascript:alert(1)', imageCrop: crop }], store, idsFrom('img-1'));
  assert.deepEqual(result.wines, [{ id: 'w1', name: 'A', imageCrop: null }]);
  assert.deepEqual(await store.listImageIds(), []);
});

test('keeps pictures linked from the web', async () => {
  const store = createStore();
  const wine = { id: 'w1', name: 'A', image: 'https://example.com/label.jpg', imageCrop: { x: 1, y: 1, zoom: 1, fit: 'cover' } };
  const result = await moveInlineImages([wine], store, idsFrom('img-1'));
  assert.equal(result.wines[0], wine);
  assert.equal(result.moved, 0);
  assert.deepEqual(result.failed, []);
  assert.equal(needsImageMove(wine), false);
  assert.deepEqual(await embedImages([wine], store), [wine]);
});

test('embeds stored images as data URLs for the JSON export', async () => {
  const store = createStore();
  await store.saveImage('img-1', dataUrlToBlob(DATA_URL));
  const wines = [
    { id: 'w1', name: 'Riesling', imageId: 'img-1' },
    { id: 'w2', name: 'Pinot', imageId: 'gone' },
    { id: 'w3', name: 'Merlot', image: DATA_URL },
    { id: 'w4', name: 'Rosé' },
  ];

  assert.deepEqual(await embedImages(wines, store), [
    { id: 'w1', name: 'Riesling', image: DATA_URL },
    { id: 'w2', name: 'Pinot', image: '' },
    { id: 'w3', name: 'Merlot', image: DATA_URL },
    { id: 'w4', name: 'Rosé', image: '' },
  ]);
});

test('export and import round trip keeps the image', async () => {
  const store = createStore();
  const stored = await moveInlineImages([{ id: 'w1', name: 'A', image: DATA_URL }], store, idsFrom('img-1'));
  const exported = await embedImages(stored.wines, store);
  const reimported = await moveInlineImages(exported, store, idsFrom('img-2'));
  assert.equal(await (await store.loadImage(reimported.wines[0].imageId)).text(), 'pixels');
});

test('removes images no wine refers to', async () => {
  const store = createStore();
  await store.saveImage('keep', dataUrlToBlob(DATA_URL));
  await store.saveImage('orphan', dataUrlToBlob(DATA_URL));
  const later = () => Date.now() + 2 * 60 * 60 * 1000;
  const removed = await removeOrphanImages([{ id: 'w1', imageId: 'keep' }, { id: 'w2' }], store, { now: later });
  assert.equal(removed, 1);
  assert.deepEqual(await store.listImageIds(), ['keep']);
});

test('keeps recent orphans, which another tab may still be saving', async () => {
  let time = 10_000_000;
  const store = createImageStore({ indexedDB: new IDBFactory(), now: () => time });
  await store.saveImage('old', dataUrlToBlob(DATA_URL));
  time += 2 * 60 * 60 * 1000;
  await store.saveImage('new', dataUrlToBlob(DATA_URL));

  const removed = await removeOrphanImages([{ id: 'w1' }], store, { now: () => time });
  assert.equal(removed, 1);
  assert.deepEqual(await store.listImageIds(), ['new']);
});

test('lists the image ids of wines', () => {
  assert.deepEqual(getImageIds([{ imageId: 'a' }, {}, { imageId: 'b' }, { imageId: 'a' }]), ['a', 'b']);
});
