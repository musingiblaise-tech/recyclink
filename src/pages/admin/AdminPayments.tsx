import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { dateTime, money } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { AdminCard, AdminPage } from './AdminLayout';
import { Chip, LoadingBlock, Modal, Spinner } from '../../components/ui';

type Config = { mode: string; requestedMode: string; provider: string; escrowEnabled: boolean; live: boolean };
type Row = {
  publicId: string; mode: string; provider: string; status: string; amount: number; currency: string;
  payoutStatus: string; payoutRef: string | null; updatedAt: string;
  transactionPublicId: string; transactionStatus: string; listingTitle: string;
  payerName: string; payeeName: string;
};
type Payload = {
  config: Config;
  payments: Row[];
  totals: { held: number; pendingRefund: number; payoutDue: number; failed: number };
};

const LABEL: Record<string, string> = {
  recorded: 'Recorded', settled: 'Settled', pending: 'Awaiting payment', processing: 'Processing',
  paid: 'Paid', held: 'Held', released: 'Released', refund_pending: 'Refund requested',
  refunded: 'Refunded', failed: 'Failed', cancelled: 'Cancelled',
};

export default function AdminPayments() {
  const { push } = useToast();
  const [data, setData] = useState<Payload | null>(null);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [refund, setRefund] = useState<{ row: Row; reference: string; note: string } | null>(null);
  const [payout, setPayout] = useState<{ row: Row; reference: string } | null>(null);

  const load = () => {
    api<Payload>(`/admin/payments${filter ? `?status=${filter}` : ''}`).then(setData).catch(() => setData(null));
  };
  useEffect(load, [filter]);

  const act = async (key: string, path: string, body?: unknown, message?: string) => {
    setBusy(key);
    try {
      await api(path, { method: 'POST', body });
      if (message) push(message, 'success');
      load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(null); }
  };

  return (
    <AdminPage
      title="Payments"
      sub="What money moved, who holds it and what still needs a human. A payment is never marked paid because a webhook said so — the provider is asked for the status first."
      actions={
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="select h-8 w-auto py-0 text-[11px]" aria-label="Status filter">
          <option value="">All statuses</option>
          {['recorded', 'pending', 'processing', 'paid', 'held', 'released', 'refund_pending', 'refunded', 'failed'].map((s) => (
            <option key={s} value={s}>{LABEL[s]}</option>
          ))}
        </select>
      }
    >
      {!data ? <LoadingBlock /> : (
        <div className="space-y-5">
          <AdminCard title="Deployment">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[12px]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Mode</p>
                <p className="mt-0.5 font-semibold text-ink">{data.config.mode}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Provider</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {data.config.provider}
                  <span className={`ms-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${data.config.live ? 'bg-[#e8f3ec] text-[#1a7f3c]' : 'bg-cream text-muted'}`}>
                    {data.config.live ? 'live' : 'no real money'}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Held in escrow</p>
                <p className="mt-0.5 num font-semibold text-ink">{data.totals.held}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Refunds waiting</p>
                <p className={`mt-0.5 num font-semibold ${data.totals.pendingRefund ? 'text-[#8a5a00]' : 'text-ink'}`}>{data.totals.pendingRefund}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Payouts due</p>
                <p className={`mt-0.5 num font-semibold ${data.totals.payoutDue ? 'text-[#8a5a00]' : 'text-ink'}`}>{data.totals.payoutDue}</p>
              </div>
            </div>
            {data.config.requestedMode === 'escrow' && !data.config.escrowEnabled && (
              <p className="mt-4 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
                Escrow was requested but is not enabled, so payments fall back to record-only. Escrow needs
                <code className="mx-1 rounded bg-cream px-1 py-0.5 text-[10.5px]">PAYMENTS_ESCROW_ENABLED=true</code>
                and a licence to hold customer funds.
              </p>
            )}
          </AdminCard>

          <AdminCard title={`${data.payments.length} payments`}>
            {data.payments.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-muted">No payments match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th>Updated</th><th>Transaction</th><th>Amount</th><th>Mode</th><th>Status</th><th>Payer → Payee</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {data.payments.map((row) => (
                      <tr key={row.publicId}>
                        <td className="whitespace-nowrap text-[11px] text-muted num">{dateTime(row.updatedAt)}</td>
                        <td className="max-w-[220px]">
                          <Link to={`/transactions/${row.transactionPublicId}`} className="text-[11.5px] font-medium hover:text-brand-700">{row.listingTitle}</Link>
                          <p className="text-[10px] text-muted">{row.transactionStatus.replace(/_/g, ' ')}</p>
                        </td>
                        <td className="whitespace-nowrap text-[11.5px] font-semibold num">{money(row.amount, row.currency)}</td>
                        <td className="text-[11px] text-muted">{row.mode}</td>
                        <td>
                          <Chip tone={row.status === 'failed' ? 'rose' : row.status === 'refund_pending' || row.status === 'pending' ? 'amber' : row.status === 'held' ? 'brand' : 'default'}>
                            {LABEL[row.status] || row.status}
                          </Chip>
                        </td>
                        <td className="text-[11px] text-muted">{row.payerName} → {row.payeeName}</td>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {row.status === 'refund_pending' && (
                              <button type="button" onClick={() => setRefund({ row, reference: '', note: '' })} className="btn btn-quiet btn-sm border border-line">
                                Complete refund
                              </button>
                            )}
                            {row.status === 'released' && row.payoutStatus === 'pending' && (
                              <button type="button" onClick={() => setPayout({ row, reference: '' })} className="btn btn-quiet btn-sm border border-line">
                                Record payout
                              </button>
                            )}
                            {row.provider === 'paypack' && ['pending', 'processing'].includes(row.status) && (
                              <button
                                type="button"
                                title="Ask the provider for the current status"
                                disabled={busy === `refresh-${row.publicId}`}
                                onClick={() => act(`refresh-${row.publicId}`, `/admin/payments/${row.publicId}/refresh`, {}, 'Checked with the provider.')}
                                className="btn btn-quiet btn-sm border border-line"
                              >
                                {busy === `refresh-${row.publicId}` ? <Spinner size={11} /> : <RefreshCw size={11} />}
                              </button>
                            )}
                            {row.status === 'released' && row.payoutStatus === 'paid' && (
                              <span className="text-[10.5px] text-muted num">{row.payoutRef}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </div>
      )}

      {refund && (
        <Modal open title="Complete the refund" onClose={() => setRefund(null)}>
          <p className="text-[11.5px] leading-relaxed text-muted">
            Send {money(refund.row.amount, refund.row.currency)} back to {refund.row.payerName} through the provider or your bank,
            then record the reference here. This is the record of a transfer you made, not the transfer itself.
          </p>
          <div className="mt-3 space-y-3">
            <input value={refund.reference} onChange={(e) => setRefund({ ...refund, reference: e.target.value })} className="input"
              placeholder="Provider or bank reference" aria-label="Refund reference" />
            <textarea value={refund.note} onChange={(e) => setRefund({ ...refund, note: e.target.value })} rows={2} className="textarea"
              placeholder="Anything the record should carry" maxLength={400} />
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={!refund.reference.trim() || busy === 'refund'}
              onClick={() => act('refund', `/payments/${refund.row.publicId}/refund/complete`, { reference: refund.reference.trim(), note: refund.note }, 'Refund recorded.').then(() => setRefund(null))}
              className="btn btn-primary btn-sm"
            >
              {busy === 'refund' ? <Spinner size={12} /> : null} Record refund
            </button>
            <button type="button" onClick={() => setRefund(null)} className="btn btn-quiet btn-sm">Cancel</button>
          </div>
        </Modal>
      )}

      {payout && (
        <Modal open title="Record the payout" onClose={() => setPayout(null)}>
          <p className="text-[11.5px] leading-relaxed text-muted">
            Send {money(payout.row.amount, payout.row.currency)} to {payout.row.payeeName}, then record the reference.
          </p>
          <input value={payout.reference} onChange={(e) => setPayout({ ...payout, reference: e.target.value })} className="input mt-3"
            placeholder="Transfer reference" aria-label="Payout reference" />
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={!payout.reference.trim() || busy === 'payout'}
              onClick={() => act('payout', `/payments/${payout.row.publicId}/payout`, { reference: payout.reference.trim() }, 'Payout recorded.').then(() => setPayout(null))}
              className="btn btn-primary btn-sm"
            >
              {busy === 'payout' ? <Spinner size={12} /> : null} Record payout
            </button>
            <button type="button" onClick={() => setPayout(null)} className="btn btn-quiet btn-sm">Cancel</button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
