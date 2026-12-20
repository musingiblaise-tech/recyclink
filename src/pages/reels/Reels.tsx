import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Heart, MessageCircle, Play, Send, Share2, Video, Volume2, VolumeX, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, num, timeAgo } from '../../lib/format';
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
  const [muted, setMuted] = useState(true);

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
    <div className="flex h-[calc(100dvh-112px)] flex-col overflow-hidden bg-[#0b1310]">
      <div className="shrink-0 border-b border-white/10">
        <div className="container-page">
          <div className="flex flex-col items-start gap-2 pt-5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div>
              <h1 className="font-display text-[22px] font-bold leading-tight text-white">Reels</h1>
              <p className="mt-0.5 text-[11.5px] text-white/45">
                Material, processes and finished products, filmed by the people who handle them.
                {total > 0 && <span className="ms-1 text-white/30">{total} published</span>}
              </p>
            </div>
            <Link to="/reels/studio" className="btn btn-white btn-sm shrink-0"><Video size={13} /> Creator studio</Link>
          </div>

          <div className="mt-4 flex items-center gap-1 overflow-x-auto hide-scrollbar">
            <Tab active={!category} onClick={() => setCategory('')} label="For you" />
            {categories.map((c) => (
              <Tab key={c.category} active={category === c.category} onClick={() => setCategory(c.category)} label={c.category} />
            ))}
          </div>
        </div>
      </div>

      {!reels ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/70" />
        </div>
      ) : reels.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-[13px] font-semibold text-white">No reels in this category yet</p>
          <p className="mt-1 max-w-[360px] text-[11.5px] text-white/45">
            Reels appear here as soon as a supplier or maker publishes one. Record a short clip of the material being sorted, washed or turned into a product.
          </p>
          <Link to="/reels/studio" className="btn btn-white btn-sm mt-4"><Video size={13} /> Publish the first one</Link>
        </div>
      ) : (
        <div className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-y-contain scroll-smooth hide-scrollbar">
          {reels.map((reel) => (
            <FeedItem key={reel.publicId} reel={reel} muted={muted} onToggleMute={() => setMuted((m) => !m)} />
          ))}
        </div>
      )}
    </div>
  );
}

