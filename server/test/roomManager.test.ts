import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FLEET, type Coord } from '../src/game/types.js';
import { RoomManager, type Room } from '../src/multiplayer/roomManager.js';
import { validFleet } from './helpers.js';

let rooms: RoomManager;

beforeEach(() => {
  vi.useFakeTimers();
  rooms = new RoomManager({ timings: { turnMs: 10_000, placementMs: 60_000 } });
});

afterEach(() => {
  rooms.clear();
  vi.useRealTimers();
});

/** Creates a WAITING room plus a joined opponent, in PLACING. */
function createPairedRoom(): { code: string; a: string; b: string; room: Room } {
  const created = rooms.createRoom('socket-a');
  if (!created.ok) throw new Error(created.error);
  const joined = rooms.joinRoom(created.code, 'socket-b');
  if (!joined.ok) throw new Error(joined.error);
  const room = rooms.getRoom(created.code);
  if (!room) throw new Error('room missing');
  return { code: created.code, a: created.playerId, b: joined.playerId, room };
}

/** Plays the whole game: the first player targets the second player's fleet. */
function playToCompletion(room: Room, a: string, b: string): void {
  const targetCells: Coord[] = [];
  for (let row = 0; row < FLEET.length; row++) {
    for (let col = 0; col < FLEET[row].length; col++) targetCells.push({ row, col });
  }

  // Both fleets are the standard layout from validFleet(): rows 0..4, from col 0.
  let guard = 0;
  let bShots = 0;
  while (room.state === 'PLAYING' && guard++ < 200) {
    if (room.turn === 0) {
      const target = targetCells.shift();
      if (!target) break;
      expect(rooms.fireShot(a, target.row, target.col)).toEqual({ ok: true });
    } else {
      // B fires into empty water, on a fresh cell each turn.
      const row = 5 + Math.floor(bShots / 10);
      const col = bShots % 10;
      bShots += 1;
      expect(rooms.fireShot(b, row, col)).toEqual({ ok: true });
    }
  }
  expect(guard).toBeLessThan(200);
}

