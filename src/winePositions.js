// Shelf positions for individual bottles.
//
// For now there is a single shelf. The shelf is passed in as a parameter
// everywhere so that more shelves or other sizes can be added later
// (e.g. one shelf per `cellar` value, each with its own name and size).
export const DEFAULT_SHELF = Object.freeze({ id: 'default', rows: 8, slots: 6 });

export const positionKey = ({ row, slot }) => `${row}-${slot}`;

export const formatPosition = ({ row, slot }) => `R${row}/P${slot}`;

export const sortPositions = (positions = []) => [...positions]
  .sort((a, b) => (a.row - b.row) || (a.slot - b.slot));

export const formatPositions = (positions) => (
  Array.isArray(positions) ? sortPositions(positions).map(formatPosition).join(', ') : ''
);

const inRange = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;

// `shelf` null means there is no wine rack, so no position exists.
export const isValidPosition = (position, shelf = DEFAULT_SHELF) => Boolean(
  shelf
  && position
  && typeof position === 'object'
  && inRange(position.row, shelf.rows)
  && inRange(position.slot, shelf.slots),
);

const getPositions = (wine) => (Array.isArray(wine?.positions) ? wine.positions : []);

/**
 * Map of positionKey → { wineId, name } for every slot held by a wine in the cellar.
 * Archived wines (qty 0) never hold a slot.
 */
export function getOccupiedPositions(wines = [], { excludeId } = {}) {
  const occupied = new Map();
  wines.forEach((wine) => {
    if (!wine || wine.id === excludeId || Number(wine.qty || 0) <= 0) return;
    getPositions(wine).forEach((position) => {
      occupied.set(positionKey(position), { wineId: wine.id, name: wine.name });
    });
  });
  return occupied;
}

/**
 * Selects a free slot or releases an own slot. Returns the same array when the
 * change is not allowed (slot of another wine, out of bounds, or no bottle left).
 */
export function togglePosition(positions = [], position, { max = Infinity, occupied = new Map(), shelf = DEFAULT_SHELF } = {}) {
  const key = positionKey(position);
  if (positions.some((current) => positionKey(current) === key)) {
    return positions.filter((current) => positionKey(current) !== key);
  }
  if (!isValidPosition(position, shelf) || occupied.has(key) || positions.length >= max) {
    return positions;
  }
  return [...positions, { row: position.row, slot: position.slot }];
}

export function removePositions(positions = [], toRemove = []) {
  const keys = new Set(toRemove.map(positionKey));
  return positions.filter((position) => !keys.has(positionKey(position)));
}

/** '' when valid, 'too-many' when the wine has more slots than bottles. */
export function getPositionError(wine) {
  return getPositions(wine).length > Math.max(0, Number(wine?.qty || 0)) ? 'too-many' : '';
}

export const releaseAllPositions = (wine) => ({ ...wine, positions: [] });

/**
 * Takes one bottle out of the cellar. `position` is the slot it was taken from,
 * or null for a bottle without a slot. The last bottle frees every slot.
 */
export function drinkBottle(wine, position) {
  const qty = Math.max(0, Number(wine.qty || 0) - 1);
  if (qty === 0) return { ...wine, qty, positions: [] };
  const positions = position ? removePositions(getPositions(wine), [position]) : getPositions(wine);
  return { ...wine, qty, positions };
}

/**
 * Keeps only valid, free, unique slots – at most one per bottle.
 * Every dropped value is reported with a reason: invalid | duplicate | occupied | too-many | no-shelf.
 */
export function sanitizeImportedPositions(value, { qty = 0, occupied = new Map(), shelf = DEFAULT_SHELF } = {}) {
  if (value === undefined || value === null) return { positions: [], rejected: [] };
  if (!Array.isArray(value)) return { positions: [], rejected: [{ value, reason: 'invalid' }] };
  if (!shelf) return { positions: [], rejected: value.map((entry) => ({ value: entry, reason: 'no-shelf' })) };

  const positions = [];
  const rejected = [];
  const seen = new Set();

  value.forEach((entry) => {
    if (!isValidPosition(entry, shelf)) {
      rejected.push({ value: entry, reason: 'invalid' });
      return;
    }
    const key = positionKey(entry);
    if (seen.has(key)) {
      rejected.push({ value: entry, reason: 'duplicate' });
      return;
    }
    seen.add(key);
    if (occupied.has(key)) {
      rejected.push({ value: entry, reason: 'occupied' });
      return;
    }
    if (positions.length >= qty) {
      rejected.push({ value: entry, reason: 'too-many' });
      return;
    }
    positions.push({ row: entry.row, slot: entry.slot });
  });

  return { positions, rejected };
}
