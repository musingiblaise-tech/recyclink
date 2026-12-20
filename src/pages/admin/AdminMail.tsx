import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { dateTime } from '../../lib/format';
import { AdminCard, AdminPage } from './AdminLayout';
import { LoadingBlock } from '../../components/ui';

type Delivery = {
  id: number; to_email: string; subject: string; transport: string;
  status: 'sent' | 'failed' | 'console'; error: string | null; created_at: string;
};
type Payload = {
  transport: string; configured: boolean; deliveries: Delivery[];
  totals: { sent: number; console: number; failed: number };
};

const STATUS: Record<Delivery['status'], string> = {
  sent: 'bg-[#e8f3ec] text-[#1a7f3c]',
  console: 'bg-cream text-muted',
  failed: 'bg-[#fdeceb] text-[#b3261e]',
};

export default function AdminMail() {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    api<Payload>('/admin/mail?limit=100').then(setData).catch(() => setData(null));
  }, []);

  return (
    <AdminPage
      title="Mail"
      sub="Every message the platform tried to send, with the reason when one failed. A password reset that never arrives leaves somebody locked out, so failures are recorded here rather than printed to a log."
    >
      {!data ? <LoadingBlock /> : (
        <div className="space-y-5">
          <AdminCard title="Transport">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[12px]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Configured</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {data.transport === 'console' ? 'console (no provider)' : data.transport}
                  {data.configured && <span className="ml-2 rounded-full bg-[#e8f3ec] px-2 py-0.5 text-[10px] font-semibold text-[#1a7f3c]">live</span>}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Delivered</p>
                <p className="mt-0.5 num font-semibold text-ink">{data.totals.sent}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Failed</p>
                <p className={`mt-0.5 num font-semibold ${data.totals.failed ? 'text-[#b3261e]' : 'text-ink'}`}>{data.totals.failed}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Written to outbox</p>
                <p className="mt-0.5 num font-semibold text-ink">{data.totals.console}</p>
              </div>
            </div>
            {!data.configured && (
              <p className="mt-4 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
                No provider is set, so messages go to <code className="rounded bg-cream px-1 py-0.5 text-[10.5px]">server/data/outbox.log</code> and
                the reset link is also returned by the API for local testing. Set <code className="rounded bg-cream px-1 py-0.5 text-[10.5px]">MAIL_TRANSPORT</code>,
                <code className="ml-1 rounded bg-cream px-1 py-0.5 text-[10.5px]">MAIL_FROM</code> and the matching key to send real mail.
              </p>
            )}
          </AdminCard>

          <AdminCard title={`${data.deliveries.length} recent messages`}>
            {data.deliveries.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-muted">
                Nothing sent yet. A password reset or a new registration will appear here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Transport</th><th>Status</th><th>Reason</th></tr></thead>
                  <tbody>
                    {data.deliveries.map((d) => (
                      <tr key={d.id}>
                        <td className="whitespace-nowrap text-[11px] text-muted num">{dateTime(d.created_at)}</td>
                        <td className="text-[11.5px]">{d.to_email}</td>
                        <td className="text-[11.5px]">{d.subject}</td>
                        <td className="text-[11px] text-muted">{d.transport}</td>
                        <td>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS[d.status]}`}>{d.status}</span>
                        </td>
                        <td className="max-w-[280px] text-[10.5px] leading-snug text-[#b3261e]">{d.error || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </div>
      )}
    </AdminPage>
  );
}
