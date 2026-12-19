import { Link } from 'react-router-dom';

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="#1a7f3c" />
      <path
        d="M20 31c0-6.2 3.1-11.1 8.4-13.6-1.2 7.4-4 11.6-8.4 13.6Z"
        fill="#c8ee9f"
      />
      <path
        d="M19.6 30.4c.2-5.1-2-9.2-6.6-11.5.7 6.3 3 9.9 6.6 11.5Z"
        fill="#ffffff"
      />
      <path d="M19.8 30.6V22" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M19.8 22.4c0-3.4 1.7-6 5-7.4" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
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
