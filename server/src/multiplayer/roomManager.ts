import { randomUUID } from 'node:crypto';
import { Board, buildFleet } from '../game/board.js';
import {
  BOARD_SIZE,
  type Coord,
  type EnemyCell,
  type EnemyShipView,
  type OwnCell,
  type ShipPlacement,
  type ShipView,
} from '../game/types.js';
import { generateRoomCode, normalizeRoomCode } from './codes.js';
import type {
  MultiplayerLogEntry,
  RoomState,
  RoomView,
  StoredLogEntry,
} from './types.js';

/** All the clocks of a room, injectable so tests can run them fast. */
export interface RoomTimings {
  placementMs: number;
  turnMs: number;
  waitingTtlMs: number;
  finishedTtlMs: number;
  disconnectGraceMs: number;
}

export const DEFAULT_TIMINGS: RoomTimings = {
  placementMs: 60_000,
  turnMs: 10_000,
  waitingTtlMs: 2 * 60_000,
  finishedTtlMs: 60_000,
  disconnectGraceMs: 30_000,
};

export interface PlayerSlot {
  /** Stable across reconnects; the client keeps it in session storage. */
  id: string;
  socketId: string | null;
  connected: boolean;
  /** Null until the player's fleet is submitted (or auto-placed). */
  board: Board | null;
  /** Only set outside FINISHED; finished rooms keep their own cleanup timer. */
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  /**
   * When a disconnected player expires. In FINISHED this is the room's original
   * cleanup deadline, so reconnecting cannot extend the room.
   */
  disconnectEndsAt: number | null;
}

export interface Room {
  code: string;
  state: RoomState;
  createdAt: number;
  lastActivity: number;
  /** One player while WAITING, two from PLACING onwards. */
  players: PlayerSlot[];
  turn: 0 | 1 | null;
  turnEndsAt: number | null;
  placementEndsAt: number | null;
  winner: 0 | 1 | null;
  log: StoredLogEntry[];
  /** Rematch requests after FINISHED, indexed by player slot. */
  rematchVotes: [boolean, boolean];
  timers: {
    placement: ReturnType<typeof setTimeout> | null;
    turn: ReturnType<typeof setTimeout> | null;
  };
}

export interface RoomManagerOptions {
  now?: () => number;
  timings?: Partial<RoomTimings>;
  /** Called whenever a room changed and its clients should receive a new view. */
  onChange?: (room: Room) => void;
  /** Called when a room is destroyed; clients still attached get the message. */
  onClose?: (code: string, message: string) => void;
}

export type CreateResult =
  | { ok: true; code: string; playerId: string }
  | { ok: false; error: string };

export type JoinResult =
  | { ok: true; code: string; playerId: string }
  | { ok: false; error: string };

export type ActionError = { ok: false; error: string };
export type ActionOk = { ok: true };

