import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, MapPin, Package, Plus, Star, Truck } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, money, num, unitLabel } from '../../lib/format';
import { Chip, EmptyState, Field, LoadingBlock, Modal, PageHeader, Spinner, Verified } from '../../components/ui';

type Request = {
  publicId: string; material: string; quantity: number; unit: string; pickupLocation: string; destination: string;
  preferredDate: string; status: string; createdAt: string; quotes: { publicId: string; provider: string; amount: number; currency: string; status: string }[];
  requester: { name: string };
};
type Provider = { id: number; publicId: string; name: string; serviceArea: string; vehicles: string[]; verified: boolean; rating: number; completedJobs: number; phone: string; email: string };

const STATUS_TONE: Record<string, 'brand' | 'amber' | 'sky' | 'rose' | 'default'> = {
  open: 'amber', provider_assigned: 'sky', collection_scheduled: 'sky', collected: 'sky',
  in_transit: 'sky', delivered: 'sky', completed: 'brand', cancelled: 'rose',
};

export default function Logistics() {
  const { user } = useAuth();
  const { push } = useToast();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'mine' | 'open' | 'providers'>('mine');
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [open, setOpen] = useState(false);
  const [providerProfile, setProviderProfile] = useState<any>(null);

  const loadRequests = (scope: 'mine' | 'open') => {
    if (!user) { setRequests([]); return; }
    setRequests(null);
    api<{ requests: Request[]; providerProfile: any }>(`/logistics/requests${scope === 'open' ? '?scope=open' : ''}`)
      .then((res) => { setRequests(res.requests); setProviderProfile(res.providerProfile); })
      .catch(() => setRequests([]));
  };

  useEffect(() => {
    if (tab === 'providers') {
      setProviders(null);
      api<{ providers: Provider[] }>('/logistics/providers').then((res) => setProviders(res.providers)).catch(() => setProviders([]));
    } else {
      loadRequests(tab === 'open' ? 'open' : 'mine');
    }
  }, [tab, user?.id]);

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-6">
          <PageHeader
            eyebrow="SUKURA Logistics"
            title="Collection and delivery"
            sub="Publish what needs moving, compare provider quotations, and keep the collection record with the transaction."
            action={user ? <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Plus size={14} /> New collection request</button> : <Link to="/signin?next=/logistics" className="btn btn-primary btn-sm">Sign in to request collection</Link>}
          />
          <div className="mt-5 flex gap-1">
            {[['mine', 'My requests'], ['open', 'Open requests'], ['providers', 'Providers']].map(([value, label]) => (
              <button key={value} type="button" onClick={() => setTab(value as any)} className={`rounded-[5px] px-3 py-1.5 text-[12px] font-medium ${tab === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-sand'}`}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="container-page py-7">
        {tab !== 'providers' && (
          <>
            {!user ? (
              <div className="rounded-[7px] border border-line bg-white p-10 text-center">
                <Truck size={22} className="mx-auto text-muted" />
                <p className="mt-3 font-display text-[16px] font-bold">Sign in to manage collection requests</p>
                <p className="mx-auto mt-1 max-w-md text-[12px] text-muted">Your requests, provider quotations and delivery events stay attached to your transaction.</p>
                <Link to="/signin?next=/logistics" className="btn btn-primary btn-sm mt-4">Sign in</Link>
              </div>
            ) : !requests ? <LoadingBlock /> : requests.length === 0 ? (
              <div className="rounded-[7px] border border-line bg-white">
                <EmptyState
                  title={tab === 'open' ? 'No open requests' : 'No collection requests yet'}
                  body="Create a request with the material, quantity, collection point and destination. Providers can then quote."
                  action={tab === 'mine' ? <button type="button" className="btn btn-primary btn-sm mt-1" onClick={() => setOpen(true)}>Create a request</button> : undefined}
                />
              </div>
            ) : (
              <ul className="space-y-2.5">
                {requests.map((r) => (
                  <li key={r.publicId} className="rounded-[7px] border border-line bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/logistics/requests/${r.publicId}`} className="text-[13px] font-semibold hover:text-brand-700">{r.material}</Link>
                          <Chip tone={STATUS_TONE[r.status] || 'default'}>{r.status.replace(/_/g, ' ')}</Chip>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <MapPin size={11} /> {r.pickupLocation} <ArrowRight size={10} className="flip-x" /> {r.destination}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {num(r.quantity)} {unitLabel(r.unit, r.quantity)} · preferred {r.preferredDate ? date(r.preferredDate) : 'flexible'} · {r.quotes.length} quote{r.quotes.length === 1 ? '' : 's'}
                          {tab === 'open' && ` · ${r.requester.name}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {r.quotes.length > 0 && <span className="text-[11px] text-muted">from <span className="font-semibold text-ink num">{money(Math.min(...r.quotes.map((q) => q.amount)))}</span></span>}
                        <Link to={`/logistics/requests/${r.publicId}`} className="btn btn-outline btn-sm">Open</Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {tab === 'providers' && (
          !providers ? <LoadingBlock /> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {providers.map((p) => (
                <div key={p.id} className="rounded-[7px] border border-line bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-[14px] font-bold">{p.name}</h2>
                      <p className="mt-0.5 text-[10.5px] text-muted">{p.serviceArea}</p>
                    </div>
                    <Verified verified={p.verified} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.vehicles.map((v) => <Chip key={v}>{v}</Chip>)}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-[10.5px] text-muted">
                    <span className="flex items-center gap-1"><Star size={11} className="fill-gold text-gold" /> {p.rating ? p.rating.toFixed(1) : '—'} · {num(p.completedJobs)} jobs</span>
                    <span>{p.phone}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      <RequestModal open={open} onClose={() => setOpen(false)} transactionId={params.get('transaction') || ''} onCreated={() => { setOpen(false); setTab('mine'); loadRequests('mine'); }} />
    </div>
  );
}

function RequestModal({ open, onClose, transactionId, onCreated }: { open: boolean; onClose: () => void; transactionId: string; onCreated: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    material: '', quantity: '', unit: 'kg', pickupLocation: '', destination: '',
    preferredDate: '', vehicleType: 'Pickup (1 t)', notes: '', contact: '',
  });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setForm((f) => ({ ...f, material: f.material || '', preferredDate: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10) }));
      setErrors({});
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const res = await api<{ request: { publicId: string } }>('/logistics/requests', {
        method: 'POST',
        body: { ...form, quantity: Number(form.quantity), transactionId: transactionId || undefined },
      });
      push('Collection request published. Providers have been notified.', 'success');
      onCreated();
    } catch (err: any) {
      setErrors(err.errors || {});
      push(err.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="New collection request" width={560} footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="request-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner size={13} /> : <Truck size={14} />} Publish request</button>
      </>
    }>
      <form id="request-form" onSubmit={submit} className="space-y-3">
        <Field label="Material" error={errors.material} required>
          <input value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} className="input" placeholder="e.g. 200 kg crushed aluminium cans" required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" error={errors.quantity} required>
            <input type="number" min="0" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="input" required />
          </Field>
          <Field label="Unit">
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="select">
              {['kg', 'tonne', 'piece', 'bale'].map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Collection location" error={errors.pickupLocation} required>
          <input value={form.pickupLocation} onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })} className="input" placeholder="Sector, district" required />
        </Field>
        <Field label="Destination" error={errors.destination} required>
          <input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} className="input" placeholder="Yard or buyer address" required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preferred date">
            <input type="date" value={form.preferredDate} onChange={(e) => setForm({ ...form, preferredDate: e.target.value })} className="input" />
          </Field>
          <Field label="Vehicle needed">
            <select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })} className="select">
              {['Pickup (1 t)', 'Truck (3.5 t)', 'Truck (10 t)', 'Truck (20 t)', 'Flatbed'].map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Contact on site" hint="Phone number the driver should call.">
          <input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} className="input" />
        </Field>
        <Field label="Special handling">
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="textarea" placeholder="Access, loading equipment, weight limits…" />
        </Field>
        {transactionId && <p className="rounded-[4px] bg-cream px-3 py-2 text-[10.5px] text-muted">This request is linked to transaction {transactionId}.</p>}
      </form>
    </Modal>
  );
}
