import { randomUUID } from 'node:crypto';
import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { Game, type ActionResult } from './game/game.js';
import type { GameState, ShipPlacement } from './game/types.js';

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
  res.json({ ok: true, games: games.size, uptime: Math.round(process.uptime()) });
});

app.get('/', (_req, res) => {
  res.type('text/plain').send('Battleship server is running. Connect with Socket.IO.');
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGINS, methods: ['GET', 'POST'] },
});

const games = new Map<string, Game>();

type Ack = (result: ActionResult) => void;

io.on('connection', (socket) => {
  let gameId: string | null = null;

  socket.on('game:create', (ack: Ack) => {
    if (typeof ack !== 'function') return;

    if (gameId) games.delete(gameId);
    const game = new Game(randomUUID());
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

      ack(game.placeFleet(payload.ships as ShipPlacement[]));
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

      const result = game.playerFire(row as number, col as number);
      ack(result);
      if (!result.ok || game.status !== 'playing') return;

      // Server-authoritative AI reply. Kept inside the socket so a disconnected
      // player's game is discarded rather than resolved.
      setTimeout(() => {
        if (games.get(game.id) !== game) return;
        game.aiFire();
        if (socket.connected) {
          socket.emit('game:update', game.getState() satisfies GameState);
        }
      }, AI_TURN_DELAY_MS);
    },
  );

  socket.on('disconnect', () => {
    if (gameId) games.delete(gameId);
  });
});

server.listen(PORT, () => {
  console.log(`Battleship server listening on http://localhost:${PORT}`);
  console.log(`Allowed client origins: ${CLIENT_ORIGINS.join(', ')}`);
});
