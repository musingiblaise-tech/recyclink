import { useEffect, useMemo, useState } from 'react';
import { CandleChart } from '../../components/CandleChart';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownRight, ArrowUpRight, BarChart3, Database, Download, FileText, Info, RefreshCw, ShieldCheck,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { dateTime, money, num, weight } from '../../lib/format';
import { Chip, EmptyState, LoadingBlock, Spinner, Tabs } from '../../components/ui';

type Overview = {
  filters: { range: string; category: string | null; province: string | null };
  metrics: {
    activeListings: number; materialQuantity: number; activeSuppliers: number; verifiedBusinesses: number;
    buyersEngaged: number; offers: number; inquiries: number; completedTransactions: number;
    completedQuantity: number; completedValue: number; provincesCovered: number;
  };
  byCategory: { slug: string; name: string; listings: number; qty: number; avg_price: number }[];
  byProvince: { province: string; listings: number; qty: number }[];
  signals: { category: string; slug: string; listings: number; offers: number; buyers: number; quantity: number; demandIndex: number | null }[];
  sources: { name: string; type: string; status: string; note: string }[];
  generatedAt: string;
};
type Trends = {
  series: { week: string; listings: number; offers: number; completed: number; completedQuantity: number }[];
  insight: { listingsChangePct: number | null; statement: string; basis: string };
};
type Report = { publicId: string; title: string; range: string; generatedAt: string; columns: string[]; rows: (string | number)[][]; summary: string; disclaimer: string };

