// Non-destructive image crop of a wine picture.
// x/y: focus point in percent of the image, kept at the same spot of every frame.
// zoom: >= 1, scales the covering image around the focus point.
// fit: 'cover' crops to the frame, 'contain' shows the whole image.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const IMAGE_FITS = ['cover', 'contain'];
export const DEFAULT_IMAGE_CROP = Object.freeze({ x: 50, y: 50, zoom: 1, fit: 'cover' });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Math.round(value * 100) / 100;
const noNegativeZero = (value) => value + 0;
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// Returns a valid crop or null. Used for stored and imported data.
export function sanitizeImageCrop(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { x, y, zoom, fit } = value;
  if (![x, y, zoom].every(isFiniteNumber)) return null;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  if (zoom < MIN_ZOOM || zoom > MAX_ZOOM) return null;
  if (!IMAGE_FITS.includes(fit)) return null;
  return { x, y, zoom, fit };
}

// The crop to display: the stored one, or the centred default.
export function resolveImageCrop(value) {
  return sanitizeImageCrop(value) ?? { ...DEFAULT_IMAGE_CROP };
}

// What to save on the wine: null for the default, so unchanged wines stay as before.
export function toStoredImageCrop(value) {
  const crop = sanitizeImageCrop(value);
  if (!crop) return null;
  const stored = { x: round(crop.x), y: round(crop.y), zoom: round(crop.zoom), fit: crop.fit };
  const isDefault = Object.keys(DEFAULT_IMAGE_CROP).every((key) => stored[key] === DEFAULT_IMAGE_CROP[key]);
  return isDefault ? null : stored;
}

export function zoomImageCrop(crop, zoom) {
  const current = resolveImageCrop(crop);
  if (!isFiniteNumber(zoom)) return current;
  return { ...current, zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM), fit: 'cover' };
}

export function setImageCropFit(crop, fit) {
  const current = resolveImageCrop(crop);
  return IMAGE_FITS.includes(fit) ? { ...current, fit } : current;
}

// Size and position (px, relative to the frame) of the image drawn in a frame.
export function getCropLayout({ imageWidth, imageHeight, frameWidth, frameHeight, crop }) {
  if (![imageWidth, imageHeight, frameWidth, frameHeight].every((value) => isFiniteNumber(value) && value > 0)) {
    return null;
  }
  const current = resolveImageCrop(crop);

  if (current.fit === 'contain') {
    const scale = Math.min(frameWidth / imageWidth, frameHeight / imageHeight);
    const width = imageWidth * scale;
    const height = imageHeight * scale;
    return { width, height, left: (frameWidth - width) / 2, top: (frameHeight - height) / 2 };
  }

  const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight) * current.zoom;
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  // Same placement as CSS object-position x% y% plus scale() around that point.
  return {
    width,
    height,
    left: noNegativeZero((current.x / 100) * (frameWidth - width)),
    top: noNegativeZero((current.y / 100) * (frameHeight - height)),
  };
}

// Moves the image by dx/dy pixels of the frame; the focus point stays inside the image.
export function panImageCrop(crop, { dx = 0, dy = 0 }, dimensions) {
  const current = resolveImageCrop(crop);
  if (current.fit === 'contain') return current;
  const layout = getCropLayout({ ...dimensions, crop: current });
  if (!layout) return current;

  const slackX = dimensions.frameWidth - layout.width;
  const slackY = dimensions.frameHeight - layout.height;
  const next = { ...current };
  if (slackX < 0) next.x = noNegativeZero(clamp(current.x + (dx / slackX) * 100, 0, 100));
  if (slackY < 0) next.y = noNegativeZero(clamp(current.y + (dy / slackY) * 100, 0, 100));
  return next;
}

// Inline style for an <img> filling its frame (card, detail view).
export function getImageCropStyle(value) {
  const crop = resolveImageCrop(value);
  if (crop.fit === 'contain') {
    return { objectFit: 'contain', objectPosition: '50% 50%', transform: undefined, transformOrigin: '50% 50%' };
  }
  const position = `${crop.x}% ${crop.y}%`;
  return {
    objectFit: 'cover',
    objectPosition: position,
    transform: crop.zoom === 1 ? undefined : `scale(${crop.zoom})`,
    transformOrigin: position,
  };
}