describe('room lifecycle', () => {
  it('creates a WAITING room with a five-character code', () => {
    const created = rooms.createRoom('socket-a');
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.code).toHaveLength(5);
    expect(rooms.getRoom(created.code)?.state).toBe('WAITING');
    expect(rooms.getActiveRoomCount()).toBe(1);
  });

  it('moves WAITING -> PLACING -> PLAYING', () => {
    const { room, a, b } = createPairedRoom();
    expect(room.state).toBe('PLACING');

    expect(rooms.submitBoard(a, validFleet())).toEqual({ ok: true });
    expect(room.state).toBe('PLACING');
    expect(rooms.submitBoard(b, validFleet())).toEqual({ ok: true });
    expect(room.state).toBe('PLAYING');
    expect(room.turn).toBe(0);
    expect(room.turnEndsAt).not.toBeNull();
  });

  it('reports each slot with its own placed flag after a one-sided submit', () => {
    const { code, a, b } = createPairedRoom();
    expect(rooms.submitBoard(b, validFleet())).toEqual({ ok: true });

    const room = rooms.getRoom(code);
    if (!room) throw new Error('room missing');

    // Player 1 submitted; player 0 has not. Neither view may claim otherwise.
    const viewA = rooms.buildView(room, a);
    const viewB = rooms.buildView(room, b);
    expect(viewB?.you).toBe(1);
    expect(viewB?.players[1]?.placed).toBe(true);
    expect(viewB?.players[0]?.placed).toBe(false);
    expect(viewA?.players[0]?.placed).toBe(false);
    expect(viewA?.players[1]?.placed).toBe(true);
  });

  it('rejects invalid room codes and unknown rooms on join', () => {
    const created = rooms.createRoom('socket-a');
    if (!created.ok) throw new Error(created.error);

    expect(rooms.joinRoom('AB0DE', 'socket-x').ok).toBe(false);
    expect(rooms.joinRoom('ZZZZZ', 'socket-x').ok).toBe(false);
    expect(rooms.joinRoom(created.code, 'socket-b').ok).toBe(true);
    expect(rooms.joinRoom(created.code, 'socket-c').ok).toBe(false);
  });

  it('refuses to fire while the room is not PLAYING', () => {
    const created = rooms.createRoom('socket-a');
    if (!created.ok) throw new Error(created.error);

    const waiting = rooms.fireShot(created.playerId, 0, 0);
    expect(waiting).toMatchObject({ ok: false });

    const { room, a, b } = createPairedRoom();
    expect(rooms.fireShot(a, 0, 0)).toMatchObject({ ok: false });
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    expect(room.state).toBe('PLAYING');
  });

  it('rejects shots out of bounds and repeated cells', () => {
    const { a, b, room } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    expect(rooms.fireShot(a, -1, 0)).toMatchObject({ ok: false });
    expect(rooms.fireShot(a, 0, 10)).toMatchObject({ ok: false });
    expect(rooms.fireShot(a, 0, 0)).toEqual({ ok: true });
    expect(room.turn).toBe(1);
    expect(rooms.fireShot(b, 0, 0)).toEqual({ ok: true });
    expect(rooms.fireShot(a, 0, 0)).toMatchObject({ ok: false, error: expect.stringMatching(/already/i) });
  });

  it('enforces turns', () => {
    const { a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    expect(rooms.fireShot(a, 0, 0)).toEqual({ ok: true });
    expect(rooms.fireShot(a, 1, 1)).toMatchObject({ ok: false, error: 'Not your turn.' });
    expect(rooms.fireShot(b, 1, 1)).toEqual({ ok: true });
  });

  it('finishes when a fleet is sunk and records the winner', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    playToCompletion(room, a, b);
    expect(room.state).toBe('FINISHED');
    expect(room.winner).toBe(0);
    expect(room.turn).toBeNull();
    expect(rooms.getActiveRoomCount()).toBe(0);
  });

  it('waits for both players before returning a finished room to PLACING', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    playToCompletion(room, a, b);

    expect(rooms.rematch(a)).toEqual({ ok: true });
    expect(room.state).toBe('FINISHED');
    expect(room.rematchVotes).toEqual([true, false]);

    const viewA = rooms.buildView(room, a);
    const viewB = rooms.buildView(room, b);
    expect(viewA?.rematch).toEqual({ you: true, opponent: false });
    expect(viewB?.rematch).toEqual({ you: false, opponent: true });

    expect(rooms.rematch(b)).toEqual({ ok: true });
    expect(room.state).toBe('PLACING');
    expect(room.players.every((player) => player.board === null)).toBe(true);
    expect(room.log).toHaveLength(0);
    expect(room.rematchVotes).toEqual([false, false]);
  });

  it('rejects a rematch while the opponent is disconnected', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    playToCompletion(room, a, b);

    rooms.handleDisconnect('socket-b');

    expect(rooms.rematch(a)).toMatchObject({ ok: false, error: /disconnected/i });
    expect(room.state).toBe('FINISHED');
  });

  it('auto-places a fleet that was never submitted when the placement clock ends', () => {
    const { room } = createPairedRoom();
    expect(room.state).toBe('PLACING');

    vi.advanceTimersByTime(60_000);

    expect(room.state).toBe('PLAYING');
    expect(room.players.every((player) => player.board !== null)).toBe(true);
  });
});

