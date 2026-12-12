import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { FLEET, type ShipPlacement } from '../src/game/types.js';
import { RoomManager, type RoomTimings } from '../src/multiplayer/roomManager.js';
import { registerMultiplayer } from '../src/multiplayer/socket.js';

export interface TestServer {
  httpServer: HttpServer;
  io: Server;
  rooms: RoomManager;
  port: number;
  close: () => Promise<void>;
}

/** Boots a throwaway Socket.IO server on an ephemeral port. */
export async function startServer(timings: Partial<RoomTimings> = {}): Promise<TestServer> {
  const httpServer = createServer();
  const io = new Server(httpServer);
  const rooms = new RoomManager({ timings });
  registerMultiplayer(io, rooms);

  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const port = (httpServer.address() as AddressInfo).port;

  return {
    httpServer,
    io,
    rooms,
    port,
    close: () =>
      new Promise<void>((resolve) => {
        rooms.clear();
        io.close(() => resolve());
      }),
  };
}

export function connect(port: number): Promise<ClientSocket> {
  const socket = connectClient(`http://127.0.0.1:${port}`, {
    transports: ['websocket'],
    forceNew: true,
  });
  if (socket.connected) return Promise.resolve(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

/** Emit an event and resolve with its callback payload. */
export function emitAck<T>(socket: ClientSocket, event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve) => {
    if (payload === undefined) {
      (socket.emit as (event: string, ack: (value: T) => void) => void)(event, resolve);
    } else {
      (socket.emit as (event: string, payload: unknown, ack: (value: T) => void) => void)(
        event,
        payload,
        resolve,
      );
    }
  });
}

export function waitFor<T>(
  socket: ClientSocket,
  event: string,
  predicate: (value: T) => boolean = () => true,
): Promise<T> {
  return new Promise((resolve) => {
    const listener = (value: T) => {
      if (!predicate(value)) return;
      socket.off(event, listener as (...args: unknown[]) => void);
      resolve(value);
    };
    socket.on(event, listener as (...args: unknown[]) => void);
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Waits until `check` is truthy, or rejects after the timeout. */
export async function waitUntil(check: () => boolean, timeoutMs = 3_000, stepMs = 20): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return;
    await sleep(stepMs);
  }
  throw new Error('Condition was not met before the timeout');
}

/** Standard fleet laid out across consecutive rows so the board is always legal. */
export function validFleet(): ShipPlacement[] {
  return FLEET.map((spec, index) => ({
    name: spec.name,
    row: index,
    col: 0,
    orientation: 'horizontal' as const,
  }));
}
