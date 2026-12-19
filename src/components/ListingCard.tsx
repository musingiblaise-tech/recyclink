import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, MapPin, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useI18n, categoryLabel } from '../lib/i18n';
import { money, num, unitLabel } from '../lib/format';
import { Avatar, Chip, DemoTag, Verified } from './ui';

export type Listing = {
  id: number;
  publicId: string;
  kind: 'material' | 'product' | 'fashion';
  title: string;
  description: string;
  category: { id: number; name: string; slug: string };
  subtype?: string | null;
  quantity?: number | null;
  unit?: string | null;
  condition?: string | null;
  quality?: string | null;
  price?: number | null;
  currency: string;
  priceType: string;
  moq?: number | null;
  location: { country: string; province?: string | null; district?: string | null; city?: string | null };
  images: string[];
  tags: string[];
  status: string;
  featured: boolean;
  views: number;
  isDemo: boolean;
  createdAt: string;
  seller: {
    id: number; publicId: string; name: string; avatarColor: string;
    business: { id: number; name: string; slug: string; verified: boolean; logoColor: string } | null;
  };
  favorite?: boolean;
  size?: string | null;
  composition?: string | null;
  colour?: string | null;
};

export function Price({ listing, large = false }: { listing: Listing; large?: boolean }) {
  const { t } = useI18n();
  if (listing.priceType === 'quote' || listing.price == null) {
    return <span className={`font-semibold text-forest-900 ${large ? 'text-[22px]' : 'text-[15px]'}`}>{t('common.requestQuote')}</span>;
  }
  return (
    <span className={`font-semibold text-forest-900 ${large ? 'text-[26px]' : 'text-[15px]'}`}>
      {money(listing.price, listing.currency)}
      <span className="ms-1 text-[11px] font-normal text-muted">
        / {unitLabel(listing.unit, 1)}
      </span>
    </span>
  );
}

export function ListingCard({ listing, saved = false, compact = false }: { listing: Listing; saved?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [isSaved, setIsSaved] = useState(saved);
  const [busy, setBusy] = useState(false);
  const image = listing.images[0];
  const fashion = listing.kind === 'fashion';
  const place = [listing.location.district, listing.location.province].filter(Boolean).join(', ') || listing.location.country;

  const toggleSave = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) { navigate(`/signin?next=${encodeURIComponent(`/listings/${listing.publicId}`)}`); return; }
    if (busy) return;
    setBusy(true);
    try {
      const res = await api<{ favorite: boolean }>(`/favorites/${listing.publicId}`, { method: 'POST' });
      setIsSaved(res.favorite);
      push(res.favorite ? 'Saved to your list.' : 'Removed from saved items.', 'success');
    } catch {
      push('Could not update your saved items.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="group relative overflow-hidden rounded-[10px] border border-line bg-white transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-2 hover:shadow-[0_18px_40px_-28px_rgba(12,42,32,0.45)]">
      <Link to={`/listings/${listing.publicId}`} className="block">
        <div className={`relative overflow-hidden bg-sand ${fashion ? 'aspect-[4/5]' : 'aspect-[4/3]'}`}>
          {image ? (
            <img
              src={image}
              alt={listing.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-[11px] uppercase tracking-wider text-muted">No photo</div>
          )}
          <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-[4px] bg-white/92 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-forest-900 backdrop-blur">
                {categoryLabel(listing.category.slug, listing.category.name, t)}
              </span>
              {listing.isDemo && <DemoTag />}
            </div>
            <button
              type="button"
              onClick={toggleSave}
              aria-label={isSaved ? 'Remove from saved items' : 'Save listing'}
              aria-pressed={isSaved}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                isSaved ? 'border-brand-600 bg-brand-600 text-white' : 'border-white/70 bg-white/90 text-ink-2 hover:bg-white'
              }`}
            >
              <Bookmark size={13} className={isSaved ? 'fill-white' : ''} />
            </button>
          </div>
          {listing.status === 'sold' && (
            <span className="absolute bottom-2.5 start-2.5 rounded bg-forest-950/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
              {t('common.sold')}
            </span>
          )}
        </div>
      </Link>

      <div className={`${compact ? 'p-3' : 'p-3.5'}`}>
        <Link to={`/listings/${listing.publicId}`} className="block">
          <h3 className="line-clamp-2 min-h-[2.6em] text-[13.5px] font-semibold leading-[1.35] text-ink group-hover:text-forest-800">
            {listing.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <Price listing={listing} />
            {listing.quantity != null && (
              <span className="text-[11px] text-muted num">
                {num(listing.quantity)} {unitLabel(listing.unit, listing.quantity)}
              </span>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
            <MapPin size={11} /> {place}
          </p>
        </Link>
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <Link to={listing.seller.business ? `/businesses/${listing.seller.business.slug}` : `/marketplace?seller=${listing.seller.publicId}`} className="flex min-w-0 items-center gap-1.5 hover:opacity-80">
            <Avatar name={listing.seller.business?.name || listing.seller.name} color={listing.seller.business?.logoColor || listing.seller.avatarColor} size={20} square={!!listing.seller.business} />
            <span className="truncate text-[11px] text-ink-2">{listing.seller.business?.name || listing.seller.name}</span>
            {listing.seller.business?.verified && <ShieldCheck size={12} className="shrink-0 text-brand-600" aria-label={t('common.verified')} />}
          </Link>
          {listing.quality && !fashion && (
            <span className="hidden shrink-0 text-[10px] text-muted sm:block">{listing.quality}</span>
          )}
          {fashion && listing.size && (
            <span className="shrink-0 text-[10.5px] text-muted">Size {listing.size}</span>
          )}
        </div>
      </div>
    </article>
  );
}

export function ListingRow({ listing }: { listing: Listing }) {
  const { t } = useI18n();
  return (
    <Link to={`/listings/${listing.publicId}`} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-cream">
      <div className="h-12 w-14 shrink-0 overflow-hidden rounded-[5px] bg-sand">
        {listing.images[0] && <img src={listing.images[0]} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-semibold text-ink">{listing.title}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
          {categoryLabel(listing.category.slug, listing.category.name, t)} · {num(listing.quantity)} {unitLabel(listing.unit, listing.quantity)}
          {listing.isDemo && <Chip className="!h-[18px] !px-1.5 !text-[9px]">{t('common.demo')}</Chip>}
        </p>
      </div>
      <Price listing={listing} />
    </Link>
  );
}

export function DivisionCard({
  title, description, image, to, tone, icon, index,
}: { title: string; description: string; image: string; to: string; tone: string; icon: React.ReactNode; index: string }) {
  return (
    <Link to={to} className="group relative block overflow-hidden rounded-[10px] bg-forest-950">
      <div className="aspect-[4/3]">
        <img
          src={image}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-[1.05]"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest-950/95 via-forest-950/35 to-forest-950/5" />
      <div className="absolute inset-0 flex flex-col justify-between p-3.5">
        <div className="flex items-start justify-between">
          <span className="flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm" style={{ background: tone }}>
            {icon}
          </span>
          <span className="text-[10px] font-semibold tracking-[0.14em] text-white/40">{index}</span>
        </div>
        <div>
          <h3 className="font-display text-[16px] font-bold text-white">{title}</h3>
          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-white/70">{description}</p>
        </div>
      </div>
      <span className="absolute bottom-3.5 end-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-forest-900 transition-colors group-hover:bg-lime">
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}
