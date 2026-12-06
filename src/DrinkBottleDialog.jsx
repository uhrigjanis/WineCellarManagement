import { useEffect, useRef } from 'react';
import { ShelfGrid } from './ShelfGrid.jsx';
import { sortPositions } from './winePositions.js';

// Asks which bottle (which shelf slot) was taken out, so that slot can be freed.
export function DrinkBottleDialog({ wine, labels, shelf, onDrink, onCancel }) {
  const dialogRef = useRef(null);
  const positions = sortPositions(wine.positions || []);
  const hasUnplacedBottle = Number(wine.qty || 0) > positions.length;

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.querySelector('.shelf-cell-own')?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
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

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <section
        ref={dialogRef}
        className="modal-card drink-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drink-dialog-title"
        aria-describedby="drink-dialog-help"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="drink-dialog-title">{labels.drinkTitle}</h3>
            <small>{wine.name}</small>
          </div>
          <button className="ghost-button small" type="button" onClick={onCancel} aria-label={labels.close}>×</button>
        </div>

        <p id="drink-dialog-help" className="field-hint">{labels.drinkHelp}</p>
        <ShelfGrid positions={positions} mode="pick" labels={labels} shelf={shelf} onSelect={onDrink} />

        <div className="modal-actions">
          <button className="ghost-button" type="button" onClick={onCancel}>{labels.cancel}</button>
          {hasUnplacedBottle && (
            <button className="ghost-button" type="button" onClick={() => onDrink(null)}>{labels.drinkUnplaced}</button>
          )}
        </div>
      </section>
    </div>
  );
}
