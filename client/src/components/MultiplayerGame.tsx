import type { RoomView } from '../multiplayer/types';
import { useCountdown } from '../useCountdown';
import { useSunkAnnouncements } from '../useSunkAnnouncements';
import { Board } from './Board';
import { FleetList } from './FleetList';
import { formatDuration } from './MultiplayerLobby';
import { ShotLog } from './ShotLog';
import { SunkBanner } from './SunkBanner';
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
}

export function MultiplayerGame({ view, turnEndsAt, pending, onFire, onRematch }: MultiplayerGameProps) {
  const yourTurn = view.state === 'PLAYING' && view.turn === view.you;
  const opponent = view.players[1 - view.you];
  const finished = view.state === 'FINISHED';
  const roomSeconds = useCountdown(view.finishedEndsAt);
  const sunk = useSunkAnnouncements(view.log, view.code);
  const opponentDisconnected = !opponent?.connected;
  const roomCloses =
    finished && roomSeconds !== null
      ? roomSeconds > 0
        ? `Room closes in ${formatDuration(roomSeconds)}.`
        : 'The room is closing…'
      : '';
  const withRoomCloses = (text: string) => (roomCloses ? `${text} ${roomCloses}` : text);

  let tone: 'player' | 'ai' | 'won' | 'lost' = 'player';
  let title = 'Your turn';
  let detail = 'Pick a cell in enemy waters to fire before the clock runs out.';

  if (finished) {
    if (opponentDisconnected) {
      tone = view.youWon ? 'won' : 'lost';
      title = view.youWon ? 'Victory' : 'Defeat';
      detail = withRoomCloses(
        'Your opponent disconnected. Waiting for them to reconnect.',
      );
    } else if (view.rematch.you) {
      tone = 'ai';
      title = 'Waiting for opponent';
      detail = withRoomCloses('Rematch requested. Waiting for your opponent to accept.');
    } else if (view.rematch.opponent) {
      tone = 'player';
      title = 'Rematch requested';
      detail = withRoomCloses('Your opponent wants to play again. Accept to start a new battle.');
    } else {
      tone = view.youWon ? 'won' : 'lost';
      title = view.youWon ? 'Victory' : 'Defeat';
      detail = withRoomCloses(
        view.youWon ? 'You sank the entire enemy fleet.' : 'Your fleet was sunk.',
      );
    }
  } else if (!opponent?.connected) {
    tone = 'ai';
    title = 'Opponent disconnected';
    detail = 'Waiting for them to reconnect — the room closes in 30 seconds if they do not.';
  } else if (!yourTurn) {
    tone = 'ai';
    title = 'Opponent’s turn';
    detail = 'Hold your fire — they are choosing a target.';
  }

  const timerEndsAt = opponentDisconnected ? view.reconnectEndsAt : turnEndsAt ?? view.turnEndsAt;
  const rematchLabel = pending
    ? 'Sending…'
    : view.rematch.you
      ? 'Waiting for opponent…'
      : view.rematch.opponent
        ? 'Accept rematch'
        : 'Play again';

  return (
    <>
      {sunk ? <SunkBanner key={sunk.id} ship={sunk.ship} sunkBy={sunk.sunkBy} /> : null}

      <section className={`status status--${tone}`} aria-live="polite">
        <span className="status__dot" aria-hidden="true" />
        <div>
          <p className="status__title">{title}</p>
          <p className="status__detail">{detail}</p>
        </div>
        {finished ? (
          opponentDisconnected ? null : (
            <button
              type="button"
              className="btn btn--primary status__action"
              onClick={onRematch}
              disabled={pending || view.rematch.you}
            >
              {rematchLabel}
            </button>
          )
        ) : view.state === 'PLAYING' ? (
          <TurnTimer
            endsAt={timerEndsAt}
            totalMs={opponentDisconnected ? RECONNECT_GRACE_MS : 10_000}
            label={opponentDisconnected ? 'Reconnect timer' : 'Turn timer'}
          />
        ) : null}
      </section>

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
            ships={view.opponentShips}
            freshSunkShip={sunk?.sunkBy === 'you' ? sunk.ship : null}
          />
          <FleetList ships={view.opponentShips} />
        </section>

        <section className="panel" aria-labelledby="mp-fleet-heading">
          <div className="panel__head">
            <h2 id="mp-fleet-heading" className="panel-title">
              Your fleet
            </h2>
          </div>
          <Board
            cells={view.yourBoard?.cells ?? emptyBoard('empty')}
            variant="own"
            ships={view.yourShips}
            freshSunkShip={sunk && sunk.sunkBy !== 'you' ? sunk.ship : null}
          />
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
