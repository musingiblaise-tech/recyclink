import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { num } from '../../lib/format';
import { EmptyState, LoadingBlock, PageHeader, Verified } from '../../components/ui';

type Row = {
  public_id: string; brand: string; slug: string; bio: string; location: string; cover_image: string;
  verified: number; materials: string; collection_count: number; product_count: number;
};

export default function Designers() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (applied) qs.set('q', applied);
    if (verifiedOnly) qs.set('verified', 'true');
    api<{ designers: Row[] }>(`/designers?${qs.toString()}`).then((res) => setRows(res.designers)).catch(() => setRows([]));
  }, [applied, verifiedOnly]);

  return (
    <div className="bg-[#f7f5ee]">
      <div className="border-b border-line bg-white">
        <div className="container-page py-8">
          <PageHeader
            eyebrow="SUKURA Fashion"
            title="Designer directory"
            sub="Studios and tailors working with recovered textiles. Each profile lists the materials a designer actually sources."
          />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <form onSubmit={(e) => { e.preventDefault(); setApplied(query.trim()); }} className="relative w-full max-w-sm">
              <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, material or city" className="input h-10 ps-9" aria-label="Search designers" />
            </form>
            <label className="flex items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="h-3.5 w-3.5 accent-[#1a7f3c]" />
              Verified studios only
            </label>
          </div>
        </div>
      </div>

      <div className="container-page py-10">
        {!rows ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState title="No studios match that search" body="Try a different material or city, or browse all designers." action={<button type="button" className="btn btn-outline btn-sm" onClick={() => { setQuery(''); setApplied(''); setVerifiedOnly(false); }}>Clear filters</button>} />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((d) => (
              <Link key={d.public_id} to={`/designers/${d.slug}`} className="group overflow-hidden rounded-[6px] border border-line bg-white">
                <div className="aspect-[16/10] overflow-hidden bg-sand">
                  <img src={d.cover_image} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" loading="lazy" />
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-[16px] font-bold">{d.brand}</h2>
                    <Verified verified={!!d.verified} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">{d.location}</p>
                  <p className="mt-2 line-clamp-3 text-[12px] leading-relaxed text-ink-2">{d.bio}</p>
                  <p className="mt-3 border-t border-line pt-2 text-[10.5px] text-muted">
                    {d.materials} · {num(d.collection_count)} collections · {num(d.product_count)} pieces
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
