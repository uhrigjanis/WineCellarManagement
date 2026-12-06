import { DEFAULT_SHELF, isValidPosition } from './winePositions.js';

export const SHELF_SETTINGS_KEY = 'weinkeller-shelf-v1';

// Up to 12 slots per row keeps the grid tappable on a phone.
export const SHELF_LIMITS = Object.freeze({
  rows: { min: 1, max: 20 },
  slots: { min: 1, max: 12 },
});

export const DEFAULT_SHELF_SETTINGS = Object.freeze({ enabled: true, rows: DEFAULT_SHELF.rows, slots: DEFAULT_SHELF.slots });

const withinLimit = (value, { min, max }) => Number.isInteger(value) && value >= min && value <= max;

/** '' when valid, otherwise the field that is out of range: 'rows' | 'slots'. */
export function getShelfSettingsError(settings) {
  if (!settings?.enabled) return '';
  if (!withinLimit(settings.rows, SHELF_LIMITS.rows)) return 'rows';
  if (!withinLimit(settings.slots, SHELF_LIMITS.slots)) return 'slots';
  return '';
}

/**
 * Reads the stored settings. `undefined` means the setup has not been done yet
 * (or the stored value is unusable), so the user should be asked.
 */
export function parseShelfSettings(raw) {
  if (!raw) return undefined;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  if (parsed.enabled === false) return { enabled: false };
  const settings = { enabled: true, rows: parsed.rows, slots: parsed.slots };
  return getShelfSettingsError(settings) ? undefined : settings;
}

/** The shelf used by the grid and position checks, or null without a wine rack. */
export const shelfFromSettings = (settings) => (
  settings?.enabled ? { id: DEFAULT_SHELF.id, rows: settings.rows, slots: settings.slots } : null
);

/** Positions of wines in the cellar that would not exist on `shelf` (null: no shelf). */
export function findPositionsOutsideShelf(wines = [], shelf) {
  return wines.flatMap((wine) => (
    Number(wine?.qty || 0) > 0 && Array.isArray(wine.positions)
      ? wine.positions
        .filter((position) => !isValidPosition(position, shelf))
        .map((position) => ({ wineId: wine.id, name: wine.name, position }))
      : []
  ));
}
