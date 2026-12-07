import type { LogEntry } from '../types';

interface ShotLogProps {
  log: LogEntry[];
}

function coordinate(row: number, col: number): string {
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

function describe(entry: LogEntry): string {
  if (entry.result === 'sunk') return `sank the ${entry.ship ?? 'ship'}`;
  return entry.result;
}

export function ShotLog({ log }: ShotLogProps) {
  const recent = log.slice(-8).reverse();

  return (
    <section className="log">
      <h2 className="panel-title">Battle log</h2>
      {recent.length === 0 ? (
        <p className="log__empty">No shots fired yet.</p>
      ) : (
        <ul className="log__list">
          {recent.map((entry, index) => (
            <li key={`${entry.by}-${entry.row}-${entry.col}-${index}`} className="log__item">
              <span className={`log__who log__who--${entry.by}`}>{entry.by === 'player' ? 'You' : 'AI'}</span>
              <span className="log__coord">{coordinate(entry.row, entry.col)}</span>
              <span className={`log__result log__result--${entry.result}`}>{describe(entry)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
