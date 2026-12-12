import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MultiplayerLobby } from './MultiplayerLobby';

function renderLobby(onJoin = vi.fn(() => true)) {
  render(
    <MultiplayerLobby
      activeRooms={3}
      pending={false}
      view={null}
      onCreate={vi.fn()}
      onJoin={onJoin}
      onLeave={vi.fn()}
      onBack={vi.fn()}
    />,
  );
  return onJoin;
}

describe('MultiplayerLobby join form', () => {
  it('enables Join for a valid room code and submits the normalized code', async () => {
    const onJoin = renderLobby();
    const user = userEvent.setup();

    const input = screen.getByLabelText('Room code');
    const join = screen.getByRole('button', { name: 'Join room' });
    expect(join).toBeDisabled();

    await user.type(input, 'k7m2q');
    expect(join).toBeEnabled();

    await user.click(join);
    expect(onJoin).toHaveBeenCalledWith('K7M2Q');
  });

  it('shows an error and blocks Join for a code with ambiguous characters', async () => {
    renderLobby();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Room code'), 'AB0DE');

    expect(screen.getByRole('alert')).toHaveTextContent(/five characters/i);
    expect(screen.getByRole('button', { name: 'Join room' })).toBeDisabled();
  });

  it('shows an error and blocks Join for a short code', async () => {
    renderLobby();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Room code'), 'ABC');

    expect(screen.getByRole('alert')).toHaveTextContent(/five characters/i);
    expect(screen.getByRole('button', { name: 'Join room' })).toBeDisabled();
  });

  it('shows the room code with a copy button while waiting', () => {
    render(
      <MultiplayerLobby
        activeRooms={1}
        pending={false}
        view={{
          code: 'K7M2Q',
          state: 'WAITING',
          you: 0,
          players: [{ connected: true, placed: false }, null],
          turn: null,
          turnEndsAt: null,
          placementEndsAt: null,
          waitingEndsAt: Date.now() + 120_000,
          finishedEndsAt: null,
          reconnectEndsAt: null,
          rematch: { you: false, opponent: false },
          yourBoard: null,
          opponentBoard: null,
          yourShips: [],
          opponentShips: [],
          log: [],
          winner: null,
          youWon: null,
        }}
        onCreate={vi.fn()}
        onJoin={vi.fn(() => true)}
        onLeave={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Room code K7M2Q')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy to clipboard' })).toBeInTheDocument();
    expect(screen.getByText(/waiting for opponent to join/i)).toBeInTheDocument();
  });
});
