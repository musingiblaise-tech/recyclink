import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { money, num, timeAgo, unitLabel } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Chip, EmptyState, LoadingBlock } from '../../components/ui';

type Tx = {
  publicId: string; listing: { publicId: string; title: string; image: string | null };
  quantity: number; unit: string; agreedPrice: number; currency: string; status: string;
  updatedAt: string; buyer: { name: string }; seller: { name: string; business: string | null };
};

const STATUS_TONE: Record<string, 'brand' | 'amber' | 'sky' | 'rose' | 'default'> = {
  completed: 'brand', cancelled: 'rose', disputed: 'rose', agreement: 'amber',
  confirmed: 'amber', collection_requested: 'sky', collection_scheduled: 'sky',
  collected: 'sky', in_transit: 'sky', delivered: 'sky',
};

export default function Transactions() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Tx[] | null>(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    api<{ transactions: Tx[] }>('/transactions').then((res) => setRows(res.transactions)).catch(() => setRows([]));
  }, []);

  const visible = (rows || []).filter((r) => filter === 'all' || (filter === 'open' ? !['completed', 'cancelled'].includes(r.status) : r.status === filter));

  return (
    <AccountShell title="Transactions" sub="Every exchange you are part of, with its current stage and the record of what changed.">
      {!rows ? <LoadingBlock /> : rows.length === 0 ? (
        <div className="rounded-[7px] border border-line bg-white">
          <EmptyState title="No transactions yet" body="A transaction is created when you accept an offer, or when a buyer confirms a listing at the asking price." action={<Link to="/marketplace" className="btn btn-outline btn-sm mt-1">Browse the marketplace</Link>} />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1">
            {[['all', 'All'], ['open', 'Open'], ['completed', 'Completed'], ['cancelled', 'Cancelled']].map(([value, label]) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium ${filter === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-white'}`}>{label}</button>
            ))}
          </div>
          <div className="overflow-hidden rounded-[7px] border border-line bg-white">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Listing</th><th>Counterparty</th><th className="text-end">Quantity</th><th className="text-end">Value</th><th>Status</th><th>Updated</th></tr></thead>
                <tbody>
                  {visible.map((t) => {
                    const isBuyer = t.buyer.name === user?.name;
                    return (
                      <tr key={t.publicId}>
                        <td>
                          <Link to={`/transactions/${t.publicId}`} className="flex items-center gap-2.5 hover:text-brand-700">
                            {t.listing.image && <img src={t.listing.image} alt="" className="h-8 w-10 rounded-[3px] object-cover" />}
                            <span className="line-clamp-1 font-medium">{t.listing.title}</span>
                          </Link>
                        </td>
                        <td className="text-[11.5px]">{isBuyer ? `Seller: ${t.seller.business || t.seller.name}` : `Buyer: ${t.buyer.name}`}</td>
                        <td className="text-end num">{num(t.quantity)} {unitLabel(t.unit, t.quantity)}</td>
                        <td className="text-end num">{money(t.agreedPrice * t.quantity, t.currency)}</td>
                        <td><Chip tone={STATUS_TONE[t.status] || 'default'}>{t.status.replace(/_/g, ' ')}</Chip></td>
                        <td className="text-[11px] text-muted">{timeAgo(t.updatedAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AccountShell>
  );
}
