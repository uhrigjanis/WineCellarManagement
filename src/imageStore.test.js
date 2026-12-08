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

// Records the connections the store opens, so a test can close one like the browser does.
const trackingFactory = () => {
  const factory = new IDBFactory();
  const connections = [];
  return {
    connections,
    open(...args) {
      const request = factory.open(...args);
      request.addEventListener('success', () => connections.push(request.result));
      return request;
    },
  };
};

test('opens a new connection when the browser closed the old one', async () => {
  const indexedDB = trackingFactory();
  const store = createImageStore({ indexedDB });
  await store.saveImage('a', jpeg('pixels'));
  indexedDB.connections[0].close(); // no close event, like Safari after a long background phase

  assert.equal(await (await store.loadImage('a')).text(), 'pixels');
  await store.saveImage('b', jpeg('more'));
  assert.equal(indexedDB.connections.length, 2);
});

test('opens a new connection after a close event', async () => {
  const indexedDB = trackingFactory();
  const store = createImageStore({ indexedDB });
  await store.saveImage('a', jpeg('pixels'));
  indexedDB.connections[0].close();
  indexedDB.connections[0].onclose();

  assert.deepEqual(await store.listImageIds(), ['a']);
  assert.equal(indexedDB.connections.length, 2);
});

test('lists images with the time they were saved', async () => {
  let time = 1000;
  const store = createImageStore({ indexedDB: new IDBFactory(), now: () => time });
  await store.saveImage('a', jpeg('1'));
  time = 2000;
  await store.saveImage('b', jpeg('2'));
  assert.deepEqual(await store.listImages(), [{ id: 'a', savedAt: 1000 }, { id: 'b', savedAt: 2000 }]);
});
