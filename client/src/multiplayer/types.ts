import type {
  EnemyCell,
  EnemyShipView,
  OwnCell,
  ShipPlacement,
  ShipView,
  ShotResult,
} from '../types';

export type RoomState = 'WAITING' | 'PLACING' | 'PLAYING' | 'FINISHED';

export interface PlayerSummary {
  connected: boolean;
  placed: boolean;
}

export interface MultiplayerLogEntry {
  by: 'you' | 'opponent';
  row: number;
  col: number;
  result: ShotResult;
  ship?: string;
}

/** Mirror of the server's per-player room view. */
export interface RoomView {
  code: string;
  state: RoomState;
  you: 0 | 1;
  players: [PlayerSummary, PlayerSummary | null];
  turn: 0 | 1 | null;
  turnEndsAt: number | null;
  placementEndsAt: number | null;
  waitingEndsAt: number | null;
  finishedEndsAt: number | null;
  reconnectEndsAt: number | null;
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

export interface CreateAck {
  ok: boolean;
  roomCode?: string;
  playerId?: string;
  error?: string;
}

export interface JoinAck {
  success: boolean;
  message: string;
  roomCode?: string;
  playerId?: string;
}

export interface ActionAck {
  ok: boolean;
  error?: string;
}

export interface TurnTimerPayload {
  endsAt: number | null;
  turn: 0 | 1 | null;
}

export interface SubmitBoardPayload {
  ships: ShipPlacement[];
}
