import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Scissors, Sparkles, Recycle } from 'lucide-react';
import { api } from '../../lib/api';
import { money, num } from '../../lib/format';
import { ListingCard, type Listing } from '../../components/ListingCard';
import { LoadingBlock, Verified } from '../../components/ui';

type Designer = {
  publicId: string; brand: string; slug: string; bio: string; location: string; coverImage: string;
  verified: boolean; materials: string; collectionCount: number; productCount: number;
};
type Collection = {
  publicId: string; title: string; slug: string; description: string; cover: string; season: string;
  itemCount: number; designer: { brand: string; slug: string };
};
type Overview = {
  designers: Designer[]; collections: Collection[]; arrivals: Listing[]; textile: Listing[];
  stats: { designers: number; products: number; collections: number };
};

export default function FashionHome() {
  const [data, setData] = useState<Overview | null>(null);

  useEffect(() => {
    api<Overview>('/fashion/overview').then(setData).catch(() => {});
  }, []);

  if (!data) return <LoadingBlock />;

  return (
    <div className="bg-[#f7f5ee]">
      {/* editorial hero */}
      <section className="grid lg:grid-cols-[1fr_1.15fr]">
        <div className="flex flex-col justify-center px-6 py-14 sm:px-10 lg:py-20 lg:ps-[max(2.5rem,calc((100vw-1248px)/2))]">
          <span className="rule-label start-only">SUKURA Fashion</span>
          <h1 className="mt-4 font-editorial text-[clamp(38px,4.8vw,60px)] font-medium leading-[1.02] tracking-[-0.025em] text-forest-950">
            Cut from what<br />already exists.
          </h1>
          <p className="mt-5 max-w-md text-[14px] leading-relaxed text-ink-2">
            A circular fashion marketplace for designers, tailors and textile recovery businesses in Rwanda. Every piece records the material it came from — offcuts, deadstock, repaired and re-cut garments.
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Link to="/marketplace?category=textiles" className="btn btn-primary">Shop the collection</Link>
            <Link to="/designers" className="btn btn-outline">Meet the designers</Link>
          </div>
          <dl className="mt-9 flex gap-8 border-t border-line-2 pt-5">
            {[
              [data.stats.products, 'Pieces listed'],
              [data.stats.designers, 'Studios'],
              [data.stats.collections, 'Collections'],
            ].map(([value, label]) => (
              <div key={String(label)}>
                <dd className="font-display text-[20px] font-bold text-forest-950 num">{num(Number(value))}</dd>
                <dt className="text-[10.5px] uppercase tracking-[0.08em] text-muted">{label as string}</dt>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative min-h-[340px] overflow-hidden lg:min-h-[560px]">
          <img src="/img/ed-market.jpg" alt="Second-hand clothing displayed at a market" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-5">
            <p className="max-w-xs text-[11px] leading-relaxed text-white/85">Second-hand clothing, Kigali. Graded by hand before it reaches a listing.</p>
          </div>
        </div>
      </section>

      {/* designers */}
      <section className="border-y border-line bg-white py-14">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="rule-label start-only">Featured studios</span>
              <h2 className="mt-2.5 font-editorial text-[clamp(26px,3vw,36px)] text-forest-950">The people doing the work</h2>
            </div>
            <Link to="/designers" className="text-[12px] font-semibold text-brand-700 hover:underline">All designers →</Link>
          </div>
          <div className="mt-7 grid gap-5 md:grid-cols-2">
            {data.designers.slice(0, 2).map((d) => (
              <Link key={d.publicId} to={`/designers/${d.slug}`} className="group grid gap-0 overflow-hidden rounded-[6px] border border-line sm:grid-cols-[1fr_1.1fr]">
                <div className="aspect-[4/3] overflow-hidden bg-sand sm:aspect-auto">
                  <img src={d.coverImage} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
                </div>
                <div className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-[17px] font-bold">{d.brand}</h3>
                      <Verified verified={d.verified} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">{d.location}</p>
                    <p className="mt-2.5 line-clamp-3 text-[12.5px] leading-relaxed text-ink-2">{d.bio}</p>
                  </div>
                  <div className="mt-4">
                    <p className="text-[10.5px] uppercase tracking-[0.08em] text-muted">Works with</p>
                    <p className="mt-1 text-[11.5px] text-ink-2">{d.materials}</p>
                    <p className="mt-3 text-[11px] font-semibold text-brand-700">{d.collectionCount} {d.collectionCount === 1 ? 'collection' : 'collections'} · {d.productCount} {d.productCount === 1 ? 'piece' : 'pieces'} →</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* collections */}
      <section className="bg-[#f7f5ee] py-14">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-editorial text-[clamp(26px,3vw,36px)] text-forest-950">Collections</h2>
            <Link to="/collections" className="text-[12px] font-semibold text-brand-700 hover:underline">All collections →</Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {data.collections.map((c) => (
              <Link key={c.publicId} to={`/collections/${c.slug}`} className="group relative block overflow-hidden rounded-[6px]">
                <img src={c.cover} alt="" className="aspect-[16/10] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
                <div className="absolute inset-0 bg-gradient-to-t from-forest-950/85 via-forest-950/15 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-white/60">{c.designer.brand} · {c.season}</p>
                  <h3 className="mt-1 font-editorial text-[26px] leading-tight text-white">{c.title}</h3>
                  <p className="mt-1 text-[11.5px] text-white/70">{c.itemCount} pieces</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* arrivals */}
      <section className="border-t border-line bg-white py-14">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="rule-label start-only">New arrivals</span>
              <h2 className="mt-2.5 font-editorial text-[clamp(26px,3vw,36px)] text-forest-950">Recently finished</h2>
            </div>
            <Link to="/marketplace?category=upcycled" className="text-[12px] font-semibold text-brand-700 hover:underline">Browse all pieces →</Link>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-4">
            {data.arrivals.slice(0, 8).map((item) => (
              <Link key={item.id} to={`/listings/${item.publicId}`} className="group">
                <div className="overflow-hidden rounded-[4px] bg-sand">
                  <img src={item.images[0]} alt="" className="aspect-[3/4] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" loading="lazy" />
                </div>
                <div className="mt-2.5">
                  <p className="text-[10px] uppercase tracking-[0.08em] text-muted">{item.category.name}</p>
                  <h3 className="mt-0.5 line-clamp-1 text-[13px] font-medium text-ink">{item.title}</h3>
                  <p className="mt-0.5 text-[12.5px] text-forest-900">{money(item.price, item.currency)}</p>
                  <p className="mt-0.5 text-[10.5px] text-muted">{item.seller.business?.name || item.seller.name}{item.size ? ` · Size ${item.size}` : ''}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* textile exchange */}
      <section className="bg-[#eef0e7] py-14">
        <div className="container-page grid gap-8 lg:grid-cols-[0.8fr_1.4fr]">
          <div>
            <span className="rule-label start-only">Textile exchange</span>
            <h2 className="mt-2.5 font-editorial text-[clamp(25px,2.8vw,34px)] leading-tight text-forest-950">Buy the material, not just the garment</h2>
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-2">
              Offcuts, deadstock and recovered fabric listed by weight. Search by fibre, colour and district, then arrange collection.
            </p>
            <Link to="/marketplace?category=textiles" className="btn btn-outline btn-sm mt-5">Browse textile listings</Link>
          </div>
          <div className="min-w-0 divide-y divide-line-2 rounded-[6px] border border-line-2 bg-white">
            {data.textile.map((item) => (
              <Link key={item.id} to={`/listings/${item.publicId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[#faf9f4]">
                <img src={item.images[0]} alt="" className="h-12 w-12 rounded-[3px] object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">{item.title}</p>
                  <p className="text-[10.5px] text-muted">{num(item.quantity)} {item.unit} · {item.location.district}</p>
                </div>
                <span className="shrink-0 text-[12px] font-semibold num">{money(item.price, item.currency)}<span className="text-[10px] font-normal text-muted">/{item.unit}</span></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* process */}
      <section className="bg-forest-950 py-14 text-white">
        <div className="container-page grid gap-8 md:grid-cols-3">
          {[
            [Scissors, 'Source the material', 'Find offcuts or deadstock by weight and grade, and agree collection.'],
            [Sparkles, 'Make the piece', 'Designers publish collections with the material story attached.'],
            [Recycle, 'Sell it on', 'Buyers discover the piece, contact the studio, and the sale is recorded.'],
          ].map(([Icon, title, body], i) => {
            const I = Icon as typeof Scissors;
            return (
              <div key={String(title)} className="border-t border-white/15 pt-4">
                <div className="flex items-center justify-between">
                  <I size={18} className="text-lime" />
                  <span className="font-display text-[11px] tracking-[0.1em] text-white/30">0{i + 1}</span>
                </div>
                <h3 className="mt-3 font-display text-[15px] font-bold">{title as string}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-white/55">{body as string}</p>
              </div>
            );
          })}
        </div>
        <div className="container-page mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
          <p className="font-editorial text-[20px] text-white/90">Have material to sell, or a collection to show?</p>
          <div className="flex gap-2">
            <Link to="/sell?kind=fashion" className="btn btn-white btn-sm">Sell a piece</Link>
            <Link to="/marketplace?category=textiles" className="btn btn-ghost-light btn-sm">Sell textile material</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
