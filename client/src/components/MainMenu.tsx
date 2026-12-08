interface MainMenuProps {
  connected: boolean;
  activeRooms: number;
  onPlay: () => void;
  onMultiplayer: () => void;
}

const STATS = [
  { value: '10 × 10', label: 'Grid' },
  { value: '5', label: 'Ships' },
  { value: '10', label: 'Seconds per turn' },
];

function BattleshipMark() {
  return (
    <svg className="menu__mark-icon" viewBox="0 0 64 64" role="presentation" focusable="false">
      <g fill="currentColor">
        <path d="M30.4 13h3.2v15h-3.2z" />
        <path d="M23 20h18v2.4H23z" />
        <path d="M25.5 27h13v10h-13z" />
        <path d="M27.5 24h9v3h-9z" />
        <path d="M14 32h8.5v5H14z" />
        <path d="M8 33.2h7v2.2H8z" />
        <path d="M41.5 32h8.5v5h-8.5z" />
        <path d="M49 33.2h7v2.2h-7z" />
        <path d="M5 37h54l-7.5 10.5H13.5z" />
      </g>
      <path
        d="M4 54.5c4.2 3 8.4 3 12.6 0s8.4-3 12.6 0 8.4 3 12.6 0 8.4-3 12.6 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

export function MainMenu({ connected, activeRooms, onPlay, onMultiplayer }: MainMenuProps) {
  return (
    <main className="menu">
      <div className="menu__panel">
        <div className="menu__hero">
          <div className="menu__copy">
            <h2 className="menu__headline">
              <span className="menu__sink">Sink</span>, or be <em>sunk</em>.
            </h2>
            <p className="menu__blurb">
              Deploy your fleet on the grid. Take turns firing. Sink the enemy before they find you.
            </p>
          </div>
          <div className="menu__mark" aria-hidden="true">
            <BattleshipMark />
          </div>
        </div>

        <div className="menu__cta">
          <button type="button" className="btn btn--primary menu__play" onClick={onPlay} disabled={!connected}>
            <span>Play vs AI</span>
          </button>
          <button type="button" className="btn menu__play" onClick={onMultiplayer} disabled={!connected}>
            <span>Multiplayer</span>
          </button>
        </div>

        <p className="menu__rooms">
          Active rooms: <strong>{activeRooms}</strong>
        </p>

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
