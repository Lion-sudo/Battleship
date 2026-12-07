import { BOARD_SIZE, FLEET, type Coord, type Ship, type ShipSpec, type ShotResult } from './types.js';

const cellKey = (row: number, col: number): string => `${row},${col}`;

export class Board {
  readonly size = BOARD_SIZE;
  readonly ships: Ship[] = [];
  readonly shots = new Set<string>();

  constructor() {
    this.placeFleet();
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
      const cells: Coord[] = Array.from({ length: spec.length }, (_, i) =>
        horizontal ? { row, col: col + i } : { row: row + i, col },
      );

      if (cells.some((c) => occupied.has(cellKey(c.row, c.col)))) continue;

      this.ships.push({ name: spec.name, length: spec.length, cells, hits: 0 });
      return true;
    }

    return false;
  }

  isInBounds(row: number, col: number): boolean {
    return row >= 0 && row < this.size && col >= 0 && col < this.size;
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
