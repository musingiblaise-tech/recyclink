import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Camera, Check, ChevronRight, Copy, ImagePlus, Languages,
  Lightbulb, MessageSquare, ScanLine, Send, Sparkles, TrendingUp, X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { money, num } from '../../lib/format';
import { Chip, Spinner } from '../../components/ui';

type Status = {
  providers: Record<string, { id: string; label?: string; configured: boolean; note?: string }>;
  limitations: string[];
};
type Candidate = {
  categorySlug: string; categoryName: string; subtype: string; subtypes: string[];
  confidence: number; reasons: string[]; checks: string[];
};
type IdentifyResult = {
  method: string; model?: string; modelNote?: string;
  candidates: Candidate[]; confidenceNote: string; limitations: string[];
  features: { dominantColour: string; saturation: number; brightness: number; edge: number; variance: number };
};
type PriceResult = {
  category: string; unit: string; enough: boolean; statement: string; caveats: string[];
  asking: { count: number; min: number; max: number; median: number; average: number } | null;
  completed: { count: number; min: number; max: number; median: number; average: number } | null;
};
type Opportunity = { product: string; input: string; steps: string[]; buyers: string; note: string };
type Category = { id: number; slug: string; name: string; unit: string; division: string };

const TOOLS = [
  { id: 'identify', label: 'Identify material', icon: ScanLine },
  { id: 'assistant', label: 'Business assistant', icon: MessageSquare },
  { id: 'price', label: 'Price evidence', icon: TrendingUp },
  { id: 'translate', label: 'Translate', icon: Languages },
  { id: 'opportunities', label: 'Product routes', icon: Lightbulb },
];

async function extractFeatures(file: File) {
  const bitmap = await createImageBitmap(file);
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let sat = 0, bri = 0, alpha = 0, count = 0;
  const lum: number[] = [];
  const buckets: Record<string, number> = {};
  for (let i = 0; i < data.length; i += 4) {
    const R = data[i], G = data[i + 1], B = data[i + 2], A = data[i + 3];
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    sat += max === 0 ? 0 : (max - min) / max;
    bri += (max + min) / 510;
    alpha += A;
    lum.push(0.2126 * R + 0.7152 * G + 0.0722 * B);
    const key = `${Math.round(R / 48)},${Math.round(G / 48)},${Math.round(B / 48)}`;
    buckets[key] = (buckets[key] || 0) + 1;
    count += 1;
  }
  const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
  const variance = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length) / 255;
  let edges = 0;
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const i = y * size + x;
      if (Math.abs(lum[i] - lum[i + 1]) + Math.abs(lum[i] - lum[i + size]) > 28) edges += 1;
    }
  }
  // hue of the average colour
  const avg = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) { avg[0] += data[i]; avg[1] += data[i + 1]; avg[2] += data[i + 2]; }
  const [r, g, b] = avg.map((v) => v / count / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let hue = 0;
  if (d > 0) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  const colors = Object.entries(buckets).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key, n]) => {
    const [R, G, B] = key.split(',').map((v) => Math.min(255, Number(v) * 48));
    return { hex: `#${[R, G, B].map((v) => v.toString(16).padStart(2, '0')).join('')}`, share: n / count };
  });
  return {
    saturation: sat / count, brightness: bri / count, hue,
    edge: Math.min(1, (edges / (size * size)) * 4),
    transparency: 1 - alpha / (count * 255), variance, colors,
  };
}

