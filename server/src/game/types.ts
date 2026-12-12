export const BOARD_SIZE = 10;

export type Orientation = 'horizontal' | 'vertical';
export type ShotResult = 'miss' | 'hit' | 'sunk';
export type GameStatus = 'placing' | 'playing' | 'won' | 'lost';
/** Which opponent the player picked from the menu. */
export type AiKind = 'random' | 'smart';
export type Turn = 'player' | 'ai' | 'over';

/** How long the player has to fire before a random shot is fired for them. */
export const PLAYER_TURN_MS = 10_000;
export type OwnCell = 'empty' | 'ship' | 'hit' | 'miss' | 'sunk';
export type EnemyCell = 'unknown' | 'miss' | 'hit' | 'sunk';

export interface Coord {
  row: number;
  col: number;
}

export interface ShipSpec {
  name: string;
  length: number;
}

/** Standard Battleship fleet, largest first: 17 occupied cells out of 100. */
export const FLEET: ShipSpec[] = [
  { name: 'Carrier', length: 5 },
  { name: 'Battleship', length: 4 },
  { name: 'Cruiser', length: 3 },
  { name: 'Submarine', length: 3 },
  { name: 'Destroyer', length: 2 },
];

/** Where the player wants one ship, anchored at its top-most/left-most cell. */
export interface ShipPlacement {
  name: string;
  row: number;
  col: number;
  orientation: Orientation;
}

export interface Ship extends ShipSpec {
  cells: Coord[];
  hits: number;
}

export interface ShipView {
  name: string;
  length: number;
  sunk: boolean;
  /** Hull coordinates. Always sent for your own ships; for enemy ships only once sunk. */
  cells?: Coord[];
}

export interface EnemyShipView extends ShipView {
  /** Only revealed once the ship is sunk. */
  cells?: Coord[];
}

export interface LogEntry {
  by: 'player' | 'ai';
  row: number;
  col: number;
  result: ShotResult;
  /** Set when the shot sank a ship. */
  ship?: string;
}

export interface GameState {
  id: string;
  /** Kept in the public state so the client can label the opponent. */
  aiKind: AiKind;
  status: GameStatus;
  turn: Turn;
  /** Epoch ms when the player's turn runs out; null while it is not their turn. */
  turnEndsAt: number | null;
  playerBoard: { size: number; cells: OwnCell[][] };
  enemyBoard: { size: number; cells: EnemyCell[][] };
  playerShips: ShipView[];
  enemyShips: EnemyShipView[];
  log: LogEntry[];
}
