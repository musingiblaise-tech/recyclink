import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { date, dateTime } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, Field, LoadingBlock, Modal, Spinner } from '../../components/ui';

type Row = {
  id: number; business_id: number; business_name: string; country: string; city: string; industry: string;
  verified: number; owner_name: string; owner_email: string; document_name: string; document_ref: string;
  notes: string; status: string; created_at: string; reviewed_at: string | null;
};

export default function AdminVerifications() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [decision, setDecision] = useState<{ row: Row; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<{ verifications: Row[] }>('/admin/verifications').then((res) => setRows(res.verifications)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!decision) return;
    setBusy(true);
    try {
      await api(`/admin/verifications/${decision.row.id}/decision`, {
        method: 'POST', body: { decision: decision.approve ? 'approve' : 'reject', note },
      });
      push(`Verification ${decision.approve ? 'approved' : 'rejected'}.`, 'success');
      setDecision(null); setNote(''); load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AdminPage title="Business verification" sub="Check the submitted reference against the business profile. A badge is only assigned after this review.">
      {!rows ? <LoadingBlock /> : (
        <div className="space-y-3">
          {rows.length === 0 && <p className="rounded-[5px] border border-line bg-white px-4 py-6 text-center text-[11.5px] text-muted">No verification requests.</p>}
          {rows.map((r) => (
            <AdminCard key={r.id} title={`Request #${r.id} · ${r.status}`} action={<Chip tone={r.status === 'pending' ? 'amber' : r.status === 'approved' ? 'brand' : 'rose'}>{r.status}</Chip>}>
              <div className="grid gap-4 p-4 sm:grid-cols-[1.4fr_1fr]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/businesses/${r.business_id}`} className="font-display text-[14px] font-bold hover:text-brand-700">{r.business_name}</Link>
                    {!!r.verified && <Chip tone="brand">verified</Chip>}
                  </div>
                  <p className="text-[10.5px] text-muted">{r.industry} · {r.city}, {r.country}</p>
                  <p className="mt-1 text-[10.5px] text-muted">Owner: {r.owner_name} · {r.owner_email}</p>

                  <dl className="mt-3 space-y-1 border-t border-line pt-2 text-[11px]">
                    <div className="flex justify-between gap-4"><dt className="text-muted">Document</dt><dd className="text-end font-medium">{r.document_name}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-muted">Reference</dt><dd className="text-end font-mono text-[10px]">{r.document_ref}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-muted">Submitted</dt><dd className="text-end">{dateTime(r.created_at)}</dd></div>
                    {r.reviewed_at && <div className="flex justify-between gap-4"><dt className="text-muted">Reviewed</dt><dd className="text-end">{date(r.reviewed_at)}</dd></div>}
                  </dl>
                  {r.notes && <p className="mt-2 rounded-[4px] bg-cream px-2.5 py-1.5 text-[10.5px] text-ink-2">{r.notes}</p>}
                </div>
                <div className="flex flex-col justify-end gap-2">
                  {r.status === 'pending' ? (
                    <>
                      <button type="button" className="btn btn-primary btn-sm justify-center" onClick={() => { setDecision({ row: r, approve: true }); setNote(''); }}>Approve verification</button>
                      <button type="button" className="btn btn-outline btn-sm justify-center" onClick={() => { setDecision({ row: r, approve: false }); setNote(''); }}>Reject with reason</button>
                    </>
                  ) : (
                    <p className="rounded-[4px] bg-cream px-3 py-2 text-[10.5px] text-muted">This request has been decided. Submitting again creates a new request.</p>
                  )}
                </div>
              </div>
            </AdminCard>
          ))}
        </div>
      )}

      <Modal open={!!decision} onClose={() => setDecision(null)} title={decision?.approve ? 'Approve verification' : 'Reject verification'} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setDecision(null)}>Cancel</button>
          <button type="button" className={`btn ${decision?.approve ? 'btn-primary' : 'btn-danger'}`} onClick={submit} disabled={busy}>{busy ? <Spinner size={13} /> : null} {decision?.approve ? 'Approve' : 'Reject'}</button>
        </>
      }>
        <p className="text-[12px] leading-relaxed text-ink-2">
          {decision?.approve
            ? `The verified badge will appear on ${decision?.row.business_name}. The owner is notified and the decision is written to the audit log.`
            : `The business will not receive a badge. The reason below is sent to the owner and recorded.`}
        </p>
        <Field label={decision?.approve ? 'Review note (optional)' : 'Reason (required)'} className="mt-3" required={!decision?.approve}>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="textarea" placeholder={decision?.approve ? 'Documents checked against the profile.' : 'The certificate number did not match the business name.'} />
        </Field>
      </Modal>
    </AdminPage>
  );
}
