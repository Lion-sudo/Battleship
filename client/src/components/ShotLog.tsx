interface LogRow {
  by: string;
  row: number;
  col: number;
  result: string;
  ship?: string;
}

interface ShotLogProps {
  log: LogRow[];
}

function coordinate(row: number, col: number): string {
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

function describe(entry: LogRow): string {
  if (entry.result === 'sunk') return `sank the ${entry.ship ?? 'ship'}`;
  return entry.result;
}

/** Who the row belongs to, in shot-log terms. */
function who(by: string): { key: 'player' | 'ai' | 'opponent'; label: string } {
  if (by === 'ai') return { key: 'ai', label: 'AI' };
  if (by === 'opponent') return { key: 'opponent', label: 'Opponent' };
  return { key: 'player', label: 'You' };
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
          {recent.map((entry, index) => {
            const attacker = who(entry.by);
            return (
              <li key={`${entry.by}-${entry.row}-${entry.col}-${index}`} className="log__item">
                <span className={`log__who log__who--${attacker.key}`}>{attacker.label}</span>
                <span className="log__coord">{coordinate(entry.row, entry.col)}</span>
                <span className={`log__result log__result--${entry.result}`}>{describe(entry)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
