export type ShotResult = 'miss' | 'hit' | 'sunk';
export type GameStatus = 'placing' | 'playing' | 'won' | 'lost';
/** Mirrors the server's opponent choice. */
export type AiKind = 'random' | 'smart';
export type Orientation = 'horizontal' | 'vertical';
export const BOARD_SIZE = 10;

/** Mirrors the server fleet: largest ship first. */
export const FLEET = [
  { name: 'Carrier', length: 5 },
  { name: 'Battleship', length: 4 },
  { name: 'Cruiser', length: 3 },
  { name: 'Submarine', length: 3 },
  { name: 'Destroyer', length: 2 },
];

export interface ShipPlacement {
  name: string;
  row: number;
  col: number;
  orientation: Orientation;
}
export type Turn = 'player' | 'ai' | 'over';
export type OwnCell = 'empty' | 'ship' | 'hit' | 'miss' | 'sunk';
export type EnemyCell = 'unknown' | 'miss' | 'hit' | 'sunk';

export interface Coord {
  row: number;
  col: number;
}

export interface ShipView {
  name: string;
  length: number;
  sunk: boolean;
  /** Hull coordinates. Always sent for your own ships; for enemy ships only once sunk. */
  cells?: Coord[];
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
  aiKind: AiKind;
  status: GameStatus;
  turn: Turn;
  /** Server clock (epoch ms) for when the player's turn runs out; null otherwise. */
  turnEndsAt: number | null;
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