export default function AiWorkspace() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tool') || 'identify';
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const { push } = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    api<Status>('/ai/status').then(setStatus).catch(() => {});
    api<{ categories: Category[] }>('/categories').then((res) => setCategories(res.categories.filter((c) => c.division === 'material'))).catch(() => {});
  }, []);

  const setTab = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('tool', id);
    setParams(next, { replace: true });
  };

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="eyebrow">SUKURA AI</p>
              <h1 className="mt-2 font-display text-[clamp(24px,2.6vw,31px)] font-extrabold tracking-[-0.025em]">A working bench, not a chatbot</h1>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
                Five tools that operate on real records: image analysis, listing drafts, price evidence, translation and processing routes. Each one states its method and its limits.
              </p>
              <Link to="/transform" className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-brand-700 hover:underline">
                Looking for what the material can become? Open AI Transform <ArrowRight size={13} />
              </Link>
            </div>
            {status && (
              <div className="grid gap-1.5 text-[10.5px]">
                {[
                  ['Vision', status.providers.vision.label || 'On-device image analysis', true],
                  ['Language', status.providers.languageModel.configured ? 'External model connected' : 'Rules engine · no external model', true],
                  ['Translation', 'MyMemory public API + glossary', true],
                ].map(([label, value, ok]: any) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="w-16 text-muted">{label}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-brand-600' : 'bg-[#c98a00]'}`} />
                    <span className="text-ink-2">{value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="container-page py-7">
        <div className="grid gap-6 lg:grid-cols-[228px_1fr]">
          <nav className="flex gap-1 overflow-x-auto hide-scrollbar lg:flex-col lg:overflow-visible" aria-label="AI tools">
            {TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setTab(tool.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-start text-[12.5px] font-medium transition-colors ${
                    tab === tool.id ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-white'
                  }`}
                  aria-current={tab === tool.id}
                >
                  <Icon size={15} /> {tool.label}
                </button>
              );
            })}
            <div className="mt-3 hidden rounded-[6px] border border-line bg-white p-3 lg:block">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink"><AlertTriangle size={12} className="text-[#c98a00]" /> What this is not</p>
              <ul className="mt-1.5 space-y-1 text-[10px] leading-relaxed text-muted">
                {status?.limitations.map((line) => <li key={line}>· {line}</li>)}
              </ul>
            </div>
          </nav>

          <div>
            {tab === 'identify' && <Identify categories={categories} />}
            {tab === 'assistant' && <Assistant user={user} />}
            {tab === 'price' && <PriceEvidence categories={categories} />}
            {tab === 'translate' && <Translate />}
            {tab === 'opportunities' && <Opportunities categories={categories} />}
          </div>
        </div>
      </div>
    </div>
  );
}

// The vision model only needs a readable thumbnail, and the request stays small
// on a slow connection.
function downscale(file: File, max = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('canvas unavailable')); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image could not be read')); };
    img.src = url;
  });
}

function Panel({ title, sub, children, aside }: { title: string; sub?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-[8px] border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="font-display text-[15px] font-bold">{title}</h2>
          {sub && <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-muted">{sub}</p>}
        </div>
        {aside}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Identify({ categories }: { categories: Category[] }) {
  const { push } = useToast();
  const [preview, setPreview] = useState<string | null>(null);
  const [imageData, setImageData] = useState<string | null>(null);
  const [features, setFeatures] = useState<Awaited<ReturnType<typeof extractFeatures>> | null>(null);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<IdentifyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose an image file (JPG, PNG or HEIC).'); return; }
    setError(null);
    setResult(null);
    setImageData(null);
    setPreview(URL.createObjectURL(file));
    try { setFeatures(await extractFeatures(file)); } catch { setError('That image could not be read.'); }
    try { setImageData(await downscale(file)); } catch { setImageData(null); }
  };

  const analyse = async () => {
    if (!features) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<IdentifyResult>('/ai/identify', { method: 'POST', body: { features, notes, image: imageData || undefined } });
      setResult(res);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <Panel
      title="Material identification"
      sub="Upload a photograph. A vision model reads the image and ranks the most likely categories, with the checks a buyer will want."
      aside={<Chip tone="amber">Heuristic — not a laboratory test</Chip>}
    >
      <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
        <div>
          <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
            className="relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-dashed border-line-2 bg-cream text-muted hover:border-brand-600"
          >
            {preview ? (
              <>
                <img src={preview} alt="Selected material" className="absolute inset-0 h-full w-full object-cover" />
                <button type="button" onClick={(e) => { e.stopPropagation(); setPreview(null); setFeatures(null); setResult(null); }} className="absolute end-2 top-2 rounded bg-white/90 p-1.5 text-ink" aria-label="Remove photo"><X size={13} /></button>
              </>
            ) : (
              <>
                <ImagePlus size={22} />
                <p className="text-[12px] font-medium text-ink-2">Drop a photo, or click to choose</p>
                <p className="text-[10.5px]">Daylight, plain background, the material filling the frame</p>
              </>
            )}
          </div>
          <label htmlFor="identify-notes" className="label mt-4">What do you already know?</label>
          <textarea
            id="identify-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
            className="textarea" placeholder="e.g. collected from a hotel, bottles with a 1 in the triangle, some caps still on"
          />
          <button type="button" onClick={analyse} disabled={!features || busy} className="btn btn-primary mt-3 w-full">
            {busy ? <><Spinner size={14} /> Analysing…</> : <><ScanLine size={15} /> Analyse photo</>}
          </button>
          {features && (
            <div className="mt-3 flex items-center gap-2 text-[10.5px] text-muted">
              <span className="flex gap-1">{features.colors.map((c) => <span key={c.hex} className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: c.hex }} />)}</span>
              {features.colors.map((c) => c.hex).join(' · ')} · texture {Math.round(features.edge * 100)}%
            </div>
          )}
        </div>

        <div className="min-h-[240px]">
          {error && <p className="rounded-[5px] border border-[#f0c9c5] bg-[#fdf3f2] px-3 py-2 text-[11.5px] text-[#8f1d17]">{error}</p>}
          {!result && !error && (
            <div className="flex h-full flex-col items-center justify-center rounded-[6px] bg-cream px-6 text-center">
              <Camera size={20} className="text-muted" />
              <p className="mt-2 text-[12px] font-medium text-ink-2">Results appear here</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">The tool ranks three possible categories and lists the checks a buyer will want.</p>
            </div>
          )}
          {result && (
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className={`chip ${result.method === 'vision-model' ? 'border-brand-600/30 bg-brand-50 text-brand-800' : ''}`}>
                  {result.method === 'vision-model' ? `Vision model · ${result.model}` : 'On-device analysis'}
                </span>
                {result.modelNote && <span className="text-[10px] text-muted">{result.modelNote}</span>}
              </div>
              <p className="text-[11.5px] leading-relaxed text-ink-2">{result.confidenceNote}</p>
              <div className="mt-3 space-y-2.5">
                {result.candidates.map((c, i) => (
                  <div key={c.categorySlug} className={`rounded-[6px] border p-3 ${i === 0 ? 'border-brand-600/40 bg-brand-50/50' : 'border-line'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[12.5px] font-semibold text-ink">{c.categoryName}{c.subtype ? ` · ${c.subtype}` : ''}</p>
                        <p className="mt-0.5 text-[10.5px] text-muted">Likely subtype from the visual profile</p>
                      </div>
                      <span className="font-display text-[15px] font-bold text-forest-900 num">{c.confidence}%</span>
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-sand">
                      <div className="h-full rounded-full bg-brand-600" style={{ width: `${c.confidence}%` }} />
                    </div>
                    <ul className="mt-2 space-y-0.5 text-[10.5px] text-muted">
                      {c.reasons.map((r) => <li key={r}>· {r}</li>)}
                    </ul>
                    {i === 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <Link to={`/sell?kind=material&category=${c.categorySlug}`} className="btn btn-primary btn-sm">Start a listing <ArrowRight size={12} className="flip-x" /></Link>
                        <button type="button" onClick={() => push(`Checks copied: ${c.checks[0]}`, 'info')} className="btn btn-outline btn-sm">What to check</button>
                      </div>
                    )}
                    {i === 0 && (
                      <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-[10.5px] text-ink-2">
                        {c.checks.slice(0, 2).map((ch) => <li key={ch} className="flex gap-1.5"><Check size={11} className="mt-0.5 shrink-0 text-brand-600" /> {ch}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-[5px] bg-cream p-3 text-[10.5px] leading-relaxed text-muted">
                {result.limitations.map((l) => <p key={l}>· {l}</p>)}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
        <span className="me-1 text-[10.5px] text-muted">Jump to a category:</span>
        {categories.map((c) => (
          <Link key={c.slug} to={`/marketplace?category=${c.slug}`} className="chip hover:bg-brand-100">{c.name}</Link>
        ))}
      </div>
    </Panel>
  );
}

function Assistant({ user }: { user: any }) {
  const { push } = useToast();
  const { lang } = useI18n();
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string; note?: string; citations?: { label: string; link: string }[] }[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ providers: { languageModel: { id: string; configured: boolean } } } | null>(null);

  useEffect(() => {
    api<{ providers: { languageModel: { id: string; configured: boolean } } }>('/ai/status').then(setStatus).catch(() => {});
  }, []);

  const ask = async (question: string) => {
    if (!question.trim()) return;
    setMessages((m) => [...m, { role: 'user', text: question }]);
    setInput('');
    setBusy(true);
    try {
      const res = await api<{ answer: string; citations: { label: string; link: string }[]; note: string }>('/ai/assistant', {
        method: 'POST', body: { question, lang },
      });
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, note: res.note, citations: res.citations }]);
    } catch (err: any) {
      push(err.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <Panel
      title="Business assistant"
      sub={status?.providers.languageModel.configured
        ? `Answers are built from your own listings, offers, inventory and transaction records, read by ${status.providers.languageModel.id}. It sees nothing else.`
        : 'Answers are built from your own listings, offers, inventory and transaction records by a rules engine. No external model is configured.'}
    >
      {!user ? (
        <div className="rounded-[6px] bg-cream p-6 text-center">
          <p className="text-[12.5px] text-ink-2">Sign in to ask about your own records.</p>
          <Link to="/signin?next=/ai?tool=assistant" className="btn btn-primary btn-sm mt-3">Sign in</Link>
        </div>
      ) : (
        <>
          <div className="max-h-[420px] space-y-3 overflow-y-auto pe-1">
            {messages.length === 0 && (
              <div className="rounded-[6px] bg-cream p-4">
                <p className="text-[12px] font-medium text-ink">Try one of these:</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['Which inventory is running low?', 'Which listings get the fewest views?', 'What do we record for cardboard prices?', 'Which offers are still pending?'].map((q) => (
                    <button key={q} type="button" onClick={() => ask(q)} className="chip hover:bg-white">{q}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-[8px] px-3.5 py-2.5 text-[12.5px] leading-relaxed ${m.role === 'user' ? 'bg-forest-900 text-white' : 'border border-line bg-white text-ink-2'}`}>
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 border-t border-line pt-2">
                      {m.citations.map((c) => <Link key={c.link} to={c.link} className="text-[10.5px] font-semibold text-brand-700 hover:underline">{c.label} →</Link>)}
                    </div>
                  )}
                  {m.note && <p className="mt-1.5 text-[9.5px] leading-snug text-muted">{m.note}</p>}
                </div>
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-[11.5px] text-muted"><Spinner size={13} /> Reading your records…</div>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="mt-4 flex gap-2 border-t border-line pt-3">
            <label htmlFor="assistant-input" className="sr-only">Question</label>
            <input id="assistant-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about your inventory, listings or offers…" className="input" />
            <button type="submit" className="btn btn-primary px-4" disabled={busy}><Send size={15} /></button>
          </form>
        </>
      )}
    </Panel>
  );
}

function PriceEvidence({ categories }: { categories: Category[] }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug || 'plastics');
  const [subtype, setSubtype] = useState('');
  const [unit, setUnit] = useState('kg');
  const [result, setResult] = useState<PriceResult | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const res = await api<PriceResult>('/ai/price-insight', { method: 'POST', body: { categorySlug, subtype, unit } });
      setResult(res);
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Panel title="Price evidence" sub="Shows what SUKURA actually records: asking prices on active listings and prices on completed transactions. It will not estimate when the sample is too small.">
      {!user ? (
        <div className="rounded-[6px] bg-cream p-6 text-center">
          <p className="text-[12.5px] text-ink-2">Sign in to query recorded prices.</p>
          <Link to="/signin?next=/ai?tool=price" className="btn btn-primary btn-sm mt-3">Sign in</Link>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="price-category">Material category</label>
              <select id="price-category" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} className="select">
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="price-subtype">Subtype</label>
              <input id="price-subtype" value={subtype} onChange={(e) => setSubtype(e.target.value)} className="input" placeholder="PET, HDPE…" />
            </div>
            <div>
              <label className="label" htmlFor="price-unit">Unit</label>
              <select id="price-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="select">
                {['kg', 'tonne', 'piece'].map((u) => <option key={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <button type="button" onClick={run} disabled={busy} className="btn btn-primary mt-3">{busy ? <Spinner size={14} /> : <TrendingUp size={15} />} Check the evidence</button>

          {result && (
            <div className="mt-5">
              <div className={`rounded-[6px] border p-3 text-[12px] leading-relaxed ${result.enough ? 'border-line bg-cream text-ink-2' : 'border-[#f0d9a8] bg-[#fdf8ec] text-[#6b4d0c]'}`}>
                {result.statement}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[['Asking prices', result.asking], ['Completed transactions', result.completed]].map(([label, stat]: any) => (
                  <div key={label} className="rounded-[6px] border border-line p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
                      <Chip>{stat ? `${stat.count} records` : 'No records'}</Chip>
                    </div>
                    {stat ? (
                      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                        {[['Low', stat.min], ['Median', stat.median], ['High', stat.max]].map(([k, v]: any) => (
                          <div key={k}><dd className="font-display text-[15px] font-bold num">{money(Number(v))}</dd><dt className="text-[9.5px] uppercase tracking-wide text-muted">{k}</dt></div>
                        ))}
                      </dl>
                    ) : (
                      <p className="mt-2 text-[11px] text-muted">Nothing recorded for this filter yet.</p>
                    )}
                  </div>
                ))}
              </div>
              <ul className="mt-3 space-y-1 text-[10.5px] leading-relaxed text-muted">
                {result.caveats.map((c) => <li key={c}>· {c}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

function Translate() {
  const [from, setFrom] = useState('en');
  const [to, setTo] = useState('rw');
  const [text, setText] = useState('');
  const [output, setOutput] = useState<{ translation: string; provider: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  const run = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const res = await api<{ translation: string; provider: string; note: string }>('/ai/translate', { method: 'POST', body: { text, from, to } });
      setOutput(res);
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Panel title="Translation" sub="Translate a listing, a message or a specification. Numbers and grades stay visible in the original so you can check them.">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <div>
          <label className="label" htmlFor="from-lang">From</label>
          <select id="from-lang" value={from} onChange={(e) => setFrom(e.target.value)} className="select">
            {[['en', 'English'], ['rw', 'Kinyarwanda'], ['fr', 'French'], ['sw', 'Swahili'], ['ar', 'Arabic']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="flex items-end justify-center pb-2"><ChevronRight size={16} className="text-muted flip-x" /></div>
        <div>
          <label className="label" htmlFor="to-lang">To</label>
          <select id="to-lang" value={to} onChange={(e) => setTo(e.target.value)} className="select">
            {[['en', 'English'], ['rw', 'Kinyarwanda'], ['fr', 'French'], ['sw', 'Swahili'], ['ar', 'Arabic']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="translate-input" className="label mt-4">Text</label>
      <textarea id="translate-input" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="textarea" placeholder="Paste the text to translate…" maxLength={4000} />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[10.5px] text-muted">{text.length}/4000</span>
        <button type="button" onClick={run} disabled={busy || !text.trim()} className="btn btn-primary btn-sm">{busy ? <Spinner size={13} /> : <Languages size={14} />} Translate</button>
      </div>
      {output && (
        <div className="mt-4 rounded-[6px] border border-line bg-cream p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Result · {output.provider}</p>
            <button type="button" onClick={() => { navigator.clipboard.writeText(output.translation); push('Translation copied.', 'success'); }} className="inline-flex items-center gap-1 text-[10.5px] text-brand-700"><Copy size={12} /> Copy</button>
          </div>
          <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-ink" dir={to === 'ar' ? 'rtl' : 'ltr'}>{output.translation}</p>
          <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-muted">{output.note}</p>
        </div>
      )}
    </Panel>
  );
}

function Opportunities({ categories }: { categories: Category[] }) {
  const [slug, setSlug] = useState('textiles');
  const [rows, setRows] = useState<Opportunity[] | null>(null);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api<{ opportunities: Opportunity[]; disclaimer: string }>(`/ai/opportunities?category=${slug}`)
      .then((res) => { setRows(res.opportunities); setDisclaimer(res.disclaimer); })
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <Panel title="Product routes" sub="What a material can become, and what it takes to get there. These are starting points, not feasibility studies.">
      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button key={c.slug} type="button" onClick={() => setSlug(c.slug)} className={`rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium ${slug === c.slug ? 'bg-forest-900 text-white' : 'bg-cream text-ink-2 hover:bg-sand'}`}>
            {c.name}
          </button>
        ))}
      </div>
      {loading ? <div className="py-8 text-center"><Spinner /></div> : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {(rows || []).map((o) => (
            <div key={o.product} className="rounded-[6px] border border-line p-4">
              <p className="font-display text-[14px] font-bold">{o.product}</p>
              <p className="mt-0.5 text-[11px] text-muted">Input: {o.input}</p>
              <ol className="mt-2 space-y-1 text-[11.5px] text-ink-2">
                {o.steps.map((s, i) => <li key={s} className="flex gap-2"><span className="font-semibold text-brand-700">{i + 1}.</span> {s}</li>)}
              </ol>
              <p className="mt-2 text-[10.5px] text-muted"><span className="font-semibold text-ink-2">Buyers:</span> {o.buyers}</p>
              <p className="mt-1.5 rounded-[4px] bg-cream px-2 py-1.5 text-[10.5px] leading-relaxed text-ink-2">{o.note}</p>
            </div>
          ))}
        </div>
      )}
      {disclaimer && <p className="mt-4 border-t border-line pt-3 text-[10px] leading-relaxed text-muted">{disclaimer}</p>}
    </Panel>
  );
}
