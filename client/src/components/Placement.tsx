import { useEffect, useMemo, useRef, useState } from 'react';
import { cellKey, cellsFor, isInside, occupiedBy, placementCells } from '../placement';
import { FLEET, type Coord, type Orientation, type ShipPlacement } from '../types';
import { useCountdown } from '../useCountdown';
import { PlacementBoard } from './PlacementBoard';

interface PlacementProps {
  pending: boolean;
  onDeploy: (ships: ShipPlacement[]) => void;
  /** Multiplayer only: server clock for the end of the placement phase. */
  deadline?: number | null;
}

const firstEmpty = (ships: (ShipPlacement | null)[]): number | null => {
  const index = ships.findIndex((ship) => ship === null);
  return index === -1 ? null : index;
};

/** How long the player must hold the board on touch devices before it rotates. */
const HOLD_TO_ROTATE_MS = 450;

const isPlaceable = (
  ships: (ShipPlacement | null)[],
  index: number,
  row: number,
  col: number,
  orientation: Orientation,
): boolean => {
  const cells = cellsFor(row, col, FLEET[index].length, orientation);
  if (cells.some((cell) => !isInside(cell.row, cell.col))) return false;
  const occupied = occupiedBy(ships, index);
  return !cells.some((cell) => occupied.has(cellKey(cell.row, cell.col)));
};

