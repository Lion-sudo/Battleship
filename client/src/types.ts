export type ShotResult = 'miss' | 'hit' | 'sunk';
export type GameStatus = 'playing' | 'won' | 'lost';
export type Turn = 'player' | 'ai' | 'over';
export type OwnCell = 'empty' | 'ship' | 'hit' | 'miss';
export type EnemyCell = 'unknown' | 'miss' | 'hit' | 'sunk';

export interface Coord {
  row: number;
  col: number;
}

export interface ShipView {
  name: string;
  length: number;
  sunk: boolean;
}

export interface EnemyShipView extends ShipView {
  cells?: Coord[];
}

export interface LogEntry {
  by: 'player' | 'ai';
  row: number;
  col: number;
  result: ShotResult;
  ship?: string;
}

export interface GameState {
  id: string;
  status: GameStatus;
  turn: Turn;
  playerBoard: { size: number; cells: OwnCell[][] };
  enemyBoard: { size: number; cells: EnemyCell[][] };
  playerShips: ShipView[];
  enemyShips: EnemyShipView[];
  log: LogEntry[];
}

export interface ActionResult {
  ok: boolean;
  state?: GameState;
  error?: string;
}
