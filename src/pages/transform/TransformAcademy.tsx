import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Search, Sprout } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { EmptyState, LoadingBlock, Tabs } from '../../components/ui';
import { DIFFICULTY_LABEL, DifficultyTag, SafetyTag, type Pathway, type PlanSummary } from './shared';

type Catalogue = { pathways: Pathway[]; materials: { slug: string; name: string; n: number }[] };

export default function TransformAcademy() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mine' ? 'mine' : 'catalogue';
  const [data, setData] = useState<Catalogue | null>(null);
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [material, setMaterial] = useState(params.get('material') || '');
  const [difficulty, setDifficulty] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    setData(null);
    api<Catalogue>('/transform/pathways').then(setData).catch(() => setData({ pathways: [], materials: [] }));
  }, []);

  useEffect(() => {
    if (!user) { setPlans([]); return; }
    api<{ plans: PlanSummary[] }>('/transform/plans').then((r) => setPlans(r.plans)).catch(() => setPlans([]));
  }, [user]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const safetyRank = { household: 0, workshop: 1, 'professional-only': 2 } as Record<string, number>;
    const levelRank = { beginner: 0, intermediate: 1, advanced: 2 } as Record<string, number>;
    return data.pathways.filter((p) =>
      (!material || p.materialSlug === material)
      && (!difficulty || p.difficulty === difficulty)
      && (!needle || `${p.title} ${p.product} ${p.summary} ${p.materialName}`.toLowerCase().includes(needle))
    ).sort((a, b) => safetyRank[a.safety] - safetyRank[b.safety] || levelRank[a.difficulty] - levelRank[b.difficulty] || a.materialName.localeCompare(b.materialName));
  }, [data, material, difficulty, q]);

  const activePlans = (plans || []).filter((p) => p.status !== 'archived');

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-8 lg:py-10">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="eyebrow">SUKURA Transform Academy</p>
              <h1 className="mt-2 font-display text-[30px] font-bold leading-[1.1] tracking-[-0.02em] sm:text-[38px]">
                Learn what your material can become.
              </h1>
              <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-ink-2">
                Fourteen projects, each with its tools, its steps, its quality checks and its safety class.
                Begin one, mark the steps as you finish them, and record the product at the end.
              </p>
            </div>
            <Link to="/transform" className="btn btn-dark btn-sm">
              <Sprout size={14} /> Scan a material instead
            </Link>
          </div>
        </div>
      </div>

      <div className="container-page py-7">
        <Tabs
          tabs={[
            { id: 'catalogue', label: 'Catalogue', count: data?.pathways.length },
            { id: 'mine', label: 'My projects', count: user ? activePlans.length : undefined },
          ]}
          value={tab}
          onChange={(id) => {
            const next = new URLSearchParams(params);
            if (id === 'catalogue') next.delete('tab'); else next.set('tab', id);
            setParams(next, { replace: true });
          }}
        />

        {tab === 'catalogue' && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-2 border-b border-line pb-4">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a product or material"
                  className="input h-9 w-56 ps-8 text-[12.5px]" aria-label="Search projects"
                />
              </div>
              <div className="hide-scrollbar flex gap-1.5 overflow-x-auto">
                <FilterChip active={!material} onClick={() => setMaterial('')} label="All materials" />
                {(data?.materials || []).map((m) => (
                  <FilterChip key={m.slug} active={material === m.slug} onClick={() => setMaterial(m.slug)} label={`${m.name} · ${m.n}`} />
                ))}
              </div>
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="select ms-auto h-9 w-40 text-[12.5px]" aria-label="Difficulty">
                <option value="">Any level</option>
                {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>

            {!data ? (
              <LoadingBlock label="Loading the catalogue…" />
            ) : rows.length === 0 ? (
              <div className="py-10">
                <EmptyState
                  title="No project matches these filters"
                  body="Clear the search or pick another material. If a pathway is missing, it has not been written and sourced yet — SUKURA does not publish unsourced instructions."
                  action={<button className="btn btn-outline btn-sm" onClick={() => { setQ(''); setMaterial(''); setDifficulty(''); }}>Clear filters</button>}
                />
              </div>
            ) : (
              <div className="mt-2">
                <div className="hidden grid-cols-[minmax(0,1fr)_130px_200px_80px_20px] gap-4 border-b border-line py-2 text-[10px] uppercase tracking-[0.1em] text-muted sm:grid">
                  <span>Project</span><span>Material</span><span>Level and safety</span><span className="text-end">Work</span><span />
                </div>
                <ul className="divide-y divide-line">
                  {rows.map((p) => (
                    <li key={p.slug}>
                      <Link to={`/transform/project/${p.slug}`} className="group grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_130px_200px_80px_20px] sm:items-center sm:gap-4">
                        <div className="flex min-w-0 items-start gap-3">
                          {p.media?.poster && (
                            <img
                              src={p.media.poster} alt="" loading="lazy"
                              className="h-10 w-[70px] shrink-0 rounded-[3px] border border-line object-cover sm:h-11 sm:w-[78px]"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold group-hover:text-brand-700">{p.product}</p>
                            <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{p.title}</p>
                          </div>
                        </div>
                        <span className="text-[11.5px] text-ink-2">{p.materialName}</span>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <DifficultyTag value={p.difficulty} />
                          <SafetyTag value={p.safety} />
                        </div>
                        <span className="text-[11.5px] text-muted sm:text-end">{p.minutes ? `${Math.round((p.minutes / 60) * 10) / 10} h` : 'Referral'}</span>
                        <ArrowRight size={14} className="hidden text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700 sm:block" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {tab === 'mine' && (
          <div className="mt-6">
            {!user ? (
              <div className="py-10">
                <EmptyState
                  icon={<BookOpen size={20} />}
                  title="Sign in to keep your projects"
                  body="A project stores your progress, your level and the product you make at the end."
                  action={<Link to="/signin?next=%2Ftransform%2Facademy%3Ftab%3Dmine" className="btn btn-primary btn-sm">Sign in</Link>}
                />
              </div>
            ) : !plans ? (
              <LoadingBlock label="Loading your projects…" />
            ) : activePlans.length === 0 ? (
              <div className="py-10">
                <EmptyState
                  icon={<BookOpen size={20} />}
                  title="You have not started a project yet"
                  body="Pick one from the catalogue, or scan a material and let the result choose for you."
                  action={<button className="btn btn-primary btn-sm" onClick={() => setParams({}, { replace: true })}>Open the catalogue</button>}
                />
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {activePlans.map((p) => (
                  <li key={p.publicId} className="py-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/transform/project/${p.pathway.slug}?plan=${p.publicId}`} className="text-[13.5px] font-semibold hover:text-brand-700">
                            {p.pathway.product}
                          </Link>
                          <span className="chip chip-brand text-[10px]">{p.level}</span>
                          {p.status === 'completed' && <span className="chip text-[10px]">Completed</span>}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          {p.pathway.materialName} · {p.progress.completed} of {p.progress.total} steps
                          {p.product ? ` · ${p.product.name}` : ''}
                        </p>
                        <div className="mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full bg-sand">
                          <div className="h-full rounded-full bg-brand-600" style={{ width: `${p.progress.percent}%` }} />
                        </div>
                      </div>
                      <Link to={`/transform/project/${p.pathway.slug}?plan=${p.publicId}`} className="btn btn-outline btn-sm">
                        {p.status === 'completed' ? 'Review' : p.progress.completed ? 'Continue' : 'Start'} <ArrowRight size={13} />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button" onClick={onClick}
      className={`h-9 whitespace-nowrap rounded-[5px] border px-3 text-[12px] transition-colors ${active ? 'border-brand-700 bg-brand-50 font-semibold text-brand-700' : 'border-line bg-white text-ink-2 hover:border-line-2'}`}
    >
      {label}
    </button>
  );
}
