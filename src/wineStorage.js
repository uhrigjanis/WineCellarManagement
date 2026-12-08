// Wine records in localStorage. Pictures are not stored here (see imageStore.js).

export function isQuotaError(error) {
  if (!error || typeof error !== 'object') return false;
  return error.name === 'QuotaExceededError'
    || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' // Firefox
    || error.code === 22
    || error.code === 1014;
}

// `ok` is false when stored data exists but could not be read. The app then starts
// empty, and nothing may be cleaned up based on that empty list.
export function readWines(storage, key) {
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? { wines: parsed, ok: true } : { wines: [], ok: false };
  } catch {
    return { wines: [], ok: false };
  }
}

export const loadWines = (storage, key) => readWines(storage, key).wines;

// Never throws: a full storage must not take the whole app down.
export function saveWines(storage, key, wines) {
  try {
    storage.setItem(key, JSON.stringify(wines));
    return { ok: true };
  } catch (error) {
    return { ok: false, quota: isQuotaError(error), error };
  }
}
