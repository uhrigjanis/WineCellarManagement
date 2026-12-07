import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { createImageStore } from './imageStore.js';

const createStore = () => createImageStore({ indexedDB: new IDBFactory() });
const jpeg = (text) => new Blob([text], { type: 'image/jpeg' });

test('saves and loads an image as a blob with its type', async () => {
  const store = createStore();
  await store.saveImage('a', jpeg('pixels'));
  const loaded = await store.loadImage('a');
  assert.equal(loaded.type, 'image/jpeg');
  assert.equal(await loaded.text(), 'pixels');
});

test('returns null for an unknown image', async () => {
  assert.equal(await createStore().loadImage('missing'), null);
});

test('overwrites an image saved under the same id', async () => {
  const store = createStore();
  await store.saveImage('a', jpeg('old'));
  await store.saveImage('a', jpeg('new'));
  assert.equal(await (await store.loadImage('a')).text(), 'new');
});

test('deletes images and lists the remaining ids', async () => {
  const store = createStore();
  await store.saveImage('a', jpeg('1'));
  await store.saveImage('b', jpeg('2'));
  await store.deleteImage('a');
  await store.deleteImage('not-there');
  assert.deepEqual(await store.listImageIds(), ['b']);
  assert.equal(await store.loadImage('a'), null);
});

test('rejects invalid input', async () => {
  const store = createStore();
  await assert.rejects(store.saveImage('', jpeg('x')), TypeError);
  await assert.rejects(store.saveImage('a', 'not a blob'), TypeError);
});

test('rejects every call when IndexedDB is not available', async () => {
  const store = createImageStore({ indexedDB: undefined });
  await assert.rejects(store.saveImage('a', jpeg('x')), /IndexedDB/);
  await assert.rejects(store.listImageIds(), /IndexedDB/);
});
