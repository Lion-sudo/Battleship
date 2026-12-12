import { SmartAi } from './ai.js';
import { Board, buildFleet } from './board.js';
import {
  BOARD_SIZE,
  PLAYER_TURN_MS,
  type AiKind,
  type Coord,
  type EnemyCell,
  type EnemyShipView,
  type GameState,
  type GameStatus,
  type LogEntry,
  type OwnCell,
  type ShipPlacement,
  type ShipView,
  type Turn,
} from './types.js';

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: string };

export class Game {
  readonly id: string;
  readonly aiKind: AiKind;
  /** Starts empty: the player's ships arrive with their submitted fleet. */
  readonly playerBoard = new Board();
  /** The AI places its fleet randomly and immediately. */
  readonly aiBoard = Board.random();
  /** Only present for the smart opponent; it learns from its own shot outcomes. */
  private readonly smartAi: SmartAi | null;
  status: GameStatus = 'placing';
  turn: Turn = 'player';
  /** Set whenever the clock starts running on the player's turn. */
  turnEndsAt: number | null = null;
  readonly log: LogEntry[] = [];

  constructor(id: string, aiKind: AiKind = 'random') {
    this.id = id;
    this.aiKind = aiKind;
    this.smartAi = aiKind === 'smart' ? new SmartAi(this.playerBoard) : null;
  }

  /** Player-submitted fleet. Validated so no ship leaves the board or overlaps another. */
  placeFleet(placements: ShipPlacement[]): ActionResult {
    if (this.status !== 'placing') return { ok: false, error: 'Your fleet is already deployed.' };

    const fleet = buildFleet(placements);
    if (!fleet.ok) return fleet;

    this.playerBoard.ships.push(...fleet.ships);
    this.status = 'playing';
    this.turn = 'player';
    this.turnEndsAt = Date.now() + PLAYER_TURN_MS;
    return { ok: true, state: this.getState() };
  }

  playerFire(row: number, col: number): ActionResult {
    if (this.status === 'placing') return { ok: false, error: 'Deploy your fleet before firing.' };
    if (this.status !== 'playing') return { ok: false, error: 'This game is already over.' };
    if (this.turn !== 'player') return { ok: false, error: 'Wait for the enemy to finish its turn.' };
    if (!this.aiBoard.isInBounds(row, col)) return { ok: false, error: 'That shot is outside the board.' };
    if (this.aiBoard.isShot(row, col)) return { ok: false, error: 'You already fired at that cell.' };

    const { result, ship } = this.aiBoard.fire(row, col);
    this.log.push({ by: 'player', row, col, result, ship: result === 'sunk' ? ship?.name : undefined });

    if (this.aiBoard.allSunk) {
      this.status = 'won';
      this.turn = 'over';
      this.turnEndsAt = null;
    } else {
      this.turn = 'ai';
      this.turnEndsAt = null;
    }

    return { ok: true, state: this.getState() };
  }

  /** Fires for the player at a random untried cell — used when their turn times out. */
  playerFireRandom(): ActionResult {
    if (this.status !== 'playing') return { ok: false, error: 'This game is already over.' };
    if (this.turn !== 'player') return { ok: false, error: 'It is not the player\'s turn.' };

    const candidates = this.aiBoard.untriedCells();
    if (candidates.length === 0) return { ok: false, error: 'No cells left to fire at.' };

    const target = candidates[Math.floor(Math.random() * candidates.length)] as Coord;
    return this.playerFire(target.row, target.col);
  }

  /**
   * Random AI picks a uniformly random untried cell; the smart AI hunts damaged
   * ships and weights its hunt towards cells where ships are more likely to fit.
   */
  aiFire(): void {
    if (this.status !== 'playing' || this.turn !== 'ai') return;

    let target: Coord | null;
    if (this.smartAi) {
      target = this.smartAi.chooseShot();
    } else {
      const candidates = this.playerBoard.untriedCells();
      target = candidates.length > 0 ? (candidates[Math.floor(Math.random() * candidates.length)] as Coord) : null;
    }
    if (!target) return;

    const { result, ship } = this.playerBoard.fire(target.row, target.col);
    this.smartAi?.recordShot(target.row, target.col, result, ship);
    this.log.push({
      by: 'ai',
      row: target.row,
      col: target.col,
      result,
      ship: result === 'sunk' ? ship?.name : undefined,
    });

    if (this.playerBoard.allSunk) {
      this.status = 'lost';
      this.turn = 'over';
      this.turnEndsAt = null;
    } else {
      this.turn = 'player';
      this.turnEndsAt = Date.now() + PLAYER_TURN_MS;
    }
  }

  getState(): GameState {
    const playerCells: OwnCell[][] = [];
    const enemyCells: EnemyCell[][] = [];

    for (let row = 0; row < BOARD_SIZE; row++) {
      const ownRow: OwnCell[] = [];
      const enemyRow: EnemyCell[] = [];

      for (let col = 0; col < BOARD_SIZE; col++) {
        const ownShip = this.playerBoard.shipAt(row, col);
        const ownShot = this.playerBoard.isShot(row, col);
        if (ownShip) {
          if (this.playerBoard.isSunk(ownShip)) ownRow.push('sunk');
          else ownRow.push(ownShot ? 'hit' : 'ship');
        } else ownRow.push(ownShot ? 'miss' : 'empty');

        const enemyShip = this.aiBoard.shipAt(row, col);
        const enemyShot = this.aiBoard.isShot(row, col);
        if (enemyShip) {
          if (this.aiBoard.isSunk(enemyShip)) enemyRow.push('sunk');
          else enemyRow.push(enemyShot ? 'hit' : 'unknown');
        } else {
          enemyRow.push(enemyShot ? 'miss' : 'unknown');
        }
      }

      playerCells.push(ownRow);
      enemyCells.push(enemyRow);
    }

    const playerShips: ShipView[] = this.playerBoard.ships.map((ship) => ({
      name: ship.name,
      length: ship.length,
      sunk: this.playerBoard.isSunk(ship),
      cells: ship.cells,
    }));

    const enemyShips: EnemyShipView[] = this.aiBoard.ships.map((ship) => {
      const sunk = this.aiBoard.isSunk(ship);
      return {
        name: ship.name,
        length: ship.length,
        sunk,
        ...(sunk ? { cells: ship.cells } : {}),
      };
    });

    return {
      id: this.id,
      aiKind: this.aiKind,
      status: this.status,
      turn: this.turn,
      turnEndsAt: this.turnEndsAt,
      playerBoard: { size: BOARD_SIZE, cells: playerCells },
      enemyBoard: { size: BOARD_SIZE, cells: enemyCells },
      playerShips,
      enemyShips,
      log: [...this.log],
    };
  }
}
