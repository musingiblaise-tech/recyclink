import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { date } from '../../lib/format';
import { ListingCard, type Listing } from '../../components/ListingCard';
import { Breadcrumb, ErrorState, LoadingBlock, Verified } from '../../components/ui';

type Detail = {
  collection: {
    title: string; slug: string; description: string; cover_image: string; season: string; published_at: string;
    designer_brand: string; designer_slug: string; designer_bio: string; designer_verified: number;
  };
  items: Listing[];
};

export default function CollectionDetail() {
  const { slug } = useParams();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Detail>(`/collections/${slug}`).then(setData).catch((err) => setError(err.message));
  }, [slug]);

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <LoadingBlock />;

  const c = data.collection;

  return (
    <div className="bg-[#f7f5ee]">
      <div className="relative h-[360px] overflow-hidden sm:h-[440px]">
        <img src={c.cover_image} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/30 to-forest-950/10" />
        <div className="container-page absolute inset-x-0 bottom-0 pb-7">
          <Breadcrumb items={[{ label: 'Fashion', to: '/fashion' }, { label: 'Collections', to: '/collections' }, { label: c.title }]} />
          <p className="mt-2 text-[10.5px] uppercase tracking-[0.14em] text-white/65">{c.designer_brand} · {c.season}</p>
          <h1 className="mt-1 font-editorial text-[clamp(32px,4.4vw,52px)] leading-[1.02] text-white">{c.title}</h1>
        </div>
      </div>

      <div className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_280px]">
        <div>
          <p className="max-w-2xl text-[14px] leading-[1.8] text-ink-2">{c.description}</p>
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-3">
            {data.items.map((item) => <ListingCard key={item.id} listing={item} />)}
          </div>
        </div>
        <aside>
          <div className="rounded-[6px] border border-line bg-white p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">About the studio</p>
            <div className="mt-1.5 flex items-center gap-2">
              <Link to={`/designers/${c.designer_slug}`} className="font-display text-[16px] font-bold hover:text-brand-700">{c.designer_brand}</Link>
              <Verified verified={!!c.designer_verified} />
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{c.designer_bio}</p>
            <p className="mt-3 border-t border-line pt-2 text-[10.5px] text-muted">Published {date(c.published_at)} · {data.items.length} pieces</p>
            <Link to={`/designers/${c.designer_slug}`} className="btn btn-outline btn-sm mt-3 w-full justify-center">View studio</Link>
          </div>
          <div className="mt-4 rounded-[6px] border border-line bg-white p-4">
            <p className="text-[12px] font-semibold">Made to order?</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Contact the studio before ordering if you need a different size or a longer lead time.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
