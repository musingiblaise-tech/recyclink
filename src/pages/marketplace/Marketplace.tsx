import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookmarkPlus, LayoutGrid, List, MapPin, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useI18n, categoryLabel } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { ListingCard, ListingRow, type Listing } from '../../components/ListingCard';
import { Breadcrumb, EmptyState, ErrorState, Pagination, SkeletonCard, Spinner } from '../../components/ui';
import { num } from '../../lib/format';

type Category = { id: number; slug: string; name: string; division: string; listingCount: number };
type Result = {
  listings: Listing[];
  total: number;
  page: number;
  pages: number;
  facets: { provinces: { province: string; n: number }[] };
};

const QUALITY = ['New / unused', 'Clean and sorted', 'Mixed but recoverable', 'Requires sorting', 'Requires cleaning', 'Processed', 'Ready for manufacturing', 'Reusable', 'Not yet verified'];
const PROVINCES = ['Kigali City', 'Northern Province', 'Southern Province', 'Eastern Province', 'Western Province'];

export default function Marketplace() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState(params.get('q') || '');

  const kind = params.get('kind') || '';
  const category = params.get('category') || '';
  const province = params.get('province') || '';
  const quality = params.get('quality') || '';
  const sort = params.get('sort') || 'newest';
  const page = Number(params.get('page') || 1);
  const verified = params.get('verified') === 'true';
  const minPrice = params.get('minPrice') || '';
  const maxPrice = params.get('maxPrice') || '';
  const seller = params.get('seller') || '';
  const business = params.get('business') || '';

  useEffect(() => {
    api<{ categories: Category[] }>('/categories').then((res) => setCategories(res.categories)).catch(() => {});
  }, []);

  useEffect(() => { setSearch(params.get('q') || ''); }, [params]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    ['q', 'kind', 'category', 'province', 'quality', 'sort', 'verified', 'minPrice', 'maxPrice', 'seller', 'business'].forEach((key) => {
      const value = params.get(key);
      if (value) qs.set(key, value);
    });
    qs.set('page', String(page));
    qs.set('limit', '12');
    api<Result>(`/listings?${qs.toString()}`)
      .then((res) => { if (!cancelled) setData(res); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params, page]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const clearAll = () => setParams(new URLSearchParams(), { replace: true });

  const activeCount = ['category', 'province', 'quality', 'minPrice', 'maxPrice', 'verified', 'seller', 'business'].filter((k) => params.get(k)).length;
  const visibleCategories = useMemo(() => {
    const list = kind === 'product'
      ? categories.filter((c) => c.division === 'product')
      : kind === 'material'
        ? categories.filter((c) => c.division === 'material')
        : categories.filter((c) => c.division !== 'fashion');
    return list;
  }, [categories, kind]);

  const saveSearch = async () => {
    if (!user) { push('Sign in to save this search.', 'info'); return; }
    try {
      const qs = params.toString();
      await api('/saved-searches', { method: 'POST', body: { name: search || 'Marketplace search', query: qs } });
      push('Search saved. You can reopen it from your account.', 'success');
    } catch (err: any) {
      push(err.message, 'error');
    }
  };

  const heading = kind === 'product' ? t('market.products') : t('market.materials');
  const scopeLabel = seller ? 'Seller listings' : business ? 'Business listings' : null;

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-6">
          <Breadcrumb items={[{ label: t('nav.home'), to: '/' }, { label: t('nav.marketplace') }]} />
          <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-display text-[clamp(24px,2.6vw,31px)] font-extrabold tracking-[-0.025em]">{heading}</h1>
              <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">{t('market.subtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/sell" className="btn btn-primary btn-sm">{t('market.createListing')}</Link>
              <button type="button" onClick={saveSearch} className="btn btn-outline btn-sm"><BookmarkPlus size={14} /> {t('market.saveSearch')}</button>
            </div>
          </div>

          <form
            className="mt-5 flex flex-wrap items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); setParam('q', search.trim() || null); }}
          >
            <div className="relative min-w-0 flex-1 basis-full sm:basis-0">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('market.searchPlaceholder')}
                className="input h-11 ps-9"
                aria-label={t('actions.search')}
              />
              <svg className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.5" />
                <path d="m10.4 10.4 3.1 3.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              {search && (
                <button type="button" onClick={() => { setSearch(''); setParam('q', null); }} className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:bg-sand" aria-label="Clear search">
                  <X size={13} />
                </button>
              )}
            </div>
            <button type="submit" className="btn btn-primary h-11 flex-1 px-5 sm:flex-none">{t('actions.search')}</button>
            <button type="button" onClick={() => setFiltersOpen(true)} className="btn btn-outline h-11 flex-1 lg:hidden">
              <SlidersHorizontal size={15} /> {t('actions.filters')} {activeCount > 0 && <span className="ms-0.5 rounded bg-brand-100 px-1.5 text-[10px] text-brand-700">{activeCount}</span>}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-1">
              {[
                ['', t('common.all')], ['material', t('market.materials')], ['product', t('market.products')],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setParam('kind', value || null)}
                  className={`rounded-[5px] px-2.5 py-1.5 text-[12px] font-medium ${kind === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-sand'}`}
                >
                  {label}
                </button>
              ))}
              <span className="mx-2 hidden h-4 w-px bg-line sm:block" />
              {['plastics', 'paper', 'metals', 'glass', 'textiles', 'e-waste'].map((slug) => {
                const c = categories.find((x) => x.slug === slug);
                if (!c) return null;
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setParam('category', category === slug ? null : slug)}
                    className={`hidden rounded-[5px] px-2 py-1.5 text-[11.5px] sm:block ${category === slug ? 'bg-brand-100 font-semibold text-brand-700' : 'text-muted hover:text-ink'}`}
                  >
                    {categoryLabel(slug, c.name, t)}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-muted">{data ? `${num(data.total)} ${t('common.results')}` : '—'}</span>
              <label className="sr-only" htmlFor="sort">{t('market.sort')}</label>
              <select id="sort" value={sort} onChange={(e) => setParam('sort', e.target.value)} className="select h-8 w-auto py-0 pe-8 text-[11.5px]">
                <option value="newest">{t('market.sortNewest')}</option>
                <option value="price_asc">{t('market.sortPriceAsc')}</option>
                <option value="price_desc">{t('market.sortPriceDesc')}</option>
                <option value="quantity">{t('market.largestQuantity')}</option>
                <option value="popular">{t('market.sortPopular')}</option>
              </select>
              <div className="hidden items-center rounded-[5px] border border-line bg-white p-0.5 sm:flex">
                <button type="button" onClick={() => setView('grid')} aria-label="Grid view" aria-pressed={view === 'grid'} className={`rounded p-1.5 ${view === 'grid' ? 'bg-sand text-ink' : 'text-muted'}`}><LayoutGrid size={14} /></button>
                <button type="button" onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'} className={`rounded p-1.5 ${view === 'list' ? 'bg-sand text-ink' : 'text-muted'}`}><List size={14} /></button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-7">
        <div className="grid gap-7 lg:grid-cols-[236px_1fr]">
          <aside className="hidden lg:block">
            <FilterPanel
              categories={visibleCategories}
              category={category} province={province} quality={quality}
              minPrice={minPrice} maxPrice={maxPrice} verified={verified}
              activeCount={activeCount} onSet={setParam} onClear={clearAll}
              provinceFacets={data?.facets.provinces || []}
            />
          </aside>

          <div>
            {(seller || business || scopeLabel) && (
              <div className="mb-4 flex items-center gap-2 rounded-[6px] border border-line bg-white px-3 py-2 text-[11.5px] text-ink-2">
                <MapPin size={13} className="text-muted" /> Showing {scopeLabel?.toLowerCase()}
                <button type="button" onClick={() => { setParam('seller', null); setParam('business', null); }} className="ms-auto text-brand-700 hover:underline">Clear</button>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
              </div>
            ) : error ? (
              <ErrorState message={error} onRetry={() => setParams(new URLSearchParams(params), { replace: true })} />
            ) : !data || data.listings.length === 0 ? (
              <div className="rounded-[8px] border border-line bg-white">
                {activeCount === 0 && !params.get('q') ? (
                  <EmptyState
                    title="The marketplace is empty"
                    body="Listings appear here when a supplier publishes them. Every account, business and listing on SUKURA is created by its owner — nothing is seeded."
                    action={<div className="mt-2 flex gap-2"><Link to="/register" className="btn btn-primary btn-sm">Create an account</Link><Link to="/sell" className="btn btn-outline btn-sm">{t('market.createListing')}</Link></div>}
                  />
                ) : (
                  <EmptyState
                    title={t('market.emptyTitle')}
                    body={t('market.emptyBody')}
                    action={<div className="mt-2 flex gap-2"><button type="button" onClick={clearAll} className="btn btn-outline btn-sm">{t('actions.clear')}</button><Link to="/sell" className="btn btn-primary btn-sm">{t('market.createListing')}</Link></div>}
                  />
                )}
              </div>
            ) : view === 'grid' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
              </div>
            ) : (
              <div className="overflow-hidden rounded-[8px] border border-line bg-white">
                {data.listings.map((listing) => <ListingRow key={listing.id} listing={listing} />)}
              </div>
            )}

            {data && <Pagination page={data.page} pages={data.pages} onChange={(p) => setParam('page', String(p))} />}
          </div>
        </div>
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 bg-forest-950/50" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-y-0 end-0 w-[86%] max-w-sm overflow-y-auto bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[16px] font-bold">{t('actions.filters')}</h2>
              <button type="button" onClick={() => setFiltersOpen(false)} className="rounded p-1.5 text-muted hover:bg-sand" aria-label="Close filters"><X size={18} /></button>
            </div>
            <FilterPanel
              categories={visibleCategories}
              category={category} province={province} quality={quality}
              minPrice={minPrice} maxPrice={maxPrice} verified={verified}
              activeCount={activeCount} onSet={setParam} onClear={clearAll}
              provinceFacets={data?.facets.provinces || []}
            />
            <button type="button" onClick={() => setFiltersOpen(false)} className="btn btn-primary mt-5 w-full">Show {data?.total ?? 0} results</button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterPanel({
  categories, category, province, quality, minPrice, maxPrice, verified, activeCount, onSet, onClear, provinceFacets,
}: {
  categories: Category[]; category: string; province: string; quality: string; minPrice: string; maxPrice: string;
  verified: boolean; activeCount: number;
  onSet: (key: string, value: string | null) => void; onClear: () => void;
  provinceFacets: { province: string; n: number }[];
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{t('actions.filters')} {activeCount > 0 && `(${activeCount})`}</p>
        {activeCount > 0 && <button type="button" onClick={onClear} className="text-[11px] text-brand-700 hover:underline">{t('actions.clear')}</button>}
      </div>

      <fieldset>
        <legend className="mb-2 text-[12px] font-semibold text-ink">{t('common.category')}</legend>
        <div className="space-y-0.5">
          <button type="button" onClick={() => onSet('category', null)} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-start text-[12px] ${!category ? 'bg-brand-100 font-semibold text-brand-700' : 'text-ink-2 hover:bg-white'}`}>
            {t('common.all')}
          </button>
          {categories.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => onSet('category', category === c.slug ? null : c.slug)}
              className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-start text-[12px] ${category === c.slug ? 'bg-brand-100 font-semibold text-brand-700' : 'text-ink-2 hover:bg-white'}`}
            >
              <span className="truncate">{categoryLabel(c.slug, c.name, t)}</span>
              <span className="text-[10px] text-muted">{c.listingCount}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="filter-province" className="mb-1.5 block text-[12px] font-semibold text-ink">{t('common.location')}</label>
        <select id="filter-province" value={province} onChange={(e) => onSet('province', e.target.value || null)} className="select h-9 py-0 text-[12px]">
          <option value="">{t('market.allProvinces')}</option>
          {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        {provinceFacets.length > 0 && (
          <p className="mt-1.5 text-[10.5px] text-muted">{provinceFacets.slice(0, 2).map((f) => `${f.province} (${f.n})`).join(' · ')}</p>
        )}
      </div>

      <div>
        <label htmlFor="filter-quality" className="mb-1.5 block text-[12px] font-semibold text-ink">{t('common.quality')}</label>
        <select id="filter-quality" value={quality} onChange={(e) => onSet('quality', e.target.value || null)} className="select h-9 py-0 text-[12px]">
          <option value="">{t('market.anyQuality')}</option>
          {QUALITY.map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
      </div>

      <div>
        <p className="mb-1.5 text-[12px] font-semibold text-ink">{t('common.price')} (RWF)</p>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="min-price">Minimum price</label>
          <input id="min-price" type="number" min="0" value={minPrice} onChange={(e) => onSet('minPrice', e.target.value || null)} placeholder={t('common.from')} className="input h-9 text-[12px]" />
          <span className="text-muted">–</span>
          <label className="sr-only" htmlFor="max-price">Maximum price</label>
          <input id="max-price" type="number" min="0" value={maxPrice} onChange={(e) => onSet('maxPrice', e.target.value || null)} placeholder={t('common.to')} className="input h-9 text-[12px]" />
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
        <input type="checkbox" checked={verified} onChange={(e) => onSet('verified', e.target.checked ? 'true' : null)} className="h-3.5 w-3.5 accent-[#1a7f3c]" />
        {t('market.verifiedOnly')}
      </label>

      <div className="rounded-[6px] border border-line bg-white p-3">
        <p className="text-[11px] font-semibold text-ink">{t('market.bulkTitle')}</p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{t('market.bulkBody')}</p>
        <Link to="/help#buying" className="mt-1.5 inline-block text-[10.5px] font-semibold text-brand-700 hover:underline">{t('market.buyingGuidance')}</Link>
      </div>
    </div>
  );
}
