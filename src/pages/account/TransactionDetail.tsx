import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, Star, Truck } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { dateTime, money, num, unitLabel, weight } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, ErrorState, Field, LoadingBlock, Modal, Spinner } from '../../components/ui';
import { PaymentPanel, type Payment, type PaymentConfig } from '../../components/PaymentPanel';

type Event = { id: number; status: string; note: string; created_at: string };
type Tx = {
  publicId: string; listing: { publicId: string; title: string; image: string | null; category: { name: string } };
  quantity: number; unit: string; agreedPrice: number; currency: string; status: string; note: string;
  createdAt: string; updatedAt: string; buyer: { name: string; publicId: string };
  seller: { name: string; publicId: string; business: string | null };
  events: Event[]; nextStatuses: string[];
};
type Impact = { quantity: number; unit: string; co2e_kg: number; landfill_kg: number; verified: number; method: string };
type Detail = {
  transaction: Tx; collectionRequests: any[]; impact: Impact[];
  counterparty: { name: string; publicId: string; businessId: number | null; businessName: string | null; businessSlug: string | null } | null;
  review: { rating: number; body: string; createdAt: string } | null;
  canReview: boolean;
  payment: Payment | null;
  paymentConfig: PaymentConfig;
  viewerRole: 'buyer' | 'seller' | 'admin';
};

const LABELS: Record<string, string> = {
  agreement: 'Agreement reached', confirmed: 'Confirmed', collection_requested: 'Collection requested',
  collection_scheduled: 'Collection scheduled', collected: 'Collected', in_transit: 'In transit',
  delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled', disputed: 'Disputed',
};
const NEXT_LABEL: Record<string, string> = {
  confirmed: 'Confirm the agreement', collection_requested: 'Request collection', collection_scheduled: 'Mark collection scheduled',
  collected: 'Mark as collected', in_transit: 'Mark in transit', delivered: 'Mark delivered', completed: 'Complete the transaction',
  cancelled: 'Cancel', disputed: 'Open a dispute',
};

