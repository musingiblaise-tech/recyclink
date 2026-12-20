import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, MessageSquare, MapPin } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, money, num } from '../../lib/format';
import { ListingCard, type Listing } from '../../components/ListingCard';
import { Breadcrumb, Chip, ErrorState, LoadingBlock, Verified } from '../../components/ui';

type Collection = { id: number; title: string; slug: string; description: string; cover_image: string; season: string; published_at: string; itemCount: number };
type Detail = {
  designer: {
    id: number; user_id: number; brand: string; slug: string; bio: string; location: string; city: string;
    cover_image: string; verified: number; materials: string; services: string[]; collectionCount: number; productCount: number;
  };
  collections: Collection[];
  products: Listing[];
};

export default function DesignerProfile() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { push } = useToast();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    api<Detail>(`/designers/${slug}`).then(setData).catch((err) => setError(err.message));
  }, [slug]);

  const contact = async () => {
    if (!user) { navigate(`/signin?next=${encodeURIComponent(`/designers/${slug}`)}`); return; }
    setBusy(true);
    try {
      const res = await api<{ conversation: { publicId: string } }>('/conversations', {
        method: 'POST', body: { userId: data?.designer.user_id, subject: `Enquiry for ${data?.designer.brand}` },
      });
      navigate(`/messages/${res.conversation.publicId}`);
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <LoadingBlock />;

  const d = data.designer;

  return (
    <div className="bg-[#f7f5ee]">
      <div className="relative h-[280px] overflow-hidden sm:h-[340px]">
        <img src={d.cover_image} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/85 via-forest-950/25 to-transparent" />
        <div className="container-page absolute inset-x-0 bottom-0 pb-6">
          <Breadcrumb items={[{ label: 'Fashion', to: '/fashion' }, { label: 'Designers', to: '/designers' }, { label: d.brand }]} />
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-editorial text-[clamp(30px,4vw,46px)] leading-none text-white">{d.brand}</h1>
                {!!d.verified && <span className="rounded-[3px] bg-lime px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-forest-950">Verified</span>}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[12px] text-white/70"><MapPin size={12} /> {d.location}</p>
            </div>
            <button type="button" onClick={contact} disabled={busy} className="btn btn-white btn-sm"><MessageSquare size={14} /> Contact studio</button>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_300px]">
        <div>
          <p className="max-w-2xl whitespace-pre-line text-[14px] leading-[1.8] text-ink-2">{d.bio}</p>

          {data.collections.length > 0 && (
            <section className="mt-10">
              <h2 className="font-editorial text-[26px] text-forest-950">Collections</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {data.collections.map((c) => (
                  <Link key={c.id} to={`/collections/${c.slug}`} className="group overflow-hidden rounded-[5px] border border-line bg-white">
                    <div className="aspect-[16/10] overflow-hidden"><img src={c.cover_image} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" /></div>
                    <div className="p-3.5">
                      <p className="text-[10px] uppercase tracking-[0.1em] text-muted">{c.season}</p>
                      <h3 className="mt-0.5 font-editorial text-[19px] leading-tight">{c.title}</h3>
                      <p className="mt-1 text-[11px] text-muted">{c.itemCount} pieces · {date(c.published_at)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="mt-10">
            <div className="flex items-end justify-between">
              <h2 className="font-editorial text-[26px] text-forest-950">Pieces</h2>
              <Link to={`/marketplace?business=${d.slug}`} className="text-[11.5px] font-semibold text-brand-700 hover:underline">All listings →</Link>
            </div>
            {data.products.length === 0 ? (
              <p className="mt-4 rounded-[5px] border border-line bg-white p-4 text-[12.5px] text-muted">This studio has not published a piece yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
                {data.products.map((p) => <ListingCard key={p.id} listing={p} />)}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-[6px] border border-line bg-white p-4">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Materials</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-2">{d.materials}</p>
            {d.services?.length > 0 && (
              <>
                <h3 className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Services</h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {d.services.map((s) => <Chip key={s}>{s}</Chip>)}
                </div>
              </>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-center">
              <div><dd className="font-display text-[18px] font-bold num">{num(d.collectionCount)}</dd><dt className="text-[10px] text-muted">Collections</dt></div>
              <div><dd className="font-display text-[18px] font-bold num">{num(d.productCount)}</dd><dt className="text-[10px] text-muted">Pieces</dt></div>
            </dl>
          </div>
          <div className="rounded-[6px] border border-line bg-white p-4">
            <h3 className="text-[12px] font-semibold">Sourcing from this studio?</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Ask for a sample box before ordering textile material. Ask about lead times for made-to-order pieces.</p>
            <Link to="/marketplace?category=textiles" className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-700">Textile exchange <ArrowRight size={12} className="flip-x" /></Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
