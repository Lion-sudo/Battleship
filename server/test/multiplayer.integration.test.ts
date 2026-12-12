import type { Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import type { RoomView } from '../src/multiplayer/types.js';
import {
  connect,
  emitAck,
  sleep,
  startServer,
  validFleet,
  waitFor,
  waitUntil,
  type TestServer,
} from './helpers.js';

interface CreateAck {
  ok: boolean;
  roomCode?: string;
  playerId?: string;
  error?: string;
}

interface JoinAck {
  success: boolean;
  message: string;
  roomCode?: string;
  playerId?: string;
}

interface ActionAck {
  ok: boolean;
  error?: string;
}

let server: TestServer | null = null;
let clients: ClientSocket[] = [];

async function boot(timings: Parameters<typeof startServer>[0] = {}): Promise<void> {
  server = await startServer(timings);
}

async function client(): Promise<ClientSocket> {
  if (!server) throw new Error('server not started');
  const socket = await connect(server.port);
  clients.push(socket);
  return socket;
}

/** Creates a room, joins it and returns both sockets plus the room code. */
async function pair(): Promise<{ a: ClientSocket; b: ClientSocket; code: string; aId: string; bId: string }> {
  const a = await client();
  const created = await emitAck<CreateAck>(a, 'create_room');
  expect(created.ok).toBe(true);
  if (!created.roomCode || !created.playerId) throw new Error(created.error ?? 'no code');

  const b = await client();
  const joined = await emitAck<JoinAck>(b, 'join_room', { roomCode: created.roomCode });
  expect(joined.success).toBe(true);
  if (!joined.playerId) throw new Error(joined.message);

  return { a, b, code: created.roomCode, aId: created.playerId, bId: joined.playerId };
}

async function submitBoth(a: ClientSocket, b: ClientSocket): Promise<void> {
  expect(await emitAck<ActionAck>(a, 'submit_board', { ships: validFleet() })).toEqual({ ok: true });
  expect(await emitAck<ActionAck>(b, 'submit_board', { ships: validFleet() })).toEqual({ ok: true });
}

afterEach(async () => {
  for (const socket of clients) socket.disconnect();
  clients = [];
  await server?.close();
  server = null;
});

describe('rate limiting', () => {
  it('rejects the sixth create_room from one address within ten minutes', async () => {
    await boot();

    const results: CreateAck[] = [];
    for (let i = 0; i < 6; i++) {
      const socket = await client();
      results.push(await emitAck<CreateAck>(socket, 'create_room'));
    }

    expect(results.slice(0, 5).every((result) => result.ok)).toBe(true);
    expect(results[5]?.ok).toBe(false);
    expect(results[5]?.error).toMatch(/too many/i);
  });

  it('rejects an eleventh failed join attempt within a minute', async () => {
    await boot();
    const socket = await client();

    const attempts: JoinAck[] = [];
    for (let i = 0; i < 11; i++) {
      attempts.push(await emitAck<JoinAck>(socket, 'join_room', { roomCode: 'ZZZZZ' }));
    }

    expect(attempts.slice(0, 10).every((result) => !result.success)).toBe(true);
    expect(attempts[10]?.message).toMatch(/too many/i);
  });
});

describe('turn enforcement', () => {
  it('lets a player fire once per turn', async () => {
    await boot();
    const { a, b, code } = await pair();
    await submitBoth(a, b);

    expect(await emitAck<ActionAck>(a, 'fire_shot', { roomCode: code, x: 0, y: 0 })).toEqual({ ok: true });

    const premature = await emitAck<ActionAck>(a, 'fire_shot', { roomCode: code, x: 1, y: 1 });
    expect(premature.ok).toBe(false);
    expect(premature.error).toMatch(/not your turn/i);

    expect(await emitAck<ActionAck>(b, 'fire_shot', { roomCode: code, x: 1, y: 1 })).toEqual({ ok: true });
  });

  it('refuses shots before the battle starts', async () => {
    await boot();
    const a = await client();
    const created = await emitAck<CreateAck>(a, 'create_room');
    if (!created.roomCode) throw new Error('no code');

    const result = await emitAck<ActionAck>(a, 'fire_shot', { roomCode: created.roomCode, x: 0, y: 0 });
    expect(result.ok).toBe(false);
  });
});

describe('server-authoritative timers', () => {
  it('auto-places fleets when the placement clock runs out', async () => {
    await boot({ placementMs: 150 });
    const { code } = await pair();

    await waitUntil(() => server?.rooms.getRoom(code)?.state === 'PLAYING', 2_000);
    const room = server?.rooms.getRoom(code);
    expect(room?.players.every((player) => player.board !== null)).toBe(true);
  });

  it('fires for the active player and passes the turn when the clock runs out', async () => {
    await boot({ turnMs: 250 });
    const { a, b, code } = await pair();
    await submitBoth(a, b);

    await waitUntil(() => (server?.rooms.getRoom(code)?.log.length ?? 0) >= 1, 3_000);

    const room = server?.rooms.getRoom(code);
    expect(room?.log[0]?.by).toBe(0);
    expect(room?.turn).toBe(1);
  });

  it('deletes a stale WAITING room when the collector runs', async () => {
    await boot({ waitingTtlMs: 100 });
    const a = await client();
    const created = await emitAck<CreateAck>(a, 'create_room');
    if (!created.roomCode) throw new Error('no code');

    await sleep(150);
    server?.rooms.tick();

    expect(server?.rooms.getRoom(created.roomCode)).toBeUndefined();
  });
});

describe('information hiding over the wire', () => {
  it('sends the opponent only marks, never their fleet', async () => {
    await boot();
    const { a, b, code } = await pair();
    await submitBoth(a, b);

    const update = waitFor<RoomView>(b, 'room_update', (view) => view.log.length > 0);
    expect(await emitAck<ActionAck>(a, 'fire_shot', { roomCode: code, x: 0, y: 0 })).toEqual({ ok: true });

    const view = await update;
    const flat = view.opponentBoard?.cells.flat() ?? [];
    expect(flat).not.toContain('ship');
    expect(['unknown', 'miss', 'hit', 'sunk']).toContain(flat[0]);
    expect(view.opponentShips.every((ship) => ship.sunk || ship.cells === undefined)).toBe(true);

    const opponentWire = JSON.stringify({ board: view.opponentBoard, fleet: view.opponentShips });
    expect(opponentWire).not.toContain('"ship"');
    expect(opponentWire).not.toMatch(/"(hits|shots)":/);
    // No 100-cell fleet arrays: the opponent board is one flat grid of marks.
    expect(opponentWire.match(/\[/g)?.length ?? 0).toBeLessThan(20);
  });
});

describe('disconnect handling', () => {
  it('closes the room and tells the opponent after the grace period', async () => {
    await boot({ disconnectGraceMs: 120 });
    const { a, b, code } = await pair();

    const closed = waitFor<{ message: string }>(b, 'room_closed');
    a.disconnect();

    const { message } = await closed;
    expect(message).toMatch(/disconnected/i);
    expect(server?.rooms.getRoom(code)).toBeUndefined();
  });

  it('restores a player who re-enters the room code inside the grace window', async () => {
    await boot({ disconnectGraceMs: 3_000 });
    const { a, b, code, aId } = await pair();
    await submitBoth(a, b);

    a.disconnect();
    await sleep(50);

    const returning = await client();
    const rejoined = await emitAck<JoinAck>(returning, 'join_room', { roomCode: code });
    expect(rejoined.success).toBe(true);
    expect(rejoined.playerId).toBe(aId);
    expect(server?.rooms.getRoom(code)?.state).toBe('PLAYING');

    // The reclaimed seat is usable: player 0 still has the turn.
    expect(await emitAck<ActionAck>(returning, 'fire_shot', { roomCode: code, x: 0, y: 0 })).toEqual({ ok: true });
  });

  it('refuses reconnection once both players are offline, then closes the room', async () => {
    await boot({ disconnectGraceMs: 300 });
    const { a, b, code, aId } = await pair();

    a.disconnect();
    b.disconnect();
    await sleep(50);

    const returning = await client();
    const restored = await emitAck<JoinAck>(returning, 'reconnect_room', { roomCode: code, playerId: aId });
    expect(restored.success).toBe(false);
    expect(restored.message).toMatch(/both players disconnected/i);

    await waitUntil(() => server?.rooms.getRoom(code) === undefined, 1_500);
  });

  it('restores a player who reconnects inside the grace window', async () => {
    await boot({ disconnectGraceMs: 3_000 });
    const { a, code, aId } = await pair();

    a.disconnect();
    await sleep(50);

    const returning = await client();
    const restored = await emitAck<JoinAck>(returning, 'reconnect_room', { roomCode: code, playerId: aId });
    expect(restored.success).toBe(true);
    expect(server?.rooms.getRoom(code)?.players[0]?.connected).toBe(true);
  });
});
