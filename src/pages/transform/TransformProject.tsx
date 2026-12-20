import { useEffect, useMemo, useRef, useState } from 'react';
import { TutorialSearch } from '../../components/TutorialSearch';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Circle, Languages, MessageSquare, Send, Sparkles,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { money } from '../../lib/format';
import { Breadcrumb, Chip, Spinner } from '../../components/ui';
import { MetaRow, Section, SourceList, type Pathway, type PlanDetail, type Source } from './shared';
import { MaterialPlate, VideoTutorial, type PathwayMedia } from './Media';

type Detail = {
  pathway: Pathway; sources: Source[]; media: PathwayMedia | null;
  market: { supplyListings: number; supplyQuantity: number; productListings: number };
  relatedListings?: { publicId: string; title: string }[];
};

const LEVELS = [
  ['beginner', 'Beginner', 'Every step explained, with the reason behind it.'],
  ['intermediate', 'Intermediate', 'Assumes the tools are familiar; focuses on the decisions.'],
  ['advanced', 'Advanced', 'Terse. For someone who has made this before.'],
] as const;

export default function TransformProject() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { push } = useToast();
  const { lang, t } = useI18n();

  const [detail, setDetail] = useState<Detail | null>(null);
  const [plan, setPlan] = useState<PlanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState<number | null>(null);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ answer: string; provider: string; note?: string } | null>(null);

  const [product, setProduct] = useState({ name: '', description: '', cost: '', price: '', condition: 'New' });
  const [savingProduct, setSavingProduct] = useState(false);

  const [translation, setTranslation] = useState<{ summary: string; steps: string[]; provider: string; note: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const askRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api<Detail>(`/transform/pathways/${slug}`)
      .then((d) => { if (!cancelled) { setDetail(d); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  useEffect(() => {
    if (!user) { setPlan(null); return; }
    const planId = params.get('plan');
    const load = async () => {
      if (planId) {
        try { setPlan(await api<PlanDetail>(`/transform/plans/${planId}`)); return; } catch { /* fall through */ }
      }
      try {
        const res = await api<{ plans: { publicId: string; pathway: { slug: string } }[] }>('/transform/plans');
        const mine = res.plans.find((p) => p.pathway.slug === slug);
        if (mine) setPlan(await api<PlanDetail>(`/transform/plans/${mine.publicId}`));
        else setPlan(null);
      } catch { setPlan(null); }
    };
    load();
  }, [user, slug, params]);

  const pathway = plan?.pathway || detail?.pathway || null;
  const sources = plan?.sources || detail?.sources || [];
  const completed = plan?.plan.completedSteps || [];

  const start = async () => {
    if (!user) {
      window.location.href = `/signin?next=${encodeURIComponent(`/transform/project/${slug}`)}`;
      return;
    }
    try {
      const res = await api<{ plan: { publicId: string } }>('/transform/plans', {
        method: 'POST',
        body: { pathwaySlug: slug, level: 'beginner', scanPublicId: params.get('scan') || undefined },
      });
      const next = new URLSearchParams(params);
      next.set('plan', res.plan.publicId);
      setParams(next, { replace: true });
      push('Project started. Mark steps as you finish them.', 'success');
    } catch (err: any) { push(err.message, 'error'); }
  };

  const toggleStep = async (index: number) => {
    if (!plan) { start(); return; }
    const next = completed.includes(index) ? completed.filter((n) => n !== index) : [...completed, index].sort((a, b) => a - b);
    setBusyStep(index);
    try {
      const res = await api<{ plan: { completedSteps: number[]; status: string; progress: PlanDetail['plan']['progress'] } }>(
        `/transform/plans/${plan.plan.publicId}`, { method: 'PATCH', body: { completedSteps: next } }
      );
      setPlan({ ...plan, plan: { ...plan.plan, completedSteps: res.plan.completedSteps, status: res.plan.status, progress: res.plan.progress } });
      if (res.plan.status === 'completed') push('Every step is done. Record the product below.', 'success');
    } catch (err: any) { push(err.message, 'error'); } finally { setBusyStep(null); }
  };

  const setLevel = async (level: string) => {
    if (!plan) return;
    try {
      await api(`/transform/plans/${plan.plan.publicId}`, { method: 'PATCH', body: { level } });
      setPlan({ ...plan, plan: { ...plan.plan, level } });
    } catch (err: any) { push(err.message, 'error'); }
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    if (!plan) { push('Start the project to ask the tutor about it.', 'info'); return; }
    setAsking(true);
    setAnswer(null);
    try {
      const res = await api<{ answer: string; provider: string; note?: string }>(
        `/transform/plans/${plan.plan.publicId}/ask`, { method: 'POST', body: { question, stepIndex: -1 } }
      );
      setAnswer(res);
    } catch (err: any) { push(err.message, 'error'); } finally { setAsking(false); }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    setSavingProduct(true);
    try {
      const res = await api<{ product: NonNullable<PlanDetail['plan']['product']> }>(`/transform/plans/${plan.plan.publicId}/product`, {
        method: 'POST',
        body: {
          name: product.name, description: product.description, condition: product.condition,
          cost: product.cost ? Number(product.cost) : null, price: product.price ? Number(product.price) : null,
        },
      });
      setPlan({ ...plan, plan: { ...plan.plan, product: res.product } });
      push('Product recorded. You can now list it on the marketplace.', 'success');
    } catch (err: any) { push(err.message, 'error'); } finally { setSavingProduct(false); }
  };

  const translateGuide = async () => {
    if (!pathway) return;
    setTranslating(true);
    try {
      const target = lang;
      const one = async (text: string) => {
        const r = await api<{ translation: string; provider: string; note: string }>('/ai/translate', { method: 'POST', body: { text, from: 'en', to: target } });
        return r;
      };
      const summary = await one(pathway.summary);
      const steps: string[] = [];
      for (const step of pathway.steps) steps.push((await one(step.body)).translation);
      setTranslation({ summary: summary.translation, steps, provider: summary.provider, note: summary.note });
    } catch (err: any) {
      push(err.message, 'error');
    } finally {
      setTranslating(false);
    }
  };

  const progress = plan?.plan.progress || { completed: 0, total: pathway?.steps.length || 0, percent: 0 };
  const langName = useMemo(() => ({ en: 'English', rw: 'Kinyarwanda', fr: 'French', sw: 'Swahili', ar: 'Arabic' } as Record<string, string>)[lang] || lang, [lang]);

  if (loading) return <div className="container-page py-16"><Spinner size={20} /></div>;
  if (error || !pathway) {
    return (
      <div className="container-page py-16 text-center">
        <h1 className="font-display text-[22px] font-bold">This project does not exist</h1>
        <p className="mt-2 text-[13px] text-muted">{error || 'It may have been withdrawn for review.'}</p>
        <Link to="/transform/academy" className="btn btn-outline btn-sm mt-5">Back to the academy</Link>
      </div>
    );
  }

  return (
    <div className="bg-cream">
      <div className="container-page pt-6">
        <Breadcrumb items={[{ label: 'AI Transform', to: '/transform' }, { label: 'Academy', to: '/transform/academy' }, { label: pathway.product }]} />
      </div>

      <div className="border-b border-line bg-white">
        <div className="container-page py-6 lg:py-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-2xl">
              <p className="eyebrow">{pathway.materialName} · {pathway.product}</p>
              <h1 className="mt-2 font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] sm:text-[33px]">{pathway.title}</h1>
              <TutorialSearch slug={pathway.slug} title={pathway.title} material={pathway.materialName} product={pathway.product} skills={pathway.skills} />
              <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">{translation?.summary || pathway.summary}</p>
              <div className="mt-4"><MetaRow pathway={pathway} /></div>
              {pathway.reviewedBy && (
                <p className="mt-3 text-[11px] text-muted">
                  Reviewed by {pathway.reviewedBy}
                  {pathway.reviewedAt ? ` on ${new Date(pathway.reviewedAt).toLocaleDateString()}` : ''}. Steps themselves are SUKURA editorial unless a source is listed.
                </p>
              )}
            </div>
            <div className="w-full max-w-[240px] shrink-0 rounded-[8px] border border-line bg-cream p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Progress</span>
                <span className="num text-[13px] font-semibold">{progress.completed}/{progress.total}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand">
                <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${progress.percent}%` }} />
              </div>
              {plan ? (
                <>
                  <label htmlFor="level" className="label mt-4">Explain at</label>
                  <select id="level" value={plan.plan.level} onChange={(e) => setLevel(e.target.value)} className="select h-9 text-[12.5px]">
                    {LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{LEVELS.find(([v]) => v === plan.plan.level)?.[2]}</p>
                </>
              ) : (
                <button type="button" onClick={start} className="btn btn-primary btn-sm mt-4 w-full">
                  <BookOpen size={13} /> Start this project
                </button>
              )}
              {plan?.plan.status === 'completed' && (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-brand-700"><CheckCircle2 size={13} /> All steps complete</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {pathway.safety === 'professional-only' && (
        <div className="border-b border-[#f0d6b4] bg-[#fdf6e9]">
          <div className="container-page flex items-start gap-3 py-3.5">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#8a5a11]" />
            <p className="text-[12.5px] leading-relaxed text-[#5c4110]">
              <strong className="font-semibold">This is a referral, not a tutorial.</strong> The process needs heat, fine dust
              or hazardous components. SUKURA explains what happens and how to find an equipped workshop; it does not
              teach you to do it at home.
            </p>
          </div>
        </div>
      )}

      <div className="container-page grid gap-10 py-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:py-10">
        {/* ------------------------------------------------------------- rail */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <nav aria-label="Project steps">
              <p className="text-[10px] uppercase tracking-[0.1em] text-muted">Steps</p>
              <ol className="mt-2 space-y-1.5">
                {pathway.steps.map((s, i) => {
                  const done = completed.includes(i);
                  return (
                    <li key={s.title}>
                      <a href={`#step-${i}`} className="group flex items-start gap-2 text-[12px] leading-snug text-ink-2 hover:text-ink">
                        <span className="mt-0.5 shrink-0">
                          {done ? <Check size={12} className="text-brand-600" /> : <Circle size={9} className="text-line-2" />}
                        </span>
                        <span className={done ? 'text-muted line-through decoration-line-2' : ''}>{s.title}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </nav>
            <div className="border-t border-line pt-4">
              <a href="#tutor" className="flex items-center gap-2 text-[12px] text-ink-2 hover:text-ink"><MessageSquare size={13} /> Ask the tutor</a>
              <a href="#product" className="mt-2 flex items-center gap-2 text-[12px] text-ink-2 hover:text-ink"><Sparkles size={13} /> Record the product</a>
            </div>
            {lang !== 'en' && (
              <div className="border-t border-line pt-4">
                <button type="button" onClick={translateGuide} disabled={translating} className="btn btn-outline btn-sm w-full">
                  <Languages size={13} /> {translating ? 'Translating…' : `Read in ${langName}`}
                </button>
                {translation && (
                  <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                    Machine translation ({translation.provider}). {translation.note}
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* ----------------------------------------------------------- content */}
        <div className="min-w-0 space-y-8">
          {translation && (
            <p className="rounded-[5px] border border-[#f0e3c2] bg-[#fbf7ec] px-3 py-2 text-[11px] leading-relaxed text-[#5c4a16]">
              Showing machine translation from {translation.provider}. Review technical terms, quantities and safety notes before acting.
              <button type="button" onClick={() => setTranslation(null)} className="ms-1 underline underline-offset-2">Show the English original</button>
            </p>
          )}

          {detail?.media && (
            <section aria-labelledby="watch">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="watch" className="text-[10px] uppercase tracking-[0.1em] text-muted">Watch it being made</h2>
                <p className="text-[10.5px] text-muted">External tutorial · {detail.media.video.length}</p>
              </div>
              <div className="mt-2 grid gap-4 sm:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
                <VideoTutorial video={detail.media.video} />
                <MaterialPlate material={detail.media.material} />
              </div>
            </section>
          )}

          <section className="grid gap-6 sm:grid-cols-2">
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.1em] text-muted">Material you need</h2>
              <ul className="mt-2 space-y-1.5">
                {pathway.materials.map((m) => (
                  <li key={m} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-600" />{m}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-[10px] uppercase tracking-[0.1em] text-muted">Tools</h2>
              <ul className="mt-2 space-y-1.5">
                {pathway.tools.map((m) => (
                  <li key={m} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-line-2" />{m}</li>
                ))}
              </ul>
            </div>
          </section>

          <Section title="The steps" note={plan ? 'Tick each step as you finish it' : 'Start the project to track progress'}>
            <ol className="space-y-5">
              {pathway.steps.map((step, i) => {
                const done = completed.includes(i);
                return (
                  <li key={step.title} id={`step-${i}`} className="scroll-mt-24 border-s-2 ps-4" style={{ borderColor: done ? 'var(--color-brand-600)' : 'var(--color-line)' }}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.1em] text-muted">Step {i + 1}{step.minutes ? ` · ${step.minutes} min` : ''}</p>
                        <h3 className="mt-0.5 font-display text-[14.5px] font-bold">{step.title}</h3>
                      </div>
                      <button
                        type="button" onClick={() => toggleStep(i)} disabled={busyStep === i}
                        aria-pressed={done}
                        className={`flex shrink-0 items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${done ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-line-2'}`}
                      >
                        {busyStep === i ? <Spinner size={11} /> : done ? <Check size={11} /> : <Circle size={9} />}
                        {done ? 'Done' : 'Mark done'}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">{translation?.steps[i] || step.body}</p>
                  </li>
                );
              })}
            </ol>
          </Section>

          <Section title="Check the result" note="Before you offer it for sale">
            <ul className="grid gap-2 sm:grid-cols-2">
              {pathway.qualityChecks.map((c) => (
                <li key={c} className="flex gap-2 rounded-[5px] border border-line bg-white px-3 py-2 text-[12px] leading-relaxed text-ink-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-brand-600" />{c}
                </li>
              ))}
            </ul>
          </Section>

          <div className="grid gap-8 sm:grid-cols-2">
            <Section title="Common mistakes">
              <ul className="space-y-2">
                {pathway.mistakes.map((m) => (
                  <li key={m} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#b3261e]" />{m}
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="Safety">
              <ul className="space-y-2">
                {pathway.safetyNotes.map((m) => (
                  <li key={m} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-2">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0 text-[#8a5a11]" />{m}
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <Section title="Who buys this" note="From the marketplace, not a forecast">
            <div className="flex flex-wrap gap-2">
              {pathway.buyers.map((b) => <Chip key={b}>{b}</Chip>)}
            </div>
            {detail?.market && (
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                {detail.market.supplyListings
                  ? `${detail.market.supplyListings} active listings for ${pathway.materialName.toLowerCase()} on SUKURA right now (${detail.market.supplyQuantity.toLocaleString()} units).`
                  : 'No active listings for this material yet.'}{' '}
                <Link to={`/marketplace?category=${pathway.materialSlug}`} className="link">Open the market →</Link>
              </p>
            )}
          </Section>

          <Section title="Sources behind this guide" note={`${sources.length} attached`}>
            <SourceList sources={sources} />
          </Section>

          <div id="tutor" className="scroll-mt-24 rounded-[8px] border border-line bg-white">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div>
                <h2 className="font-display text-[14.5px] font-bold">Ask the tutor</h2>
                <p className="mt-0.5 text-[11px] text-muted">It answers from this guide and its sources, and says when the notes do not cover something.</p>
              </div>
              <Chip tone="brand">Grounded in this project</Chip>
            </div>
            <div ref={askRef} className="p-5">
              <form onSubmit={ask} className="flex gap-2">
                <input
                  value={question} onChange={(e) => setQuestion(e.target.value)}
                  placeholder={plan ? 'e.g. how thick should the cardboard be?' : 'Start the project to ask about it'}
                  className="input h-10 flex-1 text-[12.5px]" aria-label="Your question" disabled={!plan}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!plan || asking || !question.trim()}>
                  {asking ? <Spinner size={13} /> : <Send size={13} />} Ask
                </button>
              </form>
              {!plan && (
                <p className="mt-2 text-[11px] text-muted">
                  The tutor keeps context on your project, so it needs a project. <button type="button" onClick={start} className="link">Start it</button>.
                </p>
              )}
              {answer && (
                <div className="mt-4 rounded-[6px] bg-cream px-4 py-3">
                  <p className="text-[12.5px] leading-relaxed text-ink-2">{answer.answer}</p>
                  <p className="mt-2 text-[10px] uppercase tracking-[0.08em] text-muted">Answered by {answer.provider}</p>
                  {answer.note && <p className="mt-1 text-[11px] text-muted">{answer.note}</p>}
                </div>
              )}
            </div>
          </div>

          <div id="product" className="scroll-mt-24 rounded-[8px] border border-line bg-white">
            <div className="border-b border-line px-5 py-3.5">
              <h2 className="font-display text-[14.5px] font-bold">Record the finished product</h2>
              <p className="mt-0.5 text-[11px] text-muted">What you made, what it cost, what you would ask for it. SUKURA does not value it for you.</p>
            </div>
            <div className="p-5">
              {plan?.plan.product ? (
                <div className="rounded-[6px] border border-line bg-cream p-4">
                  <p className="text-[13px] font-semibold">{plan.plan.product.name}</p>
                  {plan.plan.product.description && <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{plan.plan.product.description}</p>}
                  <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[11.5px]">
                    {plan.plan.product.cost != null && <div><dt className="inline text-muted">Cost </dt><dd className="inline font-medium">{money(plan.plan.product.cost, plan.plan.product.currency)}</dd></div>}
                    {plan.plan.product.price != null && <div><dt className="inline text-muted">Asking </dt><dd className="inline font-medium">{money(plan.plan.product.price, plan.plan.product.currency)}</dd></div>}
                    {plan.plan.product.condition && <div><dt className="inline text-muted">Condition </dt><dd className="inline font-medium">{plan.plan.product.condition}</dd></div>}
                  </dl>
                  <Link to="/sell" className="btn btn-primary btn-sm mt-3">List it on the marketplace <ArrowRight size={13} /></Link>
                </div>
              ) : (
                <form onSubmit={saveProduct} className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="p-name" className="label">Product name</label>
                    <input id="p-name" required value={product.name} onChange={(e) => setProduct({ ...product, name: e.target.value })} className="input" placeholder={`e.g. ${pathway.product.toLowerCase()}`} disabled={!plan} />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="p-desc" className="label">Description</label>
                    <textarea id="p-desc" rows={2} value={product.description} onChange={(e) => setProduct({ ...product, description: e.target.value })} className="textarea" placeholder="Material used, size, finish, anything a buyer would ask" disabled={!plan} />
                  </div>
                  <div>
                    <label htmlFor="p-cost" className="label">Your cost (RWF)</label>
                    <input id="p-cost" type="number" min="0" value={product.cost} onChange={(e) => setProduct({ ...product, cost: e.target.value })} className="input" disabled={!plan} />
                  </div>
                  <div>
                    <label htmlFor="p-price" className="label">Asking price (RWF)</label>
                    <input id="p-price" type="number" min="0" value={product.price} onChange={(e) => setProduct({ ...product, price: e.target.value })} className="input" disabled={!plan} />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between gap-3">
                    <p className="text-[10.5px] text-muted">{plan ? 'Saved to this project.' : 'Start the project first.'}</p>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!plan || savingProduct}>
                      {savingProduct ? <Spinner size={13} /> : <Check size={13} />} Save product
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-line pt-5">
            <Link to="/transform/academy" className="inline-flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-ink"><ArrowLeft size={13} /> Academy</Link>
            <Link to="/transform" className="inline-flex items-center gap-1.5 text-[12px] text-brand-700 hover:underline">Scan another material <ArrowRight size={13} /></Link>
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted">
            {t('common.demo') === 'Sample' ? '' : ''}SUKURA publishes a project only when it can attach sources. Steps written by SUKURA are labelled editorial;
            institutional claims link to the body that made them. No tutorial here has been laboratory-tested.
          </p>
        </div>
      </div>
    </div>
  );
}
