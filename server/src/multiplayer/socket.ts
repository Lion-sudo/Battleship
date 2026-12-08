import type { Server, Socket } from 'socket.io';
import type { ShipPlacement } from '../game/types.js';
import { RateLimiter } from './rateLimiter.js';
import type { Room, RoomManager } from './roomManager.js';
import type { PublicStats, RoomView } from './types.js';

const CREATE_ROOM_LIMIT = 5;
const CREATE_ROOM_WINDOW_MS = 10 * 60_000;
const JOIN_FAILURE_LIMIT = 10;
const JOIN_FAILURE_WINDOW_MS = 60_000;

interface CreateAckPayload {
  ok: boolean;
  roomCode?: string;
  playerId?: string;
  error?: string;
}

interface JoinAckPayload {
  success: boolean;
  message: string;
  roomCode?: string;
  playerId?: string;
}

type CreateAck = (result: CreateAckPayload) => void;
type JoinAck = (result: JoinAckPayload) => void;
type ActionAck = (result: { ok: boolean; error?: string }) => void;

/** Best-effort client address. No proxy headers are trusted, by design. */
function clientIp(socket: Socket): string {
  return socket.handshake.address || 'unknown';
}

/**
 * Wires the multiplayer socket API onto an existing Socket.IO server. All state
 * lives in the RoomManager; this layer only authenticates the socket, applies
 * rate limits and forwards calls.
 */
