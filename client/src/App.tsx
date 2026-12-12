import { useEffect, useState } from 'react';
import { Backdrop } from './components/Backdrop';
import { Board } from './components/Board';
import { FleetList } from './components/FleetList';
import { MainMenu } from './components/MainMenu';
import { ModeSelect } from './components/ModeSelect';
import { MultiplayerGame } from './components/MultiplayerGame';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { Placement } from './components/Placement';
import { ShotLog } from './components/ShotLog';
import { SiteFooter } from './components/SiteFooter';
import { SoundToggle } from './components/SoundToggle';
import { StatusBar } from './components/StatusBar';
import { SunkBanner } from './components/SunkBanner';
import { ThemeToggle } from './components/ThemeToggle';
import { useCountdown } from './useCountdown';
import { useClickSounds, useShotSounds } from './useGameSounds';
import { useGame } from './useGame';
import { useMultiplayer } from './useMultiplayer';
import { useSunkAnnouncements } from './useSunkAnnouncements';
import type { AiKind } from './types';
import { applyTheme, initialTheme, rememberTheme, type Theme } from './theme';
import { initialMuted, playSound, rememberMuted, setSoundMuted } from './sound';

type Screen = 'menu' | 'mode' | 'multiplayer' | 'game';

/** Placement countdown, shown in whole seconds because the phase is at most a minute. */
const secondsLabel = (seconds: number): string => `${seconds}s`;

