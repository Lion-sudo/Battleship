export type SoundName = 'click' | 'hit' | 'miss';

const STORAGE_KEY = 'battleship:muted';

const SOUNDS: Record<SoundName, { src: string; volume: number }> = {
  click: { src: '/sfx/ui_click.ogg', volume: 0.35 },
  hit: { src: '/sfx/hit.ogg', volume: 0.7 },
  miss: { src: '/sfx/miss.ogg', volume: 0.55 },
};

/** A few voices per effect so quick shots do not cut each other off. */
const VOICES = 4;

const pools = new Map<SoundName, HTMLAudioElement[]>();
let muted = initialMuted();
let unlocked = false;

/** A stored choice wins; otherwise the game starts with sound on. */
export function initialMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function rememberMuted(next: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Not being able to remember the choice is not worth an error.
  }
}

export function setSoundMuted(next: boolean) {
  muted = next;
  if (!next) return;

  // Nothing already in flight should keep playing after the player mutes.
  for (const pool of pools.values()) {
    for (const audio of pool) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // A voice that is still loading has nothing to stop.
      }
    }
  }
}

function getPool(name: SoundName): HTMLAudioElement[] {
  const existing = pools.get(name);
  if (existing) return existing;

  const { src, volume } = SOUNDS[name];
  const pool = Array.from({ length: VOICES }, () => {
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = volume;
    return audio;
  });
  pools.set(name, pool);
  return pool;
}

/**
 * Play one of the bundled effects. Missing support, a blocked autoplay policy
 * or a missing file should never interrupt the game, so every call is
 * best-effort.
 */
export function playSound(name: SoundName) {
  if (muted || typeof Audio === 'undefined') return;

  const pool = getPool(name);
  const audio = pool.find((voice) => voice.paused || voice.ended) ?? pool[0];
  if (!audio) return;

  try {
    audio.currentTime = 0;
    const playback = audio.play();
    // Browsers may reject playback until the first gesture; the next sound will
    // try again, and the game itself is unaffected.
    playback?.catch(() => {});
  } catch {
    // Ignore audio failures entirely.
  }
}

/**
 * Browsers require a gesture before audio may start. Called on the first
 * pointer press so hit/miss effects can play when the server answers a shot.
 */
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  if (typeof Audio === 'undefined') return;

  for (const name of ['hit', 'miss'] as const) {
    try {
      // A throwaway voice: priming the shared pool would silence a real sound
      // that starts in the same gesture.
      const audio = new Audio(SOUNDS[name].src);
      audio.preload = 'auto';
      audio.volume = 0;
      const playback = audio.play();
      playback?.catch(() => {}).finally?.(() => {
        audio.pause();
      });
    } catch {
      // Ignore audio failures entirely.
    }
  }
}
