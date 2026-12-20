import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, BarChart3, Boxes, ClipboardCheck, ExternalLink, Package, Plus, Receipt,
  Settings2, ShieldCheck, ShoppingCart, Truck, Users, Wallet,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, money, monthLabel, num, unitLabel, weight } from '../../lib/format';
import { Avatar, Chip, EmptyState, ErrorState, Field, LoadingBlock, Modal, Spinner, Verified } from '../../components/ui';

type Business = {
  id: number; publicId: string; name: string; slug: string; tagline: string; description: string;
  industry: string; logoColor: string; coverImage: string; city: string; district: string; province: string;
  phone: string; email: string; website: string; verified: boolean; verificationStatus: string; foundedYear: number; employees: string;
};
type Dashboard = {
  business: Business;
  metrics: { revenue: number; spend: number; expenses: number; margin: number; activeListings: number; views: number; pendingOffers: number; lowStock: number; inventoryItems: number; impactQuantity: number; impactCo2e: number };
  listings: any[]; inventory: any[]; lowStock: any[]; offers: any[]; transactions: any[]; sales: any[]; expenses: any[];
};

const TABS = [
  ['overview', 'Overview', BarChart3], ['listings', 'Listings', Boxes], ['inventory', 'Inventory', Boxes],
  ['orders', 'Orders', Package], ['sales', 'Sales', ShoppingCart], ['purchases', 'Purchases', ClipboardCheck],
  ['expenses', 'Expenses', Receipt], ['customers', 'Customers', Users],
  ['suppliers', 'Suppliers', Truck], ['analytics', 'Analytics', BarChart3],
  ['verification', 'Verification', ShieldCheck], ['profile', 'Profile', Settings2],
] as const;

export default function BusinessDashboard() {
  const { id, tab = 'overview' } = useParams();
  const numericId = Number(id);
  const businessId = Number.isFinite(numericId) ? numericId : 0;
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // /business/<slug> is a link people paste; swap it for the numeric dashboard URL.
  useEffect(() => {
    if (businessId || !id) return;
    api<{ business: { id: number } }>(`/businesses/${id}`)
      .then(({ business }) => navigate(`/business/${business.id}/${tab}`, { replace: true }))
      .catch(() => setError('This business could not be found.'));
  }, [businessId, id, tab, navigate]);

  const load = () => {
    if (!businessId) return;
    setError(null);
    api<Dashboard>(`/businesses/${businessId}/dashboard`)
      .then(setData)
      .catch((err) => setError(err.message));
  };
  useEffect(() => { load(); }, [businessId, refreshKey]);

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <div className="container-page py-16"><LoadingBlock /></div>;

  const b = data.business;
  const m = data.metrics;
  const activeTab = TABS.find(([key]) => key === tab) ? tab : 'overview';

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-5">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar name={b.name} color={b.logoColor} size={46} square />
            <div className="min-w-0 flex-1 basis-[200px]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="font-display text-[19px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[21px]">{b.name}</h1>
                {b.verified ? <Verified verified /> : <Chip tone={b.verificationStatus === 'pending' ? 'amber' : 'default'}>{b.verificationStatus === 'pending' ? 'Verification in review' : 'Not verified'}</Chip>}
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted">{b.industry} · {b.district}, {b.province}</p>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <Link to={`/businesses/${b.slug}`} className="btn btn-outline btn-sm flex-1 justify-center sm:flex-none"><ExternalLink size={13} /> Public profile</Link>
              <Link to="/sell" className="btn btn-primary btn-sm flex-1 justify-center sm:flex-none"><Plus size={14} /> New listing</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-6 py-6 lg:grid-cols-[210px_1fr]">
        <aside>
          <nav className="overflow-hidden rounded-[7px] border border-line bg-white py-1" aria-label="Business tools">
            {TABS.map(([key, label, Icon]) => (
              <Link
                key={key}
                to={`/business/${businessId}/${key}`}
                className={`flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-medium ${activeTab === key ? 'bg-brand-50 text-brand-700' : 'text-ink-2 hover:bg-cream'}`}
              >
                <Icon size={14} /> {label}
                {key === 'inventory' && m.lowStock > 0 && <span className="ms-auto rounded bg-[#fdf0d5] px-1.5 text-[9px] font-bold text-[#8a5a00]">{m.lowStock}</span>}
                {key === 'overview' && m.pendingOffers > 0 && <span className="ms-auto rounded bg-brand-100 px-1.5 text-[9px] font-bold text-brand-700">{m.pendingOffers}</span>}
              </Link>
            ))}
          </nav>
          <div className="mt-3 rounded-[7px] border border-line bg-white p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Impact</p>
            <p className="mt-1 font-display text-[17px] font-bold num">{weight(m.impactQuantity)}</p>
            <p className="text-[10px] text-muted">recovered · {num(m.impactCo2e)} kg CO₂e est.</p>
            <Link to="/impact" className="mt-1.5 inline-block text-[10.5px] font-semibold text-brand-700">Method →</Link>
          </div>
        </aside>

        <main>
          {activeTab === 'overview' && <Overview data={data} />}
          {activeTab === 'listings' && <ListingsTab business={b} />}
          {activeTab === 'inventory' && <InventoryTab businessId={businessId} onChange={() => setRefreshKey((k) => k + 1)} />}
          {activeTab === 'orders' && <OrdersTab businessId={businessId} />}
          {activeTab === 'sales' && <SalesTab businessId={businessId} onChange={() => setRefreshKey((k) => k + 1)} />}
          {activeTab === 'purchases' && <PurchasesTab businessId={businessId} onChange={() => setRefreshKey((k) => k + 1)} />}
          {activeTab === 'expenses' && <ExpensesTab businessId={businessId} onChange={() => setRefreshKey((k) => k + 1)} />}
          {activeTab === 'customers' && <CustomersTab businessId={businessId} />}
          {activeTab === 'suppliers' && <SuppliersTab businessId={businessId} />}
          {activeTab === 'analytics' && <AnalyticsTab businessId={businessId} />}
          {activeTab === 'verification' && <VerificationTab business={b} onDone={() => setRefreshKey((k) => k + 1)} />}
          {activeTab === 'profile' && <ProfileTab business={b} onDone={() => setRefreshKey((k) => k + 1)} />}
        </main>
      </div>
    </div>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'good' | 'warn' }) {
  return (
    <div className="rounded-[7px] border border-line bg-white px-4 py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className={`mt-1.5 font-display text-[20px] font-bold leading-none num ${tone === 'warn' ? 'text-[#8a5a00]' : ''}`}>{value}</p>
      {note && <p className="mt-1 text-[10px] text-muted">{note}</p>}
    </div>
  );
}

