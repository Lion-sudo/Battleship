import { useState, type FormEvent } from 'react';
import { normalizeRoomCode, ROOM_CODE_LENGTH } from '../multiplayer/codes';
import type { RoomView } from '../multiplayer/types';
import { useCountdown } from '../useCountdown';

interface MultiplayerLobbyProps {
  activeRooms: number;
  pending: boolean;
  error: string | null;
  view: RoomView | null;
  onCreate: () => void;
  onJoin: (code: string) => boolean;
  onLeave: () => void;
  onBack: () => void;
}

/** mm:ss for a countdown. */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

function WaitingCountdown({ endsAt }: { endsAt: number | null }) {
  const seconds = useCountdown(endsAt);
  if (seconds === null) return null;
  return <span className="room-countdown">{formatDuration(seconds)}</span>;
}

function RoomCodePanel({ view, pending, onLeave }: { view: RoomView; pending: boolean; onLeave: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    const write = navigator.clipboard?.writeText(view.code);
    if (!write) return;
    void write.then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2_000);
      },
      () => setCopied(false),
    );
  };

  return (
    <div className="room-card">
      <p className="menu__eyebrow">Room created</p>
      <p className="room-card__lead">Share this code with your opponent.</p>

      <div className="room-code" aria-label={`Room code ${view.code}`}>
        {view.code.split('').map((char, index) => (
          <span key={`${char}-${index}`} className="room-code__char">
            {char}
          </span>
        ))}
      </div>

      <div className="room-card__actions">
        <button type="button" className="btn" onClick={copy}>
          {copied ? 'Copied!' : 'Copy to clipboard'}
        </button>
        <button type="button" className="btn" onClick={onLeave} disabled={pending}>
          Leave room
        </button>
      </div>

      <p className="room-card__waiting">
        <span className="loading__pulse loading__pulse--ready" aria-hidden="true" />
        Waiting for opponent to join…
        <WaitingCountdown endsAt={view.waitingEndsAt} />
      </p>
      <p className="room-card__hint">This room is released after two minutes without an opponent.</p>
    </div>
  );
}

export function MultiplayerLobby({
  activeRooms,
  pending,
  error,
  view,
  onCreate,
  onJoin,
  onLeave,
  onBack,
}: MultiplayerLobbyProps) {
  const [code, setCode] = useState('');
  const normalized = normalizeRoomCode(code);
  const invalid = code.trim().length > 0 && normalized === null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!normalized) return;
    onJoin(normalized);
  };

  return (
    <main className="menu">
      <div className="menu__panel menu__panel--wide">
        {view ? (
          <RoomCodePanel view={view} pending={pending} onLeave={onLeave} />
        ) : (
          <>
            <p className="menu__eyebrow">Multiplayer</p>
            <h2 className="lobby__title">Private rooms</h2>
            <p className="lobby__blurb">
              Create a room and share its code, or enter a code a friend sent you. Two players, one
              board each, ten seconds per turn.
            </p>

            <div className="lobby">
              <section className="lobby__card" aria-labelledby="lobby-create">
                <h3 id="lobby-create" className="lobby__card-title">
                  Create a room
                </h3>
                <p className="lobby__card-text">Get a code to share with your opponent.</p>
                <button type="button" className="btn btn--primary" onClick={onCreate} disabled={pending}>
                  {pending ? 'Creating…' : 'Create room'}
                </button>
              </section>

              <section className="lobby__card" aria-labelledby="lobby-join">
                <h3 id="lobby-join" className="lobby__card-title">
                  Join a room
                </h3>
                <form className="join-form" onSubmit={submit}>
                  <label className="join-form__label" htmlFor="room-code-input">
                    Room code
                  </label>
                  <input
                    id="room-code-input"
                    className={`join-form__input${invalid ? ' join-form__input--invalid' : ''}`}
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder={'ABCDE'.slice(0, ROOM_CODE_LENGTH)}
                    maxLength={ROOM_CODE_LENGTH}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? 'room-code-error' : undefined}
                  />
                  {invalid ? (
                    <p id="room-code-error" className="join-form__error" role="alert">
                      Codes are five characters, without 0, O, 1, I or L.
                    </p>
                  ) : (
                    <p className="join-form__hint">Five characters, e.g. K7M2Q.</p>
                  )}
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={!normalized || pending}
                  >
                    {pending ? 'Joining…' : 'Join room'}
                  </button>
                </form>
              </section>
            </div>

            {error ? (
              <p className="lobby__error" role="alert">
                {error}
              </p>
            ) : null}

            <p className="lobby__stats">
              Active rooms: <strong>{activeRooms}</strong>
            </p>
            <button type="button" className="btn" onClick={onBack}>
              Back
            </button>
          </>
        )}
      </div>
    </main>
  );
}
