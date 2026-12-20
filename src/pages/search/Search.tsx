import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookmarkPlus, History, Search as SearchIcon, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { ListingRow, type Listing } from '../../components/ListingCard';
import { Avatar, Chip, EmptyState, ErrorState, Pagination, Spinner, Verified } from '../../components/ui';

type Concept = { key: string; label: string; matched: string; categories: string[]; href: string | null };
type Business = { id: number; slug: string; name: string; industry: string; city: string; country: string; verified: boolean; logoColor: string };
type Designer = { id: number; slug: string; brand: string; bio: string };
type Reel = { id: number; publicId: string; title: string; poster: string; creatorName: string };
type Collection = { id: number; slug: string; title: string; brand: string };
type Provider = { id: number; name: string; serviceArea: string; vehicles: string; verified: boolean };
type Pathway = { id: number; slug: string; title: string; material: string; product: string };
type HistoryItem = { query: string; results: number; createdAt: string };

type Response = {
  query: string;
  concepts: Concept[];
  leftover: string[];
  listings: Listing[];
  total: number;
  page: number;
  pages: number;
  capped: boolean;
  counts: Record<string, number>;
  others: {
    businesses?: Business[]; designers?: Designer[]; reels?: Reel[];
    collections?: Collection[]; logistics?: Provider[]; pathways?: Pathway[];
  };
  translatedFrom: { language: string; text: string } | null;
  suggestions: { term: string; label: string }[];
  recent: HistoryItem[];
  tookMs: number;
};

const SECTIONS = ['all', 'listings', 'businesses', 'designers', 'reels', 'collections', 'logistics', 'guides'] as const;
type Section = (typeof SECTIONS)[number];

const SECTION_KEY: Record<Section, string> = {
  all: 'search.all',
  listings: 'search.listings',
  businesses: 'search.businesses',
  designers: 'search.designers',
  reels: 'search.reels',
  collections: 'search.collections',
  logistics: 'search.logistics',
  guides: 'search.guides',
};

const LANG_NAMES: Record<string, string> = { en: 'English', rw: 'Kinyarwanda', fr: 'French', sw: 'Swahili', ar: 'Arabic' };

