import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_IMAGE_CROP,
  MAX_ZOOM,
  MIN_ZOOM,
  getCropLayout,
  getImageCropStyle,
  panImageCrop,
  resolveImageCrop,
  sanitizeImageCrop,
  setImageCropFit,
  toStoredImageCrop,
  zoomImageCrop,
} from './imageCrop.js';

const portrait = { imageWidth: 600, imageHeight: 1200, frameWidth: 180, frameHeight: 240 };

test('resolveImageCrop falls back to the centred default for missing crops', () => {
  assert.deepEqual(resolveImageCrop(undefined), DEFAULT_IMAGE_CROP);
  assert.deepEqual(resolveImageCrop(null), DEFAULT_IMAGE_CROP);
  assert.deepEqual(resolveImageCrop({ x: 'left' }), DEFAULT_IMAGE_CROP);
  assert.deepEqual(resolveImageCrop({ x: 20, y: 80, zoom: 2, fit: 'cover' }), { x: 20, y: 80, zoom: 2, fit: 'cover' });
});

test('sanitizeImageCrop accepts valid crops and rejects invalid ones', () => {
  assert.deepEqual(sanitizeImageCrop({ x: 50, y: 30, zoom: 1.4, fit: 'cover' }), { x: 50, y: 30, zoom: 1.4, fit: 'cover' });
  assert.deepEqual(sanitizeImageCrop({ x: 0, y: 100, zoom: 1, fit: 'contain' }), { x: 0, y: 100, zoom: 1, fit: 'contain' });
  assert.equal(sanitizeImageCrop(undefined), null);
  assert.equal(sanitizeImageCrop(null), null);
  assert.equal(sanitizeImageCrop([50, 50]), null);
  assert.equal(sanitizeImageCrop('50,50'), null);
  assert.equal(sanitizeImageCrop({ x: 50, y: 30, zoom: 1.4 }), null, 'fit is required');
  assert.equal(sanitizeImageCrop({ x: 50, y: 30, zoom: 1.4, fit: 'fill' }), null);
  assert.equal(sanitizeImageCrop({ x: '50', y: 30, zoom: 1.4, fit: 'cover' }), null);
  assert.equal(sanitizeImageCrop({ x: 120, y: 30, zoom: 1.4, fit: 'cover' }), null);
  assert.equal(sanitizeImageCrop({ x: 50, y: -1, zoom: 1.4, fit: 'cover' }), null);
  assert.equal(sanitizeImageCrop({ x: 50, y: 30, zoom: 0.5, fit: 'cover' }), null);
  assert.equal(sanitizeImageCrop({ x: 50, y: 30, zoom: MAX_ZOOM + 1, fit: 'cover' }), null);
  assert.equal(sanitizeImageCrop({ x: Number.NaN, y: 30, zoom: 1, fit: 'cover' }), null);
});

test('sanitizeImageCrop drops unknown keys', () => {
  assert.deepEqual(sanitizeImageCrop({ x: 10, y: 20, zoom: 2, fit: 'cover', rotate: 90 }), { x: 10, y: 20, zoom: 2, fit: 'cover' });
});

test('toStoredImageCrop stores nothing for the default crop', () => {
  assert.equal(toStoredImageCrop(DEFAULT_IMAGE_CROP), null);
  assert.equal(toStoredImageCrop(null), null);
  assert.deepEqual(toStoredImageCrop({ x: 50, y: 50, zoom: 1, fit: 'contain' }), { x: 50, y: 50, zoom: 1, fit: 'contain' });
  assert.deepEqual(toStoredImageCrop({ x: 41.23456, y: 50, zoom: 1.23456, fit: 'cover' }), { x: 41.23, y: 50, zoom: 1.23, fit: 'cover' });
});

test('zoomImageCrop keeps the zoom within its limits', () => {
  assert.equal(zoomImageCrop(DEFAULT_IMAGE_CROP, 2).zoom, 2);
  assert.equal(zoomImageCrop(DEFAULT_IMAGE_CROP, 0.2).zoom, MIN_ZOOM);
  assert.equal(zoomImageCrop(DEFAULT_IMAGE_CROP, 99).zoom, MAX_ZOOM);
  assert.equal(zoomImageCrop(DEFAULT_IMAGE_CROP, Number.NaN).zoom, DEFAULT_IMAGE_CROP.zoom);
});

