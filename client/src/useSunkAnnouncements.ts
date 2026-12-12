import { useEffect, useRef, useState } from 'react';

export type SunkBy = 'you' | 'ai' | 'opponent';

export interface SunkAnnouncement {
  /** Changes for every new event so the banner can re-run its entrance. */
  id: number;
  ship: string;
  sunkBy: SunkBy;
}

interface SunkLogEntry {
  by: string;
  result: string;
  ship?: string;
}

function attacker(by: string): SunkBy {
  if (by === 'player' || by === 'you') return 'you';
  if (by === 'ai') return 'ai';
  return 'opponent';
}

/**
 * Watches a game log and surfaces the most recently sunk ship. The first log
 * seen becomes the baseline, so reconnecting or refreshing never announces
 * history. The announcement clears itself after the animation window.
 */
export function useSunkAnnouncements(
  log: readonly SunkLogEntry[] | null | undefined,
  sessionKey: string | null | undefined,
): SunkAnnouncement | null {
  const [announcement, setAnnouncement] = useState<SunkAnnouncement | null>(null);
  const tracking = useRef<{ key: string | null; length: number }>({ key: null, length: 0 });
  const nextId = useRef(0);

  useEffect(() => {
    const key = sessionKey ?? null;
    const entries = log ?? [];
    const previous = tracking.current;

    // A new game or room: adopt the current log and drop anything still shown.
    if (previous.key !== key) {
      tracking.current = { key, length: entries.length };
      setAnnouncement(null);
      return;
    }

    // A rematch reuses the session key but starts the log over.
    if (entries.length <= previous.length) {
      if (entries.length < previous.length) setAnnouncement(null);
      tracking.current = { key, length: entries.length };
      return;
    }

    const added = entries.slice(previous.length);
    tracking.current = { key, length: entries.length };

    const sunk = added.filter((entry) => entry.result === 'sunk');
    if (sunk.length === 0) return;

    const latest = sunk[sunk.length - 1];
    nextId.current += 1;
    setAnnouncement({
      id: nextId.current,
      ship: latest.ship ?? 'ship',
      sunkBy: attacker(latest.by),
    });
  }, [log, sessionKey]);

  useEffect(() => {
    if (!announcement) return;
    const timer = window.setTimeout(() => setAnnouncement(null), 2600);
    return () => window.clearTimeout(timer);
  }, [announcement]);

  return announcement;
}
