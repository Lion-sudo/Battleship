import { Fragment } from 'react';

interface BoardProps {
  cells: string[][];
  variant: 'own' | 'enemy';
  interactive?: boolean;
  onFire?: (row: number, col: number) => void;
}

export function Board({ cells, variant, interactive = false, onFire }: BoardProps) {
  const columns = cells[0]?.map((_, col) => String.fromCharCode(65 + col)) ?? [];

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
            const className = `cell cell--${value}${canFire ? ' cell--clickable' : ''}`;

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
    </div>
  );
}
