import {
  BOARD_SIZE,
  FLEET,
  type Coord,
  type Orientation,
  type Ship,
  type ShipPlacement,
  type ShipSpec,
  type ShotResult,
} from './types.js';

const cellKey = (row: number, col: number): string => `${row},${col}`;

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/** Cells covered by a ship anchored at row/col. May extend past the board; callers validate. */
export function shipCells(row: number, col: number, length: number, orientation: Orientation): Coord[] {
  return Array.from({ length }, (_, i) =>
    orientation === 'horizontal' ? { row, col: col + i } : { row: row + i, col },
  );
}

export type FleetResult = { ok: true; ships: Ship[] } | { ok: false; error: string };

/** Validates a player-submitted fleet and turns it into ship objects. */
export function buildFleet(placements: ShipPlacement[]): FleetResult {
  if (!Array.isArray(placements) || placements.length !== FLEET.length) {
    return { ok: false, error: 'Place all five ships before starting the battle.' };
  }

  const byName = new Map<string, ShipPlacement>();
  for (const placement of placements) {
    const name = placement?.name;
    if (typeof name !== 'string' || byName.has(name)) {
      return { ok: false, error: 'Each ship must be placed exactly once.' };
    }
    byName.set(name, placement);
  }

  const occupied = new Set<string>();
  const ships: Ship[] = [];

  for (const spec of FLEET) {
    const placement = byName.get(spec.name);
    if (!placement) return { ok: false, error: `The ${spec.name} has not been placed.` };
    if (placement.orientation !== 'horizontal' && placement.orientation !== 'vertical') {
      return { ok: false, error: `Invalid orientation for the ${spec.name}.` };
    }
    if (!Number.isInteger(placement.row) || !Number.isInteger(placement.col)) {
      return { ok: false, error: `Invalid position for the ${spec.name}.` };
    }

    const cells = shipCells(placement.row, placement.col, spec.length, placement.orientation);
    if (cells.some((c) => !inBounds(c.row, c.col))) {
      return { ok: false, error: `The ${spec.name} does not fit inside the board.` };
    }
    if (cells.some((c) => occupied.has(cellKey(c.row, c.col)))) {
      return { ok: false, error: `The ${spec.name} overlaps another ship.` };
    }

    for (const c of cells) occupied.add(cellKey(c.row, c.col));
    ships.push({ name: spec.name, length: spec.length, cells, hits: 0 });
  }

  return { ok: true, ships };
}

export class Board {
  readonly size = BOARD_SIZE;
  readonly ships: Ship[] = [];
  readonly shots = new Set<string>();

  /** An empty board; pass ships to start with a fixed fleet. */
  constructor(ships: Ship[] = []) {
    this.ships.push(...ships);
  }

  /** Board with a randomly placed fleet (used for the AI). */
  static random(): Board {
    const board = new Board();
    board.placeFleet();
    return board;
  }

  /** Random, non-overlapping fleet placement. Retries the whole fleet if a ship cannot fit. */
  private placeFleet(): void {
    for (let attempt = 0; attempt < 200; attempt++) {
      this.ships.length = 0;
      if (FLEET.every((spec) => this.placeShip(spec))) return;
    }
    throw new Error('Unable to place fleet on the board');
  }

  private placeShip(spec: ShipSpec): boolean {
    const occupied = new Set(this.ships.flatMap((ship) => ship.cells.map((c) => cellKey(c.row, c.col))));

    for (let attempt = 0; attempt < 200; attempt++) {
      const horizontal = Math.random() < 0.5;
      const maxRow = horizontal ? this.size - 1 : this.size - spec.length;
      const maxCol = horizontal ? this.size - spec.length : this.size - 1;
      const row = Math.floor(Math.random() * (maxRow + 1));
      const col = Math.floor(Math.random() * (maxCol + 1));
      const cells = shipCells(row, col, spec.length, horizontal ? 'horizontal' : 'vertical');

      if (cells.some((c) => occupied.has(cellKey(c.row, c.col)))) continue;

      this.ships.push({ name: spec.name, length: spec.length, cells, hits: 0 });
      return true;
    }

    return false;
  }

  isInBounds(row: number, col: number): boolean {
    return inBounds(row, col);
  }

  isShot(row: number, col: number): boolean {
    return this.shots.has(cellKey(row, col));
  }

  shipAt(row: number, col: number): Ship | undefined {
    return this.ships.find((ship) => ship.cells.some((c) => c.row === row && c.col === col));
  }

  isSunk(ship: Ship): boolean {
    return ship.hits >= ship.length;
  }

  fire(row: number, col: number): { result: ShotResult; ship?: Ship } {
    this.shots.add(cellKey(row, col));

    const ship = this.shipAt(row, col);
    if (!ship) return { result: 'miss' };

    ship.hits += 1;
    return { result: this.isSunk(ship) ? 'sunk' : 'hit', ship };
  }

  get allSunk(): boolean {
    return this.ships.every((ship) => this.isSunk(ship));
  }

  /** Cells that have not been fired at yet — used by the AI to pick a target. */
  untriedCells(): Coord[] {
    const cells: Coord[] = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (!this.isShot(row, col)) cells.push({ row, col });
      }
    }
    return cells;
  }
}
