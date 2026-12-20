import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, MapPin } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, dateTime, money, num, unitLabel } from '../../lib/format';
import { Breadcrumb, Chip, ErrorState, Field, LoadingBlock, Modal, Spinner, Verified } from '../../components/ui';

type Quote = { publicId: string; provider: string; providerVerified?: boolean; amount: number; currency: string; message: string; status: string; createdAt: string };
type Request = {
  publicId: string; material: string; quantity: number; unit: string; pickupLocation: string; destination: string;
  preferredDate: string; vehicleType: string; notes: string; contact: string; status: string;
  createdAt: string; requester: { name: string }; provider: { name: string } | null; transaction: string | null;
  quotes: Quote[]; nextStatuses: string[];
};
type Event = { id: number; status: string; note: string; created_at: string };

const LABELS: Record<string, string> = {
  open: 'Open for quotes', provider_assigned: 'Provider assigned', collection_scheduled: 'Collection scheduled',
  collected: 'Collected', in_transit: 'In transit', delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
};
const NEXT: Record<string, string> = {
  provider_assigned: 'Assign provider', collection_scheduled: 'Schedule collection', collected: 'Mark collected',
  in_transit: 'Mark in transit', delivered: 'Mark delivered', completed: 'Complete', cancelled: 'Cancel request',
};

