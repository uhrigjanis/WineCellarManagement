import { DEFAULT_SHELF, formatPosition, positionKey } from './winePositions.js';

const range = (count) => Array.from({ length: count }, (_, index) => index + 1);

const shortName = (name = '') => name.trim().slice(0, 3);

/**
 * Shelf grid with rows top to bottom and slots left to right.
 *
 * mode="edit": free slots can be selected (while `canAdd`), own slots released,
 *              slots of other wines are shown with their name and disabled.
 * mode="pick": only own slots are enabled; tapping one calls onSelect.
 * mode="view": a small, non-interactive map of the wine's slots.
 */
export function ShelfGrid({
  positions = [],
  occupied = new Map(),
  mode = 'edit',
  canAdd = true,
  onSelect,
  labels,
  shelf = DEFAULT_SHELF,
  describedBy,
}) {
  const own = new Set(positions.map(positionKey));
  const interactive = mode !== 'view';

  const renderCell = (row, slot) => {
    const position = { row, slot };
    const key = positionKey(position);
    const other = occupied.get(key);
    const state = own.has(key) ? 'own' : other ? 'other' : 'free';
    const className = `shelf-cell shelf-cell-${state}`;

    if (!interactive) {
      return <span key={key} className={className} />;
    }

    const disabled = mode === 'pick'
      ? state !== 'own'
      : state === 'other' || (state === 'free' && !canAdd);
    const stateLabel = state === 'own'
      ? (mode === 'pick' ? labels.slotTake : labels.slotOwn)
      : state === 'other' ? labels.slotOther(other.name) : labels.slotFree;

    return (
      <button
        key={key}
        type="button"
        className={className}
        disabled={disabled}
        aria-pressed={mode === 'edit' && state !== 'other' ? state === 'own' : undefined}
        aria-label={`${formatPosition(position)}, ${stateLabel}`}
        title={state === 'other' ? other.name : undefined}
        onClick={() => onSelect?.(position)}
      >
        {state === 'own' && <span aria-hidden="true">●</span>}
        {state === 'other' && <span aria-hidden="true">{shortName(other.name)}</span>}
      </button>
    );
  };

  return (
    <div
      className={`shelf-grid shelf-grid-${mode}`}
      style={{ '--shelf-slots': shelf.slots }}
      role={interactive ? 'group' : undefined}
      aria-label={interactive ? labels.shelf : undefined}
      aria-describedby={describedBy}
      aria-hidden={interactive ? undefined : 'true'}
    >
      <span className="shelf-corner" aria-hidden="true" />
      {range(shelf.slots).map((slot) => (
        <span key={`slot-${slot}`} className="shelf-axis" aria-hidden="true">P{slot}</span>
      ))}
      {range(shelf.rows).map((row) => [
        <span key={`row-${row}`} className="shelf-axis" aria-hidden="true">R{row}</span>,
        ...range(shelf.slots).map((slot) => renderCell(row, slot)),
      ])}
    </div>
  );
}

export function ShelfLegend({ labels, showOther = true }) {
  return (
    <ul className="shelf-legend">
      <li><span className="shelf-cell shelf-cell-own" aria-hidden="true">●</span>{labels.legendOwn}</li>
      {showOther && <li><span className="shelf-cell shelf-cell-other" aria-hidden="true" />{labels.legendOther}</li>}
      <li><span className="shelf-cell shelf-cell-free" aria-hidden="true" />{labels.legendFree}</li>
    </ul>
  );
}
