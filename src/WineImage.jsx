import { getImageCropStyle, resolveImageCrop } from './imageCrop.js';

// A wine picture in a fixed portrait frame, showing the stored crop.
export function WineImage({ src, crop, alt, className = '' }) {
  const whole = resolveImageCrop(crop).fit === 'contain';
  return (
    <span className={`wine-photo ${whole ? 'wine-photo-whole' : ''} ${className}`.trim()}>
      <img src={src} alt={alt} style={getImageCropStyle(crop)} draggable={false} />
    </span>
  );
}
