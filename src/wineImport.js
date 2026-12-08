import { sanitizeImageCrop } from './imageCrop.js';
import { DEFAULT_SHELF, formatPosition, getOccupiedPositions, positionKey, sanitizeImportedPositions } from './winePositions.js';

const REQUIRED_FIELDS = ['name', 'producer', 'region', 'country', 'qty', 'price', 'vintage', 'rating', 'grapes'];
const WINE_STYLES = new Set(['red', 'white', 'sparkling', 'rose']);
const POSITION_REASONS = {
  invalid: 'invalid',
  duplicate: 'duplicate',
  occupied: 'occupied',
  'too-many': 'more positions than bottles',
  'no-shelf': 'no wine rack is set up',
};

const describeRejectedPosition = ({ value, reason }) => {
  const label = value && typeof value === 'object' && 'row' in value && 'slot' in value
    ? formatPosition(value)
    : JSON.stringify(value);
  return `${label} (${POSITION_REASONS[reason]})`;
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const duplicateKey = (wine) => [
  wine.name,
  wine.producer,
  wine.vintage,
].map((value) => String(value).trim().toLowerCase()).join('|');

const validateWine = (wine, index) => {
  if (!wine || typeof wine !== 'object' || Array.isArray(wine)) {
    return `Wine ${index + 1} must be an object.`;
  }

  const missing = REQUIRED_FIELDS.filter((field) => wine[field] === undefined || wine[field] === null || wine[field] === '');
  if ((wine.style === undefined || wine.style === null || wine.style === '')
    && (wine.type === undefined || wine.type === null || wine.type === '')) {
    missing.push('style');
  }
  if (missing.length) {
    return `Wine ${index + 1} is missing required field(s): ${missing.join(', ')}.`;
  }

  if (['name', 'producer', 'region', 'country'].some((field) => typeof wine[field] !== 'string' || !wine[field].trim())) {
    return `Wine ${index + 1} must have text values for name, producer, region, and country.`;
  }

  if (!WINE_STYLES.has(wine.type ?? wine.style)) {
    return `Wine ${index + 1} has an invalid style. Use red, white, sparkling, or rose.`;
  }

  if (!isNumber(wine.qty) || !Number.isInteger(wine.qty) || wine.qty < 0
    || !isNumber(wine.price) || wine.price < 0
    || !Number.isInteger(wine.vintage)
    || !isNumber(wine.rating) || wine.rating < 0 || wine.rating > 5) {
    return `Wine ${index + 1} has invalid numeric values for qty, price, vintage, or rating.`;
  }

  if (!Array.isArray(wine.grapes)
    || wine.grapes.some((grape) => !grape || typeof grape.name !== 'string'
      || !isNumber(grape.pct) || grape.pct < 0 || grape.pct > 100)) {
    return `Wine ${index + 1} must contain grapes with a name and pct between 0 and 100.`;
  }

  return null;
};

// `shelf`: the configured wine rack, or null when there is none.
export function importWinesFromJson(json, existingWines = [], createId = () => crypto.randomUUID(), { shelf = DEFAULT_SHELF } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { wines: [], errors: ['The file does not contain valid JSON.'], messages: [], skipped: 0 };
  }

  if (!Array.isArray(parsed)) {
    return { wines: [], errors: ['The JSON root must be an array of wines.'], messages: [], skipped: 0 };
  }

  const knownKeys = new Set(existingWines.map(duplicateKey));
  // Slots of existing wines and of wines imported earlier in this file.
  const occupied = getOccupiedPositions(existingWines);
  const wines = [];
  const errors = [];
  const messages = [];
  let skipped = 0;

  parsed.forEach((wine, index) => {
    const validationError = validateWine(wine, index);
    if (validationError) {
      errors.push(validationError);
      return;
    }

    const key = duplicateKey(wine);
    if (knownKeys.has(key)) {
      messages.push(`Skipped duplicate wine: ${wine.name}.`);
      skipped += 1;
      return;
    }

    knownKeys.add(key);
    const { positions, rejected } = sanitizeImportedPositions(wine.positions, { qty: wine.qty, occupied, shelf });
    if (rejected.length) {
      messages.push(`Ignored shelf positions for ${wine.name}: ${rejected.map(describeRejectedPosition).join(', ')}.`);
    }
    const image = wine.image ?? '';
    // A crop only makes sense with a picture; invalid crops fall back to the centred default.
    const imageCrop = image ? sanitizeImageCrop(wine.imageCrop) : null;
    if (image && wine.imageCrop != null && !imageCrop) {
      messages.push(`Ignored invalid image crop for ${wine.name}.`);
    }
    const id = createId();
    positions.forEach((position) => occupied.set(positionKey(position), { wineId: id, name: wine.name }));

    // imageId only points into this device's image store; pictures travel inline in `image`.
    const { style, imageId, ...metadata } = wine;
    wines.push({
      ...metadata,
      id,
      name: wine.name.trim(),
      producer: wine.producer.trim(),
      region: wine.region.trim(),
      country: wine.country.trim(),
      type: wine.type ?? style,
      qty: wine.qty,
      price: wine.price,
      vintage: wine.vintage,
      rating: wine.rating,
      grapes: wine.grapes.map((grape) => ({ ...grape, name: grape.name.trim() })),
      alcohol: wine.alcohol ?? '',
      cellar: wine.cellar ?? 'Keller 1',
      drinkFrom: wine.drinkFrom ?? '',
      drinkUntil: wine.drinkUntil ?? '',
      notes: typeof wine.notes === 'string' || typeof wine.notes === 'number' ? String(wine.notes) : '',
      image,
      imageCrop,
      positions,
    });
  });

  return { wines, errors, messages, skipped };
}

// Checks wines from `importWinesFromJson` again against the wines as they are now.
// The import waits for its pictures to be stored; wines added or moved meanwhile
// must not end up duplicated or sharing a slot.
export function reconcileImportedWines(imported, existingWines = []) {
  const knownKeys = new Set(existingWines.map(duplicateKey));
  const occupied = getOccupiedPositions(existingWines);
  const wines = [];
  const dropped = [];
  const messages = [];

  imported.forEach((wine) => {
    if (knownKeys.has(duplicateKey(wine))) {
      messages.push(`Skipped duplicate wine: ${wine.name}.`);
      dropped.push(wine);
      return;
    }
    const positions = Array.isArray(wine.positions) ? wine.positions : [];
    const taken = positions.filter((position) => occupied.has(positionKey(position)));
    if (taken.length) {
      messages.push(`Ignored shelf positions for ${wine.name}: ${taken.map((value) => describeRejectedPosition({ value, reason: 'occupied' })).join(', ')}.`);
    }
    wines.push(taken.length ? { ...wine, positions: positions.filter((position) => !taken.includes(position)) } : wine);
  });

  return { wines, dropped, messages };
}
