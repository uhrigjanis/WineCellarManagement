import { useEffect, useId, useRef, useState } from 'react';
import { ShelfGrid } from './ShelfGrid.jsx';
import {
  DEFAULT_SHELF_SETTINGS,
  SHELF_LIMITS,
  findPositionsOutsideShelf,
  getShelfSettingsError,
  shelfFromSettings,
} from './shelfSettings.js';
import { formatPosition } from './winePositions.js';

const toInt = (value) => (value === '' ? '' : Number(value));

/**
 * Asks whether there is a wine rack and how big it is.
 * firstRun: shown on the first start – a choice is required, there is no cancel.
 */
export function ShelfSetupDialog({ settings, firstRun, wines, labels, onSave, onCancel }) {
  const id = useId();
  const dialogRef = useRef(null);
  const start = settings?.enabled === false ? { ...DEFAULT_SHELF_SETTINGS, enabled: false } : (settings || DEFAULT_SHELF_SETTINGS);
  const [enabled, setEnabled] = useState(start.enabled);
  const [rows, setRows] = useState(String(start.rows));
  const [slots, setSlots] = useState(String(start.slots));

  const draft = enabled ? { enabled, rows: toInt(rows), slots: toInt(slots) } : { enabled: false };
  const error = getShelfSettingsError(draft);
  const shelf = error ? null : shelfFromSettings(draft);
  const conflicts = error ? [] : findPositionsOutsideShelf(wines, shelf);
  const assigned = wines.filter((wine) => Number(wine.qty || 0) > 0).flatMap((wine) => wine.positions || []);
  const canSave = !error && !conflicts.length;

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.querySelector('input[type="radio"]:checked')?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !firstRun) {
        event.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      previousFocus?.focus?.();
    };
  }, []);

  const save = (event) => {
    event.preventDefault();
    if (canSave) onSave(draft);
  };

  const rangeError = (field) => {
    const { min, max } = SHELF_LIMITS[field];
    return labels.shelfRangeError(field === 'rows' ? labels.shelfRows : labels.shelfSlots, min, max);
  };

  return (
    <div className="modal-backdrop" onClick={firstRun ? undefined : onCancel}>
      <form
        ref={dialogRef}
        className="modal-card shelf-setup"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-intro`}
        onClick={(event) => event.stopPropagation()}
        onSubmit={save}
      >
        <div className="modal-header">
          <h3 id={`${id}-title`}>{firstRun ? labels.shelfSetupTitle : labels.shelfSettings}</h3>
          {!firstRun && (
            <button className="ghost-button small" type="button" onClick={onCancel} aria-label={labels.close}>×</button>
          )}
        </div>

        <p id={`${id}-intro`} className="field-hint">{labels.shelfSetupIntro}</p>

        <fieldset className="shelf-choice">
          <legend className="visually-hidden">{labels.shelfQuestion}</legend>
          <label className={enabled ? 'shelf-option selected' : 'shelf-option'}>
            <input type="radio" name={`${id}-enabled`} checked={enabled} onChange={() => setEnabled(true)} />
            {labels.shelfYes}
          </label>
          <label className={!enabled ? 'shelf-option selected' : 'shelf-option'}>
            <input type="radio" name={`${id}-enabled`} checked={!enabled} onChange={() => setEnabled(false)} />
            {labels.shelfNo}
          </label>
        </fieldset>

        {enabled && (
          <div className="shelf-size">
            <div className="two-column">
              {[['rows', rows, setRows, labels.shelfRows], ['slots', slots, setSlots, labels.shelfSlots]].map(([field, value, setValue, label]) => (
                <label key={field}>
                  <span>{label}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={SHELF_LIMITS[field].min}
                    max={SHELF_LIMITS[field].max}
                    value={value}
                    aria-invalid={error === field || undefined}
                    aria-describedby={error === field ? `${id}-error` : `${id}-summary`}
                    onChange={(event) => setValue(event.target.value)}
                  />
                </label>
              ))}
            </div>
            {error ? (
              <p id={`${id}-error`} className="field-error" role="alert">{rangeError(error)}</p>
            ) : (
              <>
                <p id={`${id}-summary`} className="field-hint">{labels.shelfSizeSummary(draft.rows, draft.slots)}</p>
                <ShelfGrid positions={assigned.filter((position) => !conflicts.some((c) => c.position === position))} mode="view" labels={labels} shelf={shelf} />
              </>
            )}
          </div>
        )}

        {conflicts.length > 0 && (
          <div className="csv-import-errors" role="alert">
            <strong>{enabled ? labels.shelfConflicts : labels.shelfNoneConflicts}</strong>
            <ul>
              {conflicts.map(({ wineId, name, position }) => (
                <li key={`${wineId}-${formatPosition(position)}`}>{name}: {formatPosition(position)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="modal-actions">
          {firstRun ? (
            <small className="field-hint shelf-later">{labels.shelfLaterHint}</small>
          ) : (
            <button className="ghost-button" type="button" onClick={onCancel}>{labels.cancel}</button>
          )}
          <button className="primary-button" type="submit" disabled={!canSave}>
            {firstRun ? labels.shelfStart : labels.shelfSave}
          </button>
        </div>
      </form>
    </div>
  );
}
