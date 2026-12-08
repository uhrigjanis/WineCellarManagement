// Wine pictures in IndexedDB. localStorage only holds about 5 MB per site,
// IndexedDB usually allows hundreds of MB.
//
// Images are stored as { type, data: ArrayBuffer } rather than as Blob,
// because older Safari versions fail to store Blobs in IndexedDB.
// Keep all access behind this interface so the storage can be swapped later (e.g. cloud sync).

const DB_NAME = 'weinkeller-images';
const DB_VERSION = 1;
const STORE = 'images';

export function createImageStore({ indexedDB = globalThis.indexedDB, dbName = DB_NAME, now = Date.now } = {}) {
  let dbPromise = null;
  let openDb = null;

  // Forget a connection the browser closed (e.g. iOS Safari in the background) or that
  // has to make way for a newer version, so the next call opens a fresh one.
  const forget = (db) => {
    if (openDb !== db) return;
    openDb = null;
    dbPromise = null;
  };

  const open = () => {
    if (!indexedDB) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
    if (!dbPromise) {
      const promise = new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, DB_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
        };
        request.onsuccess = () => {
          const db = request.result;
          openDb = db;
          db.onclose = () => forget(db);
          db.onversionchange = () => {
            db.close();
            forget(db);
          };
          resolve(db);
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('The image database is blocked by another tab.'));
      });
      dbPromise = promise;
      // Allow a later retry if opening failed.
      promise.catch(() => {
        if (dbPromise === promise) dbPromise = null;
      });
    }
    return dbPromise;
  };

  // Runs one request in its own transaction. Resolves when the transaction is complete,
  // so a write is only reported as done once it is really stored. Quota errors surface
  // as the transaction error (QuotaExceededError).
  const runOnce = async (mode, createRequest) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      let transaction;
      try {
        transaction = db.transaction(STORE, mode);
      } catch (error) {
        // The connection is closed although no close event arrived (seen in Safari).
        if (error?.name === 'InvalidStateError') forget(db);
        reject(error);
        return;
      }
      let result;
      const request = createRequest(transaction.objectStore(STORE));
      request.onsuccess = () => {
        // A cursor that continues is pending again and has no result to read.
        if (request.readyState === 'done') result = request.result;
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? request.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('The image could not be stored.'));
    });
  };

  // Retries once with a fresh connection if the old one was closed.
  const run = async (mode, createRequest) => {
    try {
      return await runOnce(mode, createRequest);
    } catch (error) {
      if (error?.name !== 'InvalidStateError') throw error;
      return runOnce(mode, createRequest);
    }
  };

  return {
    async saveImage(id, blob) {
      if (typeof id !== 'string' || !id) throw new TypeError('An image id is required.');
      if (!(blob instanceof Blob)) throw new TypeError('The image must be a Blob.');
      const record = { type: blob.type, data: await blob.arrayBuffer(), savedAt: now() };
      await run('readwrite', (store) => store.put(record, id));
    },

    async loadImage(id) {
      const record = await run('readonly', (store) => store.get(id));
      return record ? new Blob([record.data], { type: record.type }) : null;
    },

    async deleteImage(id) {
      await run('readwrite', (store) => store.delete(id));
    },

    async listImageIds() {
      return (await run('readonly', (store) => store.getAllKeys())).map(String);
    },

    // Ids with the time they were saved (0 when unknown), without the picture data.
    async listImages() {
      const images = [];
      await run('readonly', (store) => {
        const request = store.openCursor();
        request.addEventListener('success', () => {
          const cursor = request.result;
          if (!cursor) return;
          images.push({ id: String(cursor.key), savedAt: Number(cursor.value?.savedAt) || 0 });
          cursor.continue();
        });
        return request;
      });
      return images;
    },
  };
}

// The app's store; tests create their own.
export const imageStore = createImageStore();
