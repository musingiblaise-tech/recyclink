import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, num, timeAgo, unitLabel } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, EmptyState, Field, LoadingBlock, Modal, Spinner, Tabs } from '../../components/ui';

type Offer = {
  publicId: string; listing: { publicId: string; title: string; image: string | null; unit: string };
  quantity: number; unit: string; price: number; currency: string; message: string; status: string;
  createdAt: string; buyer: { name: string }; seller: { name: string };
};

export default function Offers() {
  const { user } = useAuth();
  const { push } = useToast();
  const [box, setBox] = useState<'received' | 'sent'>('received');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [counter, setCounter] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setOffers(null);
    api<{ offers: Offer[] }>(`/offers?box=${box}`).then((res) => setOffers(res.offers)).catch(() => setOffers([]));
  };
  useEffect(load, [box]);

  const respond = async (offer: Offer, action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      await api(`/offers/${offer.publicId}/respond`, { method: 'POST', body: { action, ...extra } });
      push(action === 'accept' ? 'Offer accepted. A transaction has been created.' : action === 'reject' ? 'Offer declined.' : action === 'counter' ? 'Counter-offer sent.' : 'Offer withdrawn.', 'success');
      setCounter(null);
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AccountShell title="Offers" sub="Offers you have received and offers you have sent. Accepting an offer creates a transaction record.">
      <Tabs
        value={box}
        onChange={(id) => setBox(id as 'received' | 'sent')}
        tabs={[{ id: 'received', label: 'Received' }, { id: 'sent', label: 'Sent' }]}
      />

      {!offers ? <LoadingBlock /> : offers.length === 0 ? (
        <div className="mt-4 rounded-[7px] border border-line bg-white">
          <EmptyState
            title={box === 'received' ? 'No offers received yet' : 'You have not sent any offers'}
            body={box === 'received' ? 'Offers appear here when a buyer proposes a price on one of your listings.' : 'Open a listing and choose “Make an offer” to start a negotiation.'}
            action={<Link to={box === 'received' ? '/account/listings' : '/marketplace'} className="btn btn-outline btn-sm mt-1">{box === 'received' ? 'View my listings' : 'Browse the marketplace'}</Link>}
          />
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {offers.map((o) => {
            const mine = box === 'received' ? o.seller.name === user?.name : o.buyer.name === user?.name;
            return (
              <li key={o.publicId} className="rounded-[7px] border border-line bg-white p-4">
                <div className="flex flex-wrap items-start gap-3">
                  {o.listing.image && <img src={o.listing.image} alt="" className="h-14 w-16 rounded-[4px] object-cover" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/listings/${o.listing.publicId}`} className="text-[12.5px] font-semibold hover:text-brand-700">{o.listing.title}</Link>
                      <Chip tone={o.status === 'pending' ? 'amber' : o.status === 'accepted' ? 'brand' : o.status === 'rejected' || o.status === 'withdrawn' ? 'rose' : 'sky'}>{o.status}</Chip>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      {box === 'received' ? `From ${o.buyer.name}` : `To ${o.seller.name}`} · {timeAgo(o.createdAt)}
                    </p>
                    <p className="mt-1.5 text-[12px] text-ink-2">
                      {num(o.quantity)} {unitLabel(o.unit, o.quantity)} at <span className="font-semibold">{money(o.price, o.currency)}</span> per {unitLabel(o.unit, 1)}
                      <span className="ms-2 text-[10.5px] text-muted">Total {money(o.price * o.quantity, o.currency)}</span>
                    </p>
                    {o.message && <p className="mt-1.5 rounded-[4px] bg-cream px-2.5 py-1.5 text-[11px] leading-relaxed text-ink-2">“{o.message}”</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {box === 'received' && ['pending', 'countered'].includes(o.status) && (
                      <>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => respond(o, 'accept')} disabled={busy}>Accept</button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setCounter(o)} disabled={busy}>Counter</button>
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => respond(o, 'reject')} disabled={busy}>Decline</button>
                      </>
                    )}
                    {box === 'sent' && o.status === 'pending' && (
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => respond(o, 'withdraw')} disabled={busy}>Withdraw</button>
                    )}
                    {o.status === 'accepted' && (
                      <Link to="/transactions" className="btn btn-outline btn-sm">View transaction</Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!counter} onClose={() => setCounter(null)} title="Send a counter-offer" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setCounter(null)}>Cancel</button>
          <button type="submit" form="counter-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner size={13} /> : null} Send counter-offer</button>
        </>
      }>
        {counter && <CounterForm offer={counter} onSubmit={(price, message) => respond(counter, 'counter', { price, message })} />}
      </Modal>
    </AccountShell>
  );
}

function CounterForm({ offer, onSubmit }: { offer: Offer; onSubmit: (price: number, message: string) => void }) {
  const [price, setPrice] = useState(String(offer.price));
  const [message, setMessage] = useState('');
  return (
    <form id="counter-form" onSubmit={(e) => { e.preventDefault(); onSubmit(Number(price), message); }} className="space-y-4">
      <p className="text-[12px] text-ink-2">Their offer: <span className="font-semibold">{money(offer.price, offer.currency)}</span> per {unitLabel(offer.unit, 1)} for {num(offer.quantity)} {unitLabel(offer.unit, offer.quantity)}.</p>
      <Field label={`Your counter price (${offer.currency} per ${unitLabel(offer.unit, 1)})`} required>
        <input type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className="input" required />
      </Field>
      <Field label="Message" hint="Explain what changed: grade, quantity or collection.">
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className="textarea" />
      </Field>
    </form>
  );
}