export default function App() {
  const game = useGame();
  const multi = useMultiplayer();
  const [screen, setScreen] = useState<Screen>('menu');
  // Bumped to remount the placement screen with an empty board.
  const [placementReset, setPlacementReset] = useState(0);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [muted, setMuted] = useState<boolean>(initialMuted);

  // index.html already set the attribute before paint; this keeps them in step.
  useEffect(() => applyTheme(theme), [theme]);

  useClickSounds();

  // A reload inside the reconnect window restores the room; follow it back to
  // the multiplayer screen instead of leaving the player on the menu.
  useEffect(() => {
    if (multi.view && screen === 'menu') setScreen('multiplayer');
  }, [multi.view, screen]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    rememberTheme(next);
    setTheme(next);
  };

  const toggleSound = () => {
    const next = !muted;
    // Update the audio module first so clicking "Unmute" can itself click.
    setSoundMuted(next);
    rememberMuted(next);
    setMuted(next);
    // The global click listener runs before this while still muted, so confirm
    // unmuting here. Muting already clicked before the module went quiet.
    if (!next) playSound('click');
  };

  const state = game.state;
  const view = multi.view;
  useShotSounds(state?.log, state?.id ?? null);
  useShotSounds(view?.log, view?.code ?? null);
  const sunk = useSunkAnnouncements(state?.log, state?.id ?? null);
  const placing = screen === 'game' && state?.status === 'placing';
  const roomPlacing = screen === 'multiplayer' && view?.state === 'PLACING';
  const placementSeconds = useCountdown(roomPlacing ? view?.placementEndsAt ?? null : null);

  const error = game.error ?? multi.error;
  const dismissError = () => {
    game.dismissError();
    multi.dismissError();
  };

  const play = (aiKind: AiKind) => {
    setScreen('game');
    game.startGame(aiKind);
  };

  const quit = () => {
    game.quitGame();
    setScreen('menu');
  };

  const leaveMultiplayer = () => {
    multi.leaveRoom();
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
          <p className="subtitle">Win at all costs.</p>
        </div>
        <div className="header__right">
          {screen === 'game' && state ? (
            <div className="header__actions">
              <button type="button" className="btn" onClick={quit}>
                Quit
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={placing ? () => setPlacementReset((n) => n + 1) : game.newGame}
                disabled={!game.connected || game.pending}
              >
                {placing ? 'Clear board' : 'New game'}
              </button>
            </div>
          ) : null}
          {screen === 'multiplayer' && view ? (
            <div className="header__actions">
              <button type="button" className="btn" onClick={leaveMultiplayer}>
                Leave room
              </button>
              <span className="header__room">
                Room <strong>{view.code}</strong>
              </span>
            </div>
          ) : null}
          <SoundToggle muted={muted} onToggle={toggleSound} />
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
        <MainMenu
          connected={game.connected}
          activeRooms={multi.activeRooms}
          onPlay={() => setScreen('mode')}
          onMultiplayer={() => setScreen('multiplayer')}
        />
      ) : screen === 'mode' ? (
        <ModeSelect connected={game.connected} onSelect={play} onBack={() => setScreen('menu')} />
      ) : screen === 'multiplayer' ? (
        !view ? (
          <MultiplayerLobby
            activeRooms={multi.activeRooms}
            pending={multi.pending}
            view={null}
            onCreate={multi.createRoom}
            onJoin={multi.joinRoom}
            onLeave={leaveMultiplayer}
            onBack={() => setScreen('menu')}
          />
        ) : view.state === 'WAITING' ? (
          <MultiplayerLobby
            activeRooms={multi.activeRooms}
            pending={multi.pending}
            view={view}
            onCreate={multi.createRoom}
            onJoin={multi.joinRoom}
            onLeave={leaveMultiplayer}
            onBack={() => setScreen('menu')}
          />
        ) : view.state === 'PLACING' ? (
          view.players[view.you]?.placed ? (
            <>
              <section className="status status--player" aria-live="polite">
                <span className="status__dot" aria-hidden="true" />
                <div>
                  <p className="status__title">Fleet deployed</p>
                  <p className="status__detail">
                    {view.players[1 - view.you]?.placed
                      ? 'Both fleets are in position — the battle is about to begin.'
                      : 'Waiting for your opponent to submit their fleet.'}
                  </p>
                </div>
              </section>

              <main className="boards">
                <section className="panel" aria-labelledby="waiting-opponent-heading">
                  <div className="panel__head">
                    <h2 id="waiting-opponent-heading" className="panel-title">
                      Waiting room
                    </h2>
                  </div>
                  <div className="waiting-room">
                    <div className="waiting-room__clock">
                      <span
                        className={`waiting-room__seconds${
                          placementSeconds !== null && placementSeconds <= 10
                            ? ' waiting-room__seconds--urgent'
                            : ''
                        }`}
                      >
                        {placementSeconds === null ? '--' : secondsLabel(placementSeconds)}
                      </span>
                      <span className="waiting-room__unit">until the battle starts</span>
                    </div>
                    <p className="room-card__waiting">
                      <span className="loading__pulse loading__pulse--ready" aria-hidden="true" />
                      {view.players[1 - view.you]?.connected === false
                        ? 'Opponent disconnected — waiting for them to reconnect…'
                        : view.players[1 - view.you]?.placed
                          ? 'Opponent ready — starting…'
                          : 'Waiting for opponent to submit their fleet…'}
                    </p>
                    <p className="waiting-room__text">
                      Your fleet is locked in. You can look it over, but the ships can no longer move.
                    </p>
                  </div>
                </section>

                <section className="panel" aria-labelledby="waiting-fleet-heading">
                  <div className="panel__head">
                    <h2 id="waiting-fleet-heading" className="panel-title">
                      Your fleet
                    </h2>
                    <span className="panel-hint">Locked in</span>
                  </div>
                  {view.yourBoard ? <Board cells={view.yourBoard.cells} variant="own" /> : null}
                  <FleetList ships={view.yourShips} />
                </section>
              </main>
            </>
          ) : (
            <Placement
              key={`mp:${view.code}:${view.state}`}
              pending={multi.pending}
              deadline={view.placementEndsAt}
              onDeploy={multi.submitBoard}
            />
          )
        ) : (
          <MultiplayerGame
            view={view}
            turnEndsAt={multi.turnEndsAt}
            pending={multi.pending}
            onFire={multi.fire}
            onRematch={multi.rematch}
          />
        )
      ) : !state ? (
        <div className="loading">
          <span className={`loading__pulse${game.connected ? ' loading__pulse--ready' : ''}`} aria-hidden="true" />
          <p>{game.connected ? 'Preparing your waters…' : 'Connecting to the fleet…'}</p>
          {!game.connected ? <p className="loading__hint">Waiting for the game server at the configured URL.</p> : null}
        </div>
      ) : state.status === 'placing' ? (
        <Placement key={`${state.id}:${placementReset}`} pending={game.pending} onDeploy={game.placeFleet} />
      ) : (
        <>
          {sunk ? <SunkBanner key={sunk.id} ship={sunk.ship} sunkBy={sunk.sunkBy} /> : null}

          <StatusBar state={state} pending={game.pending} />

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
                interactive={state.status === 'playing' && state.turn === 'player' && !game.pending}
                onFire={game.fire}
                ships={state.enemyShips}
                freshSunkShip={sunk?.sunkBy === 'you' ? sunk.ship : null}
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
              <Board
                cells={state.playerBoard.cells}
                variant="own"
                ships={state.playerShips}
                freshSunkShip={sunk && sunk.sunkBy !== 'you' ? sunk.ship : null}
              />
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

      <SiteFooter connected={game.connected} />
    </div>
  );
}
