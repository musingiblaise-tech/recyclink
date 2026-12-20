import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { timeAgo } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, EmptyState, LoadingBlock } from '../../components/ui';

type Note = { id: number; type: string; title: string; body: string; link: string; read: boolean; createdAt: string };

export default function Notifications() {
  const { push } = useToast();
  const [rows, setRows] = useState<Note[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const load = () => api<{ notifications: Note[] }>('/notifications').then((res) => setRows(res.notifications)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const markAll = async () => {
    try {
      await api('/notifications/read', { method: 'POST', body: {} });
      setRows((prev) => prev?.map((n) => ({ ...n, read: true })) || null);
      push('All notifications marked as read.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const markOne = async (id: number) => {
    try {
      await api('/notifications/read', { method: 'POST', body: { id } });
      setRows((prev) => prev?.map((n) => n.id === id ? { ...n, read: true } : n) || null);
    } catch { /* ignore */ }
  };

  const visible = (rows || []).filter((n) => filter === 'all' || !n.read);
  const unread = (rows || []).filter((n) => !n.read).length;

  return (
    <AccountShell
      title="Notifications"
      sub="Offers, messages, transaction updates and verification decisions."
      action={unread > 0 ? <button type="button" onClick={markAll} className="btn btn-outline btn-sm"><CheckCheck size={14} /> Mark all read</button> : undefined}
    >
      <div className="mb-3 flex gap-1">
        {[['all', `All ${rows?.length || 0}`], ['unread', `Unread ${unread}`]].map(([value, label]) => (
          <button key={value} type="button" onClick={() => setFilter(value as 'all' | 'unread')} className={`rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium ${filter === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-white'}`}>{label}</button>
        ))}
      </div>

      {!rows ? <LoadingBlock /> : visible.length === 0 ? (
        <div className="rounded-[7px] border border-line bg-white">
          <EmptyState title={filter === 'unread' ? 'You are up to date' : 'No notifications yet'} body="Activity on your listings, offers and transactions will appear here." />
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[7px] border border-line bg-white">
          {visible.map((n) => (
            <li key={n.id} className={`px-4 py-3 ${!n.read ? 'bg-brand-50/40' : ''}`}>
              <div className="flex items-start gap-3">
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${!n.read ? 'bg-brand-600' : 'bg-transparent'}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[12.5px] font-semibold">{n.title}</p>
                    <Chip className="!text-[9px]">{n.type}</Chip>
                    <span className="ms-auto text-[9.5px] text-muted">{timeAgo(n.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-2">{n.body}</p>
                  <div className="mt-1.5 flex gap-3">
                    {n.link && <Link to={n.link} onClick={() => markOne(n.id)} className="text-[10.5px] font-semibold text-brand-700 hover:underline">Open →</Link>}
                    {!n.read && <button type="button" onClick={() => markOne(n.id)} className="text-[10.5px] text-muted hover:text-ink">Mark read</button>}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}
