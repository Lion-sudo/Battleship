import type { RoomView } from '../multiplayer/types';
import { Board } from './Board';
import { FleetList } from './FleetList';
import { ShotLog } from './ShotLog';
import { TurnTimer } from './TurnTimer';

/** Matches the server's disconnectGraceMs: how long a player has to reconnect. */
const RECONNECT_GRACE_MS = 30_000;

interface MultiplayerGameProps {
  view: RoomView;
  /** Deadline from the server's turn_timer event. */
  turnEndsAt: number | null;
  pending: boolean;
  onFire: (row: number, col: number) => void;
  onRematch: () => void;
  onLeave: () => void;
}

export function MultiplayerGame({ view, turnEndsAt, pending, onFire, onRematch, onLeave }: MultiplayerGameProps) {
  const yourTurn = view.state === 'PLAYING' && view.turn === view.you;
  const opponent = view.players[1 - view.you];
  const finished = view.state === 'FINISHED';

  let tone: 'player' | 'ai' | 'won' | 'lost' = 'player';
  let title = 'Your turn';
  let detail = 'Pick a cell in enemy waters to fire before the clock runs out.';

  if (finished) {
    tone = view.youWon ? 'won' : 'lost';
    title = view.youWon ? 'Victory' : 'Defeat';
    detail = view.youWon ? 'You sank the entire enemy fleet.' : 'Your fleet was sunk. Rematch to try again.';
  } else if (!opponent?.connected) {
    tone = 'ai';
    title = 'Opponent disconnected';
    detail = 'Waiting for them to reconnect — the room closes in 30 seconds if they do not.';
  } else if (!yourTurn) {
    tone = 'ai';
    title = 'Opponent’s turn';
    detail = 'Hold your fire — they are choosing a target.';
  }

  const opponentDisconnected = !finished && !opponent?.connected;
  const timerEndsAt = opponentDisconnected ? view.reconnectEndsAt : turnEndsAt ?? view.turnEndsAt;

  return (
    <>
      <section className={`status status--${tone}`} aria-live="polite">
        <span className="status__dot" aria-hidden="true" />
        <div>
          <p className="status__title">{title}</p>
          <p className="status__detail">{detail}</p>
        </div>
        {view.state === 'PLAYING' ? (
          <TurnTimer
            endsAt={timerEndsAt}
            totalMs={opponentDisconnected ? RECONNECT_GRACE_MS : 10_000}
            label={opponentDisconnected ? 'Reconnect timer' : 'Turn timer'}
          />
        ) : null}
      </section>

      {finished ? (
        <div className={`banner banner--${view.youWon ? 'win' : 'error'}`} role="status">
          <span>
            {view.youWon ? 'You win the battle.' : 'Your fleet went down.'}
          </span>
          <span className="banner__actions">
            <button type="button" className="btn btn--primary" onClick={onRematch} disabled={pending}>
              {pending ? 'Preparing…' : 'Play again'}
            </button>
            <button type="button" className="btn" onClick={onLeave}>
              Leave room
            </button>
          </span>
        </div>
      ) : null}

      <main className="boards">
        <section className="panel" aria-labelledby="mp-enemy-heading">
          <div className="panel__head">
            <h2 id="mp-enemy-heading" className="panel-title">
              Enemy waters
            </h2>
            <span className="panel-hint">
              {yourTurn ? 'Click a cell to fire' : finished ? 'Battle over' : 'Awaiting orders'}
            </span>
          </div>
          <Board
            cells={view.opponentBoard?.cells ?? emptyBoard('unknown')}
            variant="enemy"
            interactive={yourTurn && !pending}
            onFire={onFire}
          />
          <FleetList ships={view.opponentShips} />
        </section>

        <section className="panel" aria-labelledby="mp-fleet-heading">
          <div className="panel__head">
            <h2 id="mp-fleet-heading" className="panel-title">
              Your fleet
            </h2>
          </div>
          <Board cells={view.yourBoard?.cells ?? emptyBoard('empty')} variant="own" />
          <FleetList ships={view.yourShips} />
        </section>
      </main>

      <div className="meta">
        <ShotLog log={view.log} />
        <section className="legend">
          <h2 className="panel-title">Legend</h2>
          <ul className="legend__list">
            <li>
              <span className="legend__swatch legend__swatch--ship" /> Your ship
            </li>
            <li>
              <span className="legend__swatch legend__swatch--hit" /> Hit
            </li>
            <li>
              <span className="legend__swatch legend__swatch--miss" /> Miss
            </li>
            <li>
              <span className="legend__swatch legend__swatch--sunk" /> Sunk
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}

/** Placeholder grid used before the first board update arrives. */
function emptyBoard(value: string): string[][] {
  return Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => value));
}