export default function Search() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const section = (SECTIONS as readonly string[]).includes(params.get('section') || '')
    ? (params.get('section') as Section) : 'all';
  const page = Number(params.get('page') || 1);

  const [input, setInput] = useState(query);
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [recent, setRecent] = useState<HistoryItem[]>([]);

  useEffect(() => { setInput(query); }, [query]);

  // History is shown even before a query is typed, so it is fetched on its own.
  useEffect(() => {
    if (!user) { setRecent([]); return undefined; }
    let cancelled = false;
    api<{ history: HistoryItem[] }>('/search/history')
      .then((res) => { if (!cancelled) setRecent(res.history); })
      .catch(() => { if (!cancelled) setRecent([]); });
    return () => { cancelled = true; };
  }, [user, query]);

  useEffect(() => {
    if (!query.trim()) { setData(null); return undefined; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api<Response>(`/search?${new URLSearchParams({ q: query, page: String(page) })}`)
      .then((res) => { if (!cancelled) setData(res); })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : t('common.error')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query, page, t]);

  const go = useCallback((next: { q?: string; section?: Section; page?: number }) => {
    const qs = new URLSearchParams();
    const nextQuery = (next.q ?? query).trim();
    if (nextQuery) qs.set('q', nextQuery);
    const nextSection = next.section ?? section;
    if (nextSection !== 'all') qs.set('section', nextSection);
    if ((next.page ?? 1) > 1) qs.set('page', String(next.page));
    setParams(qs);
  }, [query, section, setParams]);

  const counts = data?.counts || {};
  const others = data?.others || {};
  const listingsTotal = data?.total || 0;

  const sectionCount = useCallback((id: Section): number => {
    if (!data) return 0;
    if (id === 'all') {
      return listingsTotal + ['businesses', 'designers', 'reels', 'collections', 'logistics', 'pathways']
        .reduce((sum, key) => sum + (counts[key] || 0), 0);
    }
    if (id === 'listings') return listingsTotal;
    if (id === 'guides') return counts.pathways || 0;
    return counts[id] || 0;
  }, [data, counts, listingsTotal]);

  const visible = useMemo(() => SECTIONS.filter((id) => sectionCount(id) > 0), [sectionCount]);
  const total = sectionCount('all');

  const saveSearch = async () => {
    setSaving(true);
    try {
      await api('/search/saved', { method: 'POST', body: { query, name: query } });
      push(t('search.savedToast'), 'success');
    } catch (err) {
      push(err instanceof ApiError ? err.message : t('common.error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-wrap py-8">
      <form
        onSubmit={(event) => { event.preventDefault(); go({ q: input, page: 1, section: 'all' }); }}
        className="flex max-w-3xl items-center gap-2"
        role="search"
      >
        <div className="relative flex-1">
          <SearchIcon size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.title')}
            className="input h-11 w-full ps-9"
            autoComplete="off"
          />
        </div>
        <button type="submit" className="btn btn-primary h-11">{t('actions.search')}</button>
      </form>

      {query && data && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-muted">
          <span className="text-ink-2">
            <strong className="font-semibold text-ink">{total}</strong> {t('common.results')}
            <span className="text-muted"> · {data.tookMs} ms</span>
          </span>
          {data.concepts.length > 0 && (
            <>
              <span aria-hidden className="text-line">|</span>
              <span className="flex flex-wrap items-center gap-1.5">
                {t('search.reading')}
                {data.concepts.map((concept) => (
                  <Chip key={concept.key} tone="brand">
                    {concept.matched !== concept.label.toLowerCase() && (
                      <span className="me-1 font-normal text-forest-700/70">{concept.matched} →</span>
                    )}
                    {concept.label}
                  </Chip>
                ))}
              </span>
            </>
          )}
          {data.leftover.length > 0 && (
            <span>{t('search.alsoMatching')}: {data.leftover.join(', ')}</span>
          )}
          {data.translatedFrom && (
            <span className="flex items-center gap-1 text-forest-800">
              <Sparkles size={13} aria-hidden />
              {t('search.translatedFrom', { lang: LANG_NAMES[data.translatedFrom.language] || data.translatedFrom.language })}
              <span className="italic">“{data.translatedFrom.text}”</span>
            </span>
          )}
          {user && (
            <button
              type="button"
              onClick={saveSearch}
              disabled={saving}
              className="ms-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-semibold text-forest-800 hover:bg-forest-50 disabled:opacity-50"
            >
              {saving ? <Spinner size={13} /> : <BookmarkPlus size={14} aria-hidden />}
              {t('search.saveSearch')}
            </button>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[212px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          {data && total > 0 && (
            <nav aria-label={t('search.title')} className="mb-6">
              <ul className="space-y-0.5">
                {visible.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => go({ section: id, page: 1 })}
                      aria-current={section === id ? 'page' : undefined}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-[7px] text-start text-[12.5px] transition-colors ${
                        section === id ? 'bg-forest-900 font-semibold text-white' : 'text-ink-2 hover:bg-sand'
                      }`}
                    >
                      <span>{t(SECTION_KEY[id])}</span>
                      <span className={section === id ? 'text-white/60' : 'text-muted'}>{sectionCount(id)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {user && recent.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                <History size={12} aria-hidden /> {t('search.recent')}
              </h2>
              <ul className="space-y-1">
                {recent.map((item) => (
                  <li key={item.query}>
                    <button
                      type="button"
                      onClick={() => go({ q: item.query, page: 1, section: 'all' })}
                      className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-start text-[12px] text-ink-2 hover:bg-sand"
                    >
                      <span className="truncate">{item.query}</span>
                      <span className="shrink-0 text-[11px] text-muted">{item.results}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        <div className="min-w-0">
          {error && <ErrorState message={error} onRetry={() => go({ page: 1 })} />}
          {loading && !data && (
            <p className="flex items-center gap-2 py-16 text-[13px] text-muted"><Spinner /> {t('common.loading')}</p>
          )}

          {!query && (
            <div className="border-t border-line pt-8">
              <h1 className="font-display text-[22px] font-bold text-ink">{t('search.title')}</h1>
              <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">{t('search.intro')}</p>
              <div className="mt-6 grid gap-x-10 sm:grid-cols-2">
                {[
                  ['/marketplace?category=plastics', 'Plastics'],
                  ['/marketplace?category=metals', 'Metals'],
                  ['/marketplace?category=textiles', 'Textiles'],
                  ['/marketplace?category=paper', 'Paper & Cardboard'],
                  ['/fashion', 'Fashion'],
                  ['/reels', 'Reels'],
                  ['/businesses', 'Businesses'],
                  ['/transform', 'Transformation guides'],
                ].map(([href, label]) => (
                  <Link key={href} to={href} className="flex items-center justify-between border-b border-line py-2 text-[13px] text-ink-2 hover:text-forest-800">
                    {label} <span aria-hidden className="text-muted">→</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {query && data && total === 0 && (
            <EmptyState
              title={t('search.noResultsTitle', { query })}
              body={t('search.noResultsBody')}
              icon={<SearchIcon size={20} />}
              action={(
                <div className="flex flex-col items-center gap-3">
                  {data.suggestions.length > 0 && (
                    <p className="text-[12.5px] text-ink-2">
                      {t('search.didYouMean')}{' '}
                      {data.suggestions.map((suggestion, i) => (
                        <span key={suggestion.term}>
                          {i > 0 && ', '}
                          <button
                            type="button"
                            className="font-semibold text-forest-800 underline decoration-dotted underline-offset-2"
                            onClick={() => go({ q: suggestion.term, page: 1, section: 'all' })}
                          >
                            {suggestion.label.toLowerCase()}
                          </button>
                        </span>
                      ))}
                    </p>
                  )}
                  <Link to="/marketplace" className="btn btn-secondary btn-sm">{t('actions.browse')}</Link>
                </div>
              )}
            />
          )}

          {query && data && total > 0 && (
            <div className="space-y-9">
              {(section === 'all' || section === 'listings') && listingsTotal > 0 && (
                <section aria-labelledby="results-listings">
                  <GroupHead
                    id="results-listings"
                    title={t('search.listings')}
                    count={listingsTotal}
                    more={section === 'all' && listingsTotal > data.listings.length ? () => go({ section: 'listings', page: 1 }) : undefined}
                  />
                  <div className="overflow-hidden rounded-lg border border-line bg-paper">
                    {data.listings.map((listing) => <ListingRow key={listing.id} listing={listing} />)}
                  </div>
                  {data.capped && <p className="mt-2 text-[11.5px] text-muted">{t('search.capped')}</p>}
                  {section === 'listings' && data.pages > 1 && (
                    <Pagination page={page} pages={data.pages} onChange={(next) => go({ page: next })} />
                  )}
                </section>
              )}

              {(section === 'all' || section === 'businesses') && (others.businesses || []).length > 0 && (
                <section aria-labelledby="results-businesses">
                  <GroupHead
                    id="results-businesses"
                    title={t('search.businesses')}
                    count={counts.businesses || 0}
                    more={section === 'all' && (counts.businesses || 0) > (others.businesses || []).length ? () => go({ section: 'businesses', page: 1 }) : undefined}
                  />
                  <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {others.businesses!.map((business) => (
                      <li key={business.id}>
                        <Link to={`/businesses/${business.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream">
                          <Avatar name={business.name} color={business.logoColor} square size={34} />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                              {business.name} <Verified verified={!!business.verified} />
                            </p>
                            <p className="truncate text-[11px] text-muted">{business.industry} · {business.city || business.country}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(section === 'all' || section === 'designers') && (others.designers || []).length > 0 && (
                <section aria-labelledby="results-designers">
                  <GroupHead id="results-designers" title={t('search.designers')} count={counts.designers || 0} />
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {others.designers!.map((designer) => (
                      <li key={designer.id} className="rounded-lg border border-line bg-paper p-3.5">
                        <Link to={`/designers/${designer.slug}`} className="text-[13px] font-semibold text-ink hover:text-forest-800">
                          {designer.brand}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted">{designer.bio}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(section === 'all' || section === 'reels') && (others.reels || []).length > 0 && (
                <section aria-labelledby="results-reels">
                  <GroupHead id="results-reels" title={t('search.reels')} count={counts.reels || 0} />
                  <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {others.reels!.map((reel) => (
                      <li key={reel.id}>
                        <Link to={`/reels/${reel.publicId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream">
                          <div className="h-12 w-9 shrink-0 overflow-hidden rounded-[4px] bg-sand">
                            {reel.poster && <img src={reel.poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12.5px] font-semibold text-ink">{reel.title}</p>
                            <p className="text-[11px] text-muted">{reel.creatorName}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(section === 'all' || section === 'collections') && (others.collections || []).length > 0 && (
                <section aria-labelledby="results-collections">
                  <GroupHead id="results-collections" title={t('search.collections')} count={counts.collections || 0} />
                  <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {others.collections!.map((collection) => (
                      <li key={collection.id}>
                        <Link to={`/collections/${collection.slug}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-cream">
                          <span className="text-[12.5px] font-semibold text-ink">{collection.title}</span>
                          <span className="text-[11px] text-muted">{collection.brand}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(section === 'all' || section === 'logistics') && (others.logistics || []).length > 0 && (
                <section aria-labelledby="results-logistics">
                  <GroupHead id="results-logistics" title={t('search.logistics')} count={counts.logistics || 0} />
                  <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {others.logistics!.map((provider) => (
                      <li key={provider.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                          {provider.name} <Verified verified={!!provider.verified} />
                        </span>
                        <span className="text-[11px] text-muted">{provider.serviceArea} · {provider.vehicles}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(section === 'all' || section === 'guides') && (others.pathways || []).length > 0 && (
                <section aria-labelledby="results-guides">
                  <GroupHead id="results-guides" title={t('search.guides')} count={counts.pathways || 0} />
                  <ul className="divide-y divide-line rounded-lg border border-line bg-paper">
                    {others.pathways!.map((pathway) => (
                      <li key={pathway.id}>
                        <Link to={`/transform/project/${pathway.slug}`} className="flex items-baseline justify-between gap-3 px-4 py-3 hover:bg-cream">
                          <span className="text-[12.5px] font-semibold text-ink">{pathway.title}</span>
                          <span className="shrink-0 text-[11px] text-muted">{pathway.material} → {pathway.product}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GroupHead({ id, title, count, more }: { id: string; title: string; count: number; more?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {title} <span className="ms-1 font-normal text-line">{count}</span>
      </h2>
      {more && (
        <button type="button" onClick={more} className="text-[11.5px] font-semibold text-forest-800 hover:underline">
          {t('actions.viewAll')}
        </button>
      )}
    </div>
  );
}