function FeedItem({ reel, muted, onToggleMute }: { reel: Reel; muted: boolean; onToggleMute: () => void }) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentList, setCommentList] = useState<{ id: number; body: string; createdAt: string; author: { name: string } }[] | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [commentError, setCommentError] = useState('');

  const openComments = () => {
    setCommentsOpen(true);
    if (commentList === null) {
      api<{ comments: typeof commentList }>(`/reels/${reel.publicId}`)
        .then((res) => setCommentList(res.comments ?? []))
        .catch(() => setCommentList([]));
    }
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || posting) return;
    setPosting(true);
    setCommentError('');
    try {
      await api(`/reels/${reel.publicId}/comments`, { method: 'POST', body: { body: draft.trim() } });
      const res = await api<{ comments: typeof commentList }>(`/reels/${reel.publicId}`);
      setCommentList(res.comments ?? []);
      setDraft('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Could not post that comment.');
    } finally {
      setPosting(false);
    }
  };
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [liked, setLiked] = useState(reel.liked);
  const [likes, setLikes] = useState(reel.likes);
  const [saved, setSaved] = useState(reel.saved);
  const viewed = useRef(false);

  // One reel plays at a time: the one filling most of the viewport.
  useEffect(() => {
    const el = ref.current;
    const video = videoRef.current;
    if (!el || !video) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
          video.play().then(() => setPaused(false)).catch(() => setPaused(true));
          if (!viewed.current) {
            viewed.current = true;
            api(`/reels/${reel.publicId}/view`, { method: 'POST' }).catch(() => {});
          }
        } else {
          video.pause();
        }
      },
      { threshold: [0, 0.6, 1] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reel.publicId]);

  const requireSignIn = (next: string) => {
    if (user) return false;
    navigate(`/signin?next=${encodeURIComponent(next)}`);
    return true;
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) { video.play().then(() => setPaused(false)).catch(() => {}); }
    else { video.pause(); setPaused(true); }
  };

  const like = async () => {
    if (requireSignIn('/reels')) return;
    try {
      const res = await api<{ liked: boolean }>(`/reels/${reel.publicId}/like`, { method: 'POST' });
      setLiked(res.liked);
      setLikes((n) => n + (res.liked ? 1 : -1));
    } catch (err: any) { push(err.message, 'error'); }
  };

  const save = async () => {
    if (requireSignIn('/reels')) return;
    try {
      const res = await api<{ saved: boolean }>(`/reels/${reel.publicId}/save`, { method: 'POST' });
      setSaved(res.saved);
      push(res.saved ? 'Saved to your account.' : 'Removed from saved.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const share = async () => {
    const url = `${window.location.origin}/reels/${reel.publicId}`;
    try {
      if (navigator.share) await navigator.share({ title: reel.title, url });
      else { await navigator.clipboard.writeText(url); push('Link copied.', 'success'); }
    } catch { /* the user dismissed the share sheet */ }
  };

  return (
    <section ref={ref} className="relative flex h-full snap-start snap-always items-center justify-center">
      <div className="relative h-full w-full max-w-[560px] bg-black">
        <video
          ref={videoRef}
          src={reel.videoUrl}
          poster={reel.poster}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          onClick={togglePlay}
          className="h-full w-full cursor-pointer object-cover"
        />

        {paused && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/45">
              <Play size={26} className="ms-1 fill-white text-white" />
            </span>
          </span>
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {reel.isDemo ? <DemoTag className="!border-white/25 !bg-black/60 !text-white/80" /> : <span />}
          <button type="button" onClick={onToggleMute} className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65" aria-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>

        {commentsOpen && (
          <div className="absolute inset-y-0 end-0 z-20 flex w-full max-w-[340px] flex-col border-s border-white/10 bg-[#0b1310]/97 backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
              <p className="text-[12px] font-semibold text-white">Comments</p>
              <button type="button" onClick={() => setCommentsOpen(false)} className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white" aria-label="Close comments">
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2">
              {commentList === null && <p className="py-6 text-center text-[11.5px] text-white/50">Loading comments…</p>}
              {commentList?.length === 0 && (
                <p className="py-6 text-center text-[11.5px] leading-relaxed text-white/50">
                  No comments yet. Ask about the material, the price or the process.
                </p>
              )}
              {commentList?.map((c) => (
                <div key={c.id} className="border-b border-white/[0.06] py-2 last:border-0">
                  <p className="text-[11px] font-semibold text-white/80">{c.author.name}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-white/70">{c.body}</p>
                </div>
              ))}
            </div>
            {user ? (
              <form onSubmit={postComment} className="border-t border-white/10 p-2.5">
                <div className="flex items-center gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={1200}
                    placeholder="Add a comment…"
                    className="h-9 flex-1 rounded-full border border-white/15 bg-white/[0.06] px-3 text-[12px] text-white placeholder:text-white/40 focus:border-brand-500 focus:outline-none"
                  />
                  <button type="submit" disabled={posting || !draft.trim()} className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white disabled:opacity-40" aria-label="Post comment">
                    <Send size={15} />
                  </button>
                </div>
                {commentError && <p className="mt-1.5 text-[11px] text-[#ff9b9b]">{commentError}</p>}
              </form>
            ) : (
              <div className="border-t border-white/10 p-3">
                <Link to="/signin" className="block rounded-full bg-brand-600 py-2 text-center text-[12px] font-semibold text-white">
                  Sign in to comment
                </Link>
              </div>
            )}
          </div>
        )}

        <div className="absolute bottom-4 end-3 flex flex-col items-center gap-4">
          <RailButton onClick={like} label="Like" count={likes} icon={<Heart size={23} className={liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} />} />
          <RailButton onClick={openComments} label="Comments" count={reel.comments} icon={<MessageCircle size={22} />} />
          <RailButton onClick={save} label="Save" icon={<Bookmark size={21} className={saved ? 'fill-white' : ''} />} />
          <RailButton onClick={share} label="Share" icon={<Share2 size={21} />} />
        </div>

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3 pb-5 pe-16">
          <Link to={`/creators/${reel.creator.publicId}`} className="flex items-center gap-2">
            <Avatar name={reel.creator.name} color={reel.creator.avatarColor} size={30} square={!!reel.creator.business} />
            <span className="flex items-center gap-1 text-[12.5px] font-semibold text-white">
              {reel.creator.name}
              {reel.creator.business?.verified && <Verified verified label="" />}
            </span>
            <span className="ms-1 rounded-[3px] border border-white/35 px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.06em] text-white/80">
              {reel.creator.business ? 'Business' : 'Seller'}
            </span>
          </Link>

          <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-white/85">{reel.title}</p>
          <p className="mt-1 text-[10px] text-white/40">{num(reel.views)} views · {timeAgo(reel.createdAt)}</p>

          {reel.listing && (
            <Link
              to={`/listings/${reel.listing.publicId}`}
              className="mt-2.5 flex items-center gap-2 rounded-[4px] border border-white/15 bg-black/45 p-1.5 pe-3 hover:border-white/35"
            >
              {reel.listing.image
                ? <img src={reel.listing.image} alt="" className="h-9 w-9 rounded-[3px] object-cover" />
                : <span className="h-9 w-9 rounded-[3px] bg-white/10" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold text-white">{reel.listing.title}</span>
                <span className="block text-[10px] text-white/55">
                  {reel.listing.price != null ? money(reel.listing.price, reel.listing.currency) : 'Price on request'}
                </span>
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.05em] text-white/70">View</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function RailButton({ onClick, icon, label, count }: { onClick: () => void; icon: React.ReactNode; label: string; count?: number }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-0.5 text-white" aria-label={label}>
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 hover:bg-black/55">{icon}</span>
      {count != null && <span className="text-[10px] font-medium tabular-nums text-white/85">{num(count)}</span>}
    </button>
  );
}

function Tab({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-[4px] px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
        active ? 'bg-white text-forest-950' : 'text-white/55 hover:bg-white/10 hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}
