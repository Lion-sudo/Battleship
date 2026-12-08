interface MainMenuProps {
  connected: boolean;
  onPlay: () => void;
}

export function MainMenu({ connected, onPlay }: MainMenuProps) {
  return (
    <main className="menu">
      <div className="menu__panel">
        <p className="menu__blurb">
          Deploy five ships on a 10 × 10 grid, then hunt the enemy fleet with a shot every turn. Sink them all before the enemy sinks yours.
        </p>
        <button type="button" className="btn btn--primary menu__play" onClick={onPlay} disabled={!connected}>
          Play vs AI
        </button>
        <p className="menu__status">
          {connected ? 'Game server online' : 'Connecting to the game server…'}
        </p>
      </div>
    </main>
  );
}
