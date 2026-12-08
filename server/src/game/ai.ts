import type { Board } from './board.js';
import { BOARD_SIZE, type Coord, type Ship, type ShotResult } from './types.js';

const cellKey = (row: number, col: number): string => `${row},${col}`;

const ORTHOGONAL: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const AXES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
];

const isInside = (row: number, col: number): boolean =>
  row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)] as T;

/**
 * A "hunter" AI that plays fair: it only uses the shots it has fired and their
 * outcomes, never the player's hidden fleet.
 *
 * - Target mode: any hit on a ship that is still afloat becomes a lead. It first
 *   extends a line of two or more hits (finishing a ship is worth more than
 *   starting a new hunt), otherwise it tries the untried neighbours of a hit.
 * - Hunt mode: with no leads it weights every untried cell by how many ways the
 *   surviving ships could still be placed through it, restricted to one parity
 *   class so it does not waste shots on cells that cannot hold the smallest ship.
 *   Long ships need open water, so this naturally favours the middle of the board,
 *   and the weighted random pick keeps the pattern from becoming predictable.
 */
export class SmartAi {
  /** Hits on ships that are still afloat — the leads to chase down. */
  private readonly openHits = new Map<string, Coord>();

  constructor(private readonly board: Board) {}

  /** Feeds back the outcome of the AI's own shot so future shots can follow up. */
  recordShot(row: number, col: number, result: ShotResult, ship?: Ship): void {
    if (result === 'miss') return;

    this.openHits.set(cellKey(row, col), { row, col });
    if (result === 'sunk' && ship) this.clearSunkShip(row, col, ship.length);
  }

  /** Picks the next cell to fire at; null only if the board has no cells left. */
  chooseShot(): Coord | null {
    this.pruneStrandedHits();
    return this.targetShot() ?? this.huntShot();
  }

  /**
   * Removes hits that cannot be followed up (every orthogonal neighbour already
   * fired at). Without this a fully boxed-in hit would keep the AI in target mode
   * forever.
   */
  private pruneStrandedHits(): void {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [key, hit] of this.openHits) {
        const canExtend = ORTHOGONAL.some(([dr, dc]) => this.available(hit.row + dr, hit.col + dc));
        if (canExtend) continue;
        this.openHits.delete(key);
        changed = true;
      }
    }
  }

  private targetShot(): Coord | null {
    const hits = [...this.openHits.values()];
    if (hits.length === 0) return null;

    // Two or more hits in a row reveal the ship's axis: keep going along it.
    const extensions = new Map<string, Coord>();
    for (const hit of hits) {
      for (const [dr, dc] of AXES) {
        const run = this.straightRun(hit, dr, dc);
        if (run.length < 2) continue;

        const before = run[0] as Coord;
        const after = run[run.length - 1] as Coord;
        for (const candidate of [
          { row: before.row - dr, col: before.col - dc },
          { row: after.row + dr, col: after.col + dc },
        ]) {
          if (this.available(candidate.row, candidate.col)) {
            extensions.set(cellKey(candidate.row, candidate.col), candidate);
          }
        }
      }
    }

    if (extensions.size > 0) return pick([...extensions.values()]);

    // A lone hit: any untried neighbour is a reasonable bet.
    const neighbours = new Map<string, Coord>();
    for (const hit of hits) {
      for (const [dr, dc] of ORTHOGONAL) {
        const row = hit.row + dr;
        const col = hit.col + dc;
        if (this.available(row, col)) neighbours.set(cellKey(row, col), { row, col });
      }
    }

    return neighbours.size > 0 ? pick([...neighbours.values()]) : null;
  }

  private huntShot(): Coord | null {
    const untried = this.board.untriedCells();
    if (untried.length === 0) return null;

    const remaining = this.board.ships.filter((ship) => !this.board.isSunk(ship));
    const lengths = remaining.length > 0 ? remaining.map((ship) => ship.length) : [2];
    const smallest = Math.min(...lengths);

    // Every ship of length >= smallest covers each residue class once, so one
    // checkerboard-like class is guaranteed to touch every remaining ship.
    const parity = untried.filter((cell) => (cell.row + cell.col) % smallest === 0);
    const pool = parity.length > 0 ? parity : untried;

    const density = this.placementDensity(lengths);
    const weighted = pool
      .map((cell) => ({ cell, weight: density.get(cellKey(cell.row, cell.col)) ?? 0 }))
      .filter((entry) => entry.weight > 0);

    if (weighted.length === 0) return pick(pool);

    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = Math.random() * total;
    for (const entry of weighted) {
      roll -= entry.weight;
      if (roll <= 0) return entry.cell;
    }
    return (weighted[weighted.length - 1] as { cell: Coord }).cell;
  }

  /** How many placements of the surviving ships run through each untried cell. */
  private placementDensity(lengths: number[]): Map<string, number> {
    const density = new Map<string, number>();

    for (const length of lengths) {
      for (const [dr, dc] of AXES) {
        for (let row = 0; row < BOARD_SIZE; row++) {
          for (let col = 0; col < BOARD_SIZE; col++) {
            const cells: Coord[] = [];
            let fits = true;
            for (let i = 0; i < length; i++) {
              const cell = { row: row + dr * i, col: col + dc * i };
              if (!isInside(cell.row, cell.col) || this.board.isShot(cell.row, cell.col)) {
                fits = false;
                break;
              }
              cells.push(cell);
            }
            if (!fits) continue;

            for (const cell of cells) {
              const key = cellKey(cell.row, cell.col);
              density.set(key, (density.get(key) ?? 0) + 1);
            }
          }
        }
      }
    }

    return density;
  }

  private available(row: number, col: number): boolean {
    return isInside(row, col) && !this.board.isShot(row, col);
  }

  /** Contiguous hits through `hit` along one axis, in order. */
  private straightRun(hit: Coord, dr: number, dc: number): Coord[] {
    const backwards: Coord[] = [];
    let row = hit.row - dr;
    let col = hit.col - dc;
    while (this.openHits.has(cellKey(row, col))) {
      backwards.push({ row, col });
      row -= dr;
      col -= dc;
    }

    const forwards: Coord[] = [];
    row = hit.row + dr;
    col = hit.col + dc;
    while (this.openHits.has(cellKey(row, col))) {
      forwards.push({ row, col });
      row += dr;
      col += dc;
    }

    return [...backwards.reverse(), hit, ...forwards];
  }

  /**
   * A sinking shot reveals the whole ship's cells. Take the straight run of hits
   * through the sunk cell and drop `length` of them, so the remaining leads belong
   * to other ships.
   */
  private clearSunkShip(row: number, col: number, length: number): void {
    const hit = { row, col };
    const horizontal = this.straightRun(hit, 0, 1);
    const vertical = this.straightRun(hit, 1, 0);
    const run = horizontal.length >= vertical.length ? horizontal : vertical;

    const index = run.findIndex((cell) => cell.row === row && cell.col === col);
    const lastStart = Math.max(0, run.length - length);
    const start = Math.min(Math.max(0, index - (length - 1)), lastStart);

    for (const cell of run.slice(start, start + length)) {
      this.openHits.delete(cellKey(cell.row, cell.col));
    }
  }
}
