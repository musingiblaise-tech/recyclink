import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { dateTime } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, Field, LoadingBlock, Modal, Spinner } from '../../components/ui';

type Row = {
  id: number; target_type: string; target_id: number; reason: string; details: string;
  status: string; created_at: string; reporter: string; resolution_note: string | null;
};

export default function AdminReports() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [action, setAction] = useState<{ row: Row; type: 'remove_content' | 'dismiss' } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<{ reports: Row[] }>('/admin/reports').then((res) => setRows(res.reports)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!action) return;
    setBusy(true);
    try {
      await api(`/admin/reports/${action.row.id}/resolve`, { method: 'POST', body: { action: action.type, note } });
      push('Report resolved.', 'success');
      setAction(null); setNote(''); load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AdminPage title="Reports" sub="Reports are raised by users. Removing content deletes the listing or reel and notifies its owner.">
      <AdminCard title="All reports">
        {!rows ? <LoadingBlock /> : rows.length === 0 ? <p className="px-4 py-6 text-center text-[11.5px] text-muted">No reports.</p> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Target</th><th>Reason</th><th>Details</th><th>Reporter</th><th>Status</th><th>Raised</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="text-[10.5px] capitalize">{r.target_type} #{r.target_id}</td>
                    <td className="text-[11px] font-medium">{r.reason}</td>
                    <td className="max-w-[260px] text-[10.5px] text-muted">{r.details || '—'}</td>
                    <td className="text-[10.5px]">{r.reporter || 'unknown'}</td>
                    <td><Chip tone={r.status === 'open' ? 'amber' : 'brand'}>{r.status}</Chip></td>
                    <td className="text-[10px] text-muted">{dateTime(r.created_at)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {r.status === 'open' ? (
                          <>
                            <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setAction({ row: r, type: 'dismiss' }); setNote(''); }}>Dismiss</button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => { setAction({ row: r, type: 'remove_content' }); setNote(''); }}>Remove</button>
                          </>
                        ) : <span className="text-[10px] text-muted">{r.resolution_note}</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <Modal open={!!action} onClose={() => setAction(null)} title={action?.type === 'remove_content' ? 'Remove reported content' : 'Dismiss report'} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setAction(null)}>Cancel</button>
          <button type="button" className={`btn ${action?.type === 'remove_content' ? 'btn-danger' : 'btn-primary'}`} onClick={submit} disabled={busy}>{busy ? <Spinner size={13} /> : null} Confirm</button>
        </>
      }>
        <p className="text-[12px] leading-relaxed text-ink-2">
          {action?.type === 'remove_content'
            ? 'The content will be deleted and the owner notified. This cannot be undone.'
            : 'The report will be closed without changing the content. The decision is recorded.'}
        </p>
        <Field label="Decision note" className="mt-3" hint="Visible in the audit log.">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="textarea" />
        </Field>
      </Modal>
    </AdminPage>
  );
}
