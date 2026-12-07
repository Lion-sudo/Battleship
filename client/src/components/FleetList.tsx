import type { ShipView } from '../types';

interface FleetListProps {
  ships: ShipView[];
}

export function FleetList({ ships }: FleetListProps) {
  return (
    <ul className="fleet">
      {ships.map((ship) => (
        <li key={ship.name} className={`fleet__ship${ship.sunk ? ' fleet__ship--sunk' : ''}`}>
          <span className="fleet__name">{ship.name}</span>
          <span className="fleet__pips" aria-hidden="true">
            {Array.from({ length: ship.length }, (_, i) => (
              <span
                key={i}
                className={`fleet__pip${ship.sunk && i < ship.length ? ' fleet__pip--out' : ''}`}
              />
            ))}
          </span>
          <span className="fleet__state">{ship.sunk ? 'Sunk' : 'Afloat'}</span>
        </li>
      ))}
    </ul>
  );
}
