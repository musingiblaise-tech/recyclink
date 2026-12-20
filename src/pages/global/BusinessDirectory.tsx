import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { num } from '../../lib/format';
import { Avatar, EmptyState, LoadingBlock, Pagination, PageHeader, Verified } from '../../components/ui';

type Business = {
  id: number; name: string; slug: string; tagline: string; industry: string; logoColor: string;
  country: string; city: string; verified: boolean; listings: number; followers: number;
};

export default function BusinessDirectory() {
  const [rows, setRows] = useState<Business[] | null>(null);
  const [countries, setCountries] = useState<{ country: string; n: number }[]>([]);
  const [industries, setIndustries] = useState<{ industry: string; n: number }[]>([]);
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [country, setCountry] = useState('');
  const [industry, setIndustry] = useState('');
  const [verified, setVerified] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    setRows(null);
    const qs = new URLSearchParams({ page: String(page), limit: '12' });
    if (applied) qs.set('q', applied);
    if (country) qs.set('country', country);
    if (industry) qs.set('industry', industry);
    if (verified) qs.set('verified', 'true');
    api<{ businesses: Business[]; total: number; pages: number; countries: any[]; industries: any[] }>(`/businesses?${qs.toString()}`)
      .then((res) => { setRows(res.businesses); setTotal(res.total); setPages(res.pages); setCountries(res.countries); setIndustries(res.industries); })
      .catch(() => setRows([]));
  }, [applied, country, industry, verified, page]);

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-8">
          <PageHeader eyebrow="Directory" title="Businesses on SUKURA" sub="Recyclers, manufacturers, designers and logistics providers. Verification means documents were reviewed — not that quality is guaranteed." />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <form onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(q.trim()); }} className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, industry or city" className="input h-10 ps-9" aria-label="Search businesses" />
            </form>
            <select value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }} className="select h-10 w-auto py-0 text-[12px]" aria-label="Country">
              <option value="">All countries</option>
              {countries.map((c) => <option key={c.country} value={c.country}>{c.country} ({c.n})</option>)}
            </select>
            <select value={industry} onChange={(e) => { setIndustry(e.target.value); setPage(1); }} className="select h-10 w-auto py-0 text-[12px]" aria-label="Industry">
              <option value="">All industries</option>
              {industries.map((i) => <option key={i.industry} value={i.industry}>{i.industry}</option>)}
            </select>
            <label className="flex items-center gap-2 text-[11.5px] text-ink-2">
              <input type="checkbox" checked={verified} onChange={(e) => { setVerified(e.target.checked); setPage(1); }} className="h-3.5 w-3.5 accent-[#1a7f3c]" /> Verified only
            </label>
          </div>
        </div>
      </div>

      <div className="container-page py-8">
        <p className="mb-3 text-[11px] text-muted">{num(total)} businesses</p>
        {!rows ? <LoadingBlock /> : rows.length === 0 ? (
          <div className="rounded-[7px] border border-line bg-white"><EmptyState title="No businesses match" body="Try removing a filter or searching for a different industry." /></div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((b) => (
              <Link key={b.id} to={`/businesses/${b.slug}`} className="rounded-[7px] border border-line bg-white p-4 transition-colors hover:border-line-2">
                <div className="flex items-start gap-3">
                  <Avatar name={b.name} color={b.logoColor} size={40} square />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5"><h2 className="truncate font-display text-[14px] font-bold">{b.name}</h2>{b.verified && <Verified verified />}</div>
                    <p className="text-[10.5px] text-muted">{b.industry}</p>
                    <p className="flex items-center gap-1 text-[10.5px] text-muted"><MapPin size={10} /> {b.city}, {b.country}</p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-muted">{b.tagline}</p>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-[10.5px]">
                  <span className="text-brand-700">{num(b.listings)} listings</span>
                  <span className="text-muted">{num(b.followers)} followers</span>
                </div>
              </Link>
            ))}
          </div>
        )}
        <Pagination page={page} pages={pages} onChange={setPage} />
      </div>
    </div>
  );
}