function Overview({ data }: { data: Dashboard }) {
  const m = data.metrics;
  return (
    <div className="space-y-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Revenue" value={money(m.revenue)} note={`${data.sales.length} recorded sales`} />
        <Metric label="Costs" value={money(m.expenses + m.spend)} note="Purchases + expenses" />
        <Metric label="Margin" value={money(m.margin)} note="Revenue − costs" tone={m.margin < 0 ? 'warn' : 'good'} />
        <Metric label="Low stock" value={num(m.lowStock)} note={`of ${m.inventoryItems} items`} tone={m.lowStock ? 'warn' : undefined} />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-[13.5px] font-bold">Needs attention</h2>
            <Link to={`/business/${data.business.id}/inventory`} className="text-[11px] font-semibold text-brand-700">Inventory →</Link>
          </div>
          {data.lowStock.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No items below their reorder level.</p> : (
            <ul className="divide-y divide-line">
              {data.lowStock.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                  <AlertTriangle size={14} className="shrink-0 text-[#c98a00]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-medium">{i.name}</p>
                    <p className="text-[10px] text-muted">Reorder at {num(i.reorder_level)} {i.unit}</p>
                  </div>
                  <span className="text-[11.5px] font-semibold num">{num(i.quantity)} {i.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-[13.5px] font-bold">Offers</h2>
            <Link to="/offers" className="text-[11px] font-semibold text-brand-700">All →</Link>
          </div>
          {data.offers.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No offers received yet.</p> : (
            <ul className="divide-y divide-line">
              {data.offers.slice(0, 4).map((o) => (
                <li key={o.publicId} className="flex items-center gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-medium">{o.listing}</p>
                    <p className="text-[10px] text-muted">{num(o.quantity)} {unitLabel(o.unit, o.quantity)}</p>
                  </div>
                  <span className="text-[11px] font-semibold num">{money(o.price, o.currency)}</span>
                  <Chip tone={o.status === 'pending' ? 'amber' : 'default'}>{o.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-[13.5px] font-bold">Recent sales</h2>
            <Link to={`/business/${data.business.id}/sales`} className="text-[11px] font-semibold text-brand-700">Record →</Link>
          </div>
          {data.sales.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No sales recorded.</p> : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Buyer</th><th>Item</th><th className="text-end">Total</th></tr></thead>
                <tbody>{data.sales.map((s) => (
                  <tr key={s.id}><td className="text-[11.5px]">{s.buyer_name}</td><td className="text-[11.5px]">{s.item}</td><td className="text-end num">{money(s.unit_price * s.quantity, s.currency)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-[13.5px] font-bold">Recent expenses</h2>
            <Link to={`/business/${data.business.id}/expenses`} className="text-[11px] font-semibold text-brand-700">Record →</Link>
          </div>
          {data.expenses.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No expenses recorded.</p> : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Category</th><th>Description</th><th className="text-end">Amount</th></tr></thead>
                <tbody>{data.expenses.map((e) => (
                  <tr key={e.id}><td className="text-[11.5px]">{e.category}</td><td className="text-[11.5px]">{e.description}</td><td className="text-end num">{money(e.amount, e.currency)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-[7px] border border-line bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11.5px] text-ink-2"><span className="font-semibold">{num(m.activeListings)}</span> active listings · <span className="font-semibold">{num(m.views)}</span> views · <span className="font-semibold">{num(m.pendingOffers)}</span> offers waiting</p>
          <Link to={`/business/${data.business.id}/analytics`} className="text-[11.5px] font-semibold text-brand-700">Open analytics →</Link>
        </div>
      </section>
    </div>
  );
}

function ListingsTab({ business }: { business: Business }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    api<{ listings: any[] }>(`/listings?business=${business.slug}&limit=48`).then((res) => setRows(res.listings)).catch(() => setRows([]));
  }, [business.slug]);

  if (!rows) return <LoadingBlock />;
  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-[13.5px] font-bold">Business listings</h2>
        <Link to="/sell" className="btn btn-primary btn-sm"><Plus size={13} /> Add</Link>
      </div>
      {rows.length === 0 ? <EmptyState title="No listings yet" body="Publish material or products to appear in the marketplace." action={<Link to="/sell" className="btn btn-primary btn-sm mt-1">Create listing</Link>} /> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Listing</th><th>Status</th><th className="text-end">Views</th><th className="text-end">Quantity</th><th className="text-end">Price</th></tr></thead>
            <tbody>{rows.map((l) => (
              <tr key={l.publicId}>
                <td><Link to={`/listings/${l.publicId}`} className="line-clamp-1 font-medium hover:text-brand-700">{l.title}</Link></td>
                <td><Chip tone={l.status === 'active' ? 'brand' : 'default'}>{l.status}</Chip></td>
                <td className="text-end num">{num(l.views)}</td>
                <td className="text-end num">{num(l.quantity)} {unitLabel(l.unit, l.quantity)}</td>
                <td className="text-end num">{l.price != null ? money(l.price, l.currency) : 'Quote'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function InventoryTab({ businessId, onChange }: { businessId: number; onChange: () => void }) {
  const { push } = useToast();
  const [data, setData] = useState<{ inventory: any[]; movements: any[] } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [adjust, setAdjust] = useState<any | null>(null);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);

  const load = () => api<{ inventory: any[]; movements: any[] }>(`/businesses/${businessId}/inventory`).then(setData).catch(() => setData({ inventory: [], movements: [] }));
  useEffect(() => { load(); }, [businessId]);
  useEffect(() => { api<{ categories: any[] }>('/categories').then((res) => setCategories(res.categories.filter((c: any) => c.division !== 'fashion'))).catch(() => {}); }, []);

  const refresh = () => { load(); onChange(); };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-[7px] border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-display text-[13.5px] font-bold">Inventory</h2>
          <button type="button" onClick={() => setAddOpen(true)} className="btn btn-primary btn-sm"><Plus size={13} /> Add item</button>
        </div>
        {!data ? <LoadingBlock /> : data.inventory.length === 0 ? <EmptyState title="No inventory yet" body="Record what you hold so you can see stock levels and low-stock alerts." action={<button type="button" className="btn btn-primary btn-sm mt-1" onClick={() => setAddOpen(true)}>Add the first item</button>} /> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Item</th><th>Category</th><th className="text-end">In stock</th><th className="text-end">Reorder at</th><th>Location</th><th className="text-end">Cost</th><th className="text-end">Actions</th></tr></thead>
              <tbody>{data.inventory.map((i) => (
                <tr key={i.id} className={i.low ? 'bg-[#fdf9ef]' : ''}>
                  <td className="font-medium">{i.name}{i.low && <span className="ms-1.5 text-[9px] font-bold uppercase text-[#8a5a00]">low</span>}</td>
                  <td className="text-[11px] text-muted">{i.category || '—'}</td>
                  <td className="text-end num">{num(i.quantity)} {i.unit}</td>
                  <td className="text-end num">{num(i.reorderLevel)}</td>
                  <td className="text-[11px]">{i.location || '—'}</td>
                  <td className="text-end num">{i.costPrice ? money(i.costPrice) : '—'}</td>
                  <td className="text-end"><button type="button" className="btn btn-quiet btn-sm" onClick={() => setAdjust(i)}>Adjust</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-[7px] border border-line bg-white">
        <div className="border-b border-line px-4 py-3"><h2 className="font-display text-[13.5px] font-bold">Movement history</h2></div>
        {!data || data.movements.length === 0 ? <p className="px-4 py-5 text-[11.5px] text-muted">No movements recorded.</p> : (
          <div className="max-h-[320px] overflow-y-auto">
            <div className="overflow-x-auto"><table className="table">
              <thead><tr><th>Date</th><th>Item</th><th>Type</th><th className="text-end">Quantity</th><th>Note</th></tr></thead>
              <tbody>{data.movements.map((mv) => (
                <tr key={mv.id}>
                  <td className="text-[11px] text-muted">{date(mv.created_at)}</td>
                  <td className="text-[11.5px]">{mv.item_name}</td>
                  <td><Chip tone={mv.type === 'in' ? 'brand' : mv.type === 'out' ? 'sky' : 'amber'}>{mv.type}</Chip></td>
                  <td className="text-end num">{num(mv.quantity)}</td>
                  <td className="text-[11px] text-muted">{mv.note || '—'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
        )}
      </section>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add inventory item" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setAddOpen(false)}>Cancel</button>
          <button type="submit" form="inv-form" className="btn btn-primary">Add item</button>
        </>
      }>
        <RecordForm
          id="inv-form" submitLabel="Add"
          fields={[
            { key: 'name', label: 'Item name', required: true },
            { key: 'categoryId', label: 'Category', type: 'select', options: categories.map((c) => ({ value: String(c.id), label: c.name })) },
            { key: 'quantity', label: 'Opening quantity', type: 'number', required: true },
            { key: 'unit', label: 'Unit', type: 'select', options: ['kg', 'tonne', 'piece', 'litre'].map((u) => ({ value: u, label: u })) },
            { key: 'reorderLevel', label: 'Reorder level', type: 'number' },
            { key: 'location', label: 'Storage location' },
            { key: 'costPrice', label: 'Cost per unit (RWF)', type: 'number' },
          ]}
          onSubmit={async (values) => {
            await api(`/businesses/${businessId}/inventory`, { method: 'POST', body: values });
            push('Inventory item added.', 'success'); setAddOpen(false); refresh();
          }}
        />
      </Modal>

      <Modal open={!!adjust} onClose={() => setAdjust(null)} title={`Adjust stock — ${adjust?.name || ''}`} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setAdjust(null)}>Cancel</button>
          <button type="submit" form="adj-form" className="btn btn-primary">Save movement</button>
        </>
      }>
        {adjust && (
          <RecordForm
            id="adj-form" submitLabel="Save"
            fields={[
              { key: 'type', label: 'Movement', type: 'select', options: [{ value: 'in', label: 'Stock in' }, { value: 'out', label: 'Stock out' }, { value: 'adjust', label: 'Set exact quantity' }] },
              { key: 'quantity', label: `Quantity (${adjust.unit})`, type: 'number', required: true },
              { key: 'note', label: 'Note', type: 'textarea' },
            ]}
            onSubmit={async (values) => {
              await api(`/businesses/${businessId}/inventory/${adjust.id}/movements`, { method: 'POST', body: values });
              push('Stock updated.', 'success'); setAdjust(null); refresh();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function SalesTab({ businessId, onChange }: { businessId: number; onChange: () => void }) {
  const { push } = useToast();
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = () => api<{ sales: any[] }>(`/businesses/${businessId}/sales`).then((res) => setRows(res.sales)).catch(() => setRows([]));
  useEffect(() => { load(); }, [businessId]);
  const total = (rows || []).reduce((s, r) => s + r.unit_price * r.quantity, 0);

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div><h2 className="font-display text-[13.5px] font-bold">Sales</h2><p className="text-[10.5px] text-muted">{rows?.length || 0} records · {money(total)}</p></div>
        <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Plus size={13} /> Record sale</button>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? <EmptyState title="No sales recorded" body="Record a sale when material leaves the yard so revenue and margin stay accurate." /> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Date</th><th>Buyer</th><th>Item</th><th className="text-end">Quantity</th><th className="text-end">Unit price</th><th className="text-end">Total</th><th>Status</th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}>
                <td className="text-[11px] text-muted">{date(s.sold_at)}</td>
                <td className="text-[11.5px]">{s.buyer_name}</td>
                <td className="text-[11.5px]">{s.item}</td>
                <td className="text-end num">{num(s.quantity)} {s.unit}</td>
                <td className="text-end num">{money(s.unit_price, s.currency)}</td>
                <td className="text-end num font-medium">{money(s.unit_price * s.quantity, s.currency)}</td>
                <td><Chip tone={s.status === 'paid' ? 'brand' : 'amber'}>{s.status}</Chip></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Record a sale" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button type="submit" form="sale-form" className="btn btn-primary">Save sale</button>
        </>
      }>
        <RecordForm
          id="sale-form" submitLabel="Save"
          fields={[
            { key: 'buyerName', label: 'Buyer name', required: true },
            { key: 'item', label: 'Item sold', required: true },
            { key: 'quantity', label: 'Quantity', type: 'number', required: true },
            { key: 'unit', label: 'Unit', type: 'select', options: ['kg', 'tonne', 'piece'].map((u) => ({ value: u, label: u })) },
            { key: 'unitPrice', label: 'Unit price (RWF)', type: 'number', required: true },
            { key: 'soldAt', label: 'Date', type: 'date' },
            { key: 'status', label: 'Payment status', type: 'select', options: [{ value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Pending' }] },
            { key: 'notes', label: 'Notes', type: 'textarea' },
          ]}
          onSubmit={async (values) => { await api(`/businesses/${businessId}/sales`, { method: 'POST', body: values }); push('Sale recorded.', 'success'); setOpen(false); load(); onChange(); }}
        />
      </Modal>
    </section>
  );
}

function PurchasesTab({ businessId, onChange }: { businessId: number; onChange: () => void }) {
  const { push } = useToast();
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = () => api<{ purchases: any[] }>(`/businesses/${businessId}/purchases`).then((res) => setRows(res.purchases)).catch(() => setRows([]));
  useEffect(() => { load(); }, [businessId]);
  const total = (rows || []).reduce((s, r) => s + r.unit_price * r.quantity, 0);

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div><h2 className="font-display text-[13.5px] font-bold">Purchases</h2><p className="text-[10.5px] text-muted">{rows?.length || 0} records · {money(total)}</p></div>
        <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Plus size={13} /> Record purchase</button>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? <EmptyState title="No purchases recorded" body="Record what you bought, from whom and at what price." /> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Date</th><th>Supplier</th><th>Item</th><th className="text-end">Quantity</th><th className="text-end">Unit price</th><th className="text-end">Total</th><th>Status</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td className="text-[11px] text-muted">{date(p.purchased_at)}</td>
                <td className="text-[11.5px]">{p.supplier_name}</td>
                <td className="text-[11.5px]">{p.item}</td>
                <td className="text-end num">{num(p.quantity)} {p.unit}</td>
                <td className="text-end num">{money(p.unit_price, p.currency)}</td>
                <td className="text-end num font-medium">{money(p.unit_price * p.quantity, p.currency)}</td>
                <td><Chip tone={p.status === 'received' ? 'brand' : 'amber'}>{p.status}</Chip></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Record a purchase" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button type="submit" form="purchase-form" className="btn btn-primary">Save purchase</button>
        </>
      }>
        <RecordForm
          id="purchase-form" submitLabel="Save"
          fields={[
            { key: 'supplierName', label: 'Supplier', required: true },
            { key: 'item', label: 'Item', required: true },
            { key: 'quantity', label: 'Quantity', type: 'number', required: true },
            { key: 'unit', label: 'Unit', type: 'select', options: ['kg', 'tonne', 'piece'].map((u) => ({ value: u, label: u })) },
            { key: 'unitPrice', label: 'Unit price (RWF)', type: 'number', required: true },
            { key: 'purchasedAt', label: 'Date', type: 'date' },
            { key: 'status', label: 'Status', type: 'select', options: [{ value: 'received', label: 'Received' }, { value: 'pending', label: 'Pending' }] },
            { key: 'notes', label: 'Notes', type: 'textarea' },
          ]}
          onSubmit={async (values) => { await api(`/businesses/${businessId}/purchases`, { method: 'POST', body: values }); push('Purchase recorded.', 'success'); setOpen(false); load(); onChange(); }}
        />
      </Modal>
    </section>
  );
}

function ExpensesTab({ businessId, onChange }: { businessId: number; onChange: () => void }) {
  const { push } = useToast();
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = () => api<{ expenses: any[] }>(`/businesses/${businessId}/expenses`).then((res) => setRows(res.expenses)).catch(() => setRows([]));
  useEffect(() => { load(); }, [businessId]);
  const total = (rows || []).reduce((s, r) => s + r.amount, 0);

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div><h2 className="font-display text-[13.5px] font-bold">Expenses</h2><p className="text-[10.5px] text-muted">{rows?.length || 0} records · {money(total)}</p></div>
        <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Plus size={13} /> Record expense</button>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? <EmptyState title="No expenses recorded" body="Transport, labour, processing, storage and packaging belong here." /> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Date</th><th>Category</th><th>Description</th><th className="text-end">Amount</th></tr></thead>
            <tbody>{rows.map((e) => (
              <tr key={e.id}>
                <td className="text-[11px] text-muted">{date(e.incurred_on)}</td>
                <td><Chip>{e.category}</Chip></td>
                <td className="text-[11.5px]">{e.description}</td>
                <td className="text-end num font-medium">{money(e.amount, e.currency)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Record an expense" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button type="submit" form="expense-form" className="btn btn-primary">Save expense</button>
        </>
      }>
        <RecordForm
          id="expense-form" submitLabel="Save"
          fields={[
            { key: 'category', label: 'Category', type: 'select', options: ['Transport', 'Labour', 'Processing', 'Storage', 'Packaging', 'Utilities', 'Other'].map((c) => ({ value: c, label: c })) },
            { key: 'description', label: 'Description', required: true },
            { key: 'amount', label: 'Amount (RWF)', type: 'number', required: true },
            { key: 'incurredOn', label: 'Date', type: 'date' },
          ]}
          onSubmit={async (values) => { await api(`/businesses/${businessId}/expenses`, { method: 'POST', body: values }); push('Expense recorded.', 'success'); setOpen(false); load(); onChange(); }}
        />
      </Modal>
    </section>
  );
}

const ORDER_STATUS: Record<string, { label: string; tone: 'brand' | 'amber' | 'rose' | 'default' }> = {
  agreement: { label: 'Agreement', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'amber' },
  collection_requested: { label: 'Collection requested', tone: 'amber' },
  collection_scheduled: { label: 'Collection scheduled', tone: 'amber' },
  collected: { label: 'Collected', tone: 'amber' },
  in_transit: { label: 'In transit', tone: 'amber' },
  delivered: { label: 'Delivered', tone: 'amber' },
  completed: { label: 'Completed', tone: 'brand' },
  cancelled: { label: 'Cancelled', tone: 'default' },
  disputed: { label: 'Disputed', tone: 'rose' },
};

function OrdersTab({ businessId }: { businessId: number }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    api<{ orders: any[] }>(`/businesses/${businessId}/orders`).then((res) => setRows(res.orders)).catch(() => setRows([]));
  }, [businessId]);

  const open = (rows || []).filter((r) => !['completed', 'cancelled'].includes(r.status));

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="font-display text-[13.5px] font-bold">Orders</h2>
          <p className="text-[10.5px] text-muted">{rows?.length || 0} transactions · {open.length} still open</p>
        </div>
        <Link to="/transactions" className="btn btn-outline btn-sm">All transactions <ArrowRight size={12} className="flip-x" /></Link>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? (
        <EmptyState title="No orders yet" body="Orders appear here when a buyer agrees a transaction on one of your listings, or when your business buys material." />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th className="hidden sm:table-cell">Updated</th><th>Listing</th><th className="hidden sm:table-cell">Side</th><th className="hidden sm:table-cell">Counterparty</th><th className="hidden text-end sm:table-cell">Quantity</th><th className="text-end">Value</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((o) => (
              <tr key={o.publicId}>
                <td className="hidden whitespace-nowrap text-[11px] text-muted sm:table-cell">{date(o.updatedAt)}</td>
                <td className="max-w-[120px] truncate text-[11.5px] sm:max-w-[220px]">{o.listing}</td>
                <td className="hidden sm:table-cell"><Chip tone={o.side === 'sale' ? 'brand' : 'default'}>{o.side === 'sale' ? 'Selling' : 'Buying'}</Chip></td>
                <td className="hidden text-[11.5px] sm:table-cell">{o.side === 'sale' ? o.buyer : o.seller}</td>
                <td className="hidden text-end num sm:table-cell">{num(o.quantity)} {unitLabel(o.unit, o.quantity)}</td>
                <td className="whitespace-nowrap text-end num font-medium">{money(o.value, o.currency)}</td>
                <td><Chip tone={ORDER_STATUS[o.status]?.tone || 'default'}>{ORDER_STATUS[o.status]?.label || o.status}</Chip></td>
                <td className="text-end"><Link to={`/transactions/${o.publicId}`} className="text-[10.5px] font-semibold text-brand-700">Open</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CustomersTab({ businessId }: { businessId: number }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    api<{ customers: any[] }>(`/businesses/${businessId}/customers`).then((res) => setRows(res.customers)).catch(() => setRows([]));
  }, [businessId]);

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-display text-[13.5px] font-bold">Customers</h2>
        <p className="text-[10.5px] text-muted">Buyers who have ordered from this business, newest value first.</p>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? (
        <EmptyState title="No customers yet" body="A buyer appears here once they open a transaction on one of your listings." />
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Customer</th><th className="hidden sm:table-cell">Contact</th><th className="text-end">Orders</th><th className="hidden text-end sm:table-cell">Completed</th><th className="text-end">Value</th><th className="hidden sm:table-cell">Last order</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.publicId}>
                <td className="text-[11.5px] font-medium">{c.name}</td>
                <td className="hidden text-[11px] text-muted sm:table-cell">{c.email}</td>
                <td className="text-end num">{c.orders}</td>
                <td className="hidden text-end num sm:table-cell">{c.completed}</td>
                <td className="whitespace-nowrap text-end num font-medium">{money(c.value)}</td>
                <td className="hidden whitespace-nowrap text-[11px] text-muted sm:table-cell">{date(c.lastOrder)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SuppliersTab({ businessId }: { businessId: number }) {
  const { push } = useToast();
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = () => api<{ suppliers: any[] }>(`/businesses/${businessId}/suppliers`).then((res) => setRows(res.suppliers)).catch(() => setRows([]));
  useEffect(() => { load(); }, [businessId]);

  return (
    <section className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-[13.5px] font-bold">Suppliers</h2>
        <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm"><Plus size={13} /> Add supplier</button>
      </div>
      {!rows ? <LoadingBlock /> : rows.length === 0 ? <EmptyState title="No suppliers recorded" body="Keep a record of who supplies you, what they supply and how reliable they are." /> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Supplier</th><th>Contact</th><th>Material</th><th>Location</th><th className="text-end">Rating</th><th>Notes</th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}>
                <td className="font-medium">{s.name}</td>
                <td className="text-[11px]">{s.contact || '—'}</td>
                <td className="text-[11px]">{s.material || '—'}</td>
                <td className="text-[11px]">{s.location || '—'}</td>
                <td className="text-end num">{s.rating ? s.rating.toFixed(1) : '—'}</td>
                <td className="max-w-[220px] truncate text-[11px] text-muted">{s.notes || '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add a supplier" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button type="submit" form="supplier-form" className="btn btn-primary">Add supplier</button>
        </>
      }>
        <RecordForm
          id="supplier-form" submitLabel="Add"
          fields={[
            { key: 'name', label: 'Supplier name', required: true },
            { key: 'contact', label: 'Phone or email' },
            { key: 'material', label: 'Materials supplied' },
            { key: 'location', label: 'Location' },
            { key: 'rating', label: 'Rating (0–5)', type: 'number' },
            { key: 'notes', label: 'Notes', type: 'textarea' },
          ]}
          onSubmit={async (values) => { await api(`/businesses/${businessId}/suppliers`, { method: 'POST', body: values }); push('Supplier added.', 'success'); setOpen(false); load(); }}
        />
      </Modal>
    </section>
  );
}

function AnalyticsTab({ businessId }: { businessId: number }) {
  const [data, setData] = useState<{ series: { month: string; revenue: number; spend: number }[]; expenseByCategory: { category: string; amount: number }[]; listings: { title: string; views: number; status: string }[]; totals: any } | null>(null);
  useEffect(() => {
    api(`/businesses/${businessId}/analytics`).then((res: any) => setData(res)).catch(() => {});
  }, [businessId]);

  if (!data) return <LoadingBlock />;
  const max = Math.max(...data.series.flatMap((s) => [s.revenue, s.spend]), 1);
  const expMax = Math.max(...data.expenseByCategory.map((e) => e.amount), 1);

  return (
    <div className="space-y-5">
      <section className="rounded-[7px] border border-line bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[13.5px] font-bold">Revenue and costs, six months</h2>
          <div className="flex gap-3 text-[10px] text-muted">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#1a7f3c]" /> Revenue</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#a9502c]" /> Costs</span>
          </div>
        </div>
        <div className="mt-4 flex h-[200px] items-end gap-4">
          {data.series.map((s) => (
            <div key={s.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-[170px] w-full items-end justify-center gap-1">
                <div className="w-1/3 rounded-t bg-[#1a7f3c]" style={{ height: `${(s.revenue / max) * 100}%` }} title={`Revenue ${money(s.revenue)}`} />
                <div className="w-1/3 rounded-t bg-[#a9502c]" style={{ height: `${(s.spend / max) * 100}%` }} title={`Costs ${money(s.spend)}`} />
              </div>
              <span className="text-[9.5px] text-muted">{monthLabel(s.month)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 border-t border-line pt-2 text-[10px] text-muted">Totals: revenue {money(data.totals.revenue)} · costs {money(data.totals.spend)} · {data.totals.salesCount} sales, {data.totals.purchaseCount} purchases.</p>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-[7px] border border-line bg-white p-4">
          <h2 className="font-display text-[13.5px] font-bold">Expenses by category</h2>
          {data.expenseByCategory.length === 0 ? <p className="mt-2 text-[11.5px] text-muted">No expenses recorded.</p> : (
            <div className="mt-3 space-y-2.5">
              {data.expenseByCategory.map((e) => (
                <div key={e.category}>
                  <div className="flex justify-between text-[11px]"><span>{e.category}</span><span className="num">{money(e.amount)}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-sand"><div className="h-full bg-[#a9502c]" style={{ width: `${(e.amount / expMax) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="rounded-[7px] border border-line bg-white p-4">
          <h2 className="font-display text-[13.5px] font-bold">Listing performance</h2>
          {data.listings.length === 0 ? <p className="mt-2 text-[11.5px] text-muted">No listings yet.</p> : (
            <div className="overflow-x-auto"><table className="table mt-2">
              <thead><tr><th>Listing</th><th>Status</th><th className="text-end">Views</th></tr></thead>
              <tbody>{data.listings.map((l) => <tr key={l.title}><td className="max-w-[180px] truncate text-[11.5px]">{l.title}</td><td><Chip tone={l.status === 'active' ? 'brand' : 'default'}>{l.status}</Chip></td><td className="text-end num">{num(l.views)}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
      </div>
    </div>
  );
}

function VerificationTab({ business, onDone }: { business: Business; onDone: () => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ documentName: 'RDB registration certificate', documentRef: '', notes: '' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/businesses/${business.id}/verification`, { method: 'POST', body: form });
      push('Verification request submitted for review.', 'success');
      onDone();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <section className="rounded-[7px] border border-line bg-white p-5">
        <h2 className="font-display text-[14px] font-bold">Status</h2>
        <div className="mt-3 flex items-center gap-2">
          {business.verified ? <Chip tone="brand"><ShieldCheck size={11} /> Verified</Chip> : <Chip tone={business.verificationStatus === 'pending' ? 'amber' : 'default'}>{business.verificationStatus}</Chip>}
          <span className="text-[11px] text-muted">Reviewed by a SUKURA administrator</span>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
          A verified badge means the documents below were checked against this profile. It is not a guarantee of material quality or of legal compliance in every jurisdiction.
        </p>
        <ul className="mt-4 space-y-2 border-t border-line pt-3 text-[11.5px]">
          <li className="flex justify-between"><span className="text-muted">Registration document</span><span>Required</span></li>
          <li className="flex justify-between"><span className="text-muted">Premises document</span><span>Utility bill or lease</span></li>
          <li className="flex justify-between"><span className="text-muted">Review time</span><span>1–3 working days</span></li>
        </ul>
      </section>

      <form onSubmit={submit} className="rounded-[7px] border border-line bg-white p-5">
        <h2 className="font-display text-[14px] font-bold">Submit documents</h2>
        <div className="mt-3 space-y-3">
          <Field label="Document type">
            <select value={form.documentName} onChange={(e) => setForm({ ...form, documentName: e.target.value })} className="select">
              {['RDB registration certificate', 'Business licence', 'Premises lease', 'Utility bill', 'Other'].map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Document reference" required hint="Certificate number, lease reference or account number.">
            <input value={form.documentRef} onChange={(e) => setForm({ ...form, documentRef: e.target.value })} className="input" required />
          </Field>
          <Field label="Notes for the reviewer">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} className="textarea" />
          </Field>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted">Document files are not uploaded in this deployment. The reference is recorded and the administrator requests the document by email.</p>
        <button type="submit" className="btn btn-primary btn-sm mt-3" disabled={busy}>{busy ? <Spinner size={13} /> : null} Submit for review</button>
      </form>
    </div>
  );
}

function ProfileTab({ business, onDone }: { business: Business; onDone: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    name: business.name, tagline: business.tagline || '', description: business.description || '',
    industry: business.industry || '', city: business.city || '', district: business.district || '',
    province: business.province || '', phone: business.phone || '', email: business.email || '',
    website: business.website || '', employees: business.employees || '',
  });
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/businesses/${business.id}`, { method: 'PATCH', body: form });
      push('Business profile updated.', 'success');
      onDone();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} className="rounded-[7px] border border-line bg-white p-5">
      <h2 className="font-display text-[14px] font-bold">Public profile</h2>
      <p className="mt-0.5 text-[11px] text-muted">This is what buyers see on your business page.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Business name" required><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" required /></Field>
        <Field label="Industry"><input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="input" /></Field>
        <Field label="Tagline" className="sm:col-span-2"><input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="input" /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} className="textarea" /></Field>
        <Field label="City"><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="input" /></Field>
        <Field label="District"><input value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="input" /></Field>
        <Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input" /></Field>
        <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" /></Field>
        <Field label="Website"><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="input" /></Field>
        <Field label="Employees"><input value={form.employees} onChange={(e) => setForm({ ...form, employees: e.target.value })} className="input" placeholder="2–10" /></Field>
      </div>
      <div className="mt-5 flex justify-end border-t border-line pt-4">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={13} /> : null} Save profile</button>
      </div>
    </form>
  );
}

type FieldDef = {
  key: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'textarea';
  options?: { value: string; label: string }[]; required?: boolean; hint?: string;
};

function RecordForm({ id, fields, onSubmit, submitLabel }: { id: string; fields: FieldDef[]; onSubmit: (values: Record<string, unknown>) => Promise<void>; submitLabel: string }) {
  const { push } = useToast();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.type === 'select' ? (f.options?.[0]?.value || '') : ''])));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const next: Record<string, string> = {};
    fields.forEach((f) => { if (f.required && !values[f.key]) next[f.key] = 'Required'; });
    if (Object.keys(next).length) { setErrors(next); return; }
    setBusy(true);
    try {
      const body: Record<string, unknown> = {};
      Object.entries(values).forEach(([k, v]) => { if (v !== '') body[k] = v; });
      await onSubmit(body);
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <form id={id} onSubmit={submit} className="space-y-3">
      {fields.map((f) => (
        <Field key={f.key} label={f.label} required={f.required} error={errors[f.key]} hint={f.hint}>
          {f.type === 'select' ? (
            <select value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className="select">
              {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} rows={2} className="textarea" />
          ) : (
            <input type={f.type || 'text'} step={f.type === 'number' ? 'any' : undefined} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className="input" />
          )}
        </Field>
      ))}
      <button type="submit" className="hidden" disabled={busy}>{submitLabel}</button>
    </form>
  );
}
