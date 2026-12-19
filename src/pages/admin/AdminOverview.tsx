import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { dateTime, num } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, LoadingBlock } from '../../components/ui';

type Overview = {
  counts: Record<string, number>;
  recentUsers: { id: number; name: string; email: string; account_type: string; status: string; created_at: string }[];
  recentListings: { id: number; title: string; status: string; created_at: string; seller: string }[];
  recentReports: { id: number; target_type: string; reason: string; status: string; created_at: string; reporter: string }[];
  recentAudit: { id: number; action: string; entity: string; created_at: string; actor: string }[];
};

export default function AdminOverview() {
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => { api<Overview>('/admin/overview').then(setData).catch(() => {}); }, []);
  if (!data) return <LoadingBlock />;

  const c = data.counts;
  return (
    <AdminPage title="Platform overview" sub="Live counts from this deployment. Demonstration records are included and labelled.">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[5px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Accounts', c.users, `${c.activeUsers} active`],
          ['Businesses', c.businesses, `${c.verifiedBusinesses} verified`],
          ['Listings', c.listings, `${c.activeListings} active`],
          ['Transactions', c.transactions, `${c.completed} completed`],
          ['Reels', c.reels, 'published'],
          ['Impact records', c.impactRecords, 'all time'],
        ].map(([label, value, note]) => (
          <div key={String(label)} className="bg-white px-4 py-3">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
            <p className="mt-1 font-display text-[19px] font-bold leading-none num">{num(Number(value))}</p>
            <p className="mt-1 text-[9.5px] text-muted">{note as string}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <AdminCard title="Queues" action={<Link to="/admin/verifications" className="text-[10.5px] font-semibold text-brand-700">Open →</Link>}>
          <ul className="divide-y divide-line">
            <li className="flex items-center justify-between px-4 py-3">
              <div><p className="text-[11.5px] font-medium">Verification requests</p><p className="text-[10px] text-muted">Businesses waiting for a document review</p></div>
              <div className="flex items-center gap-2">
                <span className={`text-[15px] font-bold num ${c.verificationsPending ? 'text-[#8a5a00]' : 'text-ink'}`}>{num(c.verificationsPending)}</span>
                <Link to="/admin/verifications" className="btn btn-quiet btn-sm border border-line">Review</Link>
              </div>
            </li>
            <li className="flex items-center justify-between px-4 py-3">
              <div><p className="text-[11.5px] font-medium">Open reports</p><p className="text-[10px] text-muted">Listings, reels and comments flagged by users</p></div>
              <div className="flex items-center gap-2">
                <span className={`text-[15px] font-bold num ${c.reportsOpen ? 'text-[#8a1d17]' : 'text-ink'}`}>{num(c.reportsOpen)}</span>
                <Link to="/admin/reports" className="btn btn-quiet btn-sm border border-line">Review</Link>
              </div>
            </li>
            <li className="flex items-center justify-between px-4 py-3">
              <div><p className="text-[11.5px] font-medium">Demonstration records</p><p className="text-[10px] text-muted">Flagged listings that can be purged before launch</p></div>
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold num">{num(c.demoListings)}</span>
                <Link to="/admin/settings" className="btn btn-quiet btn-sm border border-line">Manage</Link>
              </div>
            </li>
          </ul>
        </AdminCard>

        <AdminCard title="Recent audit entries" action={<Link to="/admin/audit" className="text-[10.5px] font-semibold text-brand-700">Full log →</Link>}>
          <ul className="divide-y divide-line">
            {data.recentAudit.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="font-mono text-[10px] text-muted">{a.action}</span>
                <span className="text-[10.5px] text-ink-2">{a.entity}</span>
                <span className="ms-auto text-[9.5px] text-muted">{a.actor || 'system'} · {dateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </AdminCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <AdminCard title="Newest accounts">
          <ul className="divide-y divide-line">
            {data.recentUsers.map((u) => (
              <li key={u.id} className="px-4 py-2.5">
                <p className="text-[11px] font-medium">{u.name}</p>
                <p className="text-[9.5px] text-muted">{u.email} · {u.account_type}</p>
              </li>
            ))}
          </ul>
        </AdminCard>
        <AdminCard title="Newest listings">
          <ul className="divide-y divide-line">
            {data.recentListings.map((l) => (
              <li key={l.id} className="px-4 py-2.5">
                <p className="line-clamp-1 text-[11px] font-medium">{l.title}</p>
                <p className="text-[9.5px] text-muted">{l.seller} · <Chip className="!h-[16px] !px-1 !text-[8.5px]">{l.status}</Chip></p>
              </li>
            ))}
          </ul>
        </AdminCard>
        <AdminCard title="Open reports">
          {data.recentReports.length === 0 ? <p className="px-4 py-4 text-[11px] text-muted">No open reports.</p> : (
            <ul className="divide-y divide-line">
              {data.recentReports.map((r) => (
                <li key={r.id} className="px-4 py-2.5">
                  <p className="text-[11px] font-medium">{r.reason}</p>
                  <p className="text-[9.5px] text-muted">{r.target_type} · reported by {r.reporter || 'unknown'}</p>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      </div>
    </AdminPage>
  );
}
