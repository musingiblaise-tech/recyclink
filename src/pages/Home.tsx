import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BarChart3, CheckCircle2, Cpu, Leaf, Package, Play, Search, ShieldCheck,
  ShoppingBag, Shirt, Sparkles, Truck, Globe2, PlayCircle, ArrowUpRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { useI18n, categoryLabel } from '../lib/i18n';
import { money, num, weight } from '../lib/format';
import { DivisionCard, ListingCard, type Listing } from '../components/ListingCard';
import { SectionHead, DemoTag, Chip } from '../components/ui';

type HomeData = {
  featured: Listing[];
  latest: Listing[];
  fashion: Listing[];
  categories: { slug: string; name: string; division: string; n: number }[];
  counts: { listings: number; businesses: number; materialsKg: number; provinces: number };
  reels: { id: number; publicId: string; title: string; poster: string; category: string; views: number; likes: number; creator: { name: string; color: string } }[];
  platform: { demoDataPresent: boolean; announcement: Record<string, string> | null };
};

type Stats = {
  listings: number; businesses: number; verifiedBusinesses: number; districts: number;
  completedTransactions: number; listedMaterialKg: number; demoDataPresent: boolean;
  impact: { quantity: number; co2eKg: number };
};

export default function Home() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState<HomeData | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    api<HomeData>('/home').then(setData).catch(() => {});
    api<Stats>('/stats').then(setStats).catch(() => {});
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(query.trim() ? `/marketplace?q=${encodeURIComponent(query.trim())}` : '/marketplace');
  };

  return (
    <>
      {/* ---------------------------------------------------------------- hero */}
      <section className="relative isolate overflow-hidden bg-forest-950">
        <img
          src="/img/hero-rwanda.jpg"
          alt="Green hills and settlements in Rwanda"
          className="absolute inset-0 h-full w-full object-cover object-[60%_45%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-forest-950/96 via-forest-950/78 to-forest-950/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/80 via-forest-950/10 to-forest-950/30" />
        <div className="container-page relative flex min-h-[540px] flex-col justify-center py-16 lg:min-h-[600px] lg:py-20">
          <div className="max-w-[740px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.03em] text-white">
              <Leaf size={12} /> {t('home.heroBadge')}
            </span>
            <h1 className="mt-5 font-display text-[clamp(38px,5.1vw,62px)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white">
              {t('home.heroLine1')}
              <br />
              {t('home.heroLine2a')} <span className="text-lime">{t('home.heroLine2b')}</span>
            </h1>
            <p className="mt-5 max-w-[560px] text-[15px] leading-relaxed text-white/80 sm:text-[16px]">
              {t('home.heroLead')}
            </p>

            <form onSubmit={submit} className="mt-7 flex max-w-[620px] items-center gap-1.5 rounded-[10px] bg-white p-1.5 shadow-[0_16px_40px_-20px_rgba(0,0,0,0.55)]">
              <Search size={18} className="ms-2.5 shrink-0 text-muted" />
              <label htmlFor="hero-search" className="sr-only">{t('actions.search')}</label>
              <input
                id="hero-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('home.searchPlaceholder')}
                className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[14px] outline-none placeholder:text-[#98a29b]"
              />
              <button type="submit" className="btn btn-primary h-11 shrink-0 rounded-[7px] px-5 text-[13.5px]">
                {t('actions.search')}
              </button>
            </form>

            <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[11.5px] font-medium text-white/75">
              {[
                [Leaf, t('home.trust1')], [ShieldCheck, t('home.trust2')],
                [Truck, t('home.trust3')], [Globe2, t('home.trust4')],
              ].map(([Icon, label], i) => {
                const I = Icon as typeof Leaf;
                return (
                  <li key={String(label)} className={`flex items-center gap-2 ${i > 0 ? 'sm:border-s sm:border-white/20 sm:ps-5' : ''}`}>
                    <I size={14} className="text-lime" /> {label as string}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- divisions */}
      <section className="bg-cream py-14 lg:py-16">
        <div className="container-page">
          <SectionHead
            eyebrow={t('home.divEyebrow')}
            title={t('home.divTitle')}
            sub={t('home.divSub')}
            action={<Link to="/marketplace" className="btn btn-outline btn-pill btn-sm h-9 px-4">{t('actions.exploreAll')} <ArrowRight size={14} className="flip-x" /></Link>}
          />
          <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            <DivisionCard index="01" title={t('nav.marketplace')} description={t('div.marketplace')} image="/img/div-market.jpg" to="/marketplace" tone="#1a7f3c" icon={<ShoppingBag size={17} />} />
            <DivisionCard index="02" title={t('nav.fashion')} description={t('div.fashion')} image="/img/div-fashion.jpg" to="/fashion" tone="#6b4bd8" icon={<Shirt size={17} />} />
            <DivisionCard index="03" title={t('nav.business')} description={t('div.business')} image="/img/div-business.jpg" to="/business" tone="#2563eb" icon={<BarChart3 size={17} />} />
            <DivisionCard index="04" title={t('nav.intelligence')} description={t('div.intelligence')} image="/img/div-intelligence.jpg" to="/intelligence" tone="#0c2a20" icon={<Cpu size={17} />} />
            <DivisionCard index="05" title={t('nav.reels')} description={t('div.reels')} image="/img/div-reels.jpg" to="/reels" tone="#d23b52" icon={<Play size={17} />} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              ['/ai', Sparkles, t('nav.ai'), 'Identification, drafting, translation'],
              ['/global', Globe2, t('nav.global'), 'Cross-border buyers and suppliers'],
              ['/logistics', Truck, t('nav.logistics'), 'Collection requests and quotes'],
              ['/impact', Leaf, t('nav.impact'), 'Records, method and verification'],
            ].map(([to, Icon, label, note]) => {
              const I = Icon as typeof Leaf;
              return (
                <Link key={String(to)} to={String(to)} className="group flex items-start gap-3 rounded-[8px] border border-line bg-white px-3.5 py-3 transition-colors hover:border-line-2">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                    <I size={14} />
                  </span>
                  <span>
                    <span className="block text-[12.5px] font-semibold text-ink group-hover:text-forest-800">{label as string}</span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{note as string}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- listings */}
      <section className="border-y border-line bg-white py-14 lg:py-16">
        <div className="container-page">
          <SectionHead
            align="start"
            eyebrow={t('home.latestEyebrow')}
            title={t('home.latestTitle')}
            sub="Every listing below is a live record on this deployment. Prices are asking prices set by the seller."
            action={<Link to="/marketplace" className="text-[12.5px] font-semibold text-brand-700 hover:underline">{t('actions.viewAll')} →</Link>}
          />
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data
              ? [...data.featured, ...data.latest].filter((l, i, arr) => arr.findIndex((x) => x.id === l.id) === i).slice(0, 4)
                .map((listing) => <ListingCard key={listing.id} listing={listing} />)
              : Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-[10px] border border-line">
                  <div className="skeleton aspect-[4/3]" />
                  <div className="space-y-2 p-3.5"><div className="skeleton h-4 w-4/5 rounded" /><div className="skeleton h-3 w-1/2 rounded" /></div>
                </div>
              ))}
          </div>
          {data && data.featured.length + data.latest.length === 0 && (
            <div className="rounded-[8px] border border-line bg-cream px-5 py-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[13px] font-semibold">Nothing is listed yet</p>
                  <p className="mt-1 max-w-xl text-[12px] leading-relaxed text-muted">
                    This marketplace opens when the first supplier publishes material. Accounts, listings and
                    businesses are created by their owners — SUKURA does not seed example stock.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to="/register" className="btn btn-primary btn-sm">Create an account</Link>
                  <Link to="/marketplace" className="btn btn-outline btn-sm">See the categories</Link>
                </div>
              </div>
            </div>
          )}
          {data && data.categories.length > 0 && (
            <div className="mt-7 flex flex-wrap items-center gap-2 border-t border-line pt-5">
              <span className="me-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Browse by material</span>
              {data.categories.slice(0, 7).map((c) => (
                <Link key={c.slug} to={`/marketplace?category=${c.slug}`} className="chip hover:bg-brand-100 hover:text-brand-700">
                  {categoryLabel(c.slug, c.name, t)} <span className="text-[10px] text-muted">{c.n}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- how it works */}
      <section className="bg-cream py-14 lg:py-16">
        <div className="container-page">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.6fr] lg:gap-16">
            <div>
              <span className="rule-label start-only">{t('home.howEyebrow')}</span>
              <h2 className="mt-3 font-display text-[clamp(25px,2.6vw,33px)] font-extrabold leading-[1.12] tracking-[-0.025em]">
                {t('home.howTitle')}
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                SUKURA keeps the whole exchange in one place, so the material, the agreement and the delivery record stay connected.
              </p>
              <Link to="/how-it-works" className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline">
                Read the full workflow <ArrowRight size={14} className="flip-x" />
              </Link>
            </div>
            <ol className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {[
                ['01', 'Publish or find material', 'Quantity, unit, grade and district — the details buyers actually filter on.'],
                ['02', 'Agree the terms', 'Offers, counter-offers and messages stay attached to the listing.'],
                ['03', 'Move the material', 'Request collection; logistics providers quote and you choose.'],
                ['04', 'Record the outcome', 'Completion creates an impact record with its method shown.'],
              ].map(([n, title, body]) => (
                <li key={n} className="border-t border-line-2 pt-4">
                  <span className="font-display text-[13px] font-bold tracking-[0.08em] text-brand-600">{n}</span>
                  <h3 className="mt-1.5 font-display text-[15px] font-bold text-ink">{title}</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- fashion */}
      <section className="border-y border-line bg-[#f2f0e8] py-14 lg:py-16">
        <div className="container-page grid items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <div className="relative overflow-hidden rounded-[10px]">
            <img src="/img/ed-market.jpg" alt="Second-hand clothing hanging at a market" className="aspect-[4/3] w-full object-cover" loading="lazy" />
            <div className="absolute bottom-0 start-0 m-3.5 max-w-[260px] rounded-[8px] bg-white/95 p-3 backdrop-blur">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-700">Textile exchange</p>
              <p className="mt-1 text-[12px] leading-snug text-ink-2">Offcuts, deadstock and reusable garments, listed and sold by weight.</p>
              <Link to="/marketplace?category=textiles" className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-700">
                See material listings <ArrowRight size={12} className="flip-x" />
              </Link>
            </div>
          </div>
          <div>
            <span className="rule-label start-only">Circular fashion</span>
            <h2 className="mt-3 font-editorial text-[clamp(30px,3.4vw,44px)] font-medium leading-[1.06] tracking-[-0.02em] text-forest-950">
              The material already exists.
            </h2>
            <p className="mt-4 max-w-md text-[13.5px] leading-relaxed text-ink-2">
              SUKURA FASHION connects designers, tailors and textile recovery businesses with buyers who care where a garment came from. Collections are built from what is already on the shelf: offcuts, deadstock, repaired and re-cut pieces.
            </p>
            <div className={`mt-6 grid grid-cols-3 gap-2.5 ${data && data.fashion.length ? '' : 'hidden'}`}>
              {data?.fashion.slice(0, 3).map((item) => (
                <Link key={item.id} to={`/listings/${item.publicId}`} className="group">
                  <div className="overflow-hidden rounded-[6px] bg-sand">
                    <img src={item.images[0]} alt="" className="aspect-[3/4] w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" />
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-[11px] font-medium text-ink">{item.title}</p>
                  <p className="text-[10.5px] text-muted">{money(item.price, item.currency)}</p>
                </Link>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/fashion" className="btn btn-dark btn-sm">Explore SUKURA Fashion <ArrowRight size={13} className="flip-x" /></Link>
              <Link to="/designers" className="btn btn-outline btn-sm">Designer directory</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------- AI */}
      <section className="relative overflow-hidden bg-forest-900 py-14 text-white lg:py-16">
        <img src="/img/mat-denim.jpg" alt="" className="pointer-events-none absolute inset-y-0 end-0 h-full w-[45%] object-cover opacity-[0.13]" loading="lazy" />
        <div className="container-page relative grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <span className="rule-label eyebrow-light start-only">SUKURA AI</span>
            <h2 className="mt-3 font-display text-[clamp(25px,2.8vw,35px)] font-extrabold leading-[1.12] tracking-[-0.025em]">
              Help that works on the material in front of you.
            </h2>
            <p className="mt-3 max-w-lg text-[13.5px] leading-relaxed text-white/65">
              Photograph a material to get a starting classification and the projects that fit it, draft a listing from your own details, and translate a buyer's message. Every result states what it is based on — and what it cannot confirm.
            </p>
            <Link to="/ai" className="btn btn-white btn-sm mt-6">Open SUKURA AI <ArrowRight size={13} className="flip-x" /></Link>
          </div>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {[
              ['Material identification', 'A vision model suggests the category and condition, names the evidence it used, and says what a human still has to check.'],
              ['Listing composer', 'Turns your quantity, grade and location into a description you can edit.'],
              ['Translation', 'Moves messages and listings between English, French, Swahili and Arabic; Kinyarwanda uses a glossary.'],
              ['Price evidence', 'Shows recorded asking prices and completed transactions — and says when there are too few to quote.'],
            ].map(([title, body]) => (
              <div key={title} className="flex gap-3 py-3.5">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-lime" />
                <div>
                  <p className="text-[12.5px] font-semibold text-white">{title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/55">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- business */}
      <section className="bg-white py-14 lg:py-16">
        <div className="container-page">
          <SectionHead
            align="start"
            eyebrow="Business tools"
            title="Run the yard, not a spreadsheet"
            sub="Inventory, sales, purchasing, expenses and analytics share one set of records with your listings."
            action={<Link to="/business" className="btn btn-outline btn-sm">{t('actions.learnMore')} <ArrowRight size={13} className="flip-x" /></Link>}
          />
          <div className="mt-8 grid gap-0 border-y border-line sm:grid-cols-3">
            {[
              ['Inventory that knows its reorder level', 'Record incoming and outgoing material, adjust stock, and see what is running low before a buyer asks.'],
              ['Sales and purchases, side by side', 'Revenue, costs and margin are calculated from records you enter — no placeholder figures.'],
              ['Analytics from your own activity', 'Six-month revenue and cost trends, expense breakdown and listing performance.'],
            ].map(([title, body], i) => (
              <div key={title} className={`py-6 sm:px-6 ${i > 0 ? 'border-t border-line sm:border-s sm:border-t-0' : ''}`}>
                <span className="font-display text-[11px] font-bold tracking-[0.12em] text-brand-600">0{i + 1}</span>
                <h3 className="mt-2 font-display text-[15px] font-bold leading-snug">{title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- reels */}
      <section className="border-y border-line bg-forest-950 py-14 text-white lg:py-16">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="rule-label eyebrow-light start-only">{t('nav.reels')}</span>
              <h2 className="mt-3 font-display text-[clamp(24px,2.5vw,32px)] font-extrabold tracking-[-0.025em]">See how the work is actually done</h2>
              <p className="mt-2 max-w-xl text-[13px] text-white/55">Collection runs, sorting decisions, cutting tables and finished products — published by the businesses doing the work.</p>
            </div>
            <Link to="/reels" className="btn btn-white btn-sm">Watch the feed <PlayCircle size={14} /></Link>
          </div>
          {data && data.reels.length === 0 && (
            <p className="mt-7 border-t border-white/15 pt-5 text-[12.5px] text-white/55">
              No films have been published yet. Creators upload from the studio once their account exists.
            </p>
          )}
          <div className={`mt-7 grid grid-cols-2 gap-3.5 sm:grid-cols-3 ${data && data.reels.length === 0 ? 'hidden' : ''}`}>
            {(data?.reels || []).map((reel) => (
              <Link key={reel.id} to={`/reels?reel=${reel.publicId}`} className="group relative overflow-hidden rounded-[8px]">
                <img src={reel.poster} alt="" className="aspect-[9/14] w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-[1.04]" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-transparent to-transparent" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur transition-colors group-hover:bg-lime group-hover:text-forest-950">
                    <Play size={16} className="ms-0.5 fill-current" />
                  </span>
                </span>
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-white">{reel.title}</p>
                  <p className="mt-1 text-[10px] text-white/55">{reel.creator.name} · {num(reel.views)} views</p>
                </div>
              </Link>
            ))}
            {!data && Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton aspect-[9/14] rounded-[8px]" />)}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- global */}
      <section className="bg-sand py-14 lg:py-16">
        <div className="container-page grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div>
            <span className="rule-label start-only">{t('nav.global')}</span>
            <h2 className="mt-3 font-display text-[clamp(24px,2.6vw,32px)] font-extrabold tracking-[-0.025em]">Rwanda first. Then the region.</h2>
            <p className="mt-3 max-w-md text-[13.5px] leading-relaxed text-muted">
              Buyers in Kenya, Uganda, Tanzania and the DRC already source recovered material from this region. SUKURA keeps the supplier profile, the material specification and the enquiry in one thread — and is explicit about what still needs a clearing agent or a regulator.
            </p>
            <Link to="/global" className="btn btn-outline btn-sm mt-5">Explore global connections <ArrowRight size={13} className="flip-x" /></Link>
          </div>
          <div className="rounded-[8px] border border-line bg-white">
            {[
              ['Rwanda', 'Kigali · Northern · Southern · Eastern · Western', 'Live'],
              ['Kenya', 'Nairobi · Mombasa corridor', 'Pilot buyers'],
              ['Uganda', 'Kampala · Busia corridor', 'Pilot buyers'],
              ['Tanzania', 'Dar es Salaam · Rusumo corridor', 'Directory'],
              ['DR Congo', 'Goma · Bukavu', 'Directory'],
            ].map(([country, note, status], i) => (
              <div key={country} className={`flex items-center justify-between gap-4 px-4 py-3 ${i > 0 ? 'border-t border-line' : ''}`}>
                <div>
                  <p className="text-[12.5px] font-semibold text-ink">{country}</p>
                  <p className="text-[10.5px] text-muted">{note}</p>
                </div>
                <Chip tone={status === 'Live' ? 'brand' : 'default'}>{status}</Chip>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- impact */}
      <section className="relative overflow-hidden bg-forest-900 text-white">
        <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-16">
          <div>
            <span className="rule-label eyebrow-light start-only">{t('home.impactEyebrow')}</span>
            <h2 className="mt-3 font-display text-[clamp(25px,2.8vw,36px)] font-extrabold leading-[1.1] tracking-[-0.025em]">
              {t('home.impactTitle')}
            </h2>
            <p className="mt-3 max-w-lg text-[13.5px] leading-relaxed text-white/60">{t('home.impactBody')}</p>
            <dl className="mt-7 grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-5">
              {[
                [stats ? weight(stats.impact.quantity) : '—', 'Material recovered'],
                [stats ? `${num(stats.impact.co2eKg)} kg` : '—', 'CO₂e avoided (est.)'],
                [stats ? num(stats.completedTransactions) : '—', 'Completed transactions'],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-white/45">{label}</dt>
                  <dd className="mt-1 font-display text-[21px] font-bold text-white num">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to="/impact" className="text-[12px] font-semibold text-lime hover:underline">Read the methodology →</Link>
              {stats?.demoDataPresent && (
                <span className="flex items-center gap-1.5 text-[10.5px] text-white/40"><DemoTag className="!border-white/20 !bg-white/10 !text-white/60" /> Includes demonstration records</span>
              )}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-t-[14px]">
            <img src="/img/impact-hills.jpg" alt="Rwandan hills" className="aspect-[7/5] w-full object-cover" loading="lazy" />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------- CTA */}
      <section className="bg-cream py-14 lg:py-16">
        <div className="container-page flex flex-col items-start justify-between gap-6 rounded-[10px] border border-line bg-white px-6 py-9 sm:flex-row sm:items-center lg:px-10">
          <div>
            <h2 className="font-display text-[clamp(22px,2.4vw,28px)] font-extrabold tracking-[-0.025em]">{t('home.ctaTitle')}</h2>
            <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-muted">{t('home.ctaBody')}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link to="/register" className="btn btn-primary">{t('home.join')}</Link>
            <Link to="/sell" className="btn btn-outline">{t('actions.sell')}</Link>
          </div>
        </div>
        <div className="container-page mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 text-[11.5px] text-muted">
          <span className="flex items-center gap-1.5"><Package size={13} /> {num(stats?.listings ?? 0)} active listings</span>
          <span className="flex items-center gap-1.5"><ShieldCheck size={13} /> {num(stats?.verifiedBusinesses ?? 0)} verified businesses</span>
          <span className="flex items-center gap-1.5"><ArrowUpRight size={13} /> {num(stats?.districts ?? 0)} districts represented</span>
          <span className="flex items-center gap-1.5"><Leaf size={13} /> {weight(stats?.listedMaterialKg ?? 0)} material listed</span>
        </div>
      </section>
    </>
  );
}
