import type { CSSProperties } from 'react';

/**
 * Ambient scene behind the whole app: a drifting harbour grid, a radar sweep,
 * auspicious clouds and slow embers. Purely decorative — nothing here
 * takes pointer events or reaches the accessibility tree.
 */
const EMBERS = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 6.4 + 4) % 100,
  delay: -(i * 1.7),
  duration: 16 + ((i * 3) % 9),
  size: i % 3 === 0 ? 3 : 2,
  drift: i % 2 === 0 ? 40 : -50,
}));

const CLOUD =
  'M4 40c0-11 9-20 20-20 5 0 9 2 13 5 4-9 13-15 23-15 12 0 22 8 24 19 10-1 18 6 18 16 0 9-7 16-16 16H20C11 61 4 52 4 40Z';

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="backdrop__glow backdrop__glow--accent" />
      <div className="backdrop__glow backdrop__glow--gold" />

      <div className="backdrop__grid" />

      <div className="backdrop__radar">
        <span className="backdrop__sweep" />
      </div>

      <svg className="backdrop__cloud backdrop__cloud--a" viewBox="0 0 110 64" fill="none">
        <path d={CLOUD} stroke="currentColor" strokeWidth="1.4" />
        <path d="M26 48h56" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 5" />
      </svg>
      <svg className="backdrop__cloud backdrop__cloud--b" viewBox="0 0 110 64" fill="none">
        <path d={CLOUD} stroke="currentColor" strokeWidth="1.4" />
        <path d="M20 34h70" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 6" />
      </svg>

      <span className="backdrop__glyph">戰</span>

      <div className="backdrop__embers">
        {EMBERS.map((ember, index) => (
          <span
            key={index}
            className="backdrop__ember"
            style={
              {
                left: `${ember.left}%`,
                width: ember.size,
                height: ember.size,
                animationDelay: `${ember.delay}s`,
                animationDuration: `${ember.duration}s`,
                '--ember-drift': `${ember.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
