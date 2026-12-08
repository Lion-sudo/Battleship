import { useEffect, useState } from 'react';
import type { GameState } from '../types';

interface StatusBarProps {
  state: GameState;
  pending: boolean;
}

export function StatusBar({ state, pending }: StatusBarProps) {
  const onTheClock = state.status === 'playing' && state.turn === 'player' && state.turnEndsAt !== null;

  // Remaining time has to tick on the client; the deadline itself comes from the server.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!onTheClock) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [onTheClock, state.turnEndsAt]);

  const secondsLeft = onTheClock ? Math.max(0, Math.ceil(((state.turnEndsAt as number) - now) / 1000)) : null;

  let tone: 'player' | 'ai' | 'won' | 'lost' = 'player';
  let title = 'Your turn';
  let detail = 'Pick a cell in enemy waters to fire — a random shot fires when the clock runs out.';

  if (state.status === 'won') {
    tone = 'won';
    title = 'Victory';
    detail = 'You sank the entire enemy fleet.';
  } else if (state.status === 'lost') {
    tone = 'lost';
    title = 'Defeat';
    detail = 'The AI sank your fleet. Start a new game to try again.';
  } else if (state.turn === 'ai') {
    tone = 'ai';
    title = 'Enemy turn';
    detail =
      state.aiKind === 'smart' ? 'The smart AI is hunting your fleet…' : 'The AI is choosing a target…';
  }

  return (
    <section className={`status status--${tone}`} aria-live="polite">
      <span className="status__dot" aria-hidden="true" />
      <div>
        <p className="status__title">
          {title}
          {pending && state.turn === 'player' ? <span className="status__spinner" aria-hidden="true" /> : null}
        </p>
        <p className="status__detail">{detail}</p>
      </div>
      {secondsLeft !== null ? (
        <span className={`status__timer${secondsLeft <= 3 ? ' status__timer--urgent' : ''}`} aria-hidden="true">
          {secondsLeft}s
        </span>
      ) : null}
    </section>
  );
}
