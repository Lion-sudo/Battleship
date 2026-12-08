import { useCountdown } from '../useCountdown';

interface TurnTimerProps {
  /** Server epoch ms when the current turn ends; null hides the timer. */
  endsAt: number | null;
  /** Full length of a turn, used to draw the ring. */
  totalMs?: number;
  label?: string;
}

const RADIUS = 16;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Circular countdown driven by the server's turn deadline. */
export function TurnTimer({ endsAt, totalMs = 10_000, label = 'Turn timer' }: TurnTimerProps) {
  const secondsLeft = useCountdown(endsAt);
  if (endsAt === null || secondsLeft === null) return null;

  const remainingMs = Math.max(0, Math.min(totalMs, endsAt - Date.now()));
  const fraction = remainingMs / totalMs;
  const urgent = secondsLeft <= 3;

  return (
    <div
      className={`turn-timer${urgent ? ' turn-timer--urgent' : ''}`}
      role="timer"
      aria-label={`${label}: ${secondsLeft} seconds left`}
    >
      <svg className="turn-timer__ring" viewBox="0 0 40 40" aria-hidden="true">
        <circle className="turn-timer__track" cx="20" cy="20" r={RADIUS} />
        <circle
          className="turn-timer__value-ring"
          cx="20"
          cy="20"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
        />
      </svg>
      <span className="turn-timer__seconds" aria-hidden="true">
        {secondsLeft}s
      </span>
    </div>
  );
}
