import type { SunkBy } from '../useSunkAnnouncements';

interface SunkBannerProps {
  ship: string;
  sunkBy: SunkBy;
}

/** Transient announcement shown when a ship goes down. */
export function SunkBanner({ ship, sunkBy }: SunkBannerProps) {
  const text =
    sunkBy === 'you'
      ? `You sank the ${ship}!`
      : sunkBy === 'ai'
        ? `The AI sank your ${ship}!`
        : `Your opponent sank your ${ship}!`;

  return (
    <div
      className={`sunk-banner sunk-banner--${sunkBy === 'you' ? 'good' : 'bad'}`}
      role="status"
    >
      <span className="sunk-banner__dot" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
