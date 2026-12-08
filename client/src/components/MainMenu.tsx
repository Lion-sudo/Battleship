interface MainMenuProps {
  connected: boolean;
  onPlay: () => void;
}

const STATS = [
  { value: '10 × 10', label: 'Grid' },
  { value: '5', label: 'Ships' },
  { value: '10', label: 'Seconds per turn' },
];

export function MainMenu({ connected, onPlay }: MainMenuProps) {
  return (
    <main className="menu">
      <div className="menu__panel">
        <div className="menu__hero">
          <div className="menu__copy">
            <h2 className="menu__headline">
              Command the <em>iron fleet</em>.
            </h2>
            <p className="menu__blurb">
              Deploy five ships on a 10 × 10 grid, then hunt the enemy fleet with a shot every turn.
              Sink them all before the enemy sinks yours.
            </p>
          </div>
          <div className="menu__seal" aria-hidden="true">
            <span>海</span>
            <span>戰</span>
          </div>
        </div>

        <div className="menu__cta">
          <button type="button" className="btn btn--primary menu__play" onClick={onPlay} disabled={!connected}>
            <span>Play vs AI</span>
          </button>
        </div>

        <ul className="menu__stats">
          {STATS.map((stat) => (
            <li key={stat.label}>
              <span className="menu__stat-value">{stat.value}</span>
              <span className="menu__stat-label">{stat.label}</span>
            </li>
          ))}
        </ul>

        <div className="menu__foot">
          <p className="menu__status">
            <span className={connected ? 'dot dot--online' : 'dot dot--offline'} aria-hidden="true" />
            {connected ? 'Game server online' : 'Connecting to the game server…'}
          </p>
        </div>
      </div>
    </main>
  );
}
