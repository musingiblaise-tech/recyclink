import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { LoadingBlock } from '../../components/ui';

type Log = { id: number; actor: string | null; action: string; entity: string; entity_id: number | null; meta: string | null; ip: string | null; created_at: string };

export default function AdminAudit() {
  const [rows, setRows] = useState<Log[] | null>(null);
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    setRows(null);
    api<{ logs: Log[] }>(`/admin/audit?limit=${limit}`).then((res) => setRows(res.logs)).catch(() => setRows([]));
  }, [limit]);

  return (
    <AdminPage
      title="Audit log"
      sub="Every administrative action is recorded with the actor, entity and timestamp. This log is append-only through the application."
      actions={
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="select h-8 w-auto py-0 text-[11px]" aria-label="Rows">
          {[100, 250, 500].map((n) => <option key={n} value={n}>Last {n}</option>)}
        </select>
      }
    >
      <AdminCard title={`${rows?.length ?? 0} entries`}>
        {!rows ? <LoadingBlock /> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th><th>IP</th></tr></thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-[10px] text-muted">{dateTime(l.created_at)}</td>
                    <td className="text-[10.5px]">{l.actor || 'system'}</td>
                    <td className="font-mono text-[10px] font-medium">{l.action}</td>
                    <td className="text-[10.5px]">{l.entity}{l.entity_id ? ` #${l.entity_id}` : ''}</td>
                    <td className="max-w-[280px] truncate font-mono text-[9.5px] text-muted">{l.meta || '—'}</td>
                    <td className="font-mono text-[9.5px] text-muted">{l.ip || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </AdminPage>
  );
}
