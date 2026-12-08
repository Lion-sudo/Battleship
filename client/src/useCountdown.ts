import { useEffect, useState } from 'react';

/**
 * Seconds remaining until `endsAt` (server epoch ms), or null when there is no
 * deadline. Ticks a few times a second so a countdown ring stays smooth.
 */
export function useCountdown(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (endsAt === null) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
