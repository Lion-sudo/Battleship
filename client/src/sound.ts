export type SoundName = 'click' | 'hit' | 'miss' | 'sunk';

/** Effects that ship as files in `public/sfx`. */
type SampledSound = Exclude<SoundName, 'sunk'>;

const STORAGE_KEY = 'battleship:muted';

const SOUNDS: Record<SampledSound, { src: string; volume: number }> = {
  click: { src: '/sfx/ui_click.ogg', volume: 0.35 },
  hit: { src: '/sfx/hit.ogg', volume: 0.7 },
  miss: { src: '/sfx/miss.ogg', volume: 0.55 },
};

/** A few voices per effect so quick shots do not cut each other off. */
const VOICES = 4;

const pools = new Map<SampledSound, HTMLAudioElement[]>();
let muted = initialMuted();
let unlocked = false;

/** Created lazily; the sinking cue is synthesized instead of sampled. */
let audioContext: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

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

function getPool(name: SampledSound): HTMLAudioElement[] {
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

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioContext) return audioContext;

  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  audioContext = new Ctor();
  return audioContext;
}

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;

  const length = Math.floor(context.sampleRate * 0.8);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / length);
  }

  noiseBuffer = buffer;
  return buffer;
}

/** A low thump and a splash, synthesized so no extra asset is needed. */
function playSunk() {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') void context.resume();

  const start = context.currentTime;
  const master = context.createGain();
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(0.55, start + 0.03);
  master.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
  master.connect(context.destination);

  const thump = context.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(130, start);
  thump.frequency.exponentialRampToValueAtTime(36, start + 0.6);
  thump.connect(master);
  thump.start(start);
  thump.stop(start + 1.15);

  const splash = context.createBufferSource();
  splash.buffer = getNoiseBuffer(context);
  const splashGain = context.createGain();
  splashGain.gain.setValueAtTime(0.4, start);
  splashGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1200, start);
  filter.frequency.exponentialRampToValueAtTime(160, start + 0.9);
  splash.connect(filter);
  filter.connect(splashGain);
  splashGain.connect(context.destination);
  splash.start(start);
  splash.stop(start + 0.95);
}

/**
 * Play one of the bundled effects. Missing support, a blocked autoplay policy
 * or a missing file should never interrupt the game, so every call is
 * best-effort.
 */
export function playSound(name: SoundName) {
  if (muted) return;

  if (name === 'sunk') {
    playSunk();
    return;
  }

  if (typeof Audio === 'undefined') return;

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

  const context = getAudioContext();
  if (context && context.state === 'suspended') void context.resume();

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
