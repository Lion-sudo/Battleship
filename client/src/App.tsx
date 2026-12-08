import { useEffect, useState } from 'react';
import { Backdrop } from './components/Backdrop';
import { Board } from './components/Board';
import { FleetList } from './components/FleetList';
import { MainMenu } from './components/MainMenu';
import { ModeSelect } from './components/ModeSelect';
import { Placement } from './components/Placement';
import { ShotLog } from './components/ShotLog';
import { StatusBar } from './components/StatusBar';
import { ThemeToggle } from './components/ThemeToggle';
import { useGame } from './useGame';
import type { AiKind } from './types';
import { applyTheme, initialTheme, rememberTheme, type Theme } from './theme';

export default function App() {
  const { state, connected, error, pending, startGame, newGame, quitGame, placeFleet, fire, dismissError } = useGame();
  const [screen, setScreen] = useState<'menu' | 'mode' | 'game'>('menu');
  // Bumped to remount the placement screen with an empty board.
  const [placementReset, setPlacementReset] = useState(0);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  // index.html already set the attribute before paint; this keeps them in step.
  useEffect(() => applyTheme(theme), [theme]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    rememberTheme(next);
    setTheme(next);
  };

  const placing = screen === 'game' && state?.status === 'placing';

  const play = (aiKind: AiKind) => {
    setScreen('game');
    startGame(aiKind);
  };

  const quit = () => {
    quitGame();
    setScreen('menu');
  };

  return (
    <div className="app">
      <Backdrop />
      <header className="header">
        <div className="header__brand">
          <h1 className="title">
            Battle<span className="title__word">Ship</span>
          </h1>
          <p className="subtitle">
            10 × 10 grid · one player vs{' '}
            {state ? (state.aiKind === 'smart' ? 'the smart AI' : 'the random AI') : 'the machine'}
          </p>
        </div>
        <div className="header__right">
          {state ? (
            <div className="header__actions">
              <button type="button" className="btn" onClick={quit}>
                Quit
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={placing ? () => setPlacementReset((n) => n + 1) : newGame}
                disabled={!connected || pending}
              >
                {placing ? 'Clear board' : 'New game'}
              </button>
            </div>
          ) : null}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      {error ? (
        <div className="banner banner--error" role="alert">
          <span>{error}</span>
          <button type="button" className="banner__dismiss" onClick={dismissError} aria-label="Dismiss error">
            ×
          </button>
        </div>
      ) : null}

      {screen === 'menu' ? (
        <MainMenu connected={connected} onPlay={() => setScreen('mode')} />
      ) : screen === 'mode' ? (
        <ModeSelect connected={connected} onSelect={play} onBack={() => setScreen('menu')} />
      ) : !state ? (
        <div className="loading">
          <span className={`loading__pulse${connected ? ' loading__pulse--ready' : ''}`} aria-hidden="true" />
          <p>{connected ? 'Preparing your waters…' : 'Connecting to the fleet…'}</p>
          {!connected ? <p className="loading__hint">Waiting for the game server at the configured URL.</p> : null}
        </div>
      ) : state.status === 'placing' ? (
        <Placement
          key={`${state.id}:${placementReset}`}
          pending={pending}
          onDeploy={placeFleet}
        />
      ) : (
        <>
          <StatusBar state={state} pending={pending} />

          <main className="boards">
            <section className="panel" aria-labelledby="enemy-heading">
              <div className="panel__head">
                <h2 id="enemy-heading" className="panel-title">
                  Enemy waters
                </h2>
                <span className="panel-hint">
                  {state.status === 'playing' && state.turn === 'player'
                    ? 'Click a cell to fire'
                    : 'Awaiting orders'}
                </span>
              </div>
              <Board
                cells={state.enemyBoard.cells}
                variant="enemy"
                interactive={state.status === 'playing' && state.turn === 'player' && !pending}
                onFire={fire}
              />
              <FleetList ships={state.enemyShips} />
            </section>

            <section className="panel" aria-labelledby="fleet-heading">
              <div className="panel__head">
                <h2 id="fleet-heading" className="panel-title">
                  Your fleet
                </h2>
                <span className="panel-hint">Incoming fire marked in red</span>
              </div>
              <Board cells={state.playerBoard.cells} variant="own" />
              <FleetList ships={state.playerShips} />
            </section>
          </main>

          <div className="meta">
            <ShotLog log={state.log} />
            <section className="legend">
              <h2 className="panel-title">Legend</h2>
              <ul className="legend__list">
                <li>
                  <span className="legend__swatch legend__swatch--ship" /> Your ship
                </li>
                <li>
                  <span className="legend__swatch legend__swatch--hit" /> Hit
                </li>
                <li>
                  <span className="legend__swatch legend__swatch--miss" /> Miss
                </li>
                <li>
                  <span className="legend__swatch legend__swatch--sunk" /> Sunk
                </li>
              </ul>
            </section>
          </div>
        </>
      )}

      <footer className="footer">
        Server-authoritative · <span className={connected ? 'dot dot--online' : 'dot dot--offline'} />{' '}
        {connected ? 'connected' : 'offline'}
      </footer>
    </div>
  );
}
