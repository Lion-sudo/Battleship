import { Fragment } from 'react';
import type { Coord, EnemyShipView } from '../types';

interface BoardProps {
  cells: string[][];
  variant: 'own' | 'enemy';
  interactive?: boolean;
  onFire?: (row: number, col: number) => void;
  /** Ships on this board. Sunk ships carry their cells and can be animated. */
  ships?: EnemyShipView[];
  /** Name of a ship that just went down; its hull sinks once. */
  freshSunkShip?: string | null;
}

export function Board({
  cells,
  variant,
  interactive = false,
  onFire,
  ships,
  freshSunkShip,
}: BoardProps) {
  const columns = cells[0]?.map((_, col) => String.fromCharCode(65 + col)) ?? [];
  const freshShip =
    freshSunkShip && ships
      ? ships.find((ship) => ship.name === freshSunkShip && ship.sunk && Boolean(ship.cells?.length))
      : undefined;
  const freshCells = new Set((freshShip?.cells ?? []).map((cell) => `${cell.row}:${cell.col}`));

  return (
    <div className={`board board--${variant}`} role="grid" aria-label={variant === 'own' ? 'Your fleet board' : 'Enemy waters board'}>
      <div className="board__corner" />
      {columns.map((column) => (
        <div key={column} className="board__label">
          {column}
        </div>
      ))}

      {cells.map((rowCells, row) => (
        <Fragment key={row}>
          <div className="board__label board__label--row">{row + 1}</div>
          {rowCells.map((value, col) => {
            const canFire = interactive && variant === 'enemy' && value === 'unknown';
            const freshlySunk = freshCells.has(`${row}:${col}`);
            const className = `cell cell--${value}${canFire ? ' cell--clickable' : ''}${
              freshlySunk ? ' cell--sunk-fresh' : ''
            }`;

            if (canFire) {
              return (
                <button
                  key={col}
                  type="button"
                  className={className}
                  onClick={() => onFire?.(row, col)}
                  aria-label={`Fire at ${columns[col]}${row + 1}`}
                />
              );
            }

            return <div key={col} className={className} aria-hidden="true" />;
          })}
        </Fragment>
      ))}

      {freshShip?.cells?.length ? <SunkHull key={freshShip.name} cells={freshShip.cells} /> : null}
    </div>
  );
}

/** Grid-placed wreck covering a just-sunk ship; it fades away on its own. */
function SunkHull({ cells }: { cells: Coord[] }) {
  const rows = cells.map((cell) => cell.row);
  const cols = cells.map((cell) => cell.col);
  const minRow = Math.min(...rows);
  const maxRow = Math.max(...rows);
  const minCol = Math.min(...cols);
  const maxCol = Math.max(...cols);
  const horizontal = maxCol - minCol >= maxRow - minRow;

  return (
    <div
      className={`board__hull board__hull--${horizontal ? 'horizontal' : 'vertical'}`}
      style={{
        // The first grid row and column hold the labels, so cells start at line 2.
        gridRow: `${minRow + 2} / span ${maxRow - minRow + 1}`,
        gridColumn: `${minCol + 2} / span ${maxCol - minCol + 1}`,
      }}
      aria-hidden="true"
    />
  );
}