test('zooming switches a whole-image crop back to cropping', () => {
  const whole = setImageCropFit(DEFAULT_IMAGE_CROP, 'contain');
  assert.equal(whole.fit, 'contain');
  assert.equal(zoomImageCrop(whole, 1.5).fit, 'cover');
});

test('getCropLayout covers the frame and centres the default crop', () => {
  const layout = getCropLayout({ ...portrait, crop: DEFAULT_IMAGE_CROP });
  // 600x1200 scaled to cover 180x240 -> 180x360, centred vertically.
  assert.deepEqual(layout, { width: 180, height: 360, left: 0, top: -60 });
});

test('getCropLayout places the focus point at the same spot of the frame', () => {
  const layout = getCropLayout({ ...portrait, crop: { x: 50, y: 0, zoom: 2, fit: 'cover' } });
  assert.deepEqual(layout, { width: 360, height: 720, left: -90, top: 0 });
  const bottom = getCropLayout({ ...portrait, crop: { x: 50, y: 100, zoom: 1, fit: 'cover' } });
  assert.equal(bottom.top + bottom.height, portrait.frameHeight);
});

test('getCropLayout fits the whole image into the frame for contain', () => {
  const layout = getCropLayout({ ...portrait, crop: { x: 10, y: 10, zoom: 3, fit: 'contain' } });
  // 600x1200 scaled to fit 180x240 -> 120x240, centred horizontally.
  assert.deepEqual(layout, { width: 120, height: 240, left: 30, top: 0 });
});

test('getCropLayout returns null until the image size is known', () => {
  assert.equal(getCropLayout({ ...portrait, imageWidth: 0, crop: DEFAULT_IMAGE_CROP }), null);
});

test('panImageCrop moves the image with the pointer', () => {
  // Dragging down by 60px reveals the top of the bottle: focus moves up.
  const moved = panImageCrop(DEFAULT_IMAGE_CROP, { dx: 0, dy: 60 }, portrait);
  assert.equal(moved.y, 0);
  assert.equal(moved.x, 50, 'no horizontal slack, x is unchanged');
  const layout = getCropLayout({ ...portrait, crop: moved });
  assert.equal(layout.top, 0);
});

test('panImageCrop keeps the focus point inside the image', () => {
  const far = panImageCrop(DEFAULT_IMAGE_CROP, { dx: -5000, dy: -5000 }, portrait);
  assert.equal(far.y, 100);
  assert.equal(far.x, 50);
  const zoomed = panImageCrop({ x: 50, y: 50, zoom: 2, fit: 'cover' }, { dx: 5000, dy: 0 }, portrait);
  assert.equal(zoomed.x, 0);
});

test('panImageCrop does nothing for whole-image crops', () => {
  const whole = { x: 50, y: 50, zoom: 1, fit: 'contain' };
  assert.deepEqual(panImageCrop(whole, { dx: 40, dy: 40 }, portrait), whole);
});

test('getImageCropStyle maps a crop to CSS for the img element', () => {
  assert.deepEqual(getImageCropStyle(null), {
    objectFit: 'cover',
    objectPosition: '50% 50%',
    transform: undefined,
    transformOrigin: '50% 50%',
  });
  assert.deepEqual(getImageCropStyle({ x: 40, y: 20, zoom: 1.5, fit: 'cover' }), {
    objectFit: 'cover',
    objectPosition: '40% 20%',
    transform: 'scale(1.5)',
    transformOrigin: '40% 20%',
  });
  assert.deepEqual(getImageCropStyle({ x: 40, y: 20, zoom: 1.5, fit: 'contain' }), {
    objectFit: 'contain',
    objectPosition: '50% 50%',
    transform: undefined,
    transformOrigin: '50% 50%',
  });
});
