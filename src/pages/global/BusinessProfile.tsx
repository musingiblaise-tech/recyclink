import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, MessageSquare, UserPlus, Globe2, Check } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, num, weight } from '../../lib/format';
import { ListingCard, type Listing } from '../../components/ListingCard';
import { Avatar, Breadcrumb, Chip, ErrorState, LoadingBlock, Rating, Verified } from '../../components/ui';

type Detail = {
  business: {
    id: number; name: string; slug: string; tagline: string; description: string; industry: string;
    logoColor: string; coverImage: string; country: string; city: string; district: string; province: string;
    website: string; phone: string; email: string; ownerId: number; foundedYear: number; employees: string; verified: boolean; verificationStatus: string;
    listings: number; followers: number; createdAt: string;
  };
  listings: Listing[];
  designer: { id: number; brand: string; slug: string; bio: string; materials: string; services: string; verified: number } | null;
  collections: { publicId: string; title: string; slug: string; cover: string; season: string }[];
  reviews: { id: number; rating: number; body: string; author: string; createdAt: string }[];
  impact: { quantity: number; co2eKg: number };
  followerCount: number;
};

export default function BusinessProfile() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [tab, setTab] = useState<'listings' | 'reviews'>('listings');

  useEffect(() => {
    api<Detail>(`/businesses/${slug}`).then(setData).catch((err) => setError(err.message));
  }, [slug]);

  const follow = async () => {
    if (!user || !data) { navigate(`/signin?next=/businesses/${slug}`); return; }
    try {
      const res = await api<{ following: boolean }>(`/businesses/${data.business.id}/follow`, { method: 'POST' });
      setFollowing(res.following);
      push(res.following ? `You are now following ${data.business.name}.` : 'Unfollowed.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const contact = async () => {
    if (!user || !data) { navigate(`/signin?next=/businesses/${slug}`); return; }
    try {
      const res = await api<{ conversation: { publicId: string } }>('/conversations', { method: 'POST', body: { userId: data.business.ownerId, subject: `Enquiry for ${data.business.name}` } });
      navigate(`/messages/${res.conversation.publicId}`);
    } catch (err: any) { push(err.message, 'error'); }
  };

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <LoadingBlock />;

  const b = data.business;
  const rating = data.reviews.length ? data.reviews.reduce((s, r) => s + r.rating, 0) / data.reviews.length : null;

  return (
    <div className="bg-cream">
      <div className="relative h-[240px] overflow-hidden bg-forest-900 sm:h-[280px]">
        {b.coverImage && <img src={b.coverImage} alt="" className="h-full w-full object-cover opacity-70" />}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 to-forest-950/20" />
        <div className="container-page absolute inset-x-0 bottom-0 pb-5">
          <Breadcrumb items={[{ label: 'Businesses', to: '/businesses' }, { label: b.name }]} />
        </div>
      </div>

      <div className="container-page">
        <div className="-mt-8 rounded-[8px] border border-line bg-white p-5">
          <div className="flex flex-wrap items-start gap-4">
            <Avatar name={b.name} color={b.logoColor} size={58} square />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-[clamp(20px,2.3vw,27px)] font-extrabold tracking-[-0.02em]">{b.name}</h1>
                {b.verified ? <Verified verified /> : <Chip tone={b.verificationStatus === 'pending' ? 'amber' : 'default'}>{b.verificationStatus === 'pending' ? 'Verification in review' : 'Not verified'}</Chip>}
              </div>
              <p className="mt-0.5 text-[12.5px] text-ink-2">{b.tagline}</p>
              <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                <span className="flex items-center gap-1"><MapPin size={11} /> {b.district ? `${b.district}, ` : ''}{b.city}, {b.country}</span>
                <span>{b.industry}</span>
                {b.foundedYear && <span>Founded {b.foundedYear}</span>}
                {rating && <Rating value={rating} count={data.reviews.length} />}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={follow} className={`btn btn-sm ${following ? 'btn-dark' : 'btn-outline'}`}>
                {following ? <Check size={14} /> : <UserPlus size={14} />} {following ? 'Following' : 'Follow'}
              </button>
              <button type="button" onClick={contact} className="btn btn-primary btn-sm"><MessageSquare size={14} /> Contact</button>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[11.5px] sm:grid-cols-4">
            <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Listings</dt><dd className="mt-0.5 font-semibold num">{num(b.listings)}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Followers</dt><dd className="mt-0.5 font-semibold num">{num(data.followerCount)}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Material recovered</dt><dd className="mt-0.5 font-semibold num">{weight(data.impact.quantity)}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-[0.06em] text-muted">Employees</dt><dd className="mt-0.5 font-semibold">{b.employees || '—'}</dd></div>
          </dl>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_290px]">
          <div>
            <div className="flex gap-1 border-b border-line">
              {[['listings', `Listings (${data.listings.length})`], ['reviews', `Reviews (${data.reviews.length})`]].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setTab(value as any)} className={`relative px-3 py-2.5 text-[12.5px] font-semibold ${tab === value ? 'text-forest-900' : 'text-muted'}`}>
                  {label}{tab === value && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-brand-600" />}
                </button>
              ))}
            </div>

            {tab === 'listings' && (
              <div className="mt-4">
                {data.listings.length === 0 ? <p className="rounded-[6px] border border-line bg-white p-6 text-center text-[12px] text-muted">No active listings.</p> : (
                  <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
                    {data.listings.map((l) => <ListingCard key={l.id} listing={l} />)}
                  </div>
                )}

                {data.designer && data.collections.length > 0 && (
                  <section className="mt-8">
                    <h2 className="font-display text-[16px] font-bold">Collections</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {data.collections.map((c) => (
                        <Link key={c.publicId} to={`/collections/${c.slug}`} className="group overflow-hidden rounded-[5px] border border-line bg-white">
                          <div className="aspect-[16/9] overflow-hidden"><img src={c.cover} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" /></div>
                          <div className="p-3"><p className="text-[9.5px] uppercase tracking-[0.1em] text-muted">{c.season}</p><p className="font-editorial text-[17px] leading-tight">{c.title}</p></div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {tab === 'reviews' && (
              <div className="mt-4 space-y-2.5">
                {data.reviews.length === 0 ? <p className="rounded-[6px] border border-line bg-white p-6 text-center text-[12px] text-muted">No reviews yet. Reviews are left after a completed transaction.</p> : data.reviews.map((r) => (
                  <div key={r.id} className="rounded-[6px] border border-line bg-white p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[12px] font-semibold">{r.author}</p>
                      <Rating value={r.rating} />
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-ink-2">{r.body}</p>
                    <p className="mt-1 text-[9.5px] text-muted">{date(r.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="rounded-[6px] border border-line bg-white p-4">
              <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">About</h2>
              <p className="mt-1.5 whitespace-pre-line text-[12px] leading-relaxed text-ink-2">{b.description}</p>
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[11px]">
                {b.phone && <p className="flex justify-between"><span className="text-muted">Phone</span><span>{b.phone}</span></p>}
                {b.email && <p className="flex justify-between gap-2"><span className="text-muted">Email</span><span className="truncate">{b.email}</span></p>}
                {b.website && <p className="flex justify-between gap-2"><span className="text-muted">Website</span><a href={b.website} target="_blank" rel="noreferrer" className="truncate text-brand-700 hover:underline">{b.website.replace(/^https?:\/\//, '')}</a></p>}
              </div>
            </div>

            {data.designer && (
              <div className="rounded-[6px] border border-line bg-white p-4">
                <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Design studio</h2>
                <Link to={`/designers/${data.designer.slug}`} className="mt-1 block font-display text-[14px] font-bold hover:text-brand-700">{data.designer.brand}</Link>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{data.designer.materials}</p>
                <Link to={`/designers/${data.designer.slug}`} className="btn btn-outline btn-sm mt-2 w-full justify-center">View studio</Link>
              </div>
            )}

            <div className="rounded-[6px] border border-line bg-white p-4 text-[10.5px] leading-relaxed text-muted">
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink"><Globe2 size={13} /> Trading across borders?</p>
              <p className="mt-1">Read what SUKURA does and does not handle for international enquiries.</p>
              <Link to="/global" className="mt-1.5 inline-block font-semibold text-brand-700">Global connections →</Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
