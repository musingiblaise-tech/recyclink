import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertTriangle, BookOpen, Database, ExternalLink, FileText, LayoutDashboard, ListTree,
  Mail, Menu, Settings, Shield, Store, Users, Wallet, X,
} from 'lucide-react';
import { Logo } from '../../components/Brand';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import { Avatar } from '../../components/ui';

const NAV = [
  ['/admin', 'Overview', LayoutDashboard, true],
  ['/admin/users', 'Users', Users],
  ['/admin/listings', 'Listings', Store],
  ['/admin/verifications', 'Verifications', Shield],
  ['/admin/reports', 'Reports', AlertTriangle],
  ['/admin/categories', 'Categories', ListTree],
  ['/admin/transform', 'AI Transform', BookOpen],
  ['/admin/payments', 'Payments', Wallet],
  ['/admin/mail', 'Mail', Mail],
  ['/admin/settings', 'Settings', Settings],
  ['/admin/audit', 'Audit log', FileText],
] as const;

export function AdminPage({ title, sub, actions, children }: { title: string; sub?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[20px] font-bold tracking-[-0.02em]">{title}</h1>
          {sub && <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted">{sub}</p>}
        </div>
        {actions}
      </div>
      <div className="pt-5">{children}</div>
    </div>
  );
}

export function AdminCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-[5px] border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [counts, setCounts] = useState<{ verificationsPending: number; reportsOpen: number } | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api<{ counts: any }>('/admin/overview').then((res) => setCounts(res.counts)).catch(() => {});
  }, [location.pathname]);

  useEffect(() => { setOpen(false); }, [location.pathname]);

  const current = NAV.find(([to]) => (to === '/admin' ? location.pathname === '/admin' : location.pathname.startsWith(to)));

  return (
    <div className="min-h-screen bg-[#f5f5f1]">
      <aside className={`fixed inset-y-0 start-0 z-50 w-[224px] bg-[#0d1512] text-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'} rtl:translate-x-full rtl:lg:translate-x-0`}>
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Logo light compact />
          <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-white/60 lg:hidden" aria-label="Close menu"><X size={16} /></button>
        </div>
        <div className="px-4 py-3">
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-white/35">Administration</p>
        </div>
        <nav className="px-2">
          {NAV.map(([to, label, Icon, exact]) => (
            <NavLink
              key={to}
              to={to}
              end={!!exact}
              className={({ isActive }) => `mb-0.5 flex items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[11.5px] font-medium ${isActive ? 'bg-white/12 text-white' : 'text-white/55 hover:bg-white/6 hover:text-white'}`}
            >
              <Icon size={14} /> {label}
              {to === '/admin/verifications' && !!counts?.verificationsPending && <span className="ms-auto rounded bg-[#8a5a00] px-1.5 text-[9px] font-bold text-white">{counts.verificationsPending}</span>}
              {to === '/admin/reports' && !!counts?.reportsOpen && <span className="ms-auto rounded bg-[#8a1d17] px-1.5 text-[9px] font-bold text-white">{counts.reportsOpen}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="absolute inset-x-0 bottom-0 border-t border-white/10 p-3">
          <Link to="/" className="flex items-center gap-2 rounded px-2 py-1.5 text-[11px] text-white/55 hover:bg-white/8 hover:text-white"><ExternalLink size={12} /> View public site</Link>
          <div className="mt-2 flex items-center gap-2 rounded px-2 py-1.5">
            <Avatar name={user?.name} color={user?.avatarColor} size={24} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10.5px] font-medium text-white/80">{user?.name}</p>
              <p className="truncate text-[9px] text-white/40">Administrator</p>
            </div>
            <button type="button" onClick={logout} className="text-white/40 hover:text-white" aria-label="Sign out"><BookOpen size={12} /></button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="lg:ps-[224px]">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setOpen(true)} className="rounded p-1.5 text-ink-2 hover:bg-sand lg:hidden" aria-label="Open menu"><Menu size={18} /></button>
            <p className="text-[11.5px] text-muted">Administration <span className="mx-1.5 text-line-2">/</span> <span className="font-medium text-ink">{current?.[1] || 'Overview'}</span></p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-[3px] border border-line bg-[#f5f5f1] px-2 py-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted sm:flex">
              <Database size={10} /> Pilot deployment
            </span>
            <Link to="/" className="text-[11px] text-muted hover:text-ink">Public site ↗</Link>
          </div>
        </header>
        <main className="p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
