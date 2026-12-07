import type { GameState } from '../types';

interface StatusBarProps {
  state: GameState;
  pending: boolean;
}

export function StatusBar({ state, pending }: StatusBarProps) {
  let tone: 'player' | 'ai' | 'won' | 'lost' = 'player';
  let title = 'Your turn';
  let detail = 'Pick a cell in enemy waters to fire.';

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
    detail = 'The AI is choosing a target…';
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
    </section>
  );
}
