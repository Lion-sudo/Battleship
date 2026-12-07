import { BOARD_SIZE, FLEET, type Coord, type Orientation, type ShipPlacement } from './types';

export const cellKey = (row: number, col: number): string => `${row},${col}`;

export function lengthOf(name: string): number {
  return FLEET.find((spec) => spec.name === name)?.length ?? 0;
}

/** Cells covered by a ship anchored at row/col. May extend past the board; callers validate. */
export function cellsFor(row: number, col: number, length: number, orientation: Orientation): Coord[] {
  return Array.from({ length }, (_, i) =>
    orientation === 'horizontal' ? { row, col: col + i } : { row: row + i, col },
  );
}

export function placementCells(placement: ShipPlacement): Coord[] {
  return cellsFor(placement.row, placement.col, lengthOf(placement.name), placement.orientation);
}

export function isInside(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/** Cells taken by every ship except the one at `ignoreIndex` (the ship being moved). */
export function occupiedBy(ships: (ShipPlacement | null)[], ignoreIndex: number | null): Set<string> {
  const occupied = new Set<string>();
  ships.forEach((placement, index) => {
    if (!placement || index === ignoreIndex) return;
    for (const cell of placementCells(placement)) occupied.add(cellKey(cell.row, cell.col));
  });
  return occupied;
}
