interface SoundToggleProps {
  muted: boolean;
  onToggle: () => void;
}

const Speaker = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 9.5v5h3.4L12 18V6L7.4 9.5H4Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M15.5 9a4 4 0 0 1 0 6M18.4 6.5a7.5 7.5 0 0 1 0 11"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

const SpeakerMuted = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 9.5v5h3.4L12 18V6L7.4 9.5H4Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="m16 9.5 5 5M21 9.5l-5 5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * The single sound control, pinned beside the theme toggle.
 * The icon shows the state you would switch *to*.
 */
export function SoundToggle({ muted, onToggle }: SoundToggleProps) {
  const nextMuted = !muted;
  const label = nextMuted ? 'Mute sounds' : 'Unmute sounds';

  return (
    <button
      type="button"
      className="sound-toggle"
      onClick={onToggle}
      aria-label={label}
      title={label}
    >
      {nextMuted ? <SpeakerMuted /> : <Speaker />}
    </button>
  );
}
