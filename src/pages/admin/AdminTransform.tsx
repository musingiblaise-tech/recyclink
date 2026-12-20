import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, LoadingBlock, Spinner } from '../../components/ui';

type Scan = {
  public_id: string; material_slug: string | null; material_name: string | null; subtype: string | null;
  confidence: number | null; condition: string | null; method: string; model: string | null;
  created_at: string; user_name: string | null;
};
type Pathway = {
  id: number; slug: string; title: string; materialName: string; product: string;
  difficulty: string; safety: string; status: string; reviewedBy: string | null; reviewedAt: string | null; planCount: number;
};
type Payload = {
  scans: Scan[];
  summary: { total: number; unmatched: number; plans: number; completed: number };
  pathways: Pathway[];
  sources: { kind: string; n: number }[];
};

export default function AdminTransform() {
  const { push } = useToast();
  const [scans, setScans] = useState<Scan[] | null>(null);
  const [summary, setSummary] = useState<Payload['summary'] | null>(null);
  const [pathways, setPathways] = useState<Pathway[] | null>(null);
  const [sources, setSources] = useState<Payload['sources']>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const load = async () => {
    try {
      const [a, b] = await Promise.all([
        api<{ scans: Scan[]; summary: Payload['summary'] }>('/admin/transform/scans'),
        api<{ pathways: Pathway[]; sources: Payload['sources'] }>('/admin/transform/pathways'),
      ]);
      setScans(a.scans); setSummary(a.summary); setPathways(b.pathways); setSources(b.sources);
    } catch {
      setScans([]); setPathways([]);
    }
  };
  useEffect(() => { load(); }, []);

  const review = async (row: Pathway, status: string) => {
    setBusy(row.id);
    try {
      const res = await api<{ status: string; reviewedBy: string }>(`/admin/transform/pathways/${row.id}`, { method: 'PATCH', body: { status } });
      setPathways((list) => (list || []).map((p) => (p.id === row.id ? { ...p, status: res.status, reviewedBy: res.reviewedBy } : p)));
      push(`${row.product} is now ${res.status}.`, 'success');
    } catch (err: any) {
      push(err.message, 'error');
    } finally { setBusy(null); }
  };

  const sourceCount = sources.reduce((sum, s) => sum + s.n, 0);

  return (
    <AdminPage
      title="AI Transform"
      sub="Every scan is logged, and a pathway can be withdrawn from the catalogue without deleting it. Withdrawing hides it from users immediately; the audit log records who did it."
    >
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ['Scans recorded', summary?.total],
          ['Unmatched scans', summary?.unmatched],
          ['Projects started', summary?.plans],
          ['Projects completed', summary?.completed],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-[5px] border border-line bg-white px-4 py-3">
            <p className="text-[10px] uppercase tracking-[0.09em] text-muted">{label}</p>
            <p className="num mt-1 font-display text-[22px] font-bold">{value ?? '—'}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-5">
        <AdminCard title="Catalogue review" action={<span className="text-[10.5px] text-muted">{sourceCount} sources attached</span>}>
          {!pathways ? <LoadingBlock /> : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Project</th><th>Material</th><th>Class</th><th>Started</th><th>Status</th><th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {pathways.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <p className="font-medium">{p.product}</p>
                        <p className="text-[10.5px] text-muted">{p.title}</p>
                      </td>
                      <td className="text-[11.5px]">{p.materialName}</td>
                      <td className="text-[11px]">
                        <span className="uppercase tracking-[0.06em]">{p.difficulty}</span>
                        <span className="block text-muted">{p.safety}</span>
                      </td>
                      <td className="num text-[11.5px]">{p.planCount}</td>
                      <td>
                        <Chip tone={p.status === 'published' ? 'brand' : p.status === 'flagged' ? 'rose' : 'amber'}>{p.status}</Chip>
                        {p.reviewedBy && <span className="mt-1 block text-[10px] text-muted">{p.reviewedBy}</span>}
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          {['published', 'draft', 'flagged'].map((s) => (
                            <button
                              key={s} type="button" disabled={busy === p.id || p.status === s}
                              onClick={() => review(p, s)}
                              className={`rounded-[4px] border px-2 py-1 text-[10.5px] capitalize ${p.status === s ? 'border-line bg-sand text-muted' : 'border-line bg-white hover:border-brand-700 hover:text-brand-700'}`}
                            >
                              {busy === p.id ? <Spinner size={10} /> : s}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>

        <AdminCard title="Recent scans" action={<span className="text-[10.5px] text-muted">Latest 40</span>}>
          {!scans ? <LoadingBlock /> : scans.length === 0 ? (
            <p className="px-4 py-6 text-center text-[11.5px] text-muted">No scans recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>When</th><th>User</th><th>Read as</th><th>Confidence</th><th>Condition</th><th>Method</th></tr>
                </thead>
                <tbody>
                  {scans.map((s) => (
                    <tr key={s.public_id}>
                      <td className="whitespace-nowrap text-[11px] text-muted">{dateTime(s.created_at)}</td>
                      <td className="text-[11.5px]">{s.user_name || 'Visitor'}</td>
                      <td className="text-[11.5px]">
                        {s.material_name || <span className="text-[#97233a]">not established</span>}
                        {s.subtype && <span className="block text-[10.5px] text-muted">{s.subtype}</span>}
                      </td>
                      <td className="num text-[11.5px]">{s.confidence != null ? `${s.confidence}%` : '—'}</td>
                      <td className="text-[11px] text-muted">{s.condition || '—'}</td>
                      <td className="text-[10.5px] text-muted">{s.method}{s.model ? ` · ${s.model}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      </div>
    </AdminPage>
  );
}
