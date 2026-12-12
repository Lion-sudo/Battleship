import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RoomView } from '../multiplayer/types';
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
