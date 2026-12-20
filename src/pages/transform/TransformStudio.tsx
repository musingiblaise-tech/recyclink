import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Camera, CameraOff, CheckCircle2, ImagePlus, Info, RefreshCw, ScanLine, ShieldQuestion, Upload, X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { Chip, Spinner } from '../../components/ui';
import { downscale, MetaRow, type ScanResult } from './shared';

const STEPS = [
  ['Photograph the material', 'One clear frame, daylight, the material filling the picture. Add a second photo if the first is ambiguous.'],
  ['SUKURA reads it', 'A vision model names the likely material, its condition and what a human still has to check.'],
  ['Choose what it becomes', 'You get the transformation projects that fit this material, ranked by safety and effort.'],
];

export default function TransformStudio() {
  const { user } = useAuth();
  const { push } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [preview, setPreview] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState<'off' | 'starting' | 'live' | 'denied'>('off');
  const [stats, setStats] = useState<{ pathways: number; materials: number; scans: number } | null>(null);
  const [catalogue, setCatalogue] = useState<{ slug: string; name: string }[]>([]);
  const [manual, setManual] = useState<{ slug: string; name: string } | null>(null);
  const [manualRows, setManualRows] = useState<ScanResult['pathways'] | null>(null);

  useEffect(() => {
    api<{ pathways: number; materials: number; scans: number }>('/transform/stats').then(setStats).catch(() => setStats(null));
    api<{ materials: { slug: string; name: string }[] }>('/transform/pathways')
      .then((r) => setCatalogue(r.materials))
      .catch(() => setCatalogue([]));
  }, []);

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const startCamera = async () => {
    setCamera('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCamera('live');
    } catch {
      setCamera('denied');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera('off');
  };

  const shoot = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.85);
    setPreview(data);
    setImage(data);
    setResult(null);
    stopCamera();
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setPreview(URL.createObjectURL(file));
    try { setImage(await downscale(file)); } catch { setError('That photograph could not be read. Try another one.'); setImage(null); }
  };

  const reset = () => {
    setPreview(null);
    setImage(null);
    setResult(null);
    setError(null);
    setNotes('');
    stopCamera();
  };

  const analyse = async () => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<ScanResult>('/transform/scan', { method: 'POST', body: { image, notes } });
      setResult(res);
      if (!res.pathways.length) push('Material read, but no project matches it yet.', 'info');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const browseMaterial = async (m: { slug: string; name: string }) => {
    setManual(m);
    setManualRows(null);
    try {
      const res = await api<{ pathways: ScanResult['pathways'] }>(`/transform/pathways?material=${encodeURIComponent(m.slug)}`);
      setManualRows(res.pathways);
    } catch {
      setManualRows([]);
    }
  };

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-8 lg:py-10">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="eyebrow">SUKURA AI Transform</p>
              <h1 className="mt-2 font-display text-[30px] font-bold leading-[1.1] tracking-[-0.02em] sm:text-[38px]">
                Photograph the waste.<br />See what it can become.
              </h1>
              <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-ink-2">
                A vision model names the material, then SUKURA shows the projects that fit it — with the tools,
                the steps, the safety class and the sources behind each one.
              </p>
            </div>
            <dl className="grid w-full grid-cols-3 gap-6 border-t border-line pt-4 text-[11px] uppercase tracking-[0.09em] text-muted sm:w-auto sm:border-s sm:border-t-0 sm:pt-0 sm:ps-6">
              <div><dt>Materials</dt><dd className="mt-1 font-display text-[22px] font-bold tracking-normal text-ink">{stats ? stats.materials : '—'}</dd></div>
              <div><dt>Projects</dt><dd className="mt-1 font-display text-[22px] font-bold tracking-normal text-ink">{stats ? stats.pathways : '—'}</dd></div>
              <div><dt>Scans</dt><dd className="mt-1 font-display text-[22px] font-bold tracking-normal text-ink">{stats ? stats.scans : '—'}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-10 lg:py-10">
        {/* ---------------------------------------------------------- capture */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[8px] border border-line bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[14px] font-bold">The material</h2>
              {(preview || camera === 'live') && (
                <button type="button" onClick={reset} className="text-[11.5px] text-muted underline underline-offset-2 hover:text-ink">Clear</button>
              )}
            </div>

            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />

            <div className="relative mt-3 aspect-[4/3] overflow-hidden rounded-[6px] border border-line-2 bg-sand">
              {camera === 'live' ? (
                <>
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <button
                    type="button" onClick={shoot}
                    className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-forest-900/85 py-2.5 text-[12.5px] font-semibold text-white hover:bg-forest-900"
                  >
                    <Camera size={15} /> Take the photograph
                  </button>
                </>
              ) : preview ? (
                <>
                  <img src={preview} alt="The material you are scanning" className="h-full w-full object-cover" />
                  <button type="button" onClick={reset} className="absolute end-2 top-2 rounded bg-white/90 p-1.5 text-ink" aria-label="Remove photograph">
                    <X size={13} />
                  </button>
                </>
              ) : (
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
                  className="flex h-full cursor-pointer flex-col items-center justify-center gap-2 px-6 text-center text-muted hover:text-ink-2"
                >
                  <ImagePlus size={24} strokeWidth={1.6} />
                  <p className="text-[12.5px] font-medium text-ink-2">Drop a photograph here</p>
                  <p className="text-[11px] leading-relaxed">or use the camera on this device. Daylight, plain background, one material per frame.</p>
                </div>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-outline btn-sm">
                <Upload size={13} /> Upload
              </button>
              {camera === 'live' ? (
                <button type="button" onClick={stopCamera} className="btn btn-quiet btn-sm"><CameraOff size={13} /> Stop camera</button>
              ) : (
                <button type="button" onClick={startCamera} className="btn btn-outline btn-sm" disabled={camera === 'starting'}>
                  <Camera size={13} /> {camera === 'starting' ? 'Opening…' : 'Camera'}
                </button>
              )}
            </div>
            {camera === 'denied' && (
              <p className="mt-2 text-[11px] leading-relaxed text-[#97233a]">
                The browser blocked the camera. Allow camera access in the address bar, or upload a photograph instead.
              </p>
            )}

            <label htmlFor="scan-notes" className="label mt-4">Anything you already know?</label>
            <textarea
              id="scan-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="textarea"
              placeholder="e.g. collected from a hotel kitchen, bottles still have caps, some are dirty"
            />

            <button type="button" onClick={analyse} disabled={!image || busy} className="btn btn-primary mt-3 w-full">
              {busy ? <><Spinner size={14} /> Reading the photograph…</> : <><ScanLine size={15} /> Identify and find projects</>}
            </button>
            {error && <p className="error-text">{error}</p>}
            <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
              <Info size={12} className="mt-0.5 shrink-0" />
              The photograph is sent to the configured vision model and stored with your scan. A photo cannot prove
              polymer type, alloy or fibre content — the result says what a human must check.
            </p>
          </div>
        </div>

        {/* ----------------------------------------------------------- result */}
        <div>
          {!result && !busy && (
            <>
            <div className="rounded-[8px] border border-line bg-white">
              <div className="border-b border-line px-5 py-4">
                <h2 className="font-display text-[15px] font-bold">How a scan runs</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">Recognition, then a curated project list. No invented recycling methods.</p>
              </div>
              <ol className="divide-y divide-line">
                {STEPS.map(([title, body], i) => (
                  <li key={title} className="flex gap-4 px-5 py-4">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-2 font-display text-[11px] font-bold text-brand-700">{i + 1}</span>
                    <div>
                      <p className="text-[13px] font-semibold">{title}</p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="border-t border-line bg-cream px-5 py-4">
                <p className="text-[11.5px] leading-relaxed text-ink-2">
                  Prefer to browse first? The <Link to="/transform/academy" className="link">Transform Academy</Link> lists
                  every project by material, difficulty and safety class.
                </p>
              </div>
            </div>

            {catalogue.length > 0 && (
              <div className="mt-5 rounded-[8px] border border-line bg-white">
                <div className="border-b border-line px-5 py-4">
                  <h2 className="font-display text-[15px] font-bold">No photograph? Choose the material</h2>
                  <p className="mt-0.5 text-[11.5px] text-muted">If you already know what you have, skip the scan.</p>
                </div>
                <div className="flex flex-wrap gap-1.5 px-5 py-4">
                  {catalogue.map((m) => (
                    <button
                      key={m.slug} type="button" onClick={() => browseMaterial(m)}
                      className={`h-8 rounded-[5px] border px-2.5 text-[12px] transition-colors ${manual?.slug === m.slug ? 'border-brand-700 bg-brand-50 font-semibold text-brand-700' : 'border-line bg-white text-ink-2 hover:border-line-2'}`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
                {manual && (
                  <ul className="divide-y divide-line border-t border-line">
                    {manualRows === null && <li className="px-5 py-4 text-[12px] text-muted"><Spinner size={13} /> Loading projects…</li>}
                    {manualRows?.length === 0 && <li className="px-5 py-4 text-[12px] text-muted">No published project for {manual.name} yet.</li>}
                    {manualRows?.map((p) => (
                      <li key={p.slug}>
                        <Link to={`/transform/project/${p.slug}`} className="group flex items-center gap-4 px-5 py-3 hover:bg-cream">
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-semibold group-hover:text-brand-700">{p.product}</span>
                            <span className="mt-1 block"><MetaRow pathway={p} /></span>
                          </span>
                          <ArrowRight size={14} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            </>
          )}

          {busy && (
            <div className="rounded-[8px] border border-line bg-white p-8">
              <div className="flex items-center gap-3 text-[12.5px] text-muted"><Spinner size={16} /> The vision model is reading the photograph…</div>
              <div className="mt-6 space-y-3">
                <div className="skeleton h-3 w-1/3 rounded" />
                <div className="skeleton h-3 w-2/3 rounded" />
                <div className="skeleton h-3 w-1/2 rounded" />
              </div>
            </div>
          )}

          {result && !busy && (
            <div className="space-y-5">
              <section className="rounded-[8px] border border-line bg-white">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div>
                    <p className="eyebrow">Recognition</p>
                    <h2 className="mt-1 font-display text-[20px] font-bold tracking-[-0.01em]">
                      {result.scan.materialName || 'Material not established'}
                      {result.scan.subtype && <span className="text-muted"> · {result.scan.subtype}</span>}
                    </h2>
                  </div>
                  <div className="text-end">
                    <Chip tone={result.scan.method === 'vision-model' ? 'brand' : 'amber'}>
                      {result.scan.method === 'vision-model' ? `Vision model · ${result.scan.model}` : 'No vision model'}
                    </Chip>
                  </div>
                </div>

                <div className="grid gap-5 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-start">
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-sand">
                        <div className="h-full rounded-full bg-brand-600" style={{ width: `${result.scan.confidence || 0}%` }} />
                      </div>
                      <span className="num text-[12.5px] font-semibold">{result.scan.confidence ? `${result.scan.confidence}%` : '—'}</span>
                    </div>
                    <p className="mt-1 text-[10.5px] uppercase tracking-[0.08em] text-muted">Model confidence, not a grade</p>
                    {result.scan.evidence && <p className="mt-3 text-[12.5px] leading-relaxed text-ink-2">{result.scan.evidence}</p>}
                  </div>
                  <dl className="space-y-2 text-[12px] sm:text-end">
                    <div><dt className="text-[10px] uppercase tracking-[0.08em] text-muted">Condition</dt><dd className="font-medium">{result.scan.condition || '—'}</dd></div>
                    <div><dt className="text-[10px] uppercase tracking-[0.08em] text-muted">Reuse</dt><dd className="font-medium">{result.scan.reuse || '—'}</dd></div>
                  </dl>
                </div>

                {result.scan.verification && (
                  <div className="mx-5 mb-4 flex items-start gap-2 rounded-[5px] border border-[#f0e3c2] bg-[#fbf7ec] px-3 py-2.5">
                    <ShieldQuestion size={14} className="mt-0.5 shrink-0 text-[#7a5a11]" />
                    <p className="text-[11.5px] leading-relaxed text-[#5c4a16]"><strong className="font-semibold">Check before you trade:</strong> {result.scan.verification}</p>
                  </div>
                )}

                <p className="border-t border-line px-5 py-3 text-[11px] leading-relaxed text-muted">{result.scan.note}</p>
              </section>

              <section className="rounded-[8px] border border-line bg-white">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-5 py-4">
                  <div>
                    <h2 className="font-display text-[15px] font-bold">What it can become</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {result.pathways.length
                        ? 'Ranked by safety class, then effort. Every project lists its sources.'
                        : 'No curated project matches this material yet.'}
                    </p>
                  </div>
                  <Link to="/transform/academy" className="text-[11.5px] font-medium text-brand-700 hover:underline">Full catalogue →</Link>
                </div>

                {result.pathways.length ? (
                  <ul className="divide-y divide-line">
                    {result.pathways.map((p, i) => (
                      <li key={p.slug}>
                        <Link
                          to={`/transform/project/${p.slug}?scan=${result.scan.publicId}`}
                          className="group flex w-full items-start gap-4 px-5 py-4 text-start hover:bg-cream"
                        >
                          <span className="mt-1 font-display text-[12px] font-bold text-muted">{String(i + 1).padStart(2, '0')}</span>
                          {p.media?.poster && (
                            <img src={p.media.poster} alt="" loading="lazy" className="mt-0.5 hidden h-12 w-[86px] shrink-0 rounded-[3px] border border-line object-cover sm:block" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-baseline gap-x-2">
                              <span className="text-[13.5px] font-semibold group-hover:text-brand-700">{p.product}</span>
                              <span className="text-[11px] uppercase tracking-[0.08em] text-muted">{p.materialName}</span>
                            </span>
                            <span className="mt-0.5 block truncate text-[12px] text-muted">{p.title}</span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                              <MetaRow pathway={p} />
                            </span>
                          </span>
                          <ArrowRight size={15} className="mt-1.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="px-5 py-8 text-center">
                    <p className="text-[13px] font-medium">Nothing curated for this material yet</p>
                    <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-muted">
                      SUKURA only publishes projects it can source. Browse the academy for materials already covered,
                      or list what you have so a processor can find it.
                    </p>
                    <div className="mt-4 flex justify-center gap-2">
                      <Link to="/transform/academy" className="btn btn-outline btn-sm">Browse the academy</Link>
                      <Link to="/sell" className="btn btn-primary btn-sm">List the material</Link>
                    </div>
                  </div>
                )}
              </section>

              {result.market && (
                <section className="rounded-[8px] border border-line bg-forest-900 px-5 py-4 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.1em] text-white/50">Live marketplace signal</p>
                      <p className="mt-1 text-[13px] leading-relaxed text-white/85">
                        {result.market.supplyListings
                          ? `${result.market.supplyListings} active listing${result.market.supplyListings === 1 ? '' : 's'} of ${result.scan.materialName?.toLowerCase() || 'this material'} right now, ${result.market.supplyQuantity.toLocaleString()} units in total.`
                          : 'No active listings for this material yet — you may be the first supplier.'}
                      </p>
                    </div>
                    <Link to={`/marketplace?category=${result.scan.materialSlug || ''}`} className="btn btn-white btn-sm shrink-0">
                      See the market <ArrowRight size={13} />
                    </Link>
                  </div>
                </section>
              )}

              <div className="flex items-center gap-2 text-[11px] text-muted">
                <CheckCircle2 size={13} className="text-brand-600" />
                Scan saved. <button type="button" onClick={reset} className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-ink"><RefreshCw size={11} /> Scan another material</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
