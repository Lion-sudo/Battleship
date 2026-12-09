import type { EnemyCell, EnemyShipView, OwnCell, ShipView, ShotResult } from '../game/types.js';

/** Authoritative room lifecycle. */
export type RoomState = 'WAITING' | 'PLACING' | 'PLAYING' | 'FINISHED';

/** A shot as stored server-side; `by` is the player's slot index (0 or 1). */
export interface StoredLogEntry {
  by: 0 | 1;
  row: number;
  col: number;
  result: ShotResult;
  /** Set when the shot sank a ship. */
  ship?: string;
}

/** A shot as sent to one client. The opponent is only ever named, never identified further. */
export interface MultiplayerLogEntry {
  by: 'you' | 'opponent';
  row: number;
  col: number;
  result: ShotResult;
  ship?: string;
}

export interface PlayerSummary {
  connected: boolean;
  placed: boolean;
}

/**
 * Everything one client is allowed to know about its room. The opponent's ship
 * coordinates are only ever included once a ship has been sunk.
 */
export interface RoomView {
  code: string;
  state: RoomState;
  /** This client's slot, 0 or 1. */
  you: 0 | 1;
  players: [PlayerSummary, PlayerSummary | null];
  turn: 0 | 1 | null;
  turnEndsAt: number | null;
  placementEndsAt: number | null;
  /** When an empty WAITING room is garbage-collected. */
  waitingEndsAt: number | null;
  /** When a FINISHED room is garbage-collected; null in every other state. */
  finishedEndsAt: number | null;
  /** When a disconnected player is removed and the room closes; null if nobody is offline. */
  reconnectEndsAt: number | null;
  /** Each side's rematch request; only meaningful while FINISHED. */
  rematch: { you: boolean; opponent: boolean };
  yourBoard: { size: number; cells: OwnCell[][] } | null;
  opponentBoard: { size: number; cells: EnemyCell[][] } | null;
  yourShips: ShipView[];
  opponentShips: EnemyShipView[];
  log: MultiplayerLogEntry[];
  winner: 0 | 1 | null;
  youWon: boolean | null;
}

export interface PublicStats {
  activeRooms: number;
}
