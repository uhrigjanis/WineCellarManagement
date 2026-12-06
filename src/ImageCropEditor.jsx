import { useEffect, useId, useRef, useState } from 'react';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  getCropLayout,
  getImageCropStyle,
  panImageCrop,
  resolveImageCrop,
  setImageCropFit,
  toStoredImageCrop,
  zoomImageCrop,
} from './imageCrop.js';

// Same 3:4 portrait ratio as the card and detail pictures, so the frame shows exactly what they show.
const FRAME_WIDTH = 168;
const FRAME_HEIGHT = 224;
const KEY_STEP = 8;
const WHEEL_SPEED = 0.0015;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Lets the user drag and zoom a picture inside a frame. The image itself is never changed.
export function ImageCropEditor({ src, crop, alt, labels, onChange }) {
  const helpId = useId();
  const zoomId = useId();
  const stageRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);
  const [natural, setNatural] = useState(null);
  const current = resolveImageCrop(crop);
  const currentRef = useRef(current);
  currentRef.current = current;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const dimensions = {
    imageWidth: natural?.width,
    imageHeight: natural?.height,
    frameWidth: FRAME_WIDTH,
    frameHeight: FRAME_HEIGHT,
  };
  const layout = getCropLayout({ ...dimensions, crop: current });
  const whole = current.fit === 'contain';
  const isDefault = toStoredImageCrop(current) === null;

  const update = (next) => {
    // Several pointer events can arrive before the next render; build on the newest crop.
    currentRef.current = resolveImageCrop(next);
    onChangeRef.current(toStoredImageCrop(next));
  };
  const pan = (dx, dy) => update(panImageCrop(currentRef.current, { dx, dy }, dimensions));
  const zoomTo = (zoom) => update(zoomImageCrop(currentRef.current, zoom));

  useEffect(() => setNatural(null), [src]);

  // React registers wheel listeners as passive, so preventDefault needs a native one.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const handleWheel = (event) => {
      event.preventDefault();
      zoomTo(currentRef.current.zoom * Math.exp(-event.deltaY * WHEEL_SPEED));
    };
    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  });

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = { distance: distance(a, b), zoom: currentRef.current.zoom };
    }
  };

  const handlePointerMove = (event) => {
    const previous = pointersRef.current.get(event.pointerId);
    if (!previous) return;
    const point = { x: event.clientX, y: event.clientY };
    pointersRef.current.set(event.pointerId, point);

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const [a, b] = [...pointersRef.current.values()];
      if (pinchRef.current.distance > 0) {
        zoomTo(pinchRef.current.zoom * (distance(a, b) / pinchRef.current.distance));
      }
    } else if (pointersRef.current.size === 1) {
      pan(point.x - previous.x, point.y - previous.y);
    }
  };

  const handlePointerEnd = (event) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
  };

  const handleKeyDown = (event) => {
    const step = event.shiftKey ? KEY_STEP * 4 : KEY_STEP;
    const moves = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[event.key]) {
      event.preventDefault();
      pan(...moves[event.key]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomTo(currentRef.current.zoom + 0.1);
    } else if (event.key === '-') {
      event.preventDefault();
      zoomTo(currentRef.current.zoom - 0.1);
    }
  };

  const imageStyle = layout
    ? { width: layout.width, height: layout.height, left: layout.left, top: layout.top }
    : { width: '100%', height: '100%', ...getImageCropStyle(current) };

  return (
    <div className="crop-editor">
      <div
        ref={stageRef}
        className={`crop-stage ${whole ? 'crop-stage-whole' : ''}`}
        tabIndex={0}
        role="group"
        aria-label={labels.cropArea}
        aria-describedby={helpId}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        <div className="crop-frame" style={{ width: FRAME_WIDTH, height: FRAME_HEIGHT }}>
          {!whole && layout && <img className="crop-ghost" src={src} alt="" style={imageStyle} draggable={false} aria-hidden="true" />}
          <div className="crop-window">
            <img
              src={src}
              alt={alt}
              style={imageStyle}
              draggable={false}
              onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            />
          </div>
        </div>
      </div>

      <p id={helpId} className="crop-help">{whole ? labels.cropHelpWhole : labels.cropHelp}</p>

      <div className="crop-controls">
        <label className="crop-zoom" htmlFor={zoomId}>
          <span>{labels.cropZoom}</span>
          <input
            id={zoomId}
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step="0.01"
            value={current.zoom}
            aria-valuetext={`${Math.round(current.zoom * 100)} %`}
            onChange={(event) => zoomTo(Number(event.target.value))}
          />
        </label>
        <div className="crop-buttons">
          <button
            className="ghost-button small"
            type="button"
            aria-pressed={whole}
            onClick={() => update(setImageCropFit(current, whole ? 'cover' : 'contain'))}
          >
            {labels.cropShowWhole}
          </button>
          <button className="ghost-button small" type="button" disabled={isDefault} onClick={() => update(null)}>
            {labels.cropReset}
          </button>
        </div>
      </div>
    </div>
  );
}