export default function RequestDetail() {
  const { publicId } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<{ request: Request; events: Event[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [advance, setAdvance] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError(null);
    api<{ request: Request; events: Event[] }>(`/logistics/requests/${publicId}`).then(setData).catch((err) => setError(err.message));
  };
  useEffect(load, [publicId]);

  const accept = async (quote: Quote) => {
    setBusy(true);
    try {
      await api(`/logistics/quotes/${quote.publicId}/accept`, { method: 'POST' });
      push(`${quote.provider} assigned to this collection.`, 'success');
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const updateStatus = async () => {
    if (!advance || !data) return;
    setBusy(true);
    try {
      await api(`/logistics/requests/${data.request.publicId}/status`, { method: 'PATCH', body: { status: advance, note } });
      push('Request updated.', 'success');
      setAdvance(null); setNote(''); load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <div className="container-page py-16"><LoadingBlock /></div>;

  const r = data.request;
  const isRequester = r.requester.name === user?.name;

  return (
    <div className="bg-cream">
      <div className="container-page py-7">
        <Breadcrumb items={[{ label: 'Logistics', to: '/logistics' }, { label: 'Collection request' }]} />
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[24px] font-extrabold tracking-[-0.02em]">{r.material}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-muted"><MapPin size={12} /> {r.pickupLocation} → {r.destination}</p>
          </div>
          <Chip tone={r.status === 'completed' ? 'brand' : r.status === 'cancelled' ? 'rose' : 'amber'}>{LABELS[r.status] || r.status}</Chip>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <section className="rounded-[7px] border border-line bg-white p-5">
              <dl className="grid grid-cols-2 gap-4 text-[12px] sm:grid-cols-3">
                {[
                  ['Quantity', `${num(r.quantity)} ${unitLabel(r.unit, r.quantity)}`],
                  ['Vehicle', r.vehicleType || '—'],
                  ['Preferred date', r.preferredDate ? date(r.preferredDate) : 'Flexible'],
                  ['Requester', r.requester.name],
                  ['Provider', r.provider?.name || 'Not assigned'],
                  ['Contact', r.contact || '—'],
                ].map(([label, value]) => (
                  <div key={label}><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">{label}</dt><dd className="mt-0.5 font-medium">{value}</dd></div>
                ))}
              </dl>
              {r.notes && <p className="mt-4 rounded-[4px] bg-cream px-3 py-2 text-[11.5px] text-ink-2">{r.notes}</p>}
              {r.transaction && <Link to={`/transactions/${r.transaction}`} className="mt-3 inline-block text-[11px] font-semibold text-brand-700">Linked transaction →</Link>}

              {r.nextStatuses.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                  {r.nextStatuses.map((s) => (
                    <button key={s} type="button" className={`btn btn-sm ${s === 'completed' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setAdvance(s)}>
                      {NEXT[s] || s}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[7px] border border-line bg-white">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="font-display text-[13.5px] font-bold">Quotations</h2>
                {!isRequester && <button type="button" onClick={() => setQuoteOpen(true)} className="btn btn-primary btn-sm">Submit a quote</button>}
              </div>
              {r.quotes.length === 0 ? (
                <p className="px-4 py-6 text-[11.5px] text-muted">No quotations yet. Providers are notified when a request is published.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {r.quotes.map((q) => (
                    <li key={q.publicId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><p className="text-[12px] font-semibold">{q.provider}</p>{q.providerVerified && <Verified verified />}</div>
                        <p className="text-[10.5px] text-muted">{q.message || 'No note'} · {dateTime(q.createdAt)}</p>
                      </div>
                      <span className="text-[13px] font-semibold num">{money(q.amount, q.currency)}</span>
                      {q.status === 'accepted' ? <Chip tone="brand">Accepted</Chip>
                        : q.status === 'declined' ? <Chip tone="rose">Declined</Chip>
                          : isRequester && ['open', 'provider_assigned'].includes(r.status) ? (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => accept(q)} disabled={busy}>Accept</button>
                          ) : <Chip>{q.status}</Chip>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-line px-4 py-2.5 text-[10px] text-muted">Quotations are set by providers. SUKURA does not set or guarantee transport prices.</p>
            </section>
          </div>

          <aside className="space-y-5">
            <section className="rounded-[7px] border border-line bg-white p-4">
              <h2 className="font-display text-[13.5px] font-bold">Tracking</h2>
              <ol className="mt-3 space-y-0">
                {data.events.map((e, i) => (
                  <li key={e.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                    {i < data.events.length - 1 && <span className="absolute start-[6px] top-3.5 h-full w-px bg-line" />}
                    <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${i === data.events.length - 1 ? 'bg-brand-600' : 'bg-line-2'}`} />
                    <div>
                      <p className="text-[11.5px] font-medium">{LABELS[e.status] || e.status}</p>
                      {e.note && <p className="text-[10.5px] text-muted">{e.note}</p>}
                      <p className="text-[9.5px] text-muted">{dateTime(e.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-muted">Live GPS tracking is not connected on this deployment. Status updates are recorded manually by the parties.</p>
            </section>
            <section className="rounded-[7px] border border-line bg-white p-4 text-[11.5px] leading-relaxed text-muted">
              <p className="font-semibold text-ink">Before the truck arrives</p>
              <p className="mt-1">Confirm the weight, access and loading equipment in the message thread. Photograph the load at collection and at delivery.</p>
              <Link to="/messages" className="mt-2 inline-block font-semibold text-brand-700">Open messages →</Link>
            </section>
          </aside>
        </div>
      </div>

      <QuoteModal open={quoteOpen} onClose={() => setQuoteOpen(false)} requestId={r.publicId} onDone={() => { setQuoteOpen(false); load(); }} />

      <Modal open={!!advance} onClose={() => setAdvance(null)} title={advance ? NEXT[advance] || 'Update request' : ''} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setAdvance(null)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={updateStatus} disabled={busy}>{busy ? <Spinner size={13} /> : <Check size={14} />} Confirm</button>
        </>
      }>
        <p className="text-[12.5px] leading-relaxed text-ink-2">The requester and provider are both notified, and the event is added to the tracking record.</p>
        <Field label="Note (optional)" className="mt-3">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="textarea" placeholder="Vehicle registration, weighbridge ticket, delay reason…" />
        </Field>
      </Modal>
    </div>
  );
}

function QuoteModal({ open, onClose, requestId, onDone }: { open: boolean; onClose: () => void; requestId: string; onDone: () => void }) {
  const { push } = useToast();
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Modal open={open} onClose={onClose} title="Submit a transport quotation" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="quote-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner size={13} /> : null} Send quotation</button>
      </>
    }>
      <form id="quote-form" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          await api(`/logistics/requests/${requestId}/quotes`, { method: 'POST', body: { amount: Number(amount), message } });
          push('Quotation submitted.', 'success'); onDone();
        } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
      }} className="space-y-3">
        <Field label="Amount (RWF)" required>
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" required />
        </Field>
        <Field label="What the price includes" hint="Vehicle, fuel, loading, border handling.">
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className="textarea" />
        </Field>
        <p className="text-[10.5px] text-muted">A logistics provider profile is required. If you do not have one, contact support to create it.</p>
      </form>
    </Modal>
  );
}
