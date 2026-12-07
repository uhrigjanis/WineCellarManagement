// Wine records in localStorage. Pictures are not stored here (see imageStore.js).

export function isQuotaError(error) {
  if (!error || typeof error !== 'object') return false;
  return error.name === 'QuotaExceededError'
    || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' // Firefox
    || error.code === 22
    || error.code === 1014;
}

export function loadWines(storage, key) {
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Never throws: a full storage must not take the whole app down.
export function saveWines(storage, key, wines) {
  try {
    storage.setItem(key, JSON.stringify(wines));
    return { ok: true };
  } catch (error) {
    return { ok: false, quota: isQuotaError(error), error };
  }
}
