import { Link } from 'react-router-dom';

/**
 * The SUKURA mark: a hand brush sweeping, two droplets lifting off the surface.
 * It reads as cleaning and recovery rather than the leaf every recycling brand
 * reaches for, and holds up at 16px because it is built from four shapes.
 */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#1a7f3c" />
      <line x1="28.5" y1="22.5" x2="38.5" y2="12.5" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" />
      <polygon points="14,30.5 18,32.6 12.5,40.5 9.5,37.6" fill="#ffffff" />
      <polygon points="19,32.4 23,34.4 18.6,42 15.4,39.2" fill="#ffffff" />
      <polygon points="23.6,34.2 27.6,36.2 25,42.4 21.4,40.6" fill="#ffffff" />
      <rect x="11.5" y="23.6" width="20" height="8.2" rx="4" fill="#ffffff" transform="rotate(-40 21.5 27.7)" />
      <circle cx="14" cy="12.6" r="3" fill="#ffffff" />
      <circle cx="20" cy="18.4" r="2" fill="#ffffff" />
    </svg>
  );
}

export function Logo({ light = false, compact = false, responsive = false }: { light?: boolean; compact?: boolean; responsive?: boolean }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label="SUKURA home">
      <LogoMark size={compact ? 30 : 34} />
      <span
        className={`font-display font-extrabold tracking-[0.14em] ${light ? 'text-white' : 'text-ink'} ${responsive ? 'max-[380px]:hidden' : ''}`}
        style={{ fontSize: compact ? 19 : 22 }}
      >
        SUKURA
      </span>
    </Link>
  );
}
