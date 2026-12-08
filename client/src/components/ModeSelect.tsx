import type { AiKind } from '../types';

interface ModeSelectProps {
  connected: boolean;
  onSelect: (aiKind: AiKind) => void;
  onBack: () => void;
}

interface Mode {
  kind: AiKind;
  name: string;
  tag: string;
  description: string;
}

const MODES: Mode[] = [
  {
    kind: 'random',
    name: 'Random AI',
    tag: 'Relaxed',
    description: 'Fires at a random cell it has not tried yet, wherever it lands.',
  },
  {
    kind: 'smart',
    name: 'Smart AI',
    tag: 'Challenging',
    description: 'Hunts damaged ships and aims where ships are more likely to fit.',
  },
];

export function ModeSelect({ connected, onSelect, onBack }: ModeSelectProps) {
  return (
    <main className="menu">
      <div className="menu__panel menu__panel--wide">
        <p className="menu__eyebrow">Choose your opponent</p>
        <div className="modes">
          {MODES.map((mode) => (
            <button
              key={mode.kind}
              type="button"
              className={`mode mode--${mode.kind}`}
              onClick={() => onSelect(mode.kind)}
              disabled={!connected}
            >
              <span className="mode__head">
                <span className="mode__name">{mode.name}</span>
                <span className="mode__tag">{mode.tag}</span>
              </span>
              <span className="mode__description">{mode.description}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
        <p className="menu__status">
          {connected ? 'Game server online' : 'Connecting to the game server…'}
        </p>
      </div>
    </main>
  );
}
