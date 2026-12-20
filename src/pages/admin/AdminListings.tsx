import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Star, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { date, money, num } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, LoadingBlock } from '../../components/ui';

type Row = {
  id: number; public_id: string; title: string; kind: string; status: string; featured: number;
  is_demo: number; views: number; created_at: string; price: number | null; currency: string; category: string; seller: string;
};

export default function AdminListings() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [status, setStatus] = useState('');

  const load = () => {
    setRows(null);
    const qs = new URLSearchParams();
    if (applied) qs.set('q', applied);
    if (status) qs.set('status', status);
    api<{ listings: Row[] }>(`/admin/listings?${qs.toString()}`).then((res) => setRows(res.listings)).catch(() => setRows([]));
  };
  useEffect(load, [applied, status]);

  const feature = async (id: number) => {
    try { await api(`/admin/listings/${id}/feature`, { method: 'POST' }); load(); } catch (err: any) { push(err.message, 'error'); }
  };
  const remove = async (id: number, title: string) => {
    if (!window.confirm(`Remove “${title}” from the marketplace? The seller is notified.`)) return;
    try { await api(`/admin/listings/${id}`, { method: 'DELETE' }); push('Listing removed.', 'success'); load(); } catch (err: any) { push(err.message, 'error'); }
  };

  return (
    <AdminPage title="Listings" sub="Feature a listing to place it in the homepage selection, or remove content that breaks the rules.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); }} className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search size={14} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Listing title" className="input h-8 ps-8 text-[11.5px]" aria-label="Search listings" />
        </form>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="select h-8 w-auto py-0 text-[11px]" aria-label="Status">
          <option value="">All statuses</option>
          {['active', 'paused', 'sold', 'draft'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <AdminCard title="All listings">
        {!rows ? <LoadingBlock /> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Listing</th><th>Category</th><th>Seller</th><th className="text-end">Price</th><th>Status</th><th className="text-end">Views</th><th>Created</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <Link to={`/listings/${l.public_id}`} className="max-w-[220px] truncate text-[11.5px] font-medium hover:text-brand-700">{l.title}</Link>
                        {!!l.featured && <Star size={11} className="fill-gold text-gold" />}
                        {!!l.is_demo && <Chip className="!h-[16px] !px-1 !text-[8.5px]">sample</Chip>}
                      </div>
                    </td>
                    <td className="text-[10.5px]">{l.category}</td>
                    <td className="text-[10.5px]">{l.seller}</td>
                    <td className="text-end num text-[11px]">{l.price != null ? money(l.price, l.currency) : '—'}</td>
                    <td><Chip tone={l.status === 'active' ? 'brand' : 'default'}>{l.status}</Chip></td>
                    <td className="text-end num">{num(l.views)}</td>
                    <td className="text-[10px] text-muted">{date(l.created_at)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => feature(l.id)}>{l.featured ? 'Unfeature' : 'Feature'}</button>
                        <button type="button" className="rounded p-1.5 text-muted hover:text-[#b3261e]" onClick={() => remove(l.id, l.title)} aria-label="Remove listing"><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </AdminPage>
  );
}
