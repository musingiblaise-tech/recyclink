import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, MapPin, MessageSquare, Play, Store, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { num, timeAgo } from '../lib/format';
import { ListingCard, type Listing } from '../components/ListingCard';
import { Avatar, Breadcrumb, Chip, ErrorState, LoadingBlock, Verified } from '../components/ui';
import type { Reel } from './reels/Reels';

type Detail = {
  creator: {
    id: number; publicId: string; name: string; accountType: string; avatarColor: string; country: string;
    district: string | null; memberSince: string; bio: string | null;
    business: { slug: string; name: string; verified: boolean; logoColor: string; industry: string } | null;
  };
  stats: { listings: number; reels: number; completed: number; followers: number; recordedKg: number };
  listings: Listing[];
  reels: Reel[];
  following: boolean;
  own: boolean;
};

const TYPE_LABEL: Record<string, string> = {
  individual: 'Individual seller',
  collector: 'Material collector',
  business: 'Business',
  designer: 'Designer',
  logistics: 'Logistics provider',
  admin: 'Administrator',
};

export default function CreatorProfile() {
  const { publicId } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'goods' | 'reels'>('goods');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    setError(null);
    api<Detail>(`/creators/${publicId}`).then(setData).catch((err: any) => setError(err.message));
  }, [publicId]);

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!data) return <LoadingBlock />;

  const { creator, stats } = data;

  const follow = async () => {
    if (!user) { navigate(`/signin?next=/creators/${publicId}`); return; }
    setBusy(true);
    try {
      const res = data.following
        ? await api<{ following: boolean; followers: number }>(`/creators/${publicId}/follow`, { method: 'DELETE' })
        : await api<{ following: boolean; followers: number }>(`/creators/${publicId}/follow`, { method: 'POST' });
      setData({ ...data, following: res.following, stats: { ...stats, followers: res.followers } });
      push(res.following ? `You now follow ${creator.name}. New listings will appear in your dashboard.` : 'Unfollowed.', 'success');
    } catch (err: any) {
      push(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const contact = async () => {
    if (!user) { navigate(`/signin?next=/creators/${publicId}`); return; }
    try {
      const res = await api<{ conversation: { publicId: string } }>('/conversations', {
        method: 'POST',
        body: { userId: creator.id, subject: `Enquiry for ${creator.name}` },
      });
      navigate(`/messages/${res.conversation.publicId}`);
    } catch (err: any) {
      push(err.message, 'error');
    }
  };

  return (
    <div className="bg-cream pb-16">
      <div className="border-b border-line bg-white">
        <div className="container-page pt-4">
          <Breadcrumb items={[{ label: 'Marketplace', to: '/marketplace' }, { label: creator.name }]} />

          <div className="mt-4 flex flex-wrap items-start justify-between gap-5 pb-5">
            <div className="flex items-start gap-4">
              <Avatar name={creator.name} color={creator.avatarColor} size={64} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-[24px] font-bold leading-tight">{creator.name}</h1>
                  {creator.business?.verified && <Verified verified />}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                  <span>{TYPE_LABEL[creator.accountType] || 'Member'}</span>
                  {(creator.district || creator.country) && (
                    <span className="flex items-center gap-1"><MapPin size={11} />{[creator.district, creator.country].filter(Boolean).join(', ')}</span>
                  )}
                  <span>Member since {new Date(creator.memberSince).getFullYear()}</span>
                </p>
                {creator.business && (
                  <Link to={`/businesses/${creator.business.slug}`} className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-700 hover:underline">
                    <Store size={12} /> {creator.business.name}
                    {creator.business.industry && <span className="font-normal text-muted">· {creator.business.industry}</span>}
                  </Link>
                )}
                {creator.bio && <p className="mt-2 max-w-[560px] text-[12.5px] leading-relaxed text-ink-2">{creator.bio}</p>}
              </div>
            </div>

            {!data.own && (
              <div className="flex gap-2">
                <button type="button" onClick={follow} disabled={busy} className={`btn btn-sm ${data.following ? 'btn-dark' : 'btn-outline'}`}>
                  {data.following ? <Check size={14} /> : <UserPlus size={14} />}
                  {data.following ? 'Following' : 'Follow'}
                </button>
                <button type="button" onClick={contact} className="btn btn-primary btn-sm">
                  <MessageSquare size={14} /> Message
                </button>
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-4 border-t border-line py-3.5 text-[11.5px] sm:grid-cols-4">
            {[
              ['Goods for sale', num(stats.listings)],
              ['Followers', num(stats.followers)],
              ['Completed trades', num(stats.completed)],
              ['Material recorded', `${num(stats.recordedKg)} kg`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[10px] uppercase tracking-[0.06em] text-muted">{label}</dt>
                <dd className="mt-0.5 font-semibold num">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="container-page mt-6">
        <div className="flex gap-1 border-b border-line">
          {[['goods', `Goods (${data.listings.length})`], ['reels', `Reels (${data.reels.length})`]].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value as 'goods' | 'reels')}
              className={`relative px-3 py-2.5 text-[12.5px] font-semibold ${tab === value ? 'text-forest-900' : 'text-muted hover:text-ink-2'}`}
            >
              {label}
              {tab === value && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-brand-600" />}
            </button>
          ))}
        </div>

        {tab === 'goods' && (
          data.listings.length === 0 ? (
            <div className="mt-6 rounded-[6px] border border-line bg-white p-10 text-center">
              <p className="text-[13px] font-semibold">Nothing for sale right now</p>
              <p className="mx-auto mt-1 max-w-[380px] text-[12px] text-muted">
                {creator.name} has no active listings. Follow the account and you will see new material here when it is published.
              </p>
              {!data.own && (
                <button type="button" onClick={follow} className="btn btn-outline btn-sm mt-4">
                  <UserPlus size={13} /> {data.following ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {data.listings.map((l) => <ListingCard key={l.id} listing={l} />)}
            </div>
          )
        )}

        {tab === 'reels' && (
          data.reels.length === 0 ? (
            <div className="mt-6 rounded-[6px] border border-line bg-white p-10 text-center">
              <p className="text-[13px] font-semibold">No reels yet</p>
              <p className="mx-auto mt-1 max-w-[380px] text-[12px] text-muted">
                {creator.name} has not published a video. Reels show how the material is collected, sorted or processed.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {data.reels.map((r) => (
                <Link key={r.publicId} to={`/reels/${r.publicId}`} className="group relative block overflow-hidden rounded-[4px] bg-forest-950">
                  <div className="aspect-[9/16]">
                    {r.poster
                      ? <img src={r.poster} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                      : <div className="h-full w-full bg-forest-900" />}
                  </div>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 pt-6">
                    <span className="line-clamp-2 text-[10.5px] leading-snug text-white/90">{r.title}</span>
                    <span className="mt-0.5 block text-[9.5px] text-white/50">{num(r.views)} views · {timeAgo(r.createdAt)}</span>
                  </span>
                  <span className="absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white">
                    <Play size={10} className="fill-white" />
                  </span>
                </Link>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
