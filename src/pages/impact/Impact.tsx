import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Leaf, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, num, weight } from '../../lib/format';
import { Chip, LoadingBlock } from '../../components/ui';

type Summary = {
  totals: { quantity: number; co2eKg: number; records: number; verified: number; participants: number; completedTransactions: number };
  materials: { material_category: string; qty: number }[];
  methodology: string;
};
type Methodology = {
  version: string; updated: string; principles: string[];
  factors: { key: string; label: string; co2ePerKg: number; source: string }[];
};
type Mine = {
  totals: { quantity: number; co2eKg: number; count: number; verified: number };
  byCategory: { material_category: string; qty: number; co2: number }[];
  records: {
    id: number; category: string; quantity: number; unit: string; co2eKg: number | null;
    landfillKg: number; verified: boolean; period: string; listing: string | null; transaction: string | null;
  }[];
};

const NAMES: Record<string, string> = {
  plastics: 'Plastics', paper: 'Paper & cardboard', metals: 'Metals', glass: 'Glass',
  textiles: 'Textiles', 'e-waste': 'Electronic waste', organic: 'Organic', products: 'Recycled products',
};

export default function Impact() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [method, setMethod] = useState<Methodology | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);

  useEffect(() => {
    api<Summary>('/impact/summary').then(setSummary).catch(() => {});
    api<Methodology>('/impact/methodology').then(setMethod).catch(() => {});
  }, []);
  useEffect(() => {
    if (user) api<Mine>('/impact/me').then(setMine).catch(() => {});
  }, [user]);

  if (!summary) return <LoadingBlock />;
  const max = Math.max(...summary.materials.map((m) => m.qty), 1);

  return (
    <div className="bg-cream">
      <section className="bg-forest-950 text-white">
        <div className="container-page py-12 lg:py-14">
          <p className="rule-label eyebrow-light start-only">SUKURA Impact</p>
          <h1 className="mt-3 font-display text-[clamp(27px,3.2vw,40px)] font-extrabold leading-[1.1] tracking-[-0.03em]">
            Measured from completed transactions,<br className="hidden sm:block" /> not from intentions.
          </h1>
          <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-white/60">
            A record is created only when a transaction is marked complete. Each record stores the weight, the factor applied, the method version and its verification state.
          </p>

          <dl className="mt-9 grid grid-cols-2 gap-6 border-t border-white/15 pt-6 sm:grid-cols-4">
            {[
              [weight(summary.totals.quantity), 'Material recovered'],
              [`${num(summary.totals.co2eKg)} kg`, 'CO₂e avoided (est.)'],
              [num(summary.totals.records), 'Impact records'],
              [num(summary.totals.participants), 'Participants'],
            ].map(([value, label]) => (
              <div key={label}>
                <dd className="font-display text-[clamp(22px,2.6vw,30px)] font-bold leading-none num">{value}</dd>
                <dt className="mt-1.5 text-[10.5px] uppercase tracking-[0.08em] text-white/45">{label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-4 flex flex-wrap items-center gap-2 text-[10.5px] text-white/40">
            <AlertTriangle size={12} className="text-[#e8c86a]" />
            Estimates for reporting and engagement — not audited carbon credits.
            <span className="rounded-[3px] border border-white/20 px-1.5 py-0.5">Method {summary.methodology}</span>
          </p>
        </div>
      </section>

      <div className="container-page grid gap-6 py-10 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-[7px] border border-line bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-bold">Material recovered by category</h2>
            <span className="text-[10px] text-muted">kilograms</span>
          </div>
          {summary.materials.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-muted">No completed transactions have produced an impact record yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {summary.materials.map((m) => (
                <div key={m.material_category}>
                  <div className="flex justify-between text-[11.5px]">
                    <span className="text-ink-2">{NAMES[m.material_category] || m.material_category}</span>
                    <span className="font-semibold num">{weight(m.qty)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-[2px] bg-sand">
                    <div className="h-full rounded-[2px] bg-[#1a7f3c]" style={{ width: `${(m.qty / max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[11.5px]">
            <div><p className="text-muted">Verified records</p><p className="mt-0.5 font-semibold num">{num(summary.totals.verified)} of {num(summary.totals.records)}</p></div>
            <div><p className="text-muted">Completed transactions</p><p className="mt-0.5 font-semibold num">{num(summary.totals.completedTransactions)}</p></div>
          </div>
        </section>

        <section className="rounded-[7px] border border-line bg-white p-5" id="method">
          <h2 className="font-display text-[15px] font-bold">How a figure is produced</h2>
          <ol className="mt-3 space-y-2.5">
            {[
              'A transaction is completed by both parties on SUKURA.',
              'The quantity is converted to kilograms. Non-weight units produce no figure.',
              'A category factor is applied: kg × kg CO₂e per kg.',
              'The record starts unverified. An administrator reviews it before a certificate can be issued.',
            ].map((line, i) => (
              <li key={line} className="flex gap-2.5 text-[11.5px] leading-relaxed text-ink-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[9.5px] font-bold text-brand-700 num">{i + 1}</span>
                {line}
              </li>
            ))}
          </ol>
          <div className="mt-4 rounded-[5px] bg-cream p-3 font-mono text-[10.5px] text-ink-2">
            CO₂e (kg) = weight (kg) × factor (kg CO₂e / kg)
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Factors are indicative mid-points from published recycling LCA ranges. They do not account for transport, energy source or process efficiency at a specific site.
          </p>
        </section>
      </div>

      {method && (
        <section className="border-y border-line bg-white py-10">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className="font-display text-[18px] font-bold">Factors and sources</h2>
              <p className="text-[10.5px] text-muted">Method {method.version} · updated {method.updated}</p>
            </div>
            <div className="mt-4 overflow-x-auto rounded-[6px] border border-line">
              <table className="table">
                <thead><tr><th>Material</th><th className="text-end">kg CO₂e per kg</th><th>Basis</th></tr></thead>
                <tbody>
                  {method.factors.map((f) => (
                    <tr key={f.key}>
                      <td className="font-medium">{f.label}</td>
                      <td className="text-end num">{f.co2ePerKg ? f.co2ePerKg.toFixed(2) : '—'}</td>
                      <td className="text-[11px] text-muted">{f.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {method.principles.map((p) => (
                <li key={p} className="flex gap-2 text-[11px] leading-relaxed text-muted">
                  <ShieldCheck size={13} className="mt-0.5 shrink-0 text-brand-700" /> {p}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="container-page py-10">
        {user ? (
          !mine ? <LoadingBlock /> : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-[18px] font-bold">Your records</h2>
                  <p className="text-[11.5px] text-muted">{num(mine.totals.count)} records · {weight(mine.totals.quantity)} recovered · {num(mine.totals.co2eKg)} kg CO₂e estimated</p>
                </div>
                <Link to="/dashboard" className="text-[11.5px] font-semibold text-brand-700">Back to dashboard →</Link>
              </div>
              {mine.records.length === 0 ? (
                <div className="mt-4 rounded-[6px] border border-line bg-white p-8 text-center">
                  <Leaf size={20} className="mx-auto text-muted" />
                  <p className="mt-2 text-[12.5px] font-medium">No impact records yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-[11px] text-muted">A record appears here when one of your transactions is marked complete.</p>
                  <Link to="/marketplace" className="btn btn-outline btn-sm mt-3">Browse the marketplace</Link>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-[6px] border border-line bg-white">
                  <table className="table">
                    <thead><tr><th>Period</th><th>Material</th><th>Listing</th><th className="text-end">Recovered</th><th className="text-end">CO₂e (est.)</th><th>Status</th><th></th></tr></thead>
                    <tbody>
                      {mine.records.map((r) => (
                        <tr key={r.id}>
                          <td className="text-[11px] text-muted">{r.period}</td>
                          <td className="text-[11.5px]">{NAMES[r.category] || r.category}</td>
                          <td className="max-w-[200px] truncate text-[11.5px]">{r.listing || '—'}</td>
                          <td className="text-end num">{weight(r.landfillKg)}</td>
                          <td className="text-end num">{r.co2eKg == null ? '—' : num(r.co2eKg)}</td>
                          <td><Chip tone={r.verified ? 'brand' : 'amber'}>{r.verified ? 'Verified' : 'Unverified'}</Chip></td>
                          <td className="whitespace-nowrap text-end">
                            {r.verified && r.transaction && (
                              <Link to={`/impact/certificate/${r.transaction}`} className="me-3 text-[10.5px] font-semibold text-brand-700">Certificate</Link>
                            )}
                            {r.transaction && <Link to={`/transactions/${r.transaction}`} className="text-[10.5px] font-semibold text-brand-700">Open <ArrowRight size={10} className="inline flip-x" /></Link>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 text-[10px] text-muted">Certificates are only issued for verified records. An administrator reviews the underlying transaction before verification.</p>
            </>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[7px] border border-line bg-white px-5 py-6">
            <div>
              <h2 className="font-display text-[16px] font-bold">Track your own contribution</h2>
              <p className="mt-1 text-[11.5px] text-muted">Sign in to see the records your completed transactions have produced.</p>
            </div>
            <Link to="/signin?next=/impact" className="btn btn-primary btn-sm">Sign in</Link>
          </div>
        )}
      </section>
    </div>
  );
}
