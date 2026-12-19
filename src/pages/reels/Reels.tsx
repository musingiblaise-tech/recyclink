import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, MessageCircle, Play, Video } from 'lucide-react';
import { api } from '../../lib/api';
import { num, timeAgo } from '../../lib/format';
import { Avatar, DemoTag, Verified } from '../../components/ui';

export type Reel = {
  id: number; publicId: string; title: string; description: string; videoUrl: string; poster: string;
  category: string; hashtags: string[]; views: number; likes: number; comments: number;
  liked: boolean; saved: boolean; isDemo: boolean; createdAt: string;
  creator: { name: string; publicId: string; avatarColor: string; business: { id: number; name: string; slug: string; verified: boolean } | null };
  listing: { publicId: string; title: string; price: number | null; currency: string; image: string | null } | null;
};

export default function Reels() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [reels, setReels] = useState<Reel[] | null>(null);
  const [categories, setCategories] = useState<{ category: string; n: number }[]>([]);
  const [category, setCategory] = useState('');

  // Old shared links used ?reel=<id>; keep them working.
  const deepLink = params.get('reel');

  useEffect(() => {
    setReels(null);
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    api<{ reels: Reel[]; categories: { category: string; n: number }[] }>(`/reels${qs}`)
      .then((res) => { setReels(res.reels); setCategories(res.categories); })
      .catch(() => setReels([]));
  }, [category]);

  useEffect(() => {
    if (deepLink) navigate(`/reels/${deepLink}`, { replace: true });
  }, [deepLink]);

  const total = categories.reduce((sum, c) => sum + c.n, 0);

  return (
    <div className="min-h-[calc(100vh-112px)] bg-[#0b1310] pb-16">
      <div className="border-b border-white/10">
        <div className="container-page">
          <div className="flex flex-col items-start gap-3 pt-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div>
              <h1 className="font-display text-[26px] font-bold leading-tight text-white">Reels</h1>
              <p className="mt-1 text-[11.5px] text-white/45">
                Materials, processes and finished products, filmed by the people who handle them.
                {total > 0 && <span className="ms-1 text-white/30">{total} published</span>}
              </p>
            </div>
            <Link to="/reels/studio" className="btn btn-white btn-sm shrink-0"><Video size={13} /> Creator studio</Link>
          </div>

          <div className="mt-5 flex items-center gap-1 overflow-x-auto hide-scrollbar">
            <Tab active={!category} onClick={() => setCategory('')} label="For you" />
            {categories.map((c) => (
              <Tab key={c.category} active={category === c.category} onClick={() => setCategory(c.category)} label={c.category} />
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1000px] px-3 pt-5 sm:px-4">
        {!reels ? (
          <div className="grid grid-cols-3 gap-[3px] sm:gap-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[9/16] animate-pulse rounded-[4px] bg-white/[0.04]" />
            ))}
          </div>
        ) : reels.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[8px] border border-white/10 py-20 text-center">
            <Play size={22} className="text-white/30" />
            <p className="mt-3 text-[13px] font-medium text-white/80">Nothing filmed here yet</p>
            <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-white/45">
              {category
                ? `No reel is published under ${category}. Try another category, or film the first one.`
                : 'Publish a short clip of the material you handle and it will appear here.'}
            </p>
            <Link to="/reels/studio" className="btn btn-white btn-sm mt-4">Upload a reel</Link>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-[3px] sm:gap-1.5">
            {reels.map((reel) => (
              <Link
                key={reel.id}
                to={`/reels/${reel.publicId}`}
                className="group relative block aspect-[9/16] overflow-hidden rounded-[4px] bg-black"
              >
                <img
                  src={reel.poster}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover opacity-90 transition-opacity duration-200 group-hover:opacity-100"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />

                <span className="absolute bottom-1.5 start-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-white">
                  <Play size={11} className="fill-white" /> {num(reel.views)}
                </span>

                <span className="absolute bottom-1.5 end-1.5 flex items-center gap-2 text-[10px] text-white/85">
                  <span className="flex items-center gap-0.5"><Heart size={10} className={reel.liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} /> {num(reel.likes)}</span>
                  <span className="hidden items-center gap-0.5 sm:flex"><MessageCircle size={10} /> {num(reel.comments)}</span>
                </span>

                <div className="absolute inset-x-0 top-0 hidden items-center gap-1.5 p-2 group-hover:flex">
                  <Avatar name={reel.creator.business?.name || reel.creator.name} color={reel.creator.avatarColor} size={20} square={!!reel.creator.business} />
                  <span className="truncate text-[10px] font-medium text-white/90">{reel.creator.business?.name || reel.creator.name}</span>
                  {reel.creator.business?.verified && <Verified verified label="" />}
                  {reel.isDemo && <DemoTag className="!border-white/25 !bg-black/40 !text-white/60" />}
                </div>

                <div className="absolute inset-x-0 bottom-6 hidden px-2 group-hover:block">
                  <p className="line-clamp-2 text-[10.5px] font-medium leading-snug text-white">{reel.title}</p>
                  <p className="mt-0.5 text-[9.5px] text-white/55">{reel.category} · {timeAgo(reel.createdAt)}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Tab({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px shrink-0 border-b-2 px-3.5 pb-2.5 pt-1 text-[12px] font-medium transition-colors ${
        active ? 'border-white text-white' : 'border-transparent text-white/45 hover:text-white/80'
      }`}
    >
      {label}
    </button>
  );
}
