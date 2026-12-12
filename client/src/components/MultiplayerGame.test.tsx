import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MultiplayerLogEntry, RoomView } from '../multiplayer/types';
import { MultiplayerGame } from './MultiplayerGame';

function finishedView(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: 'K7M2Q',
    state: 'FINISHED',
    you: 0,
    players: [
      { connected: true, placed: true },
      { connected: true, placed: true },
    ],
    turn: null,
    turnEndsAt: null,
    placementEndsAt: null,
    waitingEndsAt: null,
    finishedEndsAt: Date.now() + 60_000,
    reconnectEndsAt: null,
    rematch: { you: false, opponent: false },
    yourBoard: null,
    opponentBoard: null,
    yourShips: [],
    opponentShips: [],
    log: [],
    winner: 0,
    youWon: true,
    ...overrides,
  };
}

function renderFinished(overrides: Partial<RoomView> = {}) {
  const onRematch = vi.fn();
  render(
    <MultiplayerGame
      view={finishedView(overrides)}
      turnEndsAt={null}
      pending={false}
      onFire={vi.fn()}
      onRematch={onRematch}
    />,
  );
  return onRematch;
}

function shot(overrides: Partial<MultiplayerLogEntry> = {}): MultiplayerLogEntry {
  return { by: 'you', row: 0, col: 0, result: 'miss', ...overrides };
}

function playingView(overrides: Partial<RoomView> = {}): RoomView {
  return finishedView({ state: 'PLAYING', turn: 0, winner: null, youWon: null, ...overrides });
}

describe('MultiplayerGame rematch', () => {
  it('shows a Play again request and the room closing countdown after a win', () => {
    renderFinished();

    expect(screen.getByText('Victory')).toBeInTheDocument();
    expect(screen.getByText(/room closes in \d+:\d{2}/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play again' })).toBeEnabled();
  });

  it('waits for the opponent after this player requests a rematch', () => {
    renderFinished({ rematch: { you: true, opponent: false } });

    expect(screen.getByText('Waiting for opponent')).toBeInTheDocument();
    expect(screen.getByText(/waiting for your opponent to accept/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /waiting for opponent/i })).toBeDisabled();
  });

  it('lets this player accept when the opponent requests a rematch', async () => {
    const onRematch = renderFinished({ rematch: { you: false, opponent: true } });
    const user = userEvent.setup();

    expect(screen.getByText('Rematch requested')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept rematch' }));
    expect(onRematch).toHaveBeenCalledTimes(1);
  });

  it('warns when the opponent disconnects instead of offering a rematch', () => {
    renderFinished({
      players: [
        { connected: true, placed: true },
        { connected: false, placed: true },
      ],
    });

    expect(screen.getByText(/your opponent disconnected/i)).toBeInTheDocument();
    // The finished room keeps its original cleanup countdown; no shorter
    // reconnect grace timer is shown.
    expect(screen.getByText(/room closes in \d+:\d{2}/i)).toBeInTheDocument();
    expect(screen.queryByText(/30 seconds/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /play again|accept rematch|waiting for opponent/i })).toBeNull();
  });
});

describe('MultiplayerGame sink feedback', () => {
  const props = { turnEndsAt: null, pending: false, onFire: vi.fn(), onRematch: vi.fn() };

  it('announces a ship this player sank', async () => {
    const view = playingView({ log: [shot()] });
    const { rerender } = render(<MultiplayerGame view={view} {...props} />);

    rerender(
      <MultiplayerGame
        view={{ ...view, log: [...view.log, shot({ row: 1, col: 1, result: 'sunk', ship: 'Carrier' })] }}
        {...props}
      />,
    );

    expect(await screen.findByText('You sank the Carrier!')).toBeInTheDocument();
  });

  it('lays a sinking hull over the ship just sunk', async () => {
    const view = playingView({
      log: [shot()],
      opponentShips: [
        {
          name: 'Destroyer',
          length: 2,
          sunk: true,
          cells: [
            { row: 2, col: 3 },
            { row: 2, col: 4 },
          ],
        },
      ],
    });
    const { container, rerender } = render(<MultiplayerGame view={view} {...props} />);
    expect(container.querySelector('.board__hull')).toBeNull();

    rerender(
      <MultiplayerGame
        view={{ ...view, log: [...view.log, shot({ row: 2, col: 4, result: 'sunk', ship: 'Destroyer' })] }}
        {...props}
      />,
    );

    expect(await screen.findByText('You sank the Destroyer!')).toBeInTheDocument();
    expect(container.querySelector('.board__hull')).not.toBeNull();
  });

  it('names the ship when the opponent sinks one of yours', async () => {
    const view = playingView({ log: [shot()] });
    const { rerender } = render(<MultiplayerGame view={view} {...props} />);

    rerender(
      <MultiplayerGame
        view={{
          ...view,
          log: [...view.log, shot({ by: 'opponent', row: 5, col: 5, result: 'sunk', ship: 'Cruiser' })],
        }}
        {...props}
      />,
    );

    expect(await screen.findByText('Your opponent sank your Cruiser!')).toBeInTheDocument();
  });

  it('sinks the hull on your own board when the opponent scores', async () => {
    const view = playingView({
      log: [shot()],
      yourShips: [
        {
          name: 'Cruiser',
          length: 3,
          sunk: true,
          cells: [
            { row: 5, col: 5 },
            { row: 5, col: 6 },
            { row: 5, col: 7 },
          ],
        },
      ],
    });
    const { container, rerender } = render(<MultiplayerGame view={view} {...props} />);
    expect(container.querySelector('.board--own .board__hull')).toBeNull();

    rerender(
      <MultiplayerGame
        view={{
          ...view,
          log: [...view.log, shot({ by: 'opponent', row: 5, col: 7, result: 'sunk', ship: 'Cruiser' })],
        }}
        {...props}
      />,
    );

    expect(await screen.findByText('Your opponent sank your Cruiser!')).toBeInTheDocument();
    expect(container.querySelector('.board--own .board__hull')).not.toBeNull();
  });
});