const RANGES = [['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['all', 'All time']];
const PROVINCES = ['Kigali City', 'Northern Province', 'Southern Province', 'Eastern Province', 'Western Province'];

export default function Intelligence() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const [overview, setOverview] = useState<Overview | null>(null);
  const [trends, setTrends] = useState<Trends | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);

  const range = params.get('range') || '90';
  const category = params.get('category') || '';
  const province = params.get('province') || '';

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    api<{ categories: { slug: string; name: string; division: string }[] }>('/categories').then((res) => setCategories(res.categories.filter((c) => c.division !== 'fashion'))).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (category) qs.set('category', category);
    if (province) qs.set('province', province);
    Promise.all([
      api<Overview>(`/intelligence/overview?${qs.toString()}`),
      api<Trends>(`/intelligence/trends?${qs.toString()}`),
    ])
      .then(([o, tr]) => { setOverview(o); setTrends(tr); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [range, category, province]);

  const metrics = overview?.metrics;

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-6">
          <div>
            <p className="eyebrow">SUKURA Intelligence</p>
            <h1 className="mt-2 font-display text-[clamp(24px,2.6vw,31px)] font-extrabold tracking-[-0.025em]">Rwanda market intelligence</h1>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">
              Built from this deployment's own listings, offers, enquiries and completed transactions. External datasets are listed with their connection status — nothing is simulated.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex rounded-[5px] border border-line bg-white p-0.5">
              {RANGES.map(([value, label]) => (
                <button key={value} type="button" onClick={() => setParam('range', value === '90' ? null : value)} className={`rounded px-2.5 py-1.5 text-[11.5px] font-medium ${range === value ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-cream'}`}>{label}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={category} onChange={(e) => setParam('category', e.target.value || null)} className="select h-9 w-auto py-0 text-[11.5px]" aria-label="Filter by category">
                <option value="">All categories</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
              <select value={province} onChange={(e) => setParam('province', e.target.value || null)} className="select h-9 w-auto py-0 text-[11.5px]" aria-label="Filter by province">
                <option value="">All provinces</option>
                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>

          <Tabs
            className="mt-5"
            value={tab}
            onChange={(id) => setParam('tab', id === 'overview' ? null : id)}
            tabs={[
              { id: 'overview', label: 'Market overview' },
              { id: 'trends', label: 'Trends' },
              { id: 'reports', label: 'Reports' },
              { id: 'sources', label: 'Data sources' },
            ]}
          />
        </div>
      </div>

      <div className="container-page py-6">
        {loading && !overview ? <LoadingBlock /> : !overview ? <EmptyState title="No data available" /> : (
          <>
            {tab === 'overview' && (
              <>
                <section className="rounded-[6px] border border-line bg-white">
                  <div className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
                    {[
                      ['Active listings', num(metrics!.activeListings), 'in the selected period'],
                      ['Material listed', weight(metrics!.materialQuantity), 'kg-normalised'],
                      ['Suppliers', num(metrics!.activeSuppliers), `${num(metrics!.verifiedBusinesses)} verified businesses`],
                      ['Buyers engaged', num(metrics!.buyersEngaged), `${num(metrics!.offers)} offers`],
                      ['Completed', num(metrics!.completedTransactions), `${weight(metrics!.completedQuantity)} moved`],
                      ['Provinces', num(metrics!.provincesCovered), 'with active supply'],
                    ].map(([label, value, note], i) => (
                      <div key={label} className={`px-4 py-3.5 ${i >= 3 ? 'border-t border-line lg:border-t-0' : ''}`}>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
                        <p className="mt-1 font-display text-[20px] font-bold leading-none text-ink num">{value}</p>
                        <p className="mt-1 text-[9.5px] text-muted">{note}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
                  <section className="rounded-[6px] border border-line bg-white">
                    <div className="flex items-center justify-between border-b border-line px-4 py-3">
                      <h2 className="font-display text-[13.5px] font-bold">Supply by category</h2>
                      <span className="text-[10px] text-muted">Quantity normalised to kg</span>
                    </div>
                    <div className="p-4">
                      {(() => {
                        const weighted = overview.byCategory.filter((c) => c.qty > 0).sort((a, b) => b.qty - a.qty);
                        const pieceOnly = overview.byCategory.length - weighted.length;
                        if (weighted.length === 0) return <p className="py-6 text-center text-[12px] text-muted">No weight-based listings in this filter.</p>;
                        return (
                          <>
                            <BarList rows={weighted.map((c) => ({ label: c.name, value: c.qty, note: `${c.listings} listings · avg ${money(c.avg_price)}` }))} />
                            {pieceOnly > 0 && <p className="mt-3 border-t border-line pt-2 text-[10px] leading-relaxed text-muted">{pieceOnly} further categories are listed by piece, not weight, and are excluded from this chart.</p>}
                          </>
                        );
                      })()}
                    </div>
                  </section>

                  <section className="rounded-[6px] border border-line bg-white">
                    <div className="border-b border-line px-4 py-3">
                      <h2 className="font-display text-[13.5px] font-bold">Activity by province</h2>
                    </div>
                    <div className="p-4">
                      {overview.byProvince.length === 0 ? <p className="py-6 text-center text-[12px] text-muted">No provincial data.</p> : (
                        <div className="space-y-2.5">
                          {overview.byProvince.map((p) => {
                            const max = Math.max(...overview.byProvince.map((x) => x.listings));
                            return (
                              <div key={p.province}>
                                <div className="flex items-baseline justify-between text-[11.5px]">
                                  <span className="text-ink-2">{p.province}</span>
                                  <span className="text-muted num">{p.listings} listings</span>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand">
                                  <div className="h-full rounded-full bg-forest-800" style={{ width: `${max ? (p.listings / max) * 100 : 0}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                </div>

                <section className="mt-5 rounded-[6px] border border-line bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                    <div>
                      <h2 className="font-display text-[13.5px] font-bold">Demand signals</h2>
                      <p className="text-[10.5px] text-muted">Offers received per active listing. A reading above 1.0 means more than one offer per listing in this period.</p>
                    </div>
                    <Chip tone="sky"><Info size={11} /> Derived from platform records</Chip>
                  </div>
                  {overview.signals.length === 0 ? <p className="px-4 py-8 text-center text-[12px] text-muted">No offers recorded in this period.</p> : (
                    <div className="overflow-x-auto">
                      <table className="table">
                        <thead><tr><th>Category</th><th className="text-end">Listings</th><th className="text-end">Offers</th><th className="text-end">Buyers</th><th className="text-end">Demand index</th><th>Reading</th></tr></thead>
                        <tbody>
                          {overview.signals.map((s) => (
                            <tr key={s.slug}>
                              <td className="font-medium">{s.category}</td>
                              <td className="text-end num">{s.listings}</td>
                              <td className="text-end num">{s.offers}</td>
                              <td className="text-end num">{s.buyers}</td>
                              <td className="text-end num font-semibold">{s.demandIndex == null ? '—' : s.demandIndex.toFixed(2)}</td>
                              <td>
                                {s.demandIndex == null ? <span className="text-muted">No data</span> : s.demandIndex >= 1
                                  ? <span className="inline-flex items-center gap-1 text-brand-700"><ArrowUpRight size={12} /> Buyers competing</span>
                                  : s.demandIndex > 0
                                    ? <span className="inline-flex items-center gap-1 text-ink-2"><ArrowDownRight size={12} /> Thin demand</span>
                                    : <span className="text-muted">No offers</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <CandleChart range={range} category={category} province={province} />
                <p className="mt-3 text-[10.5px] text-muted">Generated {dateTime(overview.generatedAt)} · Range {range === 'all' ? 'all time' : `${range} days`} · All quantities normalised to kilograms where the unit allows.</p>
              </>
            )}

            {tab === 'trends' && trends && (
              <>
                <section className="rounded-[6px] border border-line bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                    <h2 className="font-display text-[13.5px] font-bold">Weekly marketplace activity</h2>
                    <div className="flex items-center gap-3 text-[10.5px] text-muted">
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#1a7f3c]" /> Listings</span>
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#2563eb]" /> Offers</span>
                      <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#a9502c]" /> Completed</span>
                    </div>
                  </div>
                  <div className="p-4">
                    {trends.series.length < 2 ? (
                      <p className="py-10 text-center text-[12px] text-muted">Not enough weekly observations to plot a trend. {trends.series.length} week recorded.</p>
                    ) : (
                      <LineChart series={trends.series} />
                    )}
                  </div>
                </section>

                <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
                  <section className="rounded-[6px] border border-line bg-white p-4">
                    <h2 className="font-display text-[13.5px] font-bold">Reading</h2>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">{trends.insight.statement}</p>
                    <p className="mt-2 text-[10.5px] text-muted">Basis: {trends.insight.basis}</p>
                    <div className="mt-3 rounded-[5px] bg-cream p-3 text-[10.5px] leading-relaxed text-muted">
                      Weekly counts are sensitive to when listings are published. A single large supplier can move the line. Read this alongside the category table, not on its own.
                    </div>
                  </section>
                  <section className="rounded-[6px] border border-line bg-white">
                    <div className="border-b border-line px-4 py-3"><h2 className="font-display text-[13.5px] font-bold">Weekly table</h2></div>
                    <div className="max-h-[260px] overflow-y-auto">
                      <table className="table">
                        <thead><tr><th>Week</th><th className="text-end">Listings</th><th className="text-end">Offers</th><th className="text-end">Completed</th><th className="text-end">Qty (kg)</th></tr></thead>
                        <tbody>
                          {trends.series.map((w) => (
                            <tr key={w.week}>
                              <td className="num">W{w.week.split('-')[1]}</td>
                              <td className="text-end num">{w.listings}</td>
                              <td className="text-end num">{w.offers}</td>
                              <td className="text-end num">{w.completed}</td>
                              <td className="text-end num">{num(w.completedQuantity)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              </>
            )}

            {tab === 'reports' && <Reports />}
            {tab === 'sources' && <Sources sources={overview.sources} />}
          </>
        )}
      </div>
    </div>
  );
}

function BarList({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-[11.5px]">
            <span className="text-ink-2">{row.label}</span>
            <span className="shrink-0 font-semibold text-ink num">{num(row.value)} kg</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-[2px] bg-sand">
            <div className="h-full rounded-[2px] bg-[#1a7f3c]" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
          {row.note && <p className="mt-0.5 text-[10px] text-muted">{row.note}</p>}
        </div>
      ))}
    </div>
  );
}

function LineChart({ series }: { series: { week: string; listings: number; offers: number; completed: number }[] }) {
  const W = 760, H = 250, P = { t: 14, r: 12, b: 26, l: 30 };
  const keys: { key: 'listings' | 'offers' | 'completed'; color: string }[] = [
    { key: 'listings', color: '#1a7f3c' }, { key: 'offers', color: '#2563eb' }, { key: 'completed', color: '#a9502c' },
  ];
  const max = Math.max(...series.flatMap((s) => [s.listings, s.offers, s.completed]), 1);
  const x = (i: number) => P.l + (i / Math.max(1, series.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Weekly listings, offers and completed transactions">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#e3e5dd" strokeWidth="1" />
          <text x={P.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#8b938c">{t}</text>
        </g>
      ))}
      {keys.map((k) => (
        <polyline
          key={k.key}
          fill="none"
          stroke={k.color}
          strokeWidth="1.8"
          strokeLinejoin="round"
          points={series.map((s, i) => `${x(i)},${y(s[k.key])}`).join(' ')}
        />
      ))}
      {keys.map((k) => series.map((s, i) => (
        <circle key={`${k.key}-${s.week}`} cx={x(i)} cy={y(s[k.key])} r="2" fill={k.color} />
      )))}
      {series.map((s, i) => (
        (i % Math.ceil(series.length / 8) === 0 || i === series.length - 1) && (
          <text key={s.week} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fill="#8b938c">W{s.week.split('-')[1]}</text>
        )
      ))}
    </svg>
  );
}

function Reports() {
  const { user } = useAuth();
  const { push } = useToast();
  const [types, setTypes] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<{ public_id: string; type: string; created_at: string; summary: string }[]>([]);
  const [type, setType] = useState('marketplace');
  const [range, setRange] = useState('90');
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api<{ types: Record<string, string>; reports: any[] }>('/intelligence/reports')
      .then((res) => { setTypes(res.types); setHistory(res.reports); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(() => { if (user) load(); else setLoading(false); }, [user]);

  const generate = async () => {
    setBusy(true);
    try {
      const res = await api<{ report: Report }>('/intelligence/reports', { method: 'POST', body: { type, range } });
      setReport(res.report);
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  if (!user) {
    return (
      <div className="rounded-[6px] border border-line bg-white p-10 text-center">
        <FileText size={22} className="mx-auto text-muted" />
        <h2 className="mt-3 font-display text-[16px] font-bold">Reports require an account</h2>
        <p className="mx-auto mt-1 max-w-md text-[12.5px] text-muted">Sign in to generate a report from live platform records and export it as CSV.</p>
        <Link to="/signin?next=/intelligence?tab=reports" className="btn btn-primary btn-sm mt-4">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
      <section className="rounded-[6px] border border-line bg-white p-4">
        <h2 className="font-display text-[13.5px] font-bold">Generate a report</h2>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Every report is an aggregate of live records. If the filter returns nothing, the report says so.</p>
        <label className="label mt-3" htmlFor="report-type">Report type</label>
        <select id="report-type" value={type} onChange={(e) => setType(e.target.value)} className="select">
          {Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <label className="label mt-3" htmlFor="report-range">Period</label>
        <select id="report-range" value={range} onChange={(e) => setRange(e.target.value)} className="select">
          {RANGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" onClick={generate} disabled={busy} className="btn btn-primary mt-4 w-full">{busy ? <Spinner size={14} /> : <BarChart3 size={15} />} Generate</button>

        <h3 className="mt-6 border-t border-line pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Recent reports</h3>
        {loading ? <div className="py-3"><Spinner size={14} /></div> : history.length === 0 ? (
          <p className="mt-2 text-[11px] text-muted">No reports generated yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {history.map((h) => (
              <li key={h.public_id} className="rounded-[4px] border border-line px-2.5 py-2">
                <p className="text-[11px] font-medium text-ink">{types[h.type] || h.type}</p>
                <p className="text-[9.5px] text-muted">{dateTime(h.created_at)}</p>
                <a href={`/api/intelligence/reports/${h.public_id}/csv`} className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 hover:underline"><Download size={10} /> CSV</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[6px] border border-line bg-white">
        {!report ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center px-6 text-center">
            <FileText size={22} className="text-muted" />
            <p className="mt-2 text-[12.5px] font-medium text-ink-2">Choose a report type and period</p>
            <p className="mt-1 max-w-sm text-[11px] text-muted">The generated table appears here with its source note and a CSV export.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <h2 className="font-display text-[14px] font-bold">{report.title}</h2>
                <p className="text-[10.5px] text-muted">{report.summary}</p>
              </div>
              <a href={`/api/intelligence/reports/${report.publicId}/csv`} className="btn btn-outline btn-sm"><Download size={13} /> Export CSV</a>
            </div>
            {report.rows.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-muted">No records matched this report. Nothing is estimated.</div>
            ) : (
              <div className="max-h-[520px] overflow-auto">
                <table className="table">
                  <thead><tr>{report.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {report.rows.map((row, i) => (
                      <tr key={i}>{row.map((cell, j) => <td key={j} className={typeof cell === 'number' ? 'num' : ''}>{typeof cell === 'number' ? num(cell) : cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-line px-4 py-2.5 text-[10px] leading-relaxed text-muted">{report.disclaimer}</p>
          </>
        )}
      </section>
    </div>
  );
}

function Sources({ sources }: { sources: Overview['sources'] }) {
  const [external, setExternal] = useState<{ name: string; status: string; url: string; note: string }[]>([]);
  useEffect(() => {
    api<{ sources: any[] }>('/intelligence/external-sources').then((res) => setExternal(res.sources)).catch(() => {});
  }, []);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-[6px] border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2 font-display text-[13.5px] font-bold"><Database size={14} /> Platform records</h2>
        </div>
        <ul className="divide-y divide-line">
          {sources.map((s) => (
            <li key={s.name} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium">{s.name}</p>
                <Chip tone={s.status === 'live' ? 'brand' : 'default'}>{s.status === 'live' ? 'Live' : s.status.replace('_', ' ')}</Chip>
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{s.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[6px] border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2 font-display text-[13.5px] font-bold"><ShieldCheck size={14} /> External datasets</h2>
        </div>
        <ul className="divide-y divide-line">
          {external.map((s) => (
            <li key={s.name} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <a href={s.url} target="_blank" rel="noreferrer" className="text-[12px] font-medium hover:text-brand-700">{s.name} ↗</a>
                <Chip tone={s.status === 'available' ? 'sky' : 'amber'}>{s.status.replace('_', ' ')}</Chip>
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{s.note}</p>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-3 text-[10px] leading-relaxed text-muted">
          No external dataset is mixed into the figures on this page. Connecting one requires a data-sharing agreement and a documented import process.
        </p>
      </section>
    </div>
  );
}
