import { Fragment } from 'react';
import { cellKey, placementCells } from '../placement';
import { BOARD_SIZE, type Coord, type ShipPlacement } from '../types';

interface PlacementBoardProps {
  ships: (ShipPlacement | null)[];
  preview: { cells: Coord[]; collisions: Coord[]; anchor: Coord; valid: boolean } | null;
  /** Cells of a placed ship the pointer is over, so the whole hull can light up. */
  hoveredShipCells: Coord[];
  onHover: (cell: Coord | null) => void;
  onPick: (row: number, col: number) => void;
  /** Begin watching for a press-and-hold on touch devices (rotates the ship). */
  onHoldStart: () => void;
  onHoldEnd: () => void;
}

const COLUMNS = Array.from({ length: BOARD_SIZE }, (_, col) => String.fromCharCode(65 + col));
const ROWS = Array.from({ length: BOARD_SIZE }, (_, row) => row);

export function PlacementBoard({
  ships,
  preview,
  hoveredShipCells,
  onHover,
  onPick,
  onHoldStart,
  onHoldEnd,
}: PlacementBoardProps) {
  const shipAt = new Map<string, string>();
  for (const placement of ships) {
    if (!placement) continue;
    for (const cell of placementCells(placement)) shipAt.set(cellKey(cell.row, cell.col), placement.name);
  }

  const previewKeys = new Set(preview?.cells.map((cell) => cellKey(cell.row, cell.col)) ?? []);
  const collisionKeys = new Set(preview?.collisions.map((cell) => cellKey(cell.row, cell.col)) ?? []);
  const hoveredShipKeys = new Set(hoveredShipCells.map((cell) => cellKey(cell.row, cell.col)));

  return (
    <div
      className="board board--place"
      role="grid"
      aria-label="Place your fleet"
      onMouseLeave={() => onHover(null)}
      onPointerDown={(event) => {
        // Long-press rotation is a touch-only gesture; mouse users have R and the button.
        if (event.pointerType === 'touch') onHoldStart();
      }}
      onPointerUp={onHoldEnd}
      onPointerCancel={onHoldEnd}
      onPointerLeave={onHoldEnd}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="board__corner" />
      {COLUMNS.map((column) => (
        <div key={column} className="board__label">
          {column}
        </div>
      ))}

      {ROWS.map((row) => (
        <Fragment key={row}>
          <div className="board__label board__label--row">{row + 1}</div>
          {COLUMNS.map((column, col) => {
            const key = cellKey(row, col);
            const ship = shipAt.get(key);
            const inPreview = previewKeys.has(key);
            const classes = ['cell', 'cell--clickable'];

            if (ship) classes.push('cell--ship');
            if (hoveredShipKeys.has(key)) classes.push('cell--ship-hover');
            if (inPreview) classes.push(preview?.valid ? 'cell--preview' : 'cell--preview--invalid');
            if (collisionKeys.has(key)) classes.push('cell--preview--collision');
            if (preview && preview.anchor.row === row && preview.anchor.col === col) {
              classes.push('cell--preview-anchor');
            }

            return (
              <button
                key={col}
                type="button"
                className={classes.join(' ')}
                onMouseEnter={() => onHover({ row, col })}
                onTouchStart={() => onHover({ row, col })}
                onFocus={() => onHover({ row, col })}
                onClick={() => onPick(row, col)}
                aria-label={`${column}${row + 1}${ship ? ` — ${ship}` : ''}`}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