describe('garbage collection', () => {
  it('deletes a WAITING room after 2 minutes', () => {
    const created = rooms.createRoom('socket-a');
    if (!created.ok) throw new Error(created.error);

    vi.advanceTimersByTime(2 * 60_000 + 1);
    rooms.tick();

    expect(rooms.getRoom(created.code)).toBeUndefined();
    expect(rooms.getActiveRoomCount()).toBe(0);
  });

  it('deletes a WAITING room after 15 minutes of inactivity', () => {
    const created = rooms.createRoom('socket-a');
    if (!created.ok) throw new Error(created.error);

    vi.advanceTimersByTime(15 * 60_000);
    rooms.tick();

    expect(rooms.getRoom(created.code)).toBeUndefined();
  });

  it('deletes a WAITING room after 5 minutes of inactivity', () => {
    const created = rooms.createRoom('socket-a');
    if (!created.ok) throw new Error(created.error);

    vi.advanceTimersByTime(5 * 60_000);
    rooms.tick();

    expect(rooms.getRoom(created.code)).toBeUndefined();
  });

  it('keeps PLACING and PLAYING rooms alive', () => {
    const { room } = createPairedRoom();
    const code = room.code;

    vi.advanceTimersByTime(30 * 60_000);
    // The placement timer has resolved by now, but the room must still exist.
    expect(rooms.getRoom(code)).toBeDefined();

    const { room: playing, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    expect(playing.state).toBe('PLAYING');

    vi.advanceTimersByTime(30 * 60_000);
    expect(rooms.getRoom(playing.code)).toBeDefined();
  });

  it('deletes a FINISHED room after 1 minute of inactivity', () => {
    const { room } = createPairedRoom();
    room.state = 'FINISHED';
    room.lastActivity = Date.now();

    vi.advanceTimersByTime(61_000);
    rooms.tick();

    expect(rooms.getRoom(room.code)).toBeUndefined();
  });
});

describe('disconnect handling', () => {
  it('removes a disconnected player and destroys the room after the grace period', () => {
    const { room } = createPairedRoom();
    const code = room.code;

    rooms.handleDisconnect('socket-a');
    expect(room.players[0]?.connected).toBe(false);
    expect(rooms.getRoom(code)).toBeDefined();

    vi.advanceTimersByTime(30_000);
    expect(rooms.getRoom(code)).toBeUndefined();
  });

  it('exposes the reconnect deadline to the remaining player', () => {
    const { room, a, b, code } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    rooms.handleDisconnect('socket-a');

    const deadline = Date.now() + 30_000;
    expect(room.players[0]?.disconnectEndsAt).toBe(deadline);
    expect(rooms.buildView(room, b)?.reconnectEndsAt).toBe(deadline);

    rooms.reconnect(a, code, 'socket-a2');
    expect(rooms.buildView(room, b)?.reconnectEndsAt).toBeNull();
  });

  it('lets a player reconnect inside the grace window', () => {
    const { room, a } = createPairedRoom();
    const code = room.code;

    rooms.handleDisconnect('socket-a');
    vi.advanceTimersByTime(10_000);

    const result = rooms.reconnect(a, code, 'socket-a2');
    expect(result.ok).toBe(true);
    expect(room.players[0]?.connected).toBe(true);

    vi.advanceTimersByTime(30_000);
    expect(rooms.getRoom(code)).toBeDefined();
  });

  it('keeps a finished room on its original cleanup deadline across disconnects and reconnects', () => {
    const { room, a, b, code } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    playToCompletion(room, a, b);

    const deadline = room.lastActivity + 60_000;
    vi.advanceTimersByTime(10_000);
    rooms.handleDisconnect('socket-b');

    // A finished-room disconnect must not arm the 30 second grace timer.
    expect(room.players[1]?.disconnectEndsAt).toBe(deadline);
    expect(room.players[1]?.disconnectTimer).toBeNull();

    vi.advanceTimersByTime(10_000);
    expect(rooms.reconnect(b, code, 'socket-b2').ok).toBe(true);
    expect(rooms.getRoom(code)?.lastActivity).toBe(deadline - 60_000);
    expect(rooms.buildView(room, a)?.finishedEndsAt).toBe(deadline);

    // Past the old 30 second grace point, but before the original deadline.
    vi.advanceTimersByTime(30_000);
    expect(rooms.getRoom(code)).toBeDefined();

    vi.advanceTimersByTime(10_001);
    rooms.tick();
    expect(rooms.getRoom(code)).toBeUndefined();
  });

  it('cancels a live disconnect timer when the game finishes', () => {
    const { room, a, b, code } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    vi.advanceTimersByTime(5_000);
    rooms.handleDisconnect('socket-b');
    expect(room.players[1]?.disconnectTimer).not.toBeNull();

    playToCompletion(room, a, b);
    const deadline = room.lastActivity + 60_000;

    expect(room.state).toBe('FINISHED');
    expect(room.players[1]?.disconnectTimer).toBeNull();
    expect(room.players[1]?.disconnectEndsAt).toBe(deadline);

    // The old 30 second grace timer would have fired by now, but must not.
    vi.advanceTimersByTime(31_000);
    expect(rooms.getRoom(code)).toBeDefined();

    vi.advanceTimersByTime(deadline - Date.now() + 1);
    rooms.tick();
    expect(rooms.getRoom(code)).toBeUndefined();
  });

  it('lets a player without stored identity reclaim their seat with the room code', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());
    expect(room.state).toBe('PLAYING');

    rooms.handleDisconnect('socket-a');
    vi.advanceTimersByTime(5_000);

    const result = rooms.joinRoom(room.code, 'socket-a2');
    expect(result).toEqual({ ok: true, code: room.code, playerId: a });
    expect(room.state).toBe('PLAYING');
    expect(room.players[0]?.connected).toBe(true);
    expect(room.players[0]?.board).not.toBeNull();

    // The returned grace timer must not destroy the room after the rejoin.
    vi.advanceTimersByTime(30_000);
    expect(rooms.getRoom(room.code)).toBeDefined();
  });

  it('still refuses a code join when every seat in a running room is taken', () => {
    const { room } = createPairedRoom();
    expect(rooms.joinRoom(room.code, 'socket-x').ok).toBe(false);
  });

  it('refuses a code join when both running-room seats are offline', () => {
    const { room } = createPairedRoom();
    rooms.handleDisconnect('socket-a');
    rooms.handleDisconnect('socket-b');

    expect(rooms.joinRoom(room.code, 'socket-x').ok).toBe(false);
  });

  it('refuses every reconnect once both players are offline', () => {
    const { room, a, b } = createPairedRoom();
    const code = room.code;

    rooms.handleDisconnect('socket-a');
    rooms.handleDisconnect('socket-b');

    expect(rooms.reconnect(a, code, 'socket-a2')).toEqual({
      ok: false,
      error: 'Both players disconnected; that game has ended.',
    });
    expect(rooms.reconnect(b, code, 'socket-b2')).toMatchObject({ ok: false });
    expect(room.players.every((player) => !player.connected)).toBe(true);
  });

  it('destroys an abandoned room 30s after the first disconnect', () => {
    const { room } = createPairedRoom();
    const code = room.code;

    rooms.handleDisconnect('socket-a');
    vi.advanceTimersByTime(20_000);
    rooms.handleDisconnect('socket-b');

    vi.advanceTimersByTime(9_000);
    expect(rooms.getRoom(code)).toBeDefined();

    vi.advanceTimersByTime(1_000);
    expect(rooms.getRoom(code)).toBeUndefined();
  });
});