export function registerMultiplayer(
  io: Server,
  rooms: RoomManager,
  limiters: { create: RateLimiter; join: RateLimiter } = {
    create: new RateLimiter(),
    join: new RateLimiter(),
  },
): { create: RateLimiter; join: RateLimiter } {
  const broadcastStats = () => {
    const payload: PublicStats = { activeRooms: rooms.getActiveRoomCount() };
    io.emit('public_stats', payload);
  };

  const publishRoom = (room: Room) => {
    for (const player of room.players) {
      if (!player.socketId) continue;
      const view = rooms.buildView(room, player.id);
      if (!view) continue;
      const target = io.sockets.sockets.get(player.socketId);
      if (!target) continue;
      target.emit('room_update', view satisfies RoomView);
      target.emit('turn_timer', {
        endsAt: room.state === 'PLAYING' ? room.turnEndsAt : null,
        turn: room.turn,
      });
    }
    broadcastStats();
  };

  const closeRoom = (code: string, message: string) => {
    const socketsInRoom = [...io.sockets.sockets.values()].filter(
      (socket) => socket.data.roomCode === code,
    );
    for (const socket of socketsInRoom) {
      socket.emit('room_closed', { message });
      socket.data.roomCode = undefined;
      socket.data.playerId = undefined;
    }
    broadcastStats();
  };

  rooms.setListeners({ onChange: publishRoom, onClose: closeRoom });

  io.on('connection', (socket) => {
    const attach = (playerId: string, code: string) => {
      socket.data.playerId = playerId;
      socket.data.roomCode = code;
    };

    socket.on('create_room', (ack?: CreateAck) => {
      if (typeof ack !== 'function') return;
      if (socket.data.playerId) {
        ack({ ok: false, error: 'You are already in a room.' });
        return;
      }

      const ip = clientIp(socket);
      if (!limiters.create.attempt(`create:${ip}`, CREATE_ROOM_LIMIT, CREATE_ROOM_WINDOW_MS)) {
        ack({ ok: false, error: 'Too many rooms created. Try again in a few minutes.' });
        return;
      }

      const result = rooms.createRoom(socket.id);
      if (!result.ok) {
        ack({ ok: false, error: result.error });
        return;
      }

      attach(result.playerId, result.code);
      ack({ ok: true, roomCode: result.code, playerId: result.playerId });
      broadcastStats();
    });

    socket.on('join_room', (payload: { roomCode?: unknown } = {}, ack?: JoinAck) => {
      if (typeof ack !== 'function') return;
      if (socket.data.playerId) {
        ack({ success: false, message: 'You are already in a room.' });
        return;
      }

      const ip = clientIp(socket);
      const key = `join:${ip}`;
      if (limiters.join.count(key, JOIN_FAILURE_WINDOW_MS) >= JOIN_FAILURE_LIMIT) {
        ack({ success: false, message: 'Too many failed join attempts. Wait a minute and try again.' });
        return;
      }

      const result = rooms.joinRoom(payload?.roomCode, socket.id);
      if (!result.ok) {
        limiters.join.attempt(key, JOIN_FAILURE_LIMIT, JOIN_FAILURE_WINDOW_MS);
        ack({ success: false, message: result.error });
        return;
      }

      limiters.join.reset(key);
      attach(result.playerId, result.code);
      ack({
        success: true,
        message: 'Joined the room.',
        roomCode: result.code,
        playerId: result.playerId,
      });
      broadcastStats();
    });

    socket.on('reconnect_room', (payload: { roomCode?: unknown; playerId?: unknown } = {}, ack?: JoinAck) => {
      if (typeof ack !== 'function') return;
      if (typeof payload.playerId !== 'string') {
        ack({ success: false, message: 'Missing player identity.' });
        return;
      }

      const result = rooms.reconnect(payload.playerId, payload.roomCode, socket.id);
      if (!result.ok) {
        ack({ success: false, message: result.error });
        return;
      }

      attach(payload.playerId, result.code);
      ack({ success: true, message: 'Reconnected.', roomCode: result.code, playerId: payload.playerId });
      broadcastStats();
    });

    socket.on('submit_board', (payload: { ships?: unknown } = {}, ack?: ActionAck) => {
      if (typeof ack !== 'function') return;
      const playerId = socket.data.playerId as string | undefined;
      if (!playerId) {
        ack({ ok: false, error: 'You are not in a room.' });
        return;
      }
      if (!Array.isArray(payload.ships)) {
        ack({ ok: false, error: 'Invalid fleet.' });
        return;
      }

      const result = rooms.submitBoard(playerId, payload.ships as ShipPlacement[]);
      ack(result);
      if (result.ok) broadcastStats();
    });

    socket.on('fire_shot', (payload: { roomCode?: unknown; x?: unknown; y?: unknown } = {}, ack?: ActionAck) => {
      if (typeof ack !== 'function') return;
      const playerId = socket.data.playerId as string | undefined;
      if (!playerId) {
        ack({ ok: false, error: 'You are not in a room.' });
        return;
      }

      const room = rooms.getRoomOfPlayer(playerId);
      if (!room || (typeof payload.roomCode === 'string' && payload.roomCode !== room.code)) {
        ack({ ok: false, error: 'You are not in that room.' });
        return;
      }

      // The wire format is { x, y }: x is the column, y is the row.
      const row = payload.y;
      const col = payload.x;
      if (!Number.isInteger(row) || !Number.isInteger(col)) {
        ack({ ok: false, error: 'Invalid shot coordinates.' });
        return;
      }

      ack(rooms.fireShot(playerId, row as number, col as number));
    });

    socket.on('leave_room', () => {
      const playerId = socket.data.playerId as string | undefined;
      if (!playerId) return;
      // Detach first so the leaver does not also receive the room_closed notice
      // that is meant for the player still in the room.
      socket.data.playerId = undefined;
      socket.data.roomCode = undefined;
      rooms.leaveRoom(playerId);
      broadcastStats();
    });

    socket.on('rematch', (ack?: ActionAck) => {
      if (typeof ack !== 'function') return;
      const playerId = socket.data.playerId as string | undefined;
      if (!playerId) {
        ack({ ok: false, error: 'You are not in a room.' });
        return;
      }
      ack(rooms.rematch(playerId));
    });

    socket.on('get_public_stats', (ack?: (stats: PublicStats) => void) => {
      const stats: PublicStats = { activeRooms: rooms.getActiveRoomCount() };
      if (typeof ack === 'function') ack(stats);
      socket.emit('public_stats', stats);
    });

    socket.on('disconnect', () => {
      rooms.handleDisconnect(socket.id);
      broadcastStats();
    });
  });

  return limiters;
}
