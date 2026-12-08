import type { CSSProperties } from 'react';

/**
 * Ambient scene behind the whole app: a drifting harbour grid, a radar sweep,
 * auspicious clouds, ships on patrol, rolling swell and slow embers. Purely
 * decorative — nothing here takes pointer events or reaches the accessibility tree.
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

const WAVE =
  'M0 30 Q25 12 50 30 T100 30 T150 30 T200 30 T250 30 T300 30 T350 30 T400 30';

/** Side-on battleship, drawn as a solid silhouette so it reads at low opacity. */
function ShipSilhouette() {
  return (
    <svg viewBox="0 0 220 90" role="presentation" focusable="false">
      <g fill="currentColor">
        <path d="M8 58h204l-18 20H30z" />
        <path d="M24 52h172v6H24z" />
        <path d="M44 38h24v14H44z" />
        <path d="M20 42h24v3H20z" />
        <path d="M20 47h24v3H20z" />
        <path d="M152 40h22v12h-22z" />
        <path d="M174 44h24v3h-24z" />
        <path d="M174 49h24v3h-24z" />
        <path d="M92 24h46v28H92z" />
        <path d="M100 16h30v8h-30z" />
        <path d="M114 6h14v22h-14z" />
        <path d="M111 6h20v3h-20z" />
        <path d="M82 14h3v38h-3z" />
        <path d="M70 22h27v2.5H70z" />
        <path d="M140 32h10v20h-10z" />
      </g>
    </svg>
  );
}

/** One tile of swell; the band renders two so it can scroll seamlessly. */
function WaveBand() {
  return (
    <svg viewBox="0 0 400 60" preserveAspectRatio="none" fill="none" role="presentation" focusable="false">
      <path d={WAVE} stroke="currentColor" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      <path
        d={WAVE}
        stroke="currentColor"
        strokeWidth="1.2"
        vectorEffect="non-scaling-stroke"
        transform="translate(0 16)"
        opacity="0.55"
      />
    </svg>
  );
}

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

      <div className="backdrop__ship backdrop__ship--a">
        <ShipSilhouette />
      </div>
      <div className="backdrop__ship backdrop__ship--b">
        <ShipSilhouette />
      </div>

      <div className="backdrop__wave backdrop__wave--far">
        <WaveBand />
        <WaveBand />
      </div>
      <div className="backdrop__wave backdrop__wave--mid">
        <WaveBand />
        <WaveBand />
      </div>
      <div className="backdrop__wave backdrop__wave--near">
        <WaveBand />
        <WaveBand />
      </div>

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
