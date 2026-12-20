import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Bookmark, ChevronLeft, ChevronRight, Heart, MessageCircle, MoreHorizontal,
  Send, Share2, Volume2, VolumeX, X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, num, timeAgo } from '../../lib/format';
import { Avatar, DemoTag, Modal, Spinner, Verified } from '../../components/ui';
import type { Reel } from './Reels';

type Comment = { id: number; body: string; createdAt: string; author: { name: string; color: string } };

export default function ReelDetail() {
  const { publicId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { push } = useToast();

  const [reel, setReel] = useState<Reel | null>(null);
  const [missing, setMissing] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const counted = useRef<string | null>(null);

  const index = order.indexOf(publicId || '');
  const prev = index > 0 ? order[index - 1] : null;
  const next = index >= 0 && index < order.length - 1 ? order[index + 1] : null;

  const load = useCallback((id: string) => {
    setReel(null);
    setMissing(false);
    setPaused(false);
    api<{ reel: Reel; comments: Comment[] }>(`/reels/${id}`)
      .then((res) => { setReel(res.reel); setComments(res.comments); })
      .catch(() => setMissing(true));
  }, []);

  useEffect(() => { if (publicId) load(publicId); }, [publicId, load]);

  useEffect(() => {
    api<{ reels: { publicId: string }[] }>('/reels')
      .then((res) => setOrder(res.reels.map((r) => r.publicId)))
      .catch(() => setOrder([]));
  }, []);

  useEffect(() => {
    if (!reel || counted.current === reel.publicId) return;
    counted.current = reel.publicId;
    api(`/reels/${reel.publicId}/view`, { method: 'POST' }).catch(() => {});
  }, [reel?.publicId]);

  const go = useCallback((id: string | null) => { if (id) navigate(`/reels/${id}`, { replace: true }); }, [navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(prev);
      else if (e.key === 'ArrowRight') go(next);
      else if (e.key === 'Escape') navigate('/reels');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, go, navigate]);

  const toggleLike = async () => {
    if (!user) { push('Sign in to like a reel.', 'info'); return; }
    if (!reel) return;
    try {
      const res = await api<{ liked: boolean }>(`/reels/${reel.publicId}/like`, { method: 'POST' });
      setReel({ ...reel, liked: res.liked, likes: reel.likes + (res.liked ? 1 : -1) });
    } catch (err: any) { push(err.message, 'error'); }
  };

  const toggleSave = async () => {
    if (!user) { push('Sign in to save a reel.', 'info'); return; }
    if (!reel) return;
    try {
      const res = await api<{ saved: boolean }>(`/reels/${reel.publicId}/save`, { method: 'POST' });
      setReel({ ...reel, saved: res.saved });
      push(res.saved ? 'Saved to your list.' : 'Removed from saved items.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const share = async () => {
    if (!reel) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/reels/${reel.publicId}`);
      push('Link copied.', 'success');
    } catch { push('Could not copy the link.', 'error'); }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); setPaused(false); } else { v.pause(); setPaused(true); }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { push('Sign in to comment.', 'info'); return; }
    if (!text.trim() || !reel) return;
    setBusy(true);
    try {
      await api(`/reels/${reel.publicId}/comments`, { method: 'POST', body: { body: text.trim() } });
      setText('');
      const res = await api<{ reel: Reel; comments: Comment[] }>(`/reels/${reel.publicId}`);
      setComments(res.comments);
      setReel({ ...reel, comments: res.comments.length });
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  if (!reel) {
    return (
      <div className="flex min-h-[calc(100vh-112px)] flex-col items-center justify-center gap-3 bg-[#0b1310]">
        {missing ? (
          <>
            <p className="text-[13px] font-medium text-white/80">This reel is not available</p>
            <Link to="/reels" className="btn btn-white btn-sm">Back to reels</Link>
          </>
        ) : <Spinner size={22} />}
      </div>
    );
  }

  const author = reel.creator.business;
  const authorLink = author ? `/businesses/${author.slug}` : `/marketplace?seller=${reel.creator.publicId}`;

  const commentsBlock = (
    <>
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto pe-1">
        {comments.length === 0 && (
          <p className="py-6 text-center text-[11.5px] leading-relaxed text-white/40">
            No comments yet.<br />Ask about the material, the price or the process.
          </p>
        )}
        {comments.map((c) => (
          <div key={c.id} className="flex gap-2.5">
            <Avatar name={c.author.name} color={c.author.color} size={26} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-white/85">
                {c.author.name} <span className="ms-1 font-normal text-white/35">{timeAgo(c.createdAt)}</span>
              </p>
              <p className="whitespace-pre-line text-[11.5px] leading-relaxed text-white/65">{c.body}</p>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={postComment} className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
        <input
          value={text} onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Add a comment…' : 'Sign in to comment'}
          className="h-9 min-w-0 flex-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11.5px] text-white outline-none placeholder:text-white/30 focus:border-white/35"
          aria-label="Comment"
        />
        <button type="submit" disabled={busy || !text.trim()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] bg-white text-forest-950 disabled:opacity-40" aria-label="Post comment">
          {busy ? <Spinner size={13} /> : <Send size={14} />}
        </button>
      </form>
    </>
  );

  return (
    <div className="min-h-[calc(100vh-112px)] bg-[#0b1310]">
      <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-4 py-3">
        <Link to="/reels" className="flex items-center gap-1.5 text-[11.5px] text-white/60 hover:text-white">
          <ArrowLeft size={15} className="flip-x" /> All reels
        </Link>
        <span className="text-white/20">/</span>
        <span className="truncate text-[11.5px] text-white/40">{reel.category}</span>
      </div>

      <div className="mx-auto flex max-w-[1180px] items-start justify-center gap-5 px-3 pb-10 lg:px-4">
        <div className="relative shrink-0">
          <div className="relative aspect-[9/16] h-[min(78vh,720px)] overflow-hidden rounded-[10px] bg-black">
            <video
              ref={videoRef}
              key={reel.publicId}
              src={reel.videoUrl}
              poster={reel.poster}
              autoPlay muted loop playsInline
              onClick={togglePlay}
              className="h-full w-full cursor-pointer object-cover"
            />

            {paused && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50">
                  <span className="ms-1 block h-0 w-0 border-y-[9px] border-s-[14px] border-y-transparent border-s-white" />
                </span>
              </div>
            )}

            <button type="button" onClick={toggleMute} className="absolute end-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70" aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>

            {reel.isDemo && <DemoTag className="absolute start-2.5 top-2.5 !border-white/25 !bg-black/65 !text-white/80" />}

            <div className="absolute bottom-3 end-2 flex flex-col items-center gap-3.5 lg:hidden">
              <RailButton onClick={toggleLike} label="Like" icon={<Heart size={22} className={reel.liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} />} count={reel.likes} />
              <RailButton onClick={() => setSheetOpen(true)} label="Comments" icon={<MessageCircle size={22} />} count={reel.comments} />
              <RailButton onClick={toggleSave} label="Save" icon={<Bookmark size={21} className={reel.saved ? 'fill-white' : ''} />} />
              <RailButton onClick={share} label="Share" icon={<Share2 size={21} />} />
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pb-4 lg:hidden">
              <Link to={authorLink} className="pointer-events-auto flex items-center gap-2">
                <Avatar name={author?.name || reel.creator.name} color={reel.creator.avatarColor} size={26} square={!!author} />
                <span className="flex items-center gap-1 text-[12px] font-semibold text-white">
                  {author?.name || reel.creator.name}
                  {author?.verified && <Verified verified label="" />}
                </span>
              </Link>
              <p className="mt-1.5 line-clamp-2 text-[11.5px] text-white/80">{reel.title}</p>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between lg:hidden">
            <span className="text-[10.5px] text-white/40">{num(reel.views)} views · {timeAgo(reel.createdAt)}</span>
            <button type="button" onClick={() => setReportOpen(true)} className="text-white/40" aria-label="Report"><MoreHorizontal size={16} /></button>
          </div>

          <button
            type="button" onClick={() => go(prev)} disabled={!prev}
            className="absolute -start-12 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-20 lg:flex"
            aria-label="Previous reel"
          ><ChevronLeft size={18} /></button>
          <button
            type="button" onClick={() => go(next)} disabled={!next}
            className="absolute -end-12 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-20 lg:flex"
            aria-label="Next reel"
          ><ChevronRight size={18} /></button>
        </div>

        <aside className="hidden h-[min(78vh,720px)] w-[380px] shrink-0 flex-col rounded-[10px] border border-white/10 bg-[#111a16] lg:flex">
          <div className="border-b border-white/10 p-4">
            <div className="flex items-start gap-2.5">
              <Link to={authorLink}>
                <Avatar name={author?.name || reel.creator.name} color={reel.creator.avatarColor} size={38} square={!!author} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={authorLink} className="flex items-center gap-1">
                  <span className="truncate text-[12.5px] font-semibold text-white">{author?.name || reel.creator.name}</span>
                  {author?.verified && <Verified verified label="" />}
                </Link>
                <p className="mt-0.5 text-[10.5px] text-white/40">{reel.category} · {timeAgo(reel.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setReportOpen(true)} className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Report reel"><MoreHorizontal size={17} /></button>
            </div>

            <p className="mt-3 whitespace-pre-line text-[12.5px] font-medium leading-snug text-white">{reel.title}</p>
            <p className="mt-1.5 whitespace-pre-line text-[11.5px] leading-relaxed text-white/60">{reel.description}</p>
            {reel.hashtags.length > 0 && <p className="mt-1.5 text-[11px] text-lime/75">{reel.hashtags.join(' ')}</p>}

            <div className="mt-3 flex items-center gap-1.5">
              <button type="button" onClick={toggleLike} aria-label={reel.liked ? 'Unlike this reel' : 'Like this reel'} aria-pressed={reel.liked} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] ${reel.liked ? 'border-[#ff4d6d]/40 bg-[#ff4d6d]/10 text-[#ff8fa3]' : 'border-white/15 text-white/65 hover:bg-white/10'}`}>
                <Heart size={13} className={reel.liked ? 'fill-[#ff4d6d] text-[#ff4d6d]' : ''} /> {num(reel.likes)}
              </button>
              <button type="button" onClick={toggleSave} aria-label={reel.saved ? 'Remove from saved' : 'Save this reel'} aria-pressed={reel.saved} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] ${reel.saved ? 'border-white/40 bg-white/15 text-white' : 'border-white/15 text-white/65 hover:bg-white/10'}`}>
                <Bookmark size={13} className={reel.saved ? 'fill-white' : ''} /> {reel.saved ? 'Saved' : 'Save'}
              </button>
              <button type="button" onClick={share} aria-label="Share this reel" className="flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1.5 text-[11px] text-white/65 hover:bg-white/10">
                <Share2 size={13} /> Share
              </button>
            </div>

            {reel.listing && (
              <Link to={`/listings/${reel.listing.publicId}`} className="mt-3 flex items-center gap-2.5 rounded-[6px] border border-white/12 bg-white/5 p-2 hover:bg-white/10">
                {reel.listing.image && <img src={reel.listing.image} alt="" className="h-11 w-11 rounded-[4px] object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-white/40">In this reel</p>
                  <p className="truncate text-[11.5px] font-medium text-white">{reel.listing.title}</p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-lime">
                  {reel.listing.price != null ? money(reel.listing.price, reel.listing.currency) : 'Enquire'}
                </span>
              </Link>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col p-4">
            <div className="flex items-center justify-between pb-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/40">Comments</p>
              <p className="text-[10.5px] text-white/30">{num(reel.views)} views</p>
            </div>
            {commentsBlock}
          </div>
        </aside>
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-[85] flex items-end bg-black/60 lg:hidden" onClick={() => setSheetOpen(false)}>
          <div className="flex max-h-[75vh] w-full flex-col rounded-t-xl bg-[#121a16] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3">
              <p className="text-[12px] font-semibold text-white">{num(reel.comments)} comments</p>
              <button type="button" onClick={() => setSheetOpen(false)} className="text-white/60" aria-label="Close comments"><X size={17} /></button>
            </div>
            {commentsBlock}
          </div>
        </div>
      )}

      <ReportReelModal open={reportOpen} onClose={() => setReportOpen(false)} reelId={reel.id} />
    </div>
  );
}

function RailButton({ onClick, label, icon, count }: { onClick: () => void; label: string; icon: React.ReactNode; count?: number }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-0.5 text-white" aria-label={label}>
      {icon}
      {count !== undefined && <span className="text-[9.5px] font-medium">{num(count)}</span>}
    </button>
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
        <button type="submit" form="reel-report" className="btn btn-danger" disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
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
