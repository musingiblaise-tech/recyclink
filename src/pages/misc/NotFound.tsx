import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="bg-cream">
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <p className="font-mono text-[11px] tracking-[0.2em] text-muted">ERROR 404</p>
        <h1 className="mt-3 font-display text-[clamp(26px,3.4vw,38px)] font-extrabold tracking-[-0.03em]">This page is not here</h1>
        <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
          The link may be old, or the listing may have been removed. Try the marketplace, or search for what you need.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); window.location.href = `/marketplace?q=${encodeURIComponent(String(q || ''))}`; }} className="relative mt-6 w-full max-w-sm">
          <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input name="q" placeholder="Search the marketplace" className="input h-10 ps-9" aria-label="Search" />
        </form>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to="/" className="btn btn-outline btn-sm">Home</Link>
          <Link to="/marketplace" className="btn btn-primary btn-sm">Marketplace</Link>
          <Link to="/help" className="btn btn-quiet btn-sm border border-line">Help centre</Link>
        </div>
      </div>
    </div>
  );
}
