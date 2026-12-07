// Wine pictures in IndexedDB. localStorage only holds about 5 MB per site,
// IndexedDB usually allows hundreds of MB.
//
// Images are stored as { type, data: ArrayBuffer } rather than as Blob,
// because older Safari versions fail to store Blobs in IndexedDB.
// Keep all access behind this interface so the storage can be swapped later (e.g. cloud sync).

const DB_NAME = 'weinkeller-images';
const DB_VERSION = 1;
const STORE = 'images';

export function createImageStore({ indexedDB = globalThis.indexedDB, dbName = DB_NAME } = {}) {
  let dbPromise = null;

  const open = () => {
    if (!indexedDB) return Promise.reject(new Error('IndexedDB is not available in this browser.'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, DB_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('The image database is blocked by another tab.'));
      });
      // Allow a later retry if opening failed.
      dbPromise.catch(() => { dbPromise = null; });
    }
    return dbPromise;
  };

  // Runs one request in its own transaction. Resolves when the transaction is complete,
  // so a write is only reported as done once it is really stored. Quota errors surface
  // as the transaction error (QuotaExceededError).
  const run = async (mode, createRequest) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      let result;
      const request = createRequest(transaction.objectStore(STORE));
      request.onsuccess = () => { result = request.result; };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? request.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('The image could not be stored.'));
    });
  };

  return {
    async saveImage(id, blob) {
      if (typeof id !== 'string' || !id) throw new TypeError('An image id is required.');
      if (!(blob instanceof Blob)) throw new TypeError('The image must be a Blob.');
      const record = { type: blob.type, data: await blob.arrayBuffer() };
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
  };
}

// The app's store; tests create their own.
export const imageStore = createImageStore();
