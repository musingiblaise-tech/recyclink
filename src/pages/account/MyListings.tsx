import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { date, money, num, unitLabel } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, EmptyState, Field, LoadingBlock, Modal, Spinner } from '../../components/ui';

type Row = {
  publicId: string; title: string; status: string; views: number; pendingOffers: number;
  price: number | null; currency: string; quantity: number; unit: string; kind: string;
  category: { name: string }; images: string[]; createdAt: string; isDemo: boolean;
};

export default function MyListings() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');

  const load = () => api<{ listings: Row[] }>('/my/listings').then((res) => setRows(res.listings)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const setStatus = async (row: Row, status: string) => {
    try {
      await api(`/listings/${row.publicId}`, { method: 'PATCH', body: { status } });
      setRows((prev) => prev?.map((r) => r.publicId === row.publicId ? { ...r, status } : r) || null);
      push(`Listing ${status === 'paused' ? 'paused' : 'updated'}.`, 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/listings/${removing.publicId}`, { method: 'DELETE' });
      setRows((prev) => prev?.filter((r) => r.publicId !== removing.publicId) || null);
      push('Listing removed.', 'success');
      setRemoving(null);
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const visible = (rows || []).filter((r) => filter === 'all' || r.status === filter);

  return (
    <AccountShell
      title="My listings"
      sub="Everything you have published, including paused and sold items."
      action={<Link to="/sell" className="btn btn-primary btn-sm"><Plus size={14} /> New listing</Link>}
    >
      {!rows ? <LoadingBlock /> : rows.length === 0 ? (
        <div className="rounded-[7px] border border-line bg-white">
          <EmptyState title="You have not published anything yet" body="List material, a recycled product or a fashion piece. Buyers can filter by grade, district and quantity." action={<Link to="/sell" className="btn btn-primary btn-sm mt-1">Create your first listing</Link>} />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1">
            {[['all', 'All'], ['active', 'Active'], ['paused', 'Paused'], ['sold', 'Sold'], ['draft', 'Drafts']].map(([value, label]) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium ${filter === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-white'}`}>
                {label} {value === 'all' ? rows.length : rows.filter((r) => r.status === value).length}
              </button>
            ))}
          </div>

          {visible.length === 0 ? <p className="rounded-[7px] border border-line bg-white px-4 py-8 text-center text-[12px] text-muted">No listings with that status.</p> : (
            <div className="overflow-hidden rounded-[7px] border border-line bg-white">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Listing</th><th>Status</th><th className="text-end">Views</th><th className="text-end">Offers</th><th className="text-end">Price</th><th className="text-end">Actions</th></tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <tr key={row.publicId}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <img src={row.images[0]} alt="" className="h-9 w-11 rounded-[4px] object-cover" />
                            <div className="min-w-0">
                              <Link to={`/listings/${row.publicId}`} className="line-clamp-1 text-[12px] font-medium hover:text-brand-700">{row.title}</Link>
                              <p className="text-[10px] text-muted">{row.category.name} · {num(row.quantity)} {unitLabel(row.unit, row.quantity)} · {date(row.createdAt)}</p>
                            </div>
                          </div>
                        </td>
                        <td><Chip tone={row.status === 'active' ? 'brand' : row.status === 'sold' ? 'sky' : row.status === 'paused' ? 'amber' : 'default'}>{row.status}</Chip></td>
                        <td className="text-end num">{num(row.views)}</td>
                        <td className="text-end num">{row.pendingOffers || 0}</td>
                        <td className="text-end num">{row.price != null ? money(row.price, row.currency) : 'Quote'}</td>
                        <td>
                          <div className="flex items-center justify-end gap-1">
                            <Link to={`/listings/${row.publicId}`} className="rounded p-1.5 text-muted hover:bg-cream hover:text-ink" aria-label="View listing"><Eye size={14} /></Link>
                            <button type="button" onClick={() => setEditing(row)} className="rounded p-1.5 text-muted hover:bg-cream hover:text-ink" aria-label="Edit listing"><Pencil size={14} /></button>
                            {row.status === 'active' ? (
                              <button type="button" onClick={() => setStatus(row, 'paused')} className="rounded p-1.5 text-muted hover:bg-cream hover:text-ink" aria-label="Pause listing"><Pause size={14} /></button>
                            ) : row.status !== 'sold' ? (
                              <button type="button" onClick={() => setStatus(row, 'active')} className="rounded p-1.5 text-muted hover:bg-cream hover:text-ink" aria-label="Activate listing"><Play size={14} /></button>
                            ) : null}
                            <button type="button" onClick={() => setRemoving(row)} className="rounded p-1.5 text-muted hover:bg-cream hover:text-[#b3261e]" aria-label="Delete listing"><Trash2 size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <EditListing row={editing} onClose={() => setEditing(null)} onSaved={(updated) => {
        setRows((prev) => prev?.map((r) => r.publicId === updated.publicId ? { ...r, ...updated } : r) || null);
        setEditing(null);
      }} />

      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Delete this listing?" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setRemoving(null)}>Cancel</button>
          <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>{busy ? <Spinner size={13} /> : <Trash2 size={14} />} Delete</button>
        </>
      }>
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          “{removing?.title}” will be removed from the marketplace. Existing offers and transactions keep their record, but the listing will no longer be visible.
        </p>
      </Modal>
    </AccountShell>
  );
}

function EditListing({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: (row: Partial<Row> & { publicId: string }) => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({ title: '', price: '', quantity: '', description: '', status: 'active' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (row) setForm({ title: row.title, price: row.price != null ? String(row.price) : '', quantity: String(row.quantity), description: '', status: row.status });
  }, [row]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!row) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        title: form.title, price: form.price === '' ? null : Number(form.price),
        quantity: Number(form.quantity), status: form.status,
      };
      if (form.description.trim()) body.description = form.description;
      const res = await api<{ listing: Row }>(`/listings/${row.publicId}`, { method: 'PATCH', body });
      push('Listing updated.', 'success');
      onSaved({ publicId: row.publicId, title: res.listing.title, price: res.listing.price, quantity: res.listing.quantity, status: res.listing.status });
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal open={!!row} onClose={onClose} title="Edit listing" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button type="submit" form="edit-listing" className="btn btn-primary" disabled={busy}>{busy ? <Spinner size={13} /> : null} Save changes</button>
      </>
    }>
      <form id="edit-listing" onSubmit={save} className="space-y-4">
        <Field label="Title" required>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input" required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price per unit (RWF)">
            <input type="number" min="0" step="any" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="input" />
          </Field>
          <Field label="Available quantity">
            <input type="number" min="0" step="any" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="input" />
          </Field>
        </div>
        <Field label="Status">
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="select">
            {['active', 'paused', 'draft', 'sold'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Description" hint="Leave blank to keep the current description.">
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} className="textarea" />
        </Field>
      </form>
    </Modal>
  );
}
