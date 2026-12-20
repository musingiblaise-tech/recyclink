import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, Copy, Flag, MapPin, MessageSquare,
  Package, ShieldCheck, Truck, Share2,
} from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { date, money, num, timeAgo, unitLabel } from '../../lib/format';
import { ListingCard, Price, type Listing } from '../../components/ListingCard';
import { Avatar, Breadcrumb, Chip, DemoTag, ErrorState, Field, LoadingBlock, Modal, Verified } from '../../components/ui';

type PathwayTeaser = {
  slug: string; title: string; product: string; minutes: number; safety: string; difficulty: string;
  media: { poster: string; materialImage: string } | null;
};

type Detail = {
  listing: Listing & { favorite: boolean; views: number };
  pathways?: PathwayTeaser[];
  related: Listing[];
  seller: { name: string; publicId: string; bio?: string; memberSince?: string; activeListings: number; business: { name: string; slug: string; verified: boolean; logoColor: string } | null; avatarColor: string };
};

export default function ListingDetail() {
  const { publicId } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [offerOpen, setOfferOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = () => {
    setError(null);
    api<Detail>(`/listings/${publicId}`)
      .then((res) => { setData(res); setSaved(res.listing.favorite); })
      .catch((err) => setError(err.message));
  };
  useEffect(load, [publicId]);

  if (error) {
    return (
      <div className="container-page py-16">
        <ErrorState message={error} onRetry={load} />
        <div className="text-center"><Link to="/marketplace" className="btn btn-outline btn-sm">Back to the marketplace</Link></div>
      </div>
    );
  }
  if (!data) return <LoadingBlock />;

  const { listing, seller, related } = data;
  const pathways = data.pathways || [];
  const fashion = listing.kind === 'fashion';
  const canTransact = listing.priceType !== 'quote' && listing.price != null;
  const place = [listing.location.district, listing.location.province, listing.location.country].filter(Boolean).join(', ');

  const requireUser = (action: () => void) => {
    if (!user) {
      navigate(`/signin?next=${encodeURIComponent(`/listings/${listing.publicId}`)}`);
      return;
    }
    action();
  };

  const toggleSave = async () => {
    requireUser(async () => {
      try {
        const res = await api<{ favorite: boolean }>(`/favorites/${listing.publicId}`, { method: 'POST' });
        setSaved(res.favorite);
        push(res.favorite ? 'Saved to your list.' : 'Removed from saved items.', 'success');
      } catch (err: any) { push(err.message, 'error'); }
    });
  };

  const startConversation = async () => {
    requireUser(async () => {
      try {
        const res = await api<{ conversation: { publicId: string } }>('/conversations', {
          method: 'POST',
          body: { listingId: listing.publicId, body: `Hello, I am interested in "${listing.title}".` },
        });
        navigate(`/messages/${res.conversation.publicId}`);
      } catch (err: any) { push(err.message, 'error'); }
    });
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: listing.title, url });
      else { await navigator.clipboard.writeText(url); push('Link copied to the clipboard.', 'success'); }
    } catch { /* dismissed */ }
  };

  return (
    <div className="bg-cream">
      <div className="container-page py-5">
        <Breadcrumb items={[
          { label: t('nav.home'), to: '/' },
          { label: listing.kind === 'fashion' ? t('nav.fashion') : t('nav.marketplace'), to: listing.kind === 'fashion' ? '/fashion' : '/marketplace' },
          { label: listing.category.name, to: `/marketplace?category=${listing.category.slug}` },
          { label: listing.title },
        ]} />
      </div>

      <div className="container-page pb-14">
        <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-10">
          {/* gallery */}
          <div>
            <div className="relative overflow-hidden rounded-[8px] border border-line bg-white">
              <div className={`${fashion ? 'aspect-[4/5]' : 'aspect-[4/3]'} w-full bg-sand`}>
                {listing.images[activeImage] ? (
                  <img src={listing.images[activeImage]} alt={listing.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[12px] text-muted">No photograph supplied</div>
                )}
              </div>
              <div className="absolute start-3 top-3 flex gap-1.5">
                <Chip tone="default" className="!bg-white/95">{listing.category.name}</Chip>
                {listing.isDemo && <DemoTag className="!bg-white/95" />}
              </div>
              {listing.images.length > 1 && (
                <>
                  <button type="button" onClick={() => setActiveImage((i) => (i - 1 + listing.images.length) % listing.images.length)} className="absolute start-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow" aria-label="Previous photo">
                    <ChevronLeft size={16} className="flip-x" />
                  </button>
                  <button type="button" onClick={() => setActiveImage((i) => (i + 1) % listing.images.length)} className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow" aria-label="Next photo">
                    <ChevronRight size={16} className="flip-x" />
                  </button>
                </>
              )}
            </div>
            {listing.images.length > 1 && (
              <div className="mt-2.5 flex gap-2 overflow-x-auto hide-scrollbar">
                {listing.images.map((img, i) => (
                  <button key={img + i} type="button" onClick={() => setActiveImage(i)} className={`h-16 w-20 shrink-0 overflow-hidden rounded-[5px] border-2 ${i === activeImage ? 'border-brand-600' : 'border-transparent'}`} aria-label={`Photo ${i + 1}`}>
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-6 rounded-[8px] border border-line bg-white p-5">
              <h2 className="font-display text-[15px] font-bold">{t('common.description')}</h2>
              <div className="mt-2.5 whitespace-pre-line text-[13.5px] leading-[1.75] text-ink-2">{listing.description}</div>

              <h3 className="mt-6 font-display text-[13px] font-bold uppercase tracking-[0.08em] text-muted">{t('common.details')}</h3>
              <dl className="mt-2 divide-y divide-line text-[12.5px]">
                {[
                  [t('common.category'), `${listing.category.name}${listing.subtype ? ` · ${listing.subtype}` : ''}`],
                  [t('common.quantity'), `${num(listing.quantity)} ${unitLabel(listing.unit, listing.quantity)}`],
                  [t('common.condition'), listing.condition || '—'],
                  [t('common.quality'), listing.quality || '—'],
                  [t('common.minOrder'), listing.moq ? `${num(listing.moq)} ${unitLabel(listing.unit, listing.moq)}` : '—'],
                  [t('common.location'), place || '—'],
                  ...(fashion ? [['Size', listing.size || '—'], ['Composition', listing.composition || '—'], ['Colour', listing.colour || '—']] : []),
                  ['Listed', date(listing.createdAt)],
                  ['Views', num(listing.views)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-6 py-2">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-end font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 flex items-start gap-2.5 rounded-[6px] bg-cream p-3 text-[11.5px] leading-relaxed text-ink-2">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-700" />
                <p>
                  Inspect material before payment and confirm weight on a scale you can see. SUKURA does not hold funds on this deployment; agree the payment method directly and keep the transaction record updated.
                </p>
              </div>
            </div>
          </div>

          {/* sidebar */}
          <div className="lg:sticky lg:top-[92px] lg:self-start">
            <div className="rounded-[8px] border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-brand-700">{listing.kind === 'material' ? 'Material' : listing.kind === 'fashion' ? 'Circular fashion' : 'Recycled product'}</p>
                  <h1 className="mt-1.5 font-display text-[clamp(20px,2vw,25px)] font-extrabold leading-tight tracking-[-0.02em]">{listing.title}</h1>
                </div>
                <button type="button" onClick={toggleSave} aria-pressed={saved} aria-label={t('market.saveListing')} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${saved ? 'border-brand-600 bg-brand-600 text-white' : 'border-line text-ink-2 hover:bg-cream'}`}>
                  <Bookmark size={14} className={saved ? 'fill-white' : ''} />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-1 border-y border-line py-3.5">
                <Price listing={listing} large />
                {listing.quantity != null && (
                  <span className="text-[12px] text-muted num">{num(listing.quantity)} {unitLabel(listing.unit, listing.quantity)} {t('common.available').toLowerCase()}</span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
                <div className="rounded-[5px] bg-cream px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.08em] text-muted">{t('common.condition')}</p>
                  <p className="mt-0.5 font-medium text-ink">{listing.condition || '—'}</p>
                </div>
                <div className="rounded-[5px] bg-cream px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.08em] text-muted">{t('common.quality')}</p>
                  <p className="mt-0.5 font-medium text-ink">{listing.quality || '—'}</p>
                </div>
              </div>

              <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted"><MapPin size={12} /> {place}</p>

              <div className="mt-4 grid gap-2">
                {canTransact ? (
                  <button type="button" className="btn btn-primary w-full" onClick={() => requireUser(() => setBuyOpen(true))}>
                    <Package size={15} /> Buy at asking price
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary w-full" onClick={() => requireUser(() => setOfferOpen(true))}>
                    Request a quotation
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-outline" onClick={() => requireUser(() => setOfferOpen(true))}>Make an offer</button>
                  <button type="button" className="btn btn-outline" onClick={startConversation}><MessageSquare size={14} /> {t('market.contact')}</button>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button type="button" onClick={share} className="inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"><Share2 size={13} /> {t('actions.share')}</button>
                  <button type="button" onClick={() => requireUser(() => setReportOpen(true))} className="inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-[#b3261e]"><Flag size={13} /> {t('actions.report')}</button>
                </div>
              </div>
            </div>

            {/* seller */}
            <div className="mt-4 rounded-[8px] border border-line bg-white p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Seller</p>
              <div className="mt-2.5 flex items-start gap-3">
                <Avatar name={seller.business?.name || seller.name} color={seller.business?.logoColor || seller.avatarColor} size={40} square={!!seller.business} />
                <div className="min-w-0">
                  {seller.business ? (
                    <Link to={`/businesses/${seller.business.slug}`} className="font-semibold text-ink hover:text-forest-800">{seller.business.name}</Link>
                  ) : (
                    <p className="font-semibold text-ink">{seller.name}</p>
                  )}
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <Verified verified={seller.business?.verified} />
                    <span className="text-[11px] text-muted">{seller.activeListings} active listings</span>
                  </div>
                  {seller.bio && <p className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-muted">{seller.bio}</p>}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link to={seller.business ? `/businesses/${seller.business.slug}` : `/marketplace?seller=${seller.publicId}`} className="btn btn-quiet btn-sm justify-center border border-line">View profile</Link>
                <button type="button" className="btn btn-quiet btn-sm justify-center border border-line" onClick={startConversation}>Message</button>
              </div>
            </div>

            <div className="mt-4 rounded-[8px] border border-line bg-white p-4">
              <p className="flex items-center gap-2 text-[12px] font-semibold text-ink"><Truck size={14} className="text-brand-700" /> Collection & delivery</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                Agree who arranges transport before payment. You can publish a collection request and compare provider quotes in SUKURA Logistics.
              </p>
              <Link to="/logistics" className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-700 hover:underline">Open logistics <ArrowRight size={12} className="flip-x" /></Link>
            </div>
          </div>
        </div>

        {pathways.length > 0 && (
          <section className="mt-12 border-t border-line pt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-[19px] font-bold">What this material can become</h2>
                <p className="mt-1 text-[12px] text-muted">
                  Published SUKURA projects that start from {listing.category.name.toLowerCase()}, each with a tutorial.
                </p>
              </div>
              <Link to={`/transform/academy?material=${listing.category.slug}`} className="text-[12px] font-semibold text-brand-700 hover:underline">
                All {listing.category.name.toLowerCase()} projects →
              </Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {pathways.map((p) => (
                <Link
                  key={p.slug} to={`/transform/project/${p.slug}`}
                  className="group flex gap-3 rounded-[7px] border border-line bg-white p-2.5 transition-colors hover:border-line-2"
                >
                  {p.media?.poster && (
                    <img src={p.media.poster} alt="" loading="lazy" className="h-14 w-[88px] shrink-0 rounded-[4px] object-cover" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold group-hover:text-brand-700">{p.product}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">{p.title}</p>
                    <p className="mt-1 text-[10.5px] text-muted num">
                      {p.safety === 'professional-only' ? 'Referral' : p.minutes ? `${Math.round((p.minutes / 60) * 10) / 10} h` : ''}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-12">
            <div className="flex items-end justify-between">
              <h2 className="font-display text-[19px] font-bold">{t('market.similar')}</h2>
              <Link to={`/marketplace?category=${listing.category.slug}`} className="text-[12px] font-semibold text-brand-700 hover:underline">More in {listing.category.name} →</Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {related.map((item) => <ListingCard key={item.id} listing={item} />)}
            </div>
          </section>
        )}
      </div>

      <OfferModal
        open={offerOpen} onClose={() => setOfferOpen(false)} listing={listing}
        onDone={() => { setOfferOpen(false); push('Offer sent. The seller has been notified.', 'success'); }}
      />
      <BuyModal open={buyOpen} onClose={() => setBuyOpen(false)} listing={listing} />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetId={listing.id} />
    </div>
  );
}

function OfferModal({ open, onClose, listing, onDone }: { open: boolean; onClose: () => void; listing: Listing; onDone: () => void }) {
  const { t } = useI18n();
  const { push } = useToast();
  const [quantity, setQuantity] = useState(String(listing.moq || listing.quantity || 1));
  const [price, setPrice] = useState(String(listing.price ?? ''));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setQuantity(String(listing.moq || listing.quantity || 1));
      setPrice(String(listing.price ?? ''));
      setMessage('');
      setErrors({});
    }
  }, [open, listing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api('/offers', { method: 'POST', body: { listingId: listing.publicId, quantity: Number(quantity), price: Number(price), message } });
      onDone();
    } catch (err: any) {
      if (err instanceof ApiError) {
        setErrors(err.errors || {});
        if (!err.errors) push(err.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Make an offer" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="offer-form" className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send offer'}</button>
      </>
    }>
      <form id="offer-form" onSubmit={submit} className="space-y-4">
        <div className="rounded-[6px] bg-cream px-3 py-2.5 text-[12px] text-ink-2">
          <p className="font-semibold text-ink">{listing.title}</p>
          <p className="mt-0.5 text-muted">Asking {listing.price != null ? money(listing.price, listing.currency) : 'price on request'} per {unitLabel(listing.unit, 1)}{listing.moq ? ` · minimum ${num(listing.moq)} ${unitLabel(listing.unit, listing.moq)}` : ''}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('common.quantity')} (${unitLabel(listing.unit, 2)})`} error={errors.quantity} required>
            <input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input" required />
          </Field>
          <Field label={`${t('common.price')} per ${unitLabel(listing.unit, 1)} (${listing.currency})`} error={errors.price} required>
            <input type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className="input" required />
          </Field>
        </div>
        <Field label="Message" hint="Mention collection, timing or a sample request.">
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} className="textarea" rows={3} maxLength={1500} />
        </Field>
        <p className="rounded-[5px] border border-line bg-white px-3 py-2 text-[11px] text-muted">
          Estimated value: <span className="font-semibold text-ink num">{money(Number(quantity || 0) * Number(price || 0), listing.currency)}</span>. This is not a payment; the seller must accept first.
        </p>
      </form>
    </Modal>
  );
}

function BuyModal({ open, onClose, listing }: { open: boolean; onClose: () => void; listing: Listing }) {
  const { t } = useI18n();
  const { push } = useToast();
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(String(listing.moq || 1));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setQuantity(String(listing.moq || 1)); setNote(''); } }, [open, listing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ transaction: { publicId: string } }>('/transactions', {
        method: 'POST', body: { listingId: listing.publicId, quantity: Number(quantity), note },
      });
      push('Transaction created. Confirm the details with the seller.', 'success');
      navigate(`/transactions/${res.transaction.publicId}`);
    } catch (err: any) {
      push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const total = Number(quantity || 0) * Number(listing.price || 0);

  return (
    <Modal open={open} onClose={onClose} title="Confirm purchase request" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="buy-form" className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create transaction'}</button>
      </>
    }>
      <form id="buy-form" onSubmit={submit} className="space-y-4">
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          This creates a transaction record at the seller's asking price. It does not take payment. The seller must confirm, then you coordinate collection.
        </p>
        <Field label={`${t('common.quantity')} (${unitLabel(listing.unit, 2)})`} required>
          <input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input" required />
        </Field>
        <Field label={t('common.notes')}>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className="textarea" rows={2} placeholder="Collection point, preferred date, payment method…" />
        </Field>
        <dl className="divide-y divide-line rounded-[6px] border border-line px-3 text-[12.5px]">
          <div className="flex justify-between py-2"><dt className="text-muted">Unit price</dt><dd className="font-medium num">{money(listing.price, listing.currency)}</dd></div>
          <div className="flex justify-between py-2"><dt className="text-muted">Quantity</dt><dd className="font-medium num">{num(Number(quantity))} {unitLabel(listing.unit, Number(quantity))}</dd></div>
          <div className="flex justify-between py-2"><dt className="text-muted">Estimated total</dt><dd className="font-semibold num">{money(total, listing.currency)}</dd></div>
        </dl>
      </form>
    </Modal>
  );
}

function ReportModal({ open, onClose, targetId }: { open: boolean; onClose: () => void; targetId: number }) {
  const { push } = useToast();
  const [reason, setReason] = useState('Inaccurate description');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ message: string }>('/reports', { method: 'POST', body: { targetType: 'listing', targetId, reason, details } });
      push(res.message, 'success');
      onClose();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Report this listing" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="report-form" className="btn btn-danger" disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
      </>
    }>
      <form id="report-form" onSubmit={submit} className="space-y-4">
        <Field label="Reason" required>
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="select">
            {['Inaccurate description', 'Suspected fraud', 'Prohibited material', 'Duplicate listing', 'Misleading photos', 'Other'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="What is wrong?" hint="Be specific. Reports are reviewed by an administrator.">
          <textarea value={details} onChange={(e) => setDetails(e.target.value)} className="textarea" rows={3} />
        </Field>
      </form>
    </Modal>
  );
}
