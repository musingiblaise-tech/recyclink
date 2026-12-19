import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, Check, Plus, Tag, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, money, num, timeAgo, unitLabel, weight } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, EmptyState, LoadingBlock, Spinner } from '../../components/ui';

type Listing = { publicId: string; title: string; status: string; views: number; pendingOffers: number; price: number | null; currency: string; quantity: number; unit: string; kind: string };
type Offer = { publicId: string; listing: { title: string; image: string | null }; quantity: number; unit: string; price: number; currency: string; status: string; buyer: { name: string }; createdAt: string };
type Tx = { publicId: string; listing: { title: string }; status: string; quantity: number; unit: string; agreedPrice: number; currency: string; updatedAt: string; buyer: { name: string }; seller: { name: string } };
type Impact = { totals: { quantity: number; co2eKg: number; count: number; verified: number } };
type Note = { id: number; title: string; body: string; link: string; read: boolean; createdAt: string };

export default function Dashboard({ businessRedirect = false }: { businessRedirect?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<{ listings: Listing[]; offers: Offer[]; transactions: Tx[]; impact: Impact | null; notes: Note[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (businessRedirect && user?.business) { navigate(`/business/${user.business.id}`, { replace: true }); return; }
    Promise.all([
      api<{ listings: Listing[] }>('/my/listings').catch(() => ({ listings: [] })),
      api<{ offers: Offer[] }>('/offers?box=received').catch(() => ({ offers: [] })),
      api<{ transactions: Tx[] }>('/transactions').catch(() => ({ transactions: [] })),
      api<Impact>('/impact/me').catch(() => null),
      api<{ notifications: Note[] }>('/notifications').catch(() => ({ notifications: [] })),
    ]).then(([l, o, t, i, n]) => {
      setData({ listings: l.listings, offers: o.offers, transactions: t.transactions, impact: i, notes: n.notifications });
    }).finally(() => setLoading(false));
  }, [businessRedirect, user?.business?.id]);

  if (businessRedirect) return <LoadingBlock />;
  if (loading || !data) return <AccountShell title="Dashboard"><LoadingBlock /></AccountShell>;

  const active = data.listings.filter((l) => l.status === 'active');
  const pending = data.offers.filter((o) => o.status === 'pending');
  const openTx = data.transactions.filter((t) => !['completed', 'cancelled'].includes(t.status));
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <AccountShell
      eyebrow={date(new Date().toISOString())}
      title={`${greeting}, ${user?.name.split(' ')[0]}`}
      sub="Everything you have on SUKURA, in one place."
      action={<Link to="/sell" className="btn btn-primary btn-sm"><Plus size={14} /> Create listing</Link>}
    >
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Active listings', num(active.length), `${data.listings.length} total`, '/account/listings'],
          ['Pending offers', num(pending.length), pending.length ? 'Awaiting your reply' : 'Nothing waiting', '/offers'],
          ['Open transactions', num(openTx.length), `${data.transactions.length} recorded`, '/transactions'],
          ['Material recovered', weight(data.impact?.totals.quantity || 0), `${num(data.impact?.totals.count || 0)} impact record${data.impact?.totals.count === 1 ? '' : 's'}`, '/impact'],
        ].map(([label, value, note, to]) => (
          <Link key={label} to={to} className="rounded-[7px] border border-line bg-white px-4 py-3.5 transition-colors hover:border-line-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
            <p className="mt-1.5 font-display text-[22px] font-bold leading-none num">{value}</p>
            <p className="mt-1 text-[10px] text-muted">{note}</p>
          </Link>
        ))}
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-[13.5px] font-bold">Your listings</h2>
            <Link to="/account/listings" className="text-[11px] font-semibold text-brand-700 hover:underline">Manage →</Link>
          </div>
          {data.listings.length === 0 ? (
            <EmptyState title="No listings yet" body="Publish material you have available and buyers can find it." action={<Link to="/sell" className="btn btn-primary btn-sm mt-1">Create your first listing</Link>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Listing</th><th>Status</th><th className="text-end">Views</th><th className="text-end">Offers</th><th className="text-end">Price</th></tr></thead>
                <tbody>
                  {data.listings.slice(0, 6).map((l) => (
                    <tr key={l.publicId}>
                      <td><Link to={`/listings/${l.publicId}`} className="line-clamp-1 font-medium hover:text-brand-700">{l.title}</Link></td>
                      <td><Chip tone={l.status === 'active' ? 'brand' : l.status === 'sold' ? 'sky' : 'default'}>{l.status}</Chip></td>
                      <td className="text-end num">{num(l.views)}</td>
                      <td className="text-end num">{l.pendingOffers ? <span className="font-semibold text-brand-700">{l.pendingOffers}</span> : '0'}</td>
                      <td className="whitespace-nowrap text-end num">{l.price != null ? money(l.price, l.currency) : 'Quote'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-1.5 font-display text-[13.5px] font-bold"><Bell size={14} /> Recent activity</h2>
            <Link to="/notifications" className="text-[11px] font-semibold text-brand-700 hover:underline">All →</Link>
          </div>
          {data.notes.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No notifications yet.</p> : (
            <ul className="divide-y divide-line">
              {data.notes.slice(0, 5).map((n) => (
                <li key={n.id} className="px-4 py-2.5">
                  <Link to={n.link || '/dashboard'} className="group block">
                    <div className="flex items-center gap-2">
                      {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />}
                      <p className="truncate text-[11.5px] font-semibold group-hover:text-brand-700">{n.title}</p>
                      <span className="ms-auto shrink-0 text-[9.5px] text-muted">{timeAgo(n.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 ps-3.5 text-[10.5px] leading-relaxed text-muted">{n.body}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-1.5 font-display text-[13.5px] font-bold"><Tag size={14} /> Offers received</h2>
            <Link to="/offers" className="text-[11px] font-semibold text-brand-700 hover:underline">Open →</Link>
          </div>
          {data.offers.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No offers yet. A complete listing with good photos attracts more.</p> : (
            <ul className="divide-y divide-line">
              {data.offers.slice(0, 4).map((o) => (
                <li key={o.publicId} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-medium">{o.listing.title}</p>
                    <p className="text-[10px] text-muted">{o.buyer.name} · {num(o.quantity)} {unitLabel(o.unit, o.quantity)}</p>
                  </div>
                  <span className="text-[11.5px] font-semibold num">{money(o.price, o.currency)}</span>
                  <Chip tone={o.status === 'pending' ? 'amber' : o.status === 'accepted' ? 'brand' : 'default'}>{o.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[7px] border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-1.5 font-display text-[13.5px] font-bold"><Wallet size={14} /> Transactions</h2>
            <Link to="/transactions" className="text-[11px] font-semibold text-brand-700 hover:underline">Open →</Link>
          </div>
          {data.transactions.length === 0 ? <p className="px-4 py-6 text-[11.5px] text-muted">No transactions recorded yet.</p> : (
            <ul className="divide-y divide-line">
              {data.transactions.slice(0, 4).map((t) => (
                <li key={t.publicId}>
                  <Link to={`/transactions/${t.publicId}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-cream">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-medium">{t.listing.title}</p>
                      <p className="text-[10px] text-muted">{t.buyer.name === user?.name ? `Seller: ${t.seller.name}` : `Buyer: ${t.buyer.name}`} · {num(t.quantity)} {unitLabel(t.unit, t.quantity)}</p>
                    </div>
                    <Chip tone={t.status === 'completed' ? 'brand' : t.status === 'cancelled' ? 'rose' : 'amber'}>{t.status.replace(/_/g, ' ')}</Chip>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-5 rounded-[7px] border border-line bg-forest-900 px-5 py-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/45">Next step</p>
            <p className="mt-1 text-[13px]">
              {pending.length > 0 ? `You have ${pending.length} offer${pending.length > 1 ? 's' : ''} waiting for a reply.`
                : openTx.length > 0 ? 'A transaction is in progress — check the collection status.'
                  : data.listings.length === 0 ? 'Publish your first listing so buyers can find your material.'
                    : 'Your listings are live. Add a reel to show buyers how the material is handled.'}
            </p>
          </div>
          <Link
            to={pending.length ? '/offers' : openTx.length ? '/transactions' : data.listings.length ? '/reels/studio' : '/sell'}
            className="btn btn-white btn-sm"
          >
            {pending.length ? 'Review offers' : openTx.length ? 'Open transactions' : data.listings.length ? 'Create a reel' : 'Create listing'}
            <ArrowRight size={13} className="flip-x" />
          </Link>
        </div>
      </section>
    </AccountShell>
  );
}
