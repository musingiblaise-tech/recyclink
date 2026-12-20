import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { date } from '../../lib/format';
import { ListingCard, type Listing } from '../../components/ListingCard';
import { AccountShell } from '../../components/AccountShell';
import { EmptyState, LoadingBlock } from '../../components/ui';

type SavedSearch = { id: number; name: string; query: string; created_at: string };

export default function Saved() {
  const { push } = useToast();
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [searches, setSearches] = useState<SavedSearch[]>([]);

  const load = () => {
    api<{ listings: Listing[] }>('/favorites').then((res) => setListings(res.listings)).catch(() => setListings([]));
    api<{ searches: SavedSearch[] }>('/saved-searches').then((res) => setSearches(res.searches)).catch(() => {});
  };
  useEffect(load, []);

  const removeSearch = async (id: number) => {
    try {
      await api(`/saved-searches/${id}`, { method: 'DELETE' });
      setSearches((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) { push(err.message, 'error'); }
  };

  return (
    <AccountShell title="Saved items" sub="Listings you have bookmarked, and searches you want to run again.">
      {!listings ? <LoadingBlock /> : listings.length === 0 ? (
        <div className="rounded-[7px] border border-line bg-white">
          <EmptyState
            title="Nothing saved yet"
            body="Use the bookmark on any listing to keep it here while you compare material, price and distance."
            action={<Link to="/marketplace" className="btn btn-outline btn-sm mt-1">Browse the marketplace</Link>}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => <ListingCard key={l.id} listing={l} saved />)}
        </div>
      )}

      <section className="mt-8">
        <h2 className="font-display text-[15px] font-bold">Saved searches</h2>
        {searches.length === 0 ? (
          <p className="mt-2 rounded-[6px] border border-line bg-white px-4 py-5 text-[12px] text-muted">
            No saved searches. Build a filter on the marketplace, then choose “Save search”.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-[6px] border border-line bg-white">
            {searches.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                <Search size={14} className="text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium">{s.name}</p>
                  <p className="truncate text-[10px] text-muted">{s.query || 'All listings'} · {date(s.created_at)}</p>
                </div>
                <Link to={`/marketplace?${s.query}`} className="text-[11px] font-semibold text-brand-700 hover:underline">Run</Link>
                <button type="button" onClick={() => removeSearch(s.id)} className="rounded p-1.5 text-muted hover:text-[#b3261e]" aria-label="Delete saved search"><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AccountShell>
  );
}
