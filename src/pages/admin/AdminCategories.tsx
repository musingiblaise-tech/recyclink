import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { num } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, Field, LoadingBlock, Spinner } from '../../components/ui';

type Row = { id: number; name: string; slug: string; division: string; unit: string; active: number; sort: number; listings: number };

export default function AdminCategories() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [form, setForm] = useState({ name: '', division: 'material', unit: 'kg' });
  const [busy, setBusy] = useState(false);

  const load = () => api<{ categories: Row[] }>('/admin/categories').then((res) => setRows(res.categories)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/admin/categories', { method: 'POST', body: form });
      push('Category created.', 'success');
      setForm({ name: '', division: 'material', unit: 'kg' });
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const toggle = async (row: Row) => {
    try {
      await api(`/admin/categories/${row.id}`, { method: 'PATCH', body: { active: !row.active } });
      load();
    } catch (err: any) { push(err.message, 'error'); }
  };

  const groups = ['material', 'product', 'fashion', 'service'];

  return (
    <AdminPage title="Categories" sub="Categories drive listing units, marketplace filters and reporting. Deactivating hides a category without deleting its listings.">
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          {!rows ? <LoadingBlock /> : groups.map((group) => {
            const list = rows.filter((r) => r.division === group);
            if (!list.length) return null;
            return (
              <AdminCard key={group} title={`${group} · ${list.length}`}>
                <div className="overflow-x-auto"><table className="table">
                  <thead><tr><th>Category</th><th>Slug</th><th>Unit</th><th className="text-end">Listings</th><th>State</th><th className="text-end"></th></tr></thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id}>
                        <td className="text-[11.5px] font-medium">{c.name}</td>
                        <td className="font-mono text-[10px] text-muted">{c.slug}</td>
                        <td className="text-[10.5px]">{c.unit}</td>
                        <td className="text-end num">{num(c.listings)}</td>
                        <td><Chip tone={c.active ? 'brand' : 'default'}>{c.active ? 'active' : 'hidden'}</Chip></td>
                        <td className="text-end"><button type="button" className="btn btn-quiet btn-sm" onClick={() => toggle(c)}>{c.active ? 'Hide' : 'Show'}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </AdminCard>
            );
          })}
        </div>

        <form onSubmit={create} className="rounded-[5px] border border-line bg-white p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">New category</h2>
          <div className="mt-3 space-y-3">
            <Field label="Name" required><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input h-8 text-[11.5px]" required /></Field>
            <Field label="Division">
              <select value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} className="select h-8 text-[11.5px]">
                {groups.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Default unit">
              <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="select h-8 text-[11.5px]">
                {['kg', 'tonne', 'piece', 'litre', 'service'].map((u) => <option key={u}>{u}</option>)}
              </select>
            </Field>
          </div>
          <button type="submit" className="btn btn-primary btn-sm mt-3 w-full justify-center" disabled={busy}>{busy ? <Spinner size={13} /> : null} Create category</button>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">A new category appears in listing forms immediately. Existing reports recalculate on the next generation.</p>
        </form>
      </div>
    </AdminPage>
  );
}
