import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark, ChevronUp, Flag, Heart, MessageCircle, MoreHorizontal, Play, Send, Share2, Video,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { num, timeAgo } from '../../lib/format';
import { Avatar, Chip, DemoTag, Modal, Spinner, Verified } from '../../components/ui';

type Reel = {
  id: number; publicId: string; title: string; description: string; videoUrl: string; poster: string;
  category: string; hashtags: string[]; views: number; likes: number; comments: number;
  liked: boolean; saved: boolean; isDemo: boolean; createdAt: string;
  creator: { name: string; publicId: string; avatarColor: string; business: { name: string; slug: string; verified: boolean } | null };
  listing: { publicId: string; title: string; price: number | null; currency: string; image: string | null } | null;
};
type Comment = { id: number; body: string; createdAt: string; author: { name: string; color: string } };

export default function Reels() {
  const { user } = useAuth();
  const { push } = useToast();
  const [params, setParams] = useSearchParams();
  const [reels, setReels] = useState<Reel[]>([]);
  const [categories, setCategories] = useState<{ category: string; n: number }[]>([]);
  const [category, setCategory] = useState('');
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<number>>(new Set());

  useEffect(() => {
    setLoading(true);
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    api<{ reels: Reel[]; categories: { category: string; n: number }[] }>(`/reels${qs}`)
      .then((res) => {
        setReels(res.reels);
        setCategories(res.categories);
        const target = params.get('reel');
        const index = target ? res.reels.findIndex((r) => r.publicId === target) : 0;
        setActive(index > 0 ? index : 0);
        requestAnimationFrame(() => {
          if (scroller.current && index > 0) scroller.current.scrollTop = index * scroller.current.clientHeight;
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [category]);

  const current = reels[active];

  useEffect(() => {
    if (!current) return;
    if (!seen.current.has(current.id)) {
      seen.current.add(current.id);
      api(`/reels/${current.publicId}/view`, { method: 'POST' }).catch(() => {});
    }
    api<{ comments: Comment[] }>(`/reels/${current.publicId}`)
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]));
  }, [current?.id]);

  const onScroll = () => {
    if (!scroller.current) return;
    const index = Math.round(scroller.current.scrollTop / scroller.current.clientHeight);
    if (index !== active) setActive(index);
  };

  const toggleLike = async () => {
    if (!user) { push('Sign in to like a reel.', 'info'); return; }
    if (!current) return;
    try {
      const res = await api<{ liked: boolean }>(`/reels/${current.publicId}/like`, { method: 'POST' });
      setReels((prev) => prev.map((r) => r.id === current.id ? { ...r, liked: res.liked, likes: r.likes + (res.liked ? 1 : -1) } : r));
    } catch (err: any) { push(err.message, 'error'); }
  };

  const toggleSave = async () => {
    if (!user) { push('Sign in to save a reel.', 'info'); return; }
    if (!current) return;
    try {
      const res = await api<{ saved: boolean }>(`/reels/${current.publicId}/save`, { method: 'POST' });
      setReels((prev) => prev.map((r) => r.id === current.id ? { ...r, saved: res.saved } : r));
      push(res.saved ? 'Saved to your list.' : 'Removed from saved items.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const share = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/reels?reel=${current.publicId}`);
      push('Reel link copied.', 'success');
    } catch { push('Could not copy the link.', 'error'); }
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { push('Sign in to comment.', 'info'); return; }
    if (!commentText.trim() || !current) return;
    try {
      await api(`/reels/${current.publicId}/comments`, { method: 'POST', body: { body: commentText.trim() } });
      setCommentText('');
      const res = await api<{ comments: Comment[] }>(`/reels/${current.publicId}`);
      setComments(res.comments);
      setReels((prev) => prev.map((r) => r.id === current.id ? { ...r, comments: res.comments.length } : r));
    } catch (err: any) { push(err.message, 'error'); }
  };

  return (
    <div className="bg-[#0c1512]">
      <div className="border-b border-white/10">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
            <button type="button" onClick={() => setCategory('')} className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium ${!category ? 'bg-white text-forest-950' : 'bg-white/10 text-white/70 hover:bg-white/15'}`}>For you</button>
            {categories.map((c) => (
              <button key={c.category} type="button" onClick={() => setCategory(c.category)} className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium ${category === c.category ? 'bg-white text-forest-950' : 'bg-white/10 text-white/70 hover:bg-white/15'}`}>
                {c.category} <span className="text-[9.5px] opacity-60">{c.n}</span>
              </button>
            ))}
          </div>
          <Link to="/reels/studio" className="btn btn-white btn-sm"><Video size={13} /> Creator studio</Link>
        </div>
      </div>

      {loading ? (
        <div className="flex h-[60vh] items-center justify-center text-white/60"><Spinner size={22} /></div>
      ) : reels.length === 0 ? (
        <div className="flex h-[60vh] flex-col items-center justify-center text-center text-white/60">
          <Play size={22} />
          <p className="mt-3 text-[13px]">No reels in this category yet.</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,430px)_1fr] lg:gap-8 lg:px-8 lg:py-6">
          {/* feed */}
          <div
            ref={scroller}
            onScroll={onScroll}
            className="h-[calc(100vh-140px)] snap-y snap-mandatory overflow-y-auto hide-scrollbar lg:h-[calc(100vh-160px)] lg:rounded-[10px]"
          >
            {reels.map((reel, i) => (
              <div key={reel.id} className="relative flex h-full snap-start items-center justify-center py-2">
                <div className="relative h-full max-h-full w-full overflow-hidden bg-black lg:rounded-[8px]">
                  <video
                    src={reel.videoUrl}
                    poster={reel.poster}
                    muted
                    loop
                    playsInline
                    autoPlay={i === active}
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25" />

                  <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
                    <Chip tone="dark">{reel.category}</Chip>
                    {reel.isDemo && <DemoTag className="!border-white/25 !bg-black/40 !text-white/70" />}
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-4 pb-5">
                    <Link to={reel.creator.business ? `/businesses/${reel.creator.business.slug}` : `/marketplace?seller=${reel.creator.publicId}`} className="flex items-center gap-2">
                      <Avatar name={reel.creator.business?.name || reel.creator.name} color={reel.creator.avatarColor} size={32} square={!!reel.creator.business} />
                      <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                        {reel.creator.business?.name || reel.creator.name}
                        {reel.creator.business?.verified && <Verified verified label="" />}
                      </span>
                      <span className="text-[10px] text-white/45">· {timeAgo(reel.createdAt)}</span>
                    </Link>
                    <div className="lg:hidden">
                      <p className="mt-2 line-clamp-2 text-[12.5px] font-medium text-white">{reel.title}</p>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/60">{reel.description}</p>
                      <p className="mt-1 text-[10.5px] text-lime/80">{reel.hashtags.join(' ')}</p>
                    </div>

                    {reel.listing && (
                      <Link to={`/listings/${reel.listing.publicId}`} className="mt-3 flex items-center gap-2.5 rounded-[6px] border border-white/15 bg-black/40 p-2 backdrop-blur hover:bg-black/55">
                        {reel.listing.image && <img src={reel.listing.image} alt="" className="h-10 w-10 rounded-[4px] object-cover" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium text-white">{reel.listing.title}</p>
                          <p className="text-[10px] text-white/55">{reel.listing.price != null ? `${reel.listing.currency} ${num(reel.listing.price)}` : 'Price on request'}</p>
                        </div>
                        <span className="rounded bg-white/15 px-2 py-1 text-[9.5px] font-semibold text-white">View</span>
                      </Link>
                    )}
                  </div>

                  {/* mobile actions */}
                  <div className="absolute bottom-24 end-3 flex flex-col items-center gap-4 lg:hidden">
                    <button type="button" onClick={toggleLike} className="flex flex-col items-center gap-1 text-white" aria-label="Like">
                      <Heart size={22} className={reel.liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} />
                      <span className="text-[9.5px]">{num(reel.likes)}</span>
                    </button>
                    <button type="button" onClick={() => setSheetOpen(true)} className="flex flex-col items-center gap-1 text-white" aria-label="Comments">
                      <MessageCircle size={22} />
                      <span className="text-[9.5px]">{num(reel.comments)}</span>
                    </button>
                    <button type="button" onClick={toggleSave} className="flex flex-col items-center gap-1 text-white" aria-label="Save">
                      <Bookmark size={22} className={reel.saved ? 'fill-white' : ''} />
                    </button>
                    <button type="button" onClick={share} className="flex flex-col items-center gap-1 text-white" aria-label="Share">
                      <Share2 size={21} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* desktop detail panel */}
          <aside className="hidden min-h-0 lg:block">
            {current && (
              <div className="flex h-[calc(100vh-160px)] flex-col">
                <div className="border-b border-white/10 pb-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h1 className="font-display text-[20px] font-bold text-white">{current.title}</h1>
                      <p className="mt-1 text-[11px] text-white/45">{num(current.views)} views · {timeAgo(current.createdAt)} · {current.category}</p>
                    </div>
                    <button type="button" onClick={() => setReportOpen(true)} className="rounded p-1.5 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Report reel"><MoreHorizontal size={18} /></button>
                  </div>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-white/70">{current.description}</p>
                  <p className="mt-1.5 text-[11px] text-lime/70">{current.hashtags.join(' ')}</p>

                  <div className="mt-4 flex items-center gap-2">
                    <button type="button" onClick={toggleLike} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] ${current.liked ? 'border-[#ff4d6d]/40 bg-[#ff4d6d]/10 text-[#ff8fa3]' : 'border-white/15 text-white/70 hover:bg-white/10'}`}>
                      <Heart size={14} className={current.liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} /> {num(current.likes)}
                    </button>
                    <button type="button" onClick={() => setSheetOpen(true)} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11.5px] text-white/70 hover:bg-white/10"><MessageCircle size={14} /> {num(current.comments)}</button>
                    <button type="button" onClick={toggleSave} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] ${current.saved ? 'border-white/40 bg-white/15 text-white' : 'border-white/15 text-white/70 hover:bg-white/10'}`}><Bookmark size={14} className={current.saved ? 'fill-white' : ''} /> {current.saved ? 'Saved' : 'Save'}</button>
                    <button type="button" onClick={share} className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11.5px] text-white/70 hover:bg-white/10"><Share2 size={14} /> Share</button>
                  </div>

                  {current.listing && (
                    <Link to={`/listings/${current.listing.publicId}`} className="mt-4 flex items-center gap-3 rounded-[6px] border border-white/12 bg-white/5 p-2.5 hover:bg-white/10">
                      {current.listing.image && <img src={current.listing.image} alt="" className="h-12 w-12 rounded-[4px] object-cover" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-[9.5px] uppercase tracking-[0.1em] text-white/40">Linked listing</p>
                        <p className="truncate text-[11.5px] font-medium text-white">{current.listing.title}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-lime">{current.listing.price != null ? `${current.listing.currency} ${num(current.listing.price)}` : 'Enquire'}</span>
                    </Link>
                  )}
                </div>

                <div className="flex min-h-0 flex-1 flex-col">
                  <p className="py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/40">Comments</p>
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pe-1">
                    {comments.length === 0 && <p className="text-[11.5px] text-white/40">No comments yet. Ask about the material or the process.</p>}
                    {comments.map((c) => (
                      <div key={c.id} className="flex gap-2.5">
                        <Avatar name={c.author.name} color={c.author.color} size={26} />
                        <div>
                          <p className="text-[11px] font-semibold text-white/85">{c.author.name} <span className="ms-1 font-normal text-white/35">{timeAgo(c.createdAt)}</span></p>
                          <p className="text-[11.5px] leading-relaxed text-white/60">{c.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={postComment} className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
                    <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder={user ? 'Add a comment…' : 'Sign in to comment'} className="h-9 flex-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11.5px] text-white outline-none placeholder:text-white/30 focus:border-white/35" aria-label="Comment" />
                    <button type="submit" className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-white text-forest-950 disabled:opacity-40" disabled={!commentText.trim()} aria-label="Send comment"><Send size={14} /></button>
                  </form>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* mobile comments sheet */}
      {sheetOpen && (
        <div className="fixed inset-0 z-[85] flex items-end bg-black/60 lg:hidden" onClick={() => setSheetOpen(false)}>
          <div className="max-h-[75vh] w-full rounded-t-xl bg-[#121a16] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-white">{num(current?.comments || 0)} comments</p>
              <button type="button" onClick={() => setSheetOpen(false)} className="text-white/60" aria-label="Close comments"><ChevronUp size={18} className="rotate-180" /></button>
            </div>
            <div className="mt-3 max-h-[45vh] space-y-3 overflow-y-auto">
              {comments.length === 0 && <p className="text-[11.5px] text-white/40">No comments yet.</p>}
              {comments.map((c) => (
                <div key={c.id} className="flex gap-2.5">
                  <Avatar name={c.author.name} color={c.author.color} size={24} />
                  <div>
                    <p className="text-[11px] font-semibold text-white/85">{c.author.name}</p>
                    <p className="text-[11.5px] text-white/60">{c.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { postComment(e); }} className="mt-3 flex gap-2">
              <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add a comment…" className="h-9 flex-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11.5px] text-white outline-none placeholder:text-white/30" />
              <button type="submit" className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-white text-forest-950" aria-label="Send"><Send size={14} /></button>
            </form>
          </div>
        </div>
      )}

      <ReportReelModal open={reportOpen} onClose={() => setReportOpen(false)} reelId={current?.id} />
    </div>
  );
}

function ReportReelModal({ open, onClose, reelId }: { open: boolean; onClose: () => void; reelId?: number }) {
  const { push } = useToast();
  const [reason, setReason] = useState('Misleading commercial claim');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Report this reel" footer={
      <>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button
          type="submit" form="reel-report" className="btn btn-danger" disabled={busy}
        >{busy ? 'Sending…' : 'Submit report'}</button>
      </>
    }>
      <form id="reel-report" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const res = await api<{ message: string }>('/reports', { method: 'POST', body: { targetType: 'reel', targetId: reelId, reason, details } });
          push(res.message, 'success'); onClose();
        } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
      }} className="space-y-3">
        <label className="label" htmlFor="reel-reason">Reason</label>
        <select id="reel-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="select">
          {['Misleading commercial claim', 'Copyright', 'Spam', 'Unsafe handling of material', 'Other'].map((r) => <option key={r}>{r}</option>)}
        </select>
        <label className="label" htmlFor="reel-details">Details</label>
        <textarea id="reel-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={3} className="textarea" />
      </form>
    </Modal>
  );
}