export default function TransactionDetail() {
  const { publicId } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [advance, setAdvance] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const load = () => {
    setError(null);
    api<Detail>(`/transactions/${publicId}`).then(setData).catch((err) => setError(err.message));
  };
  useEffect(load, [publicId]);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (!rating) { push('Choose a rating first.', 'error'); return; }
    setReviewBusy(true);
    try {
      await api(`/transactions/${data.transaction.publicId}/review`, { method: 'POST', body: { rating, body: reviewBody } });
      push('Review posted. Thank you for keeping the record honest.', 'success');
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setReviewBusy(false); }
  };

  const update = async (status: string) => {
    if (!data) return;
    setBusy(true);
    try {
      await api(`/transactions/${data.transaction.publicId}/status`, { method: 'PATCH', body: { status, note } });
      push(`Transaction updated to ${LABELS[status] || status}.`, 'success');
      setAdvance(null);
      setNote('');
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  if (error) return <AccountShell title="Transaction"><ErrorState message={error} onRetry={load} /></AccountShell>;
  if (!data) return <AccountShell title="Transaction"><LoadingBlock /></AccountShell>;

  const t = data.transaction;
  const isBuyer = t.buyer.name === user?.name;
  const impact = data.impact[0];
  const total = t.agreedPrice * t.quantity;

  return (
    <AccountShell
      title="Transaction"
      eyebrow={`TX ${t.publicId.replace('trx_', '').toUpperCase()}`}
      sub={`${t.listing.category.name} · created ${dateTime(t.createdAt)}`}
      action={<Link to="/transactions" className="btn btn-outline btn-sm">All transactions</Link>}
    >
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <section className="rounded-[7px] border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {t.listing.image && <img src={t.listing.image} alt="" className="h-16 w-20 rounded-[4px] object-cover" />}
                <div>
                  <Link to={`/listings/${t.listing.publicId}`} className="font-display text-[15px] font-bold hover:text-brand-700">{t.listing.title}</Link>
                  <p className="mt-0.5 text-[11px] text-muted">{num(t.quantity)} {unitLabel(t.unit, t.quantity)} · {money(t.agreedPrice, t.currency)} per {unitLabel(t.unit, 1)}</p>
                </div>
              </div>
              <Chip tone={t.status === 'completed' ? 'brand' : t.status === 'cancelled' || t.status === 'disputed' ? 'rose' : 'amber'}>{LABELS[t.status] || t.status}</Chip>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[12px] sm:grid-cols-4">
              <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Buyer</dt><dd className="mt-0.5 font-medium">{t.buyer.name}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Seller</dt><dd className="mt-0.5 font-medium">{t.seller.business || t.seller.name}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Quantity</dt><dd className="mt-0.5 font-medium num">{num(t.quantity)} {unitLabel(t.unit, t.quantity)}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Value</dt><dd className="mt-0.5 font-semibold num">{money(total, t.currency)}</dd></div>
            </dl>

            {t.note && <p className="mt-3 rounded-[4px] bg-cream px-3 py-2 text-[11.5px] text-ink-2">{t.note}</p>}

            <div className="mt-4 border-t border-line pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">What happens next</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {t.nextStatuses.length === 0 ? (
                  <p className="text-[11.5px] text-muted">This transaction is closed. No further status changes are possible.</p>
                ) : t.nextStatuses.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setAdvance(s)}
                    className={`btn btn-sm ${s === 'completed' ? 'btn-primary' : s === 'cancelled' || s === 'disputed' ? 'btn-quiet border border-line' : 'btn-outline'}`}
                  >
                    {NEXT_LABEL[s] || s}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">Both parties can update the status. Only mark a step complete when it has actually happened.</p>
            </div>
          </section>


          <PaymentPanel
            payment={data.payment}
            config={data.paymentConfig}
            transactionStatus={data.transaction.status}
            viewerRole={data.viewerRole}
            transactionId={data.transaction.publicId}
            onChange={load}
          />

          {(data.canReview || data.review) && data.counterparty && (
            <section className="rounded-[7px] border border-line bg-white p-5">
              <h2 className="font-display text-[14px] font-bold">Review the trade</h2>
              {data.review ? (
                <div className="mt-2">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={14} className={n <= data.review!.rating ? 'fill-amber-500 text-amber-500' : 'text-line-2'} />
                    ))}
                    <span className="ms-1 text-[11.5px] text-muted">{dateTime(data.review.createdAt)}</span>
                  </div>
                  {data.review.body && <p className="mt-2 text-[12px] leading-relaxed text-ink-2">{data.review.body}</p>}
                </div>
              ) : (
                <form onSubmit={submitReview} className="mt-2">
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    How did it go with {data.counterparty.businessName || data.counterparty.name}? The rating appears on their public profile.
                  </p>
                  <div className="mt-2.5 flex items-center gap-1" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={rating === n}
                        aria-label={`${n} of 5`}
                        onClick={() => setRating(n)}
                        className="rounded p-0.5"
                      >
                        <Star size={20} className={n <= rating ? 'fill-amber-500 text-amber-500' : 'text-line-2 hover:text-amber-500'} />
                      </button>
                    ))}
                    <span className="ms-1.5 text-[11px] text-muted">{rating ? `${rating} / 5` : 'Not rated'}</span>
                  </div>
                  <textarea
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value)}
                    rows={3}
                    maxLength={1500}
                    placeholder="What was accurate, what was late, what would you tell the next buyer?"
                    className="textarea mt-2.5"
                  />
                  <button type="submit" disabled={reviewBusy || !rating} className="btn btn-primary btn-sm mt-2.5">
                    {reviewBusy ? <Spinner size={12} /> : null} Post review
                  </button>
                </form>
              )}
            </section>
          )}
          <section className="rounded-[7px] border border-line bg-white p-5">
            <h2 className="font-display text-[14px] font-bold">Record</h2>
            <ol className="mt-3 space-y-0">
              {t.events.map((e, i) => (
                <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < t.events.length - 1 && <span className="absolute start-[7px] top-4 h-full w-px bg-line" />}
                  <span className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ${i === t.events.length - 1 ? 'bg-brand-600' : 'bg-line-2'}`}>
                    {i === t.events.length - 1 && <Check size={8} className="text-white" />}
                  </span>
                  <div>
                    <p className="text-[12px] font-medium">{LABELS[e.status] || e.status}</p>
                    {e.note && <p className="text-[11px] text-muted">{e.note}</p>}
                    <p className="text-[10px] text-muted">{dateTime(e.created_at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-[7px] border border-line bg-white p-4">
            <h2 className="flex items-center gap-1.5 font-display text-[13.5px] font-bold"><Truck size={14} /> Collection</h2>
            {data.collectionRequests.length === 0 ? (
              <>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">No collection request yet. Publish one so logistics providers can quote.</p>
                <Link to={`/logistics?transaction=${t.publicId}`} className="btn btn-outline btn-sm mt-3 w-full justify-center">Request collection</Link>
              </>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.collectionRequests.map((r) => (
                  <li key={r.id} className="rounded-[4px] border border-line px-2.5 py-2">
                    <p className="text-[11.5px] font-medium">{r.material}</p>
                    <p className="text-[10px] text-muted">{num(r.quantity)} {unitLabel(r.unit, r.quantity)} · {r.status.replace(/_/g, ' ')}</p>
                    <Link to={`/logistics/requests/${r.public_id}`} className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand-700">Track <ArrowRight size={10} className="flip-x" /></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-[7px] border border-line bg-white p-4">
            <h2 className="font-display text-[13.5px] font-bold">Impact record</h2>
            {!impact ? (
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">An impact record is created when the transaction is marked complete.</p>
            ) : (
              <>
                <dl className="mt-2 space-y-1.5 text-[11.5px]">
                  <div className="flex justify-between"><dt className="text-muted">Material</dt><dd className="num">{weight(impact.landfill_kg)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">CO₂e avoided</dt><dd className="num">{num(impact.co2e_kg)} kg</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Verified</dt><dd>{impact.verified ? 'Yes' : 'Not yet verified'}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Method</dt><dd className="text-[10px]">{impact.method}</dd></div>
                </dl>
                <Link to="/impact#method" className="mt-2 inline-block text-[10.5px] font-semibold text-brand-700">How this is calculated →</Link>
              </>
            )}
          </section>

          <section className="rounded-[7px] border border-line bg-white p-4">
            <h2 className="font-display text-[13.5px] font-bold">Messages</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">Keep the negotiation and collection details in the conversation so both sides have the same record.</p>
            <Link to="/messages" className="btn btn-quiet btn-sm mt-2 w-full justify-center border border-line">Open messages</Link>
          </section>
        </aside>
      </div>

      <Modal open={!!advance} onClose={() => setAdvance(null)} title={advance ? NEXT_LABEL[advance] || 'Update status' : ''} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setAdvance(null)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => advance && update(advance)} disabled={busy}>{busy ? <Spinner size={13} /> : null} Confirm</button>
        </>
      }>
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          This will move the transaction from <strong>{LABELS[t.status]}</strong> to <strong>{advance ? LABELS[advance] : ''}</strong>. Both parties are notified and the change is recorded.
        </p>
        <Field label="Note (optional)" className="mt-3">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="textarea" placeholder="Weighbridge ticket number, vehicle, or reason for the change" />
        </Field>
      </Modal>
    </AccountShell>
  );
}
