import { useEffect, useRef } from 'react';
import { playSound, unlockAudio } from './sound';

interface SoundLogEntry {
  result: string;
}

/**
 * Plays a short click for UI buttons. Board cells are skipped because a shot
 * already answers with its own hit or miss effect.
 */
export function useClickSounds() {
  useEffect(() => {
    const onPointerDown = () => unlockAudio();

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const button = target.closest('button');
      if (!button || button.disabled) return;

      // Enemy cells already answer a shot with hit/miss; placement cells are
      // ordinary UI clicks and should still sound.
      if (button.classList.contains('cell') && !button.closest('.board--place')) return;
      if (button.dataset.sfx === 'none') return;

      playSound('click');
    };

    // Capture before React handles the click: buttons such as "Create room"
    // disable themselves or unmount as part of their handler, and a bubble
    // listener would then see a disabled or detached button.
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    document.addEventListener('click', onClick, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
      document.removeEventListener('click', onClick, { capture: true });
    };
  }, []);
}

/**
 * Watches a game log and sounds each newly appended shot. The first log seen
 * for a session becomes the baseline, so reconnecting does not replay history.
 */
export function useShotSounds(
  log: readonly SoundLogEntry[] | null | undefined,
  sessionKey: string | null | undefined,
) {
  const tracking = useRef<{ key: string | null; length: number }>({ key: null, length: 0 });

  useEffect(() => {
    const key = sessionKey ?? null;
    const entries = log ?? [];
    const previous = tracking.current;

    if (previous.key !== key) {
      tracking.current = { key, length: entries.length };
      return;
    }

    // A rematch or a fresh game clears the log; adopt it as the new baseline.
    if (entries.length <= previous.length) {
      tracking.current = { key, length: entries.length };
      return;
    }

    const added = entries.slice(previous.length);
    tracking.current = { key, length: entries.length };

    for (const entry of added) {
      playSound(entry.result === 'sunk' ? 'sunk' : entry.result === 'miss' ? 'miss' : 'hit');
    }
  }, [log, sessionKey]);
}
