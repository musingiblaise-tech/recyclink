import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Avatar, Chip, LoadingBlock } from '../../components/ui';

type Row = {
  id: number; name: string; email: string; accountType: string; role: string; status: string;
  country: string; language: string; listings: number; business: string | null; emailVerified: boolean; createdAt: string;
};

export default function AdminUsers() {
  const { user } = useAuth();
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
    api<{ users: Row[] }>(`/admin/users?${qs.toString()}`).then((res) => setRows(res.users)).catch(() => setRows([]));
  };
  useEffect(load, [applied, status]);

  const patch = async (id: number, body: Record<string, unknown>) => {
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      push('Account updated.', 'success');
      load();
    } catch (err: any) { push(err.message, 'error'); }
  };

  return (
    <AdminPage title="Users" sub="Account status and role changes are recorded in the audit log. Suspending an account ends its sessions immediately.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); }} className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search size={14} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" className="input h-8 ps-8 text-[11.5px]" aria-label="Search users" />
        </form>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="select h-8 w-auto py-0 text-[11px]" aria-label="Status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <span className="text-[10.5px] text-muted">{rows?.length ?? 0} accounts</span>
      </div>

      <AdminCard title="Accounts">
        {!rows ? <LoadingBlock /> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Account</th><th>Type</th><th>Business</th><th className="text-end">Listings</th><th>Role</th><th>Status</th><th>Joined</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <Avatar name={u.name} size={22} />
                        <div><p className="text-[11.5px] font-medium">{u.name}</p><p className="text-[9.5px] text-muted">{u.email}</p></div>
                      </div>
                    </td>
                    <td className="text-[10.5px] capitalize">{u.accountType}</td>
                    <td className="text-[10.5px]">{u.business || '—'}</td>
                    <td className="text-end num">{u.listings}</td>
                    <td><Chip tone={u.role === 'admin' ? 'plum' : 'default'}>{u.role}</Chip></td>
                    <td><Chip tone={u.status === 'active' ? 'brand' : 'rose'}>{u.status}</Chip></td>
                    <td className="text-[10px] text-muted">{date(u.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {u.id !== user?.id && (
                          <button type="button" className="btn btn-quiet btn-sm" onClick={() => patch(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })}>
                            {u.status === 'active' ? 'Suspend' : 'Restore'}
                          </button>
                        )}
                        {u.role !== 'admin' && <button type="button" className="btn btn-quiet btn-sm" onClick={() => patch(u.id, { role: 'admin' })}>Make admin</button>}
                        {!u.emailVerified && <button type="button" className="btn btn-quiet btn-sm" onClick={() => patch(u.id, { emailVerified: true })}>Verify email</button>}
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
