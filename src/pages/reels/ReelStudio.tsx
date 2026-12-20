import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Film, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { date, num } from '../../lib/format';
import { Field, Spinner } from '../../components/ui';

type MyReel = { publicId: string; title: string; poster: string; videoUrl: string; views: number; likes: number; comments: number; category: string; createdAt: string };
type MyListing = { publicId: string; title: string };

export default function ReelStudio() {
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [reels, setReels] = useState<MyReel[]>([]);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [video, setVideo] = useState<string>('');
  const [poster, setPoster] = useState<string>('');
  const [uploading, setUploading] = useState<'video' | 'poster' | ''>('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: 'Processing', hashtags: '', listingId: '' });

  const load = () => {
    api<{ reels: MyReel[] }>('/reels/mine').then((res) => setReels(res.reels)).catch(() => {});
    api<{ listings: MyListing[] }>('/my/listings').then((res) => setListings(res.listings)).catch(() => {});
  };
  useEffect(load, []);

  const uploadVideo = async (file?: File) => {
    if (!file) return;
    setUploading('video');
    try {
      const form = new FormData();
      form.append('video', file);
      const res = await api<{ url: string }>('/reels/upload', { method: 'POST', body: form });
      setVideo(res.url);
    } catch (err: any) { push(err.message, 'error'); } finally { setUploading(''); }
  };

  const uploadPoster = async (file?: File) => {
    if (!file) return;
    setUploading('poster');
    try {
      const form = new FormData();
      form.append('files', file);
      const res = await api<{ files: { url: string }[] }>('/uploads', { method: 'POST', body: form });
      setPoster(res.files[0]?.url || '');
    } catch (err: any) { push(err.message, 'error'); } finally { setUploading(''); }
  };

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!video) { push('Upload a video first.', 'error'); return; }
    setBusy(true);
    try {
      await api('/reels', {
        method: 'POST',
        body: {
          title: form.title, description: form.description, category: form.category,
          hashtags: form.hashtags.split(/[,\s]+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`)),
          videoUrl: video, poster, listingId: form.listingId || null,
        },
      });
      push('Reel published.', 'success');
      setForm({ title: '', description: '', category: 'Processing', hashtags: '', listingId: '' });
      setVideo(''); setPoster('');
      load();
      navigate('/reels');
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const remove = async (publicId: string) => {
    try {
      await api(`/reels/${publicId}`, { method: 'DELETE' });
      setReels((prev) => prev.filter((r) => r.publicId !== publicId));
      push('Reel removed.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  return (
    <div className="bg-cream">
      <div className="container-page py-8">
        <Link to="/reels" className="inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"><ArrowLeft size={13} className="flip-x" /> Back to reels</Link>
        <h1 className="mt-2 font-display text-[26px] font-extrabold tracking-[-0.025em]">Creator studio</h1>
        <p className="mt-1 max-w-xl text-[13px] text-muted">Publish a short video, link it to a listing, and see how it performs.</p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <form onSubmit={publish} className="space-y-4 rounded-[8px] border border-line bg-white p-5">
            <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
              <div>
                <p className="label">Video</p>
                <label className={`flex aspect-[9/16] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-dashed ${video ? 'border-line' : 'border-line-2 hover:border-brand-600'}`}>
                  {video ? <video src={video} muted className="h-full w-full object-cover" /> : (
                    <>
                      {uploading === 'video' ? <Spinner size={18} /> : <Film size={20} className="text-muted" />}
                      <span className="text-[10.5px] text-muted">MP4 or WebM</span>
                    </>
                  )}
                  <input type="file" accept="video/*" className="sr-only" onChange={(e) => uploadVideo(e.target.files?.[0])} />
                </label>
              </div>
              <div className="space-y-3">
                <Field label="Title" required>
                  <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="input" maxLength={140} required />
                </Field>
                <Field label="Description">
                  <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="textarea" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Category">
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="select">
                      {['Collection', 'Processing', 'Upcycling', 'Education', 'Business stories', 'Product launch'].map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Hashtags">
                    <input value={form.hashtags} onChange={(e) => setForm({ ...form, hashtags: e.target.value })} className="input" placeholder="#PET #Kigali" />
                  </Field>
                </div>
                <Field label="Link a listing" hint="Viewers can open the listing directly from the reel.">
                  <select value={form.listingId} onChange={(e) => setForm({ ...form, listingId: e.target.value })} className="select">
                    <option value="">No linked listing</option>
                    {listings.map((l) => <option key={l.publicId} value={l.publicId}>{l.title}</option>)}
                  </select>
                </Field>
                <div>
                  <p className="label">Cover image</p>
                  <label className="flex h-10 cursor-pointer items-center gap-2 rounded-[5px] border border-line px-3 text-[11.5px] text-ink-2 hover:border-line-2">
                    {uploading === 'poster' ? <Spinner size={13} /> : <UploadCloud size={14} />}
                    {poster ? 'Cover uploaded' : 'Choose a cover image'}
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadPoster(e.target.files?.[0])} />
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end border-t border-line pt-4">
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner size={14} /> : <UploadCloud size={15} />} Publish reel</button>
            </div>
          </form>

          <aside>
            <div className="rounded-[8px] border border-line bg-white p-4">
              <h2 className="font-display text-[13.5px] font-bold">Your reels</h2>
              {reels.length === 0 ? <p className="mt-2 text-[11.5px] text-muted">Nothing published yet.</p> : (
                <ul className="mt-2 divide-y divide-line">
                  {reels.map((r) => (
                    <li key={r.publicId} className="flex items-center gap-2.5 py-2.5">
                      <img src={r.poster} alt="" className="h-12 w-8 rounded object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11.5px] font-medium">{r.title}</p>
                        <p className="text-[10px] text-muted">{num(r.views)} views · {num(r.likes)} likes · {date(r.createdAt)}</p>
                      </div>
                      <button type="button" onClick={() => remove(r.publicId)} className="rounded p-1.5 text-muted hover:bg-cream hover:text-[#b3261e]" aria-label={`Delete ${r.title}`}><Trash2 size={13} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-3 rounded-[8px] border border-line bg-white p-4 text-[10.5px] leading-relaxed text-muted">
              <p className="text-[11.5px] font-semibold text-ink">Commercial disclosure</p>
              <p className="mt-1">If a video promotes a product you sell, the linked listing is shown to viewers automatically. Do not make health or environmental claims the material cannot support.</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