describe('information hiding', () => {
  it('never exposes an afloat ship on the opponent board', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    // A fires and hits B's carrier; B's view of A's fleet must stay opaque.
    rooms.fireShot(a, 0, 0);
    const view = rooms.buildView(room, b);
    expect(view).not.toBeNull();
    if (!view) return;

    const flat = view.opponentBoard?.cells.flat() ?? [];
    expect(flat).not.toContain('ship');
    expect(new Set(flat).size).toBeLessThanOrEqual(4);

    const opponentPayload = JSON.stringify({
      board: view.opponentBoard,
      fleet: view.opponentShips,
    });
    expect(opponentPayload).not.toContain('"ship"');
    expect(view.opponentShips.every((ship) => ship.sunk || ship.cells === undefined)).toBe(true);
    // Your own fleet is fully known to you, so every own ship carries its cells.
    expect(view.yourShips.every((ship) => ship.cells?.length === ship.length)).toBe(true);
    // The full board object of the opponent is never part of the payload.
    expect(opponentPayload).not.toMatch(/"(hits|shots)":/);
  });

  it('reveals only sunk hulls, and only to their opponent', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    // Sink B's two-cell destroyer: it sits on row 4, columns 0 and 1.
    rooms.fireShot(a, 4, 0);
    rooms.fireShot(b, 9, 9);
    rooms.fireShot(a, 4, 1);

    const view = rooms.buildView(room, a);
    const destroyer = view?.opponentShips.find((ship) => ship.name === 'Destroyer');
    expect(destroyer?.sunk).toBe(true);
    expect(destroyer?.cells).toEqual([
      { row: 4, col: 0 },
      { row: 4, col: 1 },
    ]);
  });

  it('sends own hull cells to their owner and never to the opponent', () => {
    const { room, a, b } = createPairedRoom();
    rooms.submitBoard(a, validFleet());
    rooms.submitBoard(b, validFleet());

    const aView = rooms.buildView(room, a);
    const bView = rooms.buildView(room, b);
    expect(aView).not.toBeNull();
    expect(bView).not.toBeNull();
    if (!aView || !bView) return;

    // Each owner knows every one of their own hull cells...
    expect(aView.yourShips.every((ship) => ship.cells?.length === ship.length)).toBe(true);
    expect(bView.yourShips.every((ship) => ship.cells?.length === ship.length)).toBe(true);

    // ...but the same fleet is opaque from the other seat until a ship sinks.
    expect(aView.opponentShips.every((ship) => ship.sunk || ship.cells === undefined)).toBe(true);
    expect(bView.opponentShips.every((ship) => ship.sunk || ship.cells === undefined)).toBe(true);

    // Before any shot the enemy grid carries no positional information at all.
    expect(aView.opponentBoard?.cells.flat().every((cell) => cell === 'unknown')).toBe(true);
    expect(bView.opponentBoard?.cells.flat().every((cell) => cell === 'unknown')).toBe(true);
  });
});
