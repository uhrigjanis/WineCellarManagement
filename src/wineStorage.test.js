import test from 'node:test';
import assert from 'node:assert/strict';
import { isQuotaError, loadWines, readWines, saveWines } from './wineStorage.js';

const createStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
  };
};

const quotaError = () => new DOMException('Setting the value exceeded the quota.', 'QuotaExceededError');

test('loads stored wines and falls back to an empty list', () => {
  assert.deepEqual(loadWines(createStorage({ k: '[{"id":"1"}]' }), 'k'), [{ id: '1' }]);
  assert.deepEqual(loadWines(createStorage(), 'k'), []);
  assert.deepEqual(loadWines(createStorage({ k: '{broken' }), 'k'), []);
  assert.deepEqual(loadWines(createStorage({ k: '{"id":"1"}' }), 'k'), []);
});

test('falls back to an empty list when storage cannot be read', () => {
  const storage = { getItem: () => { throw new Error('blocked'); } };
  assert.deepEqual(loadWines(storage, 'k'), []);
});

test('saves wines as JSON', () => {
  const storage = createStorage();
  assert.deepEqual(saveWines(storage, 'k', [{ id: '1' }]), { ok: true });
  assert.equal(storage.data.k, '[{"id":"1"}]');
});

test('reports a full storage instead of throwing', () => {
  const storage = { setItem: () => { throw quotaError(); } };
  const result = saveWines(storage, 'k', [{ id: '1' }]);
  assert.equal(result.ok, false);
  assert.equal(result.quota, true);
});

test('reports other write errors instead of throwing', () => {
  const storage = { setItem: () => { throw new Error('SecurityError'); } };
  const result = saveWines(storage, 'k', []);
  assert.equal(result.ok, false);
  assert.equal(result.quota, false);
});

test('recognises quota errors of different browsers', () => {
  assert.equal(isQuotaError(quotaError()), true);
  assert.equal(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(isQuotaError({ code: 22 }), true);
  assert.equal(isQuotaError({ name: 'AbortError', inner: quotaError() }), false);
  assert.equal(isQuotaError(new Error('other')), false);
  assert.equal(isQuotaError(null), false);
});

test('tells whether stored wines could be read', () => {
  assert.deepEqual(readWines(createStorage({ k: '[{"id":"1"}]' }), 'k'), { wines: [{ id: '1' }], ok: true });
  assert.deepEqual(readWines(createStorage(), 'k'), { wines: [], ok: true }, 'nothing stored yet is fine');
  assert.deepEqual(readWines(createStorage({ k: '{broken' }), 'k'), { wines: [], ok: false });
  assert.deepEqual(readWines(createStorage({ k: '{"id":"1"}' }), 'k'), { wines: [], ok: false });
  const unreadable = { getItem: () => { throw new Error('denied'); } };
  assert.deepEqual(readWines(unreadable, 'k'), { wines: [], ok: false });
});
