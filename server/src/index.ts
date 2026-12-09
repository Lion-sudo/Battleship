import { randomUUID } from 'node:crypto';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { Game, type ActionResult } from './game/game.js';
import { PLAYER_TURN_MS, type AiKind, type GameState, type ShipPlacement } from './game/types.js';
import { RoomManager } from './multiplayer/roomManager.js';
import { registerMultiplayer } from './multiplayer/socket.js';

const PORT = Number(process.env.PORT ?? 4000);
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

/** Artificial delay so the player can see their shot resolve before the AI replies. */
const AI_TURN_DELAY_MS = 700;

const app = express();
app.use(cors({ origin: CLIENT_ORIGINS }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, games: games.size, activeRooms: rooms.getActiveRoomCount(), uptime: Math.round(process.uptime()) });
});

app.get('/', (_req, res) => {
  res.type('text/plain').send('Battleship server is running. Connect with Socket.IO.');
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGINS, methods: ['GET', 'POST'] },
});

const games = new Map<string, Game>();

/** One pending timeout per game, covering whichever side is on the clock. */
const turnTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Private two-player rooms. Notification callbacks are installed below. */
const rooms = new RoomManager();

type Ack = (result: ActionResult) => void;

const isAiKind = (value: unknown): value is AiKind => value === 'random' || value === 'smart';

function clearTurnTimer(gameId: string) {
  const timer = turnTimers.get(gameId);
  if (!timer) return;
  clearTimeout(timer);
  turnTimers.delete(gameId);
}

function sendState(game: Game, socket: Socket) {
  if (socket.connected) socket.emit('game:update', game.getState() satisfies GameState);
}

/**
 * Drives the clock for whichever side is to act. The player gets
 * {@link PLAYER_TURN_MS}; if they do not fire in time a random shot is fired for
 * them. The AI replies after a short pause so the player can follow the log.
 */
function scheduleTurn(game: Game, socket: Socket) {
  clearTurnTimer(game.id);
  if (games.get(game.id) !== game || game.status !== 'playing') return;

  const isPlayer = game.turn === 'player';

  const timer = setTimeout(() => {
    turnTimers.delete(game.id);
    if (games.get(game.id) !== game) return;

    if (isPlayer) game.playerFireRandom();
    else game.aiFire();

    sendState(game, socket);
    scheduleTurn(game, socket);
  }, isPlayer ? PLAYER_TURN_MS : AI_TURN_DELAY_MS);

  turnTimers.set(game.id, timer);
}

const limiters = registerMultiplayer(io, rooms);

/**
 * Housekeeping: drop stale WAITING/FINISHED rooms and prune rate-limit buckets.
 * PLACING and PLAYING rooms are untouched — their own timers keep the game moving.
 * Runs frequently so the finished-room countdown clients see matches the cleanup.
 */
const housekeeping = setInterval(() => {
  rooms.tick();
  limiters.create.sweep(10 * 60_000);
  limiters.join.sweep(60_000);
}, 5_000);
housekeeping.unref();

/** Keep the menu's "active rooms" counter fresh even when nothing changes. */
const statsBroadcast = setInterval(() => {
  io.emit('public_stats', { activeRooms: rooms.getActiveRoomCount() });
}, 10_000);
statsBroadcast.unref();

io.on('connection', (socket) => {
  let gameId: string | null = null;

  socket.on('game:create', (payload: unknown, reply?: Ack) => {
    // The opponent choice travels with the request; no payload still means random.
    const ack = typeof payload === 'function' ? (payload as Ack) : reply;
    if (typeof ack !== 'function') return;
    const aiKind =
      payload && typeof payload === 'object' && isAiKind((payload as { aiKind?: unknown }).aiKind)
        ? ((payload as { aiKind: AiKind }).aiKind)
        : 'random';

    if (gameId) {
      clearTurnTimer(gameId);
      games.delete(gameId);
    }
    const game = new Game(randomUUID(), aiKind);
    games.set(game.id, game);
    gameId = game.id;

    ack({ ok: true, state: game.getState() });
  });

  socket.on(
    'game:place-fleet',
    (payload: { gameId?: unknown; ships?: unknown }, ack: Ack) => {
      if (typeof ack !== 'function') return;

      const game = typeof payload?.gameId === 'string' ? games.get(payload.gameId) : undefined;
      if (!game) {
        ack({ ok: false, error: 'Game not found. Start a new game.' });
        return;
      }

      if (!Array.isArray(payload.ships)) {
        ack({ ok: false, error: 'Invalid fleet.' });
        return;
      }

      const result = game.placeFleet(payload.ships as ShipPlacement[]);
      ack(result);
      if (result.ok) scheduleTurn(game, socket);
    },
  );

  socket.on(
    'game:fire',
    (payload: { gameId?: unknown; row?: unknown; col?: unknown }, ack: Ack) => {
      if (typeof ack !== 'function') return;

      const game = typeof payload?.gameId === 'string' ? games.get(payload.gameId) : undefined;
      if (!game) {
        ack({ ok: false, error: 'Game not found. Start a new game.' });
        return;
      }

      const { row, col } = payload;
      if (!Number.isInteger(row) || !Number.isInteger(col)) {
        ack({ ok: false, error: 'Invalid shot coordinates.' });
        return;
      }

      clearTurnTimer(game.id);
      const result = game.playerFire(row as number, col as number);
      ack(result);
      if (!result.ok || game.status !== 'playing') return;

      // Server-authoritative reply. Kept inside the socket so a disconnected
      // player's game is discarded rather than resolved.
      scheduleTurn(game, socket);
    },
  );

  // Leaving a game for the menu drops it server-side so its timers stop and no
  // further updates reach the player.
  socket.on('game:quit', (payload: { gameId?: unknown } = {}) => {
    if (!gameId || payload.gameId !== gameId) return;
    clearTurnTimer(gameId);
    games.delete(gameId);
    gameId = null;
  });

  socket.on('disconnect', () => {
    if (!gameId) return;
    clearTurnTimer(gameId);
    games.delete(gameId);
  });
});

server.listen(PORT, () => {
  console.log(`Battleship server listening on http://localhost:${PORT}`);
  console.log(`Allowed client origins: ${CLIENT_ORIGINS.join(', ')}`);
});