export function Placement({ pending, onDeploy, deadline = null }: PlacementProps) {
  // One slot per fleet ship, largest first; the player fills them in order.
  const [ships, setShips] = useState<(ShipPlacement | null)[]>(() => FLEET.map(() => null));
  const [active, setActive] = useState<number | null>(0);
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [hover, setHover] = useState<Coord | null>(null);
  // A ship lifted out of a finished fleet is being repositioned, not placed in
  // sequence, so sequential progress (x / 5) would be misleading.
  const [editing, setEditing] = useState(false);

  const allPlaced = ships.every((ship) => ship !== null);
  const activeSpec = active === null ? null : FLEET[active];
  // Multiplayer rooms auto-place whatever is left when this reaches zero.
  const secondsLeft = useCountdown(deadline);

  const [touchFirst] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches,
  );

  const rotate = () => setOrientation((current) => (current === 'horizontal' ? 'vertical' : 'horizontal'));

  // Keyboard: R flips the ship while one is being placed.
  useEffect(() => {
    if (active === null) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'r' && event.key !== 'R') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '')) return;

      event.preventDefault();
      setOrientation((current) => (current === 'horizontal' ? 'vertical' : 'horizontal'));
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  // Touch: there is no R key, so holding the board rotates instead. The click that
  // follows the hold is swallowed so the ship does not drop under the finger.
  const holdTimer = useRef<number | null>(null);
  const suppressPick = useRef(false);

  const cancelHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  const startHold = () => {
    if (active === null) return;
    cancelHold();
    suppressPick.current = false;
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      suppressPick.current = true;
      rotate();
    }, HOLD_TO_ROTATE_MS);
  };

  useEffect(() => cancelHold, []);

  // With the fleet placed, hovering any part of a ship highlights the whole ship so
  // it is obvious which one would be picked up for repositioning.
  const hoveredShipCells = useMemo(() => {
    if (active !== null || !hover) return [];
    const placement = ships.find(
      (ship) => ship && placementCells(ship).some((cell) => cell.row === hover.row && cell.col === hover.col),
    );
    return placement ? placementCells(placement) : [];
  }, [active, hover, ships]);

  const preview = useMemo(() => {
    if (active === null || !hover) return null;
    const cells = cellsFor(hover.row, hover.col, FLEET[active].length, orientation);
    // Cells the current ship would land on that a placed ship already occupies.
    const occupied = occupiedBy(ships, active);
    const collisions = cells.filter(
      (cell) => isInside(cell.row, cell.col) && occupied.has(cellKey(cell.row, cell.col)),
    );
    return {
      cells,
      collisions,
      anchor: hover,
      valid: isPlaceable(ships, active, hover.row, hover.col, orientation),
    };
  }, [active, hover, orientation, ships]);

  const pickUp = (index: number) => {
    const placement = ships[index];
    if (!placement || active !== null) return;

    const next = [...ships];
    next[index] = null;
    setShips(next);
    setActive(index);
    setEditing(true);
    setOrientation(placement.orientation);
    setHover(null);
  };

  const handlePick = (row: number, col: number) => {
    if (suppressPick.current) {
      suppressPick.current = false;
      return;
    }

    if (active !== null) {
      if (!isPlaceable(ships, active, row, col, orientation)) return;

      const next = [...ships];
      next[active] = { name: FLEET[active].name, row, col, orientation };
      setShips(next);
      setActive(firstEmpty(next));
      setEditing(false);
      setHover(null);
      return;
    }

    // Nothing selected: clicking a placed ship picks it back up so it can move.
    const index = ships.findIndex(
      (ship) => ship && placementCells(ship).some((cell) => cell.row === row && cell.col === col),
    );
    if (index >= 0) pickUp(index);
  };

  const deploy = () => {
    const fleet = ships.filter((ship): ship is ShipPlacement => ship !== null);
    if (fleet.length === FLEET.length) onDeploy(fleet);
  };

  return (
    <>
      <section className="status status--player" aria-live="polite">
        <span className="status__dot" aria-hidden="true" />
        <div>
          <p className="status__title">
            {allPlaced ? 'Fleet in position' : 'Deploy your fleet'}
            {!allPlaced && active !== null && !editing ? (
              <span className="status__detail-inline">
                {active + 1} / {FLEET.length}
              </span>
            ) : null}
          </p>
          <p className="status__detail">
            {allPlaced
              ? 'Check the layout — click any ship to move it, or start the battle when you are happy.'
              : activeSpec
                ? `Place your ${activeSpec.name} (${activeSpec.length} cells). Ships are placed from largest to smallest.`
                : 'All ships placed.'}
          </p>
          {secondsLeft !== null ? (
            <p className={`status__detail placement-clock${secondsLeft <= 10 ? ' placement-clock--urgent' : ''}`}>
              Auto-placing remaining ships in {secondsLeft}s.
            </p>
          ) : null}
        </div>
      </section>

      <main className="boards">
        <section className="panel" aria-labelledby="placement-board-heading">
          <div className="panel__head">
            <h2 id="placement-board-heading" className="panel-title">
              Your waters
            </h2>
            <span className="panel-hint">
              {activeSpec ? `${activeSpec.name} · ${orientation}` : 'Click a ship to move it'}
            </span>
          </div>
          <PlacementBoard
            ships={ships}
            preview={preview}
            hoveredShipCells={hoveredShipCells}
            onHover={setHover}
            onPick={handlePick}
            onHoldStart={startHold}
            onHoldEnd={cancelHold}
          />
          <div className="place-actions">
            <button type="button" className="btn" onClick={rotate}>
              Rotate to {orientation === 'horizontal' ? 'vertical' : 'horizontal'}
              {touchFirst ? null : <kbd className="kbd">R</kbd>}
            </button>
          </div>
        </section>

        <section className="panel" aria-labelledby="placement-fleet-heading">
          <div className="panel__head">
            <h2 id="placement-fleet-heading" className="panel-title">
              Fleet deployment
            </h2>
            <span className="panel-hint">Largest first</span>
          </div>

          <ul className="place-fleet">
            {FLEET.map((spec, index) => {
              const placement = ships[index];
              const isActive = active === index;
              return (
                <li
                  key={spec.name}
                  className={`place-fleet__ship${placement ? ' place-fleet__ship--placed' : ''}${
                    isActive ? ' place-fleet__ship--active' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="place-fleet__pick"
                    onClick={() => pickUp(index)}
                    disabled={!placement || active !== null}
                    aria-label={`${spec.name}, ${placement ? 'click to move' : 'not placed yet'}`}
                  >
                    <span className="place-fleet__name">{spec.name}</span>
                    <span className="place-fleet__pips" aria-hidden="true">
                      {Array.from({ length: spec.length }, (_, i) => (
                        <span key={i} className="place-fleet__pip" />
                      ))}
                    </span>
                  </button>
                  <span className="place-fleet__state">
                    {isActive ? 'Placing' : placement ? 'Placed' : 'Pending'}
                  </span>
                </li>
              );
            })}
          </ul>

          {allPlaced ? (
            <div className="place-confirm">
              <p className="place-confirm__title">Are these positions final?</p>
              <p className="place-confirm__text">
                Once the battle starts your ships cannot move. Click a ship on the board to reposition it.
              </p>
              <button type="button" className="btn btn--primary" onClick={deploy} disabled={pending}>
                {pending ? 'Deploying…' : 'Ready — start battle'}
              </button>
            </div>
          ) : (
            <p className="place-hint">
              {touchFirst ? 'Tap the grid to drop the highlighted ship. Hold the board to rotate it between' :
                'Click the grid to drop the highlighted ship. Press R or use the button to rotate it between'}{' '}
              horizontal and vertical.
            </p>
          )}
        </section>
      </main>
    </>
  );
}
