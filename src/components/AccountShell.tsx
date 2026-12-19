import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Bookmark, FileText, LayoutDashboard, Leaf, MessageSquare, Package, Settings, Store, Tag, Wallet,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { Avatar, Verified } from './ui';

const LINKS = [
  ['/dashboard', 'acct.dashboard', LayoutDashboard],
  ['/account/listings', 'acct.myListings', Package],
  ['/offers', 'acct.offers', Tag],
  ['/transactions', 'acct.transactions', Wallet],
  ['/messages', 'acct.messages', MessageSquare],
  ['/account/saved', 'acct.saved', Bookmark],
  ['/impact', 'acct.impact', Leaf],
  ['/account/settings', 'acct.settings', Settings],
] as const;

export function AccountShell({ children, title, sub, action, eyebrow }: { children: ReactNode; title: string; sub?: string; action?: ReactNode; eyebrow?: string }) {
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <div className="bg-cream">
      <div className="container-page grid gap-7 py-8 lg:grid-cols-[230px_1fr]">
        <aside>
          <div className="rounded-[8px] border border-line bg-white p-4">
            <div className="flex items-center gap-2.5">
              <Avatar name={user?.name} color={user?.avatarColor} size={38} />
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-semibold">{user?.name}</p>
                <p className="truncate text-[10.5px] text-muted">{user?.email}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="chip !text-[9.5px] capitalize">{user?.accountType}</span>
              {user?.business && <Verified verified={user.business.verified} label={user.business.verified ? 'Business verified' : 'Verification pending'} />}
            </div>
          </div>

          <nav className="mt-3 overflow-hidden rounded-[8px] border border-line bg-white py-1" aria-label="Account">
            {LINKS.map(([to, key, Icon]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/dashboard'}
                className={({ isActive }) => `flex items-center gap-2.5 px-3.5 py-2 text-[12px] font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-2 hover:bg-cream'}`}
              >
                <Icon size={14} /> {t(key)}
              </NavLink>
            ))}
            {user?.business && (
              <Link to={`/business/${user.business.id}`} className="flex items-center gap-2.5 border-t border-line px-3.5 py-2 text-[12px] font-medium text-ink-2 hover:bg-cream">
                <Store size={14} /> {t('nav.business')}
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link to="/admin" className="flex items-center gap-2.5 border-t border-line px-3.5 py-2 text-[12px] font-medium text-ink-2 hover:bg-cream">
                <FileText size={14} /> {t('nav.admin')}
              </Link>
            )}
          </nav>

          <div className="mt-3 rounded-[8px] border border-line bg-white p-3.5">
            <p className="text-[11px] font-semibold">Selling something?</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Publish material, a product or a fashion piece in three steps.</p>
            <Link to="/sell" className="btn btn-primary btn-sm mt-2 w-full justify-center">Create listing</Link>
          </div>
        </aside>

        <main>
          <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h1 className="mt-1.5 font-display text-[clamp(21px,2.2vw,26px)] font-extrabold tracking-[-0.025em]">{title}</h1>
              {sub && <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">{sub}</p>}
            </div>
            {action}
          </div>
          <div className="pt-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