const emptyActionError = (error: string): ActionError => ({ ok: false, error });

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  /** playerId -> room code. */
  private readonly playerRooms = new Map<string, string>();
  /** socketId -> playerId, for disconnect handling. */
  private readonly socketPlayers = new Map<string, string>();

  private readonly now: () => number;
  readonly timings: RoomTimings;
  private onChange: (room: Room) => void;
  private onClose: (code: string, message: string) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.now = options.now ?? Date.now;
    this.timings = { ...DEFAULT_TIMINGS, ...options.timings };
    this.onChange = options.onChange ?? (() => {});
    this.onClose = options.onClose ?? (() => {});
  }

  /**
   * Replace the notification callbacks. The socket layer sets these once it has
   * created its broadcast helpers; tests can pass them through the constructor
   * or ignore them entirely.
   */
  setListeners(listeners: { onChange?: (room: Room) => void; onClose?: (code: string, message: string) => void }): void {
    if (listeners.onChange) this.onChange = listeners.onChange;
    if (listeners.onClose) this.onClose = listeners.onClose;
  }

  /** Number of rooms that are not FINISHED — what the menu counter shows. */
  getActiveRoomCount(): number {
    let count = 0;
    for (const room of this.rooms.values()) if (room.state !== 'FINISHED') count += 1;
    return count;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  getRoomOfPlayer(playerId: string): Room | undefined {
    const code = this.playerRooms.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  getPlayerIdForSocket(socketId: string): string | undefined {
    return this.socketPlayers.get(socketId);
  }

  createRoom(socketId: string): CreateResult {
    const code = generateRoomCode((candidate) => this.rooms.has(candidate));
    const player = this.newPlayer(socketId);
    const now = this.now();

    const room: Room = {
      code,
      state: 'WAITING',
      createdAt: now,
      lastActivity: now,
      players: [player],
      turn: null,
      turnEndsAt: null,
      placementEndsAt: null,
      winner: null,
      log: [],
      rematchVotes: [false, false],
      timers: { placement: null, turn: null },
    };

    this.rooms.set(code, room);
    this.playerRooms.set(player.id, code);

    this.onChange(room);
    return { ok: true, code, playerId: player.id };
  }

  joinRoom(codeInput: unknown, socketId: string): JoinResult {
    const code = normalizeRoomCode(codeInput);
    if (!code) return { ok: false, error: 'That room code is not valid.' };

    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'No room with that code.' };

    // A player whose session identity is gone (new tab, cleared storage, a
    // client reconnect that failed) reclaims their held seat by entering the
    // room code again while the disconnect grace timer is still running.
    if (room.state !== 'WAITING') {
      const held = room.players.filter(
        (player) => !player.connected && player.disconnectEndsAt !== null,
      );
      if (held.length !== 1) {
        return { ok: false, error: 'That room is no longer accepting players.' };
      }

      const player = held[0] as PlayerSlot;
      this.attachSocket(room, player, socketId);
      this.onChange(room);
      return { ok: true, code, playerId: player.id };
    }

    if (room.players.length >= 2) return { ok: false, error: 'That room is full.' };

    const player = this.newPlayer(socketId);
    room.players.push(player);
    this.playerRooms.set(player.id, code);

    room.state = 'PLACING';
    room.lastActivity = this.now();
    room.placementEndsAt = room.lastActivity + this.timings.placementMs;
    this.startPlacementTimer(room);

    this.onChange(room);
    return { ok: true, code, playerId: player.id };
  }

  submitBoard(playerId: string, placements: ShipPlacement[]): ActionOk | ActionError {
    const room = this.getRoomOfPlayer(playerId);
    if (!room) return emptyActionError('You are not in a room.');

    const index = room.players.findIndex((player) => player.id === playerId);
    if (index < 0) return emptyActionError('You are not in this room.');
    if (room.state !== 'PLACING') return emptyActionError('The placement phase is over.');

    const player = room.players[index] as PlayerSlot;
    if (player.board) return emptyActionError('Your fleet is already submitted.');

    const fleet = buildFleet(placements);
    if (!fleet.ok) return emptyActionError(fleet.error);

    player.board = new Board(fleet.ships);
    room.lastActivity = this.now();
    this.maybeStartPlaying(room);
    this.onChange(room);
    return { ok: true };
  }

  fireShot(playerId: string, row: number, col: number): ActionOk | ActionError {
    const room = this.getRoomOfPlayer(playerId);
    if (!room) return emptyActionError('You are not in a room.');
    if (room.state !== 'PLAYING') return emptyActionError('The battle has not started yet.');

    const index = room.players.findIndex((player) => player.id === playerId);
    if (index < 0) return emptyActionError('You are not in this room.');
    if (room.turn !== index) return emptyActionError('Not your turn.');

    if (!Number.isInteger(row) || !Number.isInteger(col)) {
      return emptyActionError('Invalid shot coordinates.');
    }
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
      return emptyActionError('That shot is outside the board.');
    }

    const opponentBoard = room.players[1 - index]?.board;
    if (!opponentBoard) return emptyActionError('Your opponent is not ready.');
    if (opponentBoard.isShot(row, col)) return emptyActionError('You already fired at that cell.');

    this.applyShot(room, index as 0 | 1, row, col);
    this.onChange(room);
    return { ok: true };
  }

  /**
   * Vote for another game. A rematch only starts once both players have asked
   * for one, so the first click leaves the room FINISHED and shows the waiting
   * player the remaining room lifetime.
   */
  rematch(playerId: string): ActionOk | ActionError {
    const room = this.getRoomOfPlayer(playerId);
    if (!room) return emptyActionError('You are not in a room.');
    if (room.state !== 'FINISHED') return emptyActionError('The game is still in progress.');

    const index = room.players.findIndex((player) => player.id === playerId);
    if (index < 0) return emptyActionError('You are not in this room.');
    if (room.players.length < 2) return emptyActionError('Your opponent is gone.');

    const opponent = room.players[1 - index];
    if (!opponent?.connected) return emptyActionError('Your opponent has disconnected.');

    const slot = index as 0 | 1;
    if (room.rematchVotes[slot]) return { ok: true };

    room.rematchVotes[slot] = true;
    room.lastActivity = this.now();

    if (!room.rematchVotes.every(Boolean)) {
      this.onChange(room);
      return { ok: true };
    }

    this.clearPlacementTimer(room);
    this.clearTurnTimer(room);

    for (const player of room.players) {
      player.board = null;
    }
    room.state = 'PLACING';
    room.turn = null;
    room.turnEndsAt = null;
    room.winner = null;
    room.log = [];
    room.rematchVotes = [false, false];
    room.lastActivity = this.now();
    room.placementEndsAt = room.lastActivity + this.timings.placementMs;
    this.startPlacementTimer(room);

    this.onChange(room);
    return { ok: true };
  }

  leaveRoom(playerId: string): void {
    const room = this.getRoomOfPlayer(playerId);
    if (!room) return;
    this.destroyRoom(room, 'Your opponent left the room.');
  }

  /** Marks the player offline and starts the reconnect grace timer. */
  handleDisconnect(socketId: string): string | null {
    const playerId = this.socketPlayers.get(socketId);
    if (!playerId) return null;
    this.socketPlayers.delete(socketId);

    const room = this.getRoomOfPlayer(playerId);
    if (!room) {
      this.playerRooms.delete(playerId);
      return null;
    }

    const player = room.players.find((candidate) => candidate.id === playerId);
    if (!player) {
      this.playerRooms.delete(playerId);
      return null;
    }

    player.connected = false;
    player.socketId = null;
    this.clearDisconnectTimer(player);
    // A player who left should not leave a stale rematch request behind.
    const slot = room.players.indexOf(player) as 0 | 1;
    if (room.rematchVotes[slot]) room.rematchVotes[slot] = false;

    if (room.state === 'FINISHED') {
      // The finished-room cleanup deadline is the only timer that closes the
      // room. A disconnect must not add an earlier one, and reconnecting must
      // not push the original deadline out.
      player.disconnectEndsAt = room.lastActivity + this.timings.finishedTtlMs;
    } else {
      player.disconnectEndsAt = this.now() + this.timings.disconnectGraceMs;
      player.disconnectTimer = setTimeout(() => {
        player.disconnectTimer = null;
        const live = this.getRoomOfPlayer(playerId);
        if (!live) return;
        this.destroyRoom(live, 'Your opponent disconnected and did not return.');
      }, this.timings.disconnectGraceMs);
      player.disconnectTimer.unref?.();
      room.lastActivity = this.now();
    }

    this.onChange(room);
    return room.code;
  }

  /** Re-attaches a player to their room inside the grace window. */
  reconnect(playerId: string, codeInput: unknown, socketId: string): ActionError | { ok: true; code: string } {
    const code = normalizeRoomCode(codeInput);
    if (!code) return emptyActionError('That room code is not valid.');

    const room = this.rooms.get(code);
    if (!room) return emptyActionError('That room no longer exists.');

    const player = room.players.find((candidate) => candidate.id === playerId);
    if (!player) return emptyActionError('You are not in that room.');

    // Once nobody is connected the game is abandoned: seats are not handed
    // back, and the pending grace timer (started by the first disconnect)
    // removes the room. A player who is still connected may reconnect the
    // other one's seat, so a lost socket alone is not fatal.
    if (room.players.length > 1 && room.players.every((candidate) => !candidate.connected)) {
      return emptyActionError('Both players disconnected; that game has ended.');
    }

    this.attachSocket(room, player, socketId);
    this.onChange(room);
    return { ok: true, code };
  }

  /** Room view for one player; never includes the opponent's unsunk ship cells. */
  buildView(room: Room, playerId: string): RoomView | null {
    const index = room.players.findIndex((player) => player.id === playerId);
    if (index < 0) return null;
    const me = room.players[index] as PlayerSlot;
    const opponent = room.players[1 - index] ?? null;

    const yourShips: ShipView[] = me.board
      ? me.board.ships.map((ship) => ({
          name: ship.name,
          length: ship.length,
          sunk: me.board!.isSunk(ship),
          cells: ship.cells,
        }))
      : [];

    const opponentShips: EnemyShipView[] = opponent?.board
      ? opponent.board.ships.map((ship) => {
          const sunk = opponent.board!.isSunk(ship);
          return {
            name: ship.name,
            length: ship.length,
            sunk,
            ...(sunk ? { cells: ship.cells } : {}),
          };
        })
      : [];

    const log: MultiplayerLogEntry[] = room.log.map((entry) => ({
      by: entry.by === index ? 'you' : 'opponent',
      row: entry.row,
      col: entry.col,
      result: entry.result,
      ...(entry.ship ? { ship: entry.ship } : {}),
    }));

    return {
      code: room.code,
      state: room.state,
      you: index as 0 | 1,
      // Slot order is room order, never rotated: [0] is player 0 and [1] is player 1.
      players: [
        {
          connected: (room.players[0] as PlayerSlot).connected,
          placed: Boolean((room.players[0] as PlayerSlot).board),
        },
        room.players[1]
          ? {
              connected: (room.players[1] as PlayerSlot).connected,
              placed: Boolean((room.players[1] as PlayerSlot).board),
            }
          : null,
      ],
      turn: room.turn,
      turnEndsAt: room.turnEndsAt,
      placementEndsAt: room.placementEndsAt,
      waitingEndsAt: room.state === 'WAITING' ? room.createdAt + this.timings.waitingTtlMs : null,
      finishedEndsAt:
        room.state === 'FINISHED' ? room.lastActivity + this.timings.finishedTtlMs : null,
      reconnectEndsAt: room.players.find((player) => !player.connected)?.disconnectEndsAt ?? null,
      rematch: {
        you: room.rematchVotes[index] ?? false,
        opponent: room.rematchVotes[1 - index] ?? false,
      },
      yourBoard: me.board ? { size: BOARD_SIZE, cells: buildOwnCells(me.board) } : null,
      opponentBoard: opponent?.board
        ? { size: BOARD_SIZE, cells: buildEnemyCells(opponent.board) }
        : null,
      yourShips,
      opponentShips,
      log,
      winner: room.winner,
      youWon: room.winner === null ? null : room.winner === index,
    };
  }

  /**
   * Garbage collector, run on an interval. WAITING rooms that nobody joined and
   * FINISHED rooms nobody is looking at are dropped; PLACING and PLAYING rooms
   * are kept alive because their own timers keep the game moving.
   */
  tick(): void {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      if (room.state === 'WAITING' && now - room.createdAt > this.timings.waitingTtlMs) {
        this.destroyRoom(room, 'This room expired because no opponent joined.');
      } else if (room.state === 'FINISHED' && now - room.lastActivity > this.timings.finishedTtlMs) {
        this.destroyRoom(room, 'That room has closed.');
      }
    }
  }

  /** Test/teardown helper: drop everything and stop every timer. */
  clear(): void {
    for (const room of [...this.rooms.values()]) this.destroyRoom(room, 'Server shutting down.', true);
    this.playerRooms.clear();
    this.socketPlayers.clear();
  }

  /** Points a live socket at an existing seat, cancelling any grace timer. */
  private attachSocket(room: Room, player: PlayerSlot, socketId: string): void {
    if (player.socketId) this.socketPlayers.delete(player.socketId);
    this.clearDisconnectTimer(player);
    player.socketId = socketId;
    player.connected = true;
    this.socketPlayers.set(socketId, player.id);
    this.playerRooms.set(player.id, room.code);
    // A reconnect during a finished room must not extend its cleanup deadline.
    if (room.state !== 'FINISHED') room.lastActivity = this.now();
  }

  private newPlayer(socketId: string): PlayerSlot {
    const player: PlayerSlot = {
      id: randomUUID(),
      socketId,
      connected: true,
      board: null,
      disconnectTimer: null,
      disconnectEndsAt: null,
    };
    this.socketPlayers.set(socketId, player.id);
    return player;
  }

  private applyShot(room: Room, shooter: 0 | 1, row: number, col: number): void {
    const opponentIndex = (1 - shooter) as 0 | 1;
    const board = room.players[opponentIndex]?.board;
    if (!board) return;

    const { result, ship } = board.fire(row, col);
    room.log.push({
      by: shooter,
      row,
      col,
      result,
      ...(result === 'sunk' && ship ? { ship: ship.name } : {}),
    });
    room.lastActivity = this.now();

    if (board.allSunk) {
      this.clearTurnTimer(room);
      room.state = 'FINISHED';
      room.winner = shooter;
      room.turn = null;
      room.turnEndsAt = null;
      // Whatever happened during play, a finished room is closed only by its
      // own cleanup deadline. Replace any shorter disconnect timer still armed.
      for (const player of room.players) {
        if (player.connected) continue;
        this.clearDisconnectTimer(player);
        player.disconnectEndsAt = room.lastActivity + this.timings.finishedTtlMs;
      }
      return;
    }

    this.startTurn(room, opponentIndex);
  }

  private startTurn(room: Room, turn: 0 | 1): void {
    this.clearTurnTimer(room);
    room.turn = turn;
    room.turnEndsAt = this.now() + this.timings.turnMs;
    // A finished or paused room must not fire on its own.
    if (room.state !== 'PLAYING') return;

    room.timers.turn = setTimeout(() => {
      room.timers.turn = null;
      if (this.rooms.get(room.code) !== room || room.state !== 'PLAYING' || room.turn === null) return;
      this.autoFire(room, room.turn);
      this.onChange(room);
    }, this.timings.turnMs);
    room.timers.turn.unref?.();
  }

  /** Fires for a player who let the clock run out, using a random untried cell. */
  private autoFire(room: Room, shooter: 0 | 1): void {
    const opponentBoard = room.players[1 - shooter]?.board;
    if (!opponentBoard) return;
    const candidates = opponentBoard.untriedCells();
    if (candidates.length === 0) return;
    const target = candidates[Math.floor(Math.random() * candidates.length)] as Coord;
    this.applyShot(room, shooter, target.row, target.col);
  }

  private maybeStartPlaying(room: Room): void {
    if (room.state !== 'PLACING') return;
    if (room.players.length < 2) return;
    if (!room.players.every((player) => player.board)) return;

    this.clearPlacementTimer(room);
    room.state = 'PLAYING';
    room.winner = null;
    room.lastActivity = this.now();
    room.placementEndsAt = null;
    room.rematchVotes = [false, false];
    this.startTurn(room, 0);
  }

  private startPlacementTimer(room: Room): void {
    this.clearPlacementTimer(room);
    room.timers.placement = setTimeout(() => {
      room.timers.placement = null;
      if (this.rooms.get(room.code) !== room || room.state !== 'PLACING') return;

      // Anyone still placing gets a random fleet so the battle can begin.
      for (const player of room.players) {
        if (!player.board) player.board = Board.random();
      }
      this.maybeStartPlaying(room);
      this.onChange(room);
    }, this.timings.placementMs);
    room.timers.placement.unref?.();
  }

  private clearPlacementTimer(room: Room): void {
    if (room.timers.placement) {
      clearTimeout(room.timers.placement);
      room.timers.placement = null;
    }
  }

  private clearTurnTimer(room: Room): void {
    if (room.timers.turn) {
      clearTimeout(room.timers.turn);
      room.timers.turn = null;
    }
  }

  private clearDisconnectTimer(player: PlayerSlot): void {
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    player.disconnectEndsAt = null;
  }

  private destroyRoom(room: Room, message: string, quiet = false): void {
    if (this.rooms.get(room.code) !== room) return;
    this.rooms.delete(room.code);
    this.clearPlacementTimer(room);
    this.clearTurnTimer(room);

    for (const player of room.players) {
      this.playerRooms.delete(player.id);
      this.clearDisconnectTimer(player);
      if (player.socketId) this.socketPlayers.delete(player.socketId);
      player.socketId = null;
      player.connected = false;
    }

    if (!quiet) this.onClose(room.code, message);
  }
}

/** Own board: your ships, plus which of them have been hit or sunk. */
function buildOwnCells(board: Board): OwnCell[][] {
  const cells: OwnCell[][] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    const line: OwnCell[] = [];
    for (let col = 0; col < BOARD_SIZE; col++) {
      const ship = board.shipAt(row, col);
      const shot = board.isShot(row, col);
      if (ship) line.push(board.isSunk(ship) ? 'sunk' : shot ? 'hit' : 'ship');
      else line.push(shot ? 'miss' : 'empty');
    }
    cells.push(line);
  }
  return cells;
}

/**
 * Opponent board: only water, misses, hits and clearly sunk hulls. An afloat
 * ship is indistinguishable from empty water, so no coordinates leak.
 */
function buildEnemyCells(board: Board): EnemyCell[][] {
  const cells: EnemyCell[][] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    const line: EnemyCell[] = [];
    for (let col = 0; col < BOARD_SIZE; col++) {
      const ship = board.shipAt(row, col);
      const shot = board.isShot(row, col);
      if (ship && board.isSunk(ship)) line.push('sunk');
      else if (shot) line.push(ship ? 'hit' : 'miss');
      else line.push('unknown');
    }
    cells.push(line);
  }
  return cells;
}
