// Moves wine pictures between the wine records and the image store.
// Wines keep a reference (`imageId`); older data and JSON exports carry the picture
// inline as a data URL in `image`.
import { isQuotaError } from './wineStorage.js';

const IMAGE_DATA_URL = /^data:(image\/[\w.+-]+)(;[^,]*)?,/i;

export const isImageDataUrl = (value) => typeof value === 'string' && IMAGE_DATA_URL.test(value);

// Pictures linked from the web (e.g. from an older import) stay inline: there is nothing to store.
export const isRemoteImageUrl = (value) => typeof value === 'string' && /^https?:\/\/\S+$/i.test(value.trim());

// True when `moveInlineImages` would change the wine.
export const needsImageMove = (wine) => 'image' in wine && !isRemoteImageUrl(wine.image);

// Orphans younger than this may belong to a save or import still running in another tab.
export const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000;

export function dataUrlToBlob(dataUrl) {
  const match = typeof dataUrl === 'string' ? dataUrl.match(IMAGE_DATA_URL) : null;
  if (!match) throw new TypeError('Expected an image data URL.');
  const payload = dataUrl.slice(match[0].length);
  const base64 = /;base64$/i.test(match[2] ?? '');
  const binary = base64 ? atob(payload) : decodeURIComponent(payload);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: match[1].toLowerCase() });
}

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const CHUNK = 0x8000; // String.fromCharCode has an argument limit
  let binary = '';
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export const getImageIds = (wines) => [...new Set(wines.map((wine) => wine.imageId).filter(Boolean))];

const withoutInlineImage = ({ image, ...wine }) => wine;

// Stores inline pictures in the image store and replaces them by an `imageId`.
// Used for the one-time migration of old data and for the JSON import.
// A wine is only changed after its picture was written successfully. Pictures that
// could not be stored stay inline, or are removed with `dropFailed` (import).
export async function moveInlineImages(wines, store, createId, { dropFailed = false } = {}) {
  const failed = [];
  let moved = 0;
  const result = [];

  // One after another: keeps memory low and stops hammering a full store.
  for (const wine of wines) {
    if (!needsImageMove(wine)) {
      result.push(wine);
    } else if (!isImageDataUrl(wine.image)) {
      // Empty or unusable values (e.g. `javascript:`). A crop without a picture is pointless.
      const cleaned = withoutInlineImage(wine);
      result.push(cleaned.imageId ? cleaned : { ...cleaned, imageCrop: null });
    } else {
      const imageId = createId();
      try {
        await store.saveImage(imageId, dataUrlToBlob(wine.image));
        result.push({ ...withoutInlineImage(wine), imageId });
        moved += 1;
      } catch (error) {
        failed.push({ id: wine.id, name: wine.name, quota: isQuotaError(error) });
        result.push(dropFailed ? { ...withoutInlineImage(wine), imageCrop: null } : wine);
      }
    }
  }

  return { wines: result, moved, failed };
}

// For the JSON export: the pictures go back inline, so the file format stays the same.
export async function embedImages(wines, store) {
  const result = [];
  for (const { imageId, ...wine } of wines) {
    let image = isImageDataUrl(wine.image) || isRemoteImageUrl(wine.image) ? wine.image.trim() : '';
    if (imageId) {
      const blob = await store.loadImage(imageId).catch(() => null);
      if (blob) image = await blobToDataUrl(blob);
    }
    result.push({ ...wine, image });
  }
  return result;
}

// Deletes pictures no wine refers to any more (e.g. after a crash between two writes).
// Only pictures older than `minAgeMs` are removed: a younger one may have just been
// stored by another tab that has not saved its wines yet.
export async function removeOrphanImages(wines, store, { minAgeMs = ORPHAN_MIN_AGE_MS, now = Date.now } = {}) {
  const used = new Set(getImageIds(wines));
  const cutoff = now() - minAgeMs;
  const orphans = (await store.listImages())
    .filter(({ id, savedAt }) => !used.has(id) && savedAt <= cutoff)
    .map(({ id }) => id);
  await Promise.all(orphans.map((id) => store.deleteImage(id)));
  return orphans.length;
}
