import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, HandCoins, Info, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../lib/toast';
import { dateTime, money } from '../lib/format';
import { Chip, Field, Spinner } from './ui';

export type PaymentConfig = {
  mode: 'record' | 'collection' | 'escrow';
  requestedMode: string;
  provider: string;
  escrowEnabled: boolean;
  live: boolean;
  currency: string;
};

export type Payment = {
  publicId: string;
  mode: 'record' | 'collection' | 'escrow';
  provider: string;
  status: string;
  amount: number;
  currency: string;
  payerPhone: string | null;
  instructions: string | null;
  payoutStatus: 'none' | 'pending' | 'paid';
  payoutRef: string | null;
  releasedAt: string | null;
  createdAt: string;
  updatedAt: string;
  events: { status: string; note: string | null; createdAt: string }[];
};

const LABEL: Record<string, string> = {
  recorded: 'Recorded',
  settled: 'Settled outside SUKURA',
  pending: 'Awaiting payment',
  processing: 'Waiting for the provider',
  paid: 'Paid to the seller',
  held: 'Held by SUKURA',
  released: 'Released to the seller',
  refund_pending: 'Refund requested',
  refunded: 'Refunded',
  failed: 'Payment failed',
  cancelled: 'Cancelled',
};

const TONE: Record<string, 'brand' | 'amber' | 'rose' | 'default'> = {
  recorded: 'default', settled: 'brand', pending: 'amber', processing: 'amber',
  paid: 'brand', held: 'brand', released: 'brand', refund_pending: 'amber',
  refunded: 'default', failed: 'rose', cancelled: 'default',
};

const MODE_TITLE = {
  record: 'Payment is recorded, not collected',
  collection: 'Payment goes straight to the seller',
  escrow: 'SUKURA holds the money until delivery',
};

const MODE_BODY = {
  record: 'Agree the method directly — mobile money, bank transfer or cash — then record it here so both sides have the same version of what was paid.',
  collection: 'The provider debits the buyer and pays the seller. SUKURA never holds the funds.',
  escrow: 'The provider debits the buyer and SUKURA holds the amount. The buyer releases it once the material arrives as described.',
};

export function PaymentPanel({
  payment, config, transactionStatus, viewerRole, transactionId, onChange,
}: {
  payment: Payment | null;
  config: PaymentConfig;
  transactionStatus: string;
  viewerRole: 'buyer' | 'seller' | 'admin';
  transactionId: string;
  onChange: () => void;
}) {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [showRefund, setShowRefund] = useState(false);
  const [settleNote, setSettleNote] = useState('');

  const act = async (key: string, path: string, body?: unknown, message?: string) => {
    setBusy(key);
    try {
      await api(path, { method: 'POST', body });
      if (message) push(message, 'success');
      onChange();
    } catch (err: any) {
      push(err.message, 'error');
    } finally { setBusy(null); }
  };

  const openForPayment = ['agreement', 'confirmed'].includes(transactionStatus);
  const canRelease = payment?.mode === 'escrow' && payment.status === 'held' && viewerRole === 'buyer'
    && ['delivered', 'completed'].includes(transactionStatus);
  const canRequestRefund = payment && ['paid', 'held'].includes(payment.status);
  const isSimulator = payment?.provider === 'simulator' || config.provider === 'simulator';

  return (
    <section className="rounded-[7px] border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <div className="flex items-center gap-2">
          <Wallet size={15} className="text-brand-700" />
          <h2 className="font-display text-[14px] font-bold">Payment</h2>
          {payment && <Chip tone={TONE[payment.status] || 'default'}>{LABEL[payment.status] || payment.status}</Chip>}
        </div>
        {payment && <span className="num text-[13px] font-semibold">{money(payment.amount, payment.currency)}</span>}
      </header>

      <div className="px-5 py-4">
        {/* What this deployment does with money, said before any button. */}
        <div className="flex gap-2.5 rounded-[4px] bg-cream px-3 py-2.5">
          {config.mode === 'record' ? <Info size={14} className="mt-0.5 shrink-0 text-muted" />
            : config.mode === 'escrow' ? <ShieldCheck size={14} className="mt-0.5 shrink-0 text-brand-700" />
              : <HandCoins size={14} className="mt-0.5 shrink-0 text-brand-700" />}
          <div>
            <p className="text-[11.5px] font-semibold">{MODE_TITLE[config.mode]}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{MODE_BODY[config.mode]}</p>
            {!config.live && config.mode !== 'record' && (
              <p className="mt-1 text-[10.5px] font-medium text-[#8a5a00]">
                This deployment is using the test provider. No money moves.
              </p>
            )}
          </div>
        </div>

        {!payment && (
          <div className="mt-4">
            {viewerRole === 'buyer' && openForPayment ? (
              config.mode === 'record' ? (
                <p className="text-[12px] leading-relaxed text-muted">
                  Nothing is due through SUKURA. Pay the seller directly, then record it here so the trade has a payment entry.
                </p>
              ) : (
                <div className="max-w-[320px]">
                  <Field label="Mobile money number" hint="The number the provider should debit.">
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="07…" inputMode="tel" />
                  </Field>
                </div>
              )
            ) : (
              <p className="text-[12px] text-muted">
                {viewerRole === 'seller'
                  ? 'The buyer has not started the payment yet.'
                  : 'No payment has been started on this transaction.'}
              </p>
            )}
            {viewerRole === 'buyer' && openForPayment && (
              <button
                type="button"
                disabled={busy === 'create' || (config.mode !== 'record' && phone.trim().length < 9)}
                onClick={() => act('create', '/payments', { transactionId, phone: phone.trim() || undefined },
                  config.mode === 'record' ? 'Payment record created.' : 'Payment started.')}
                className="btn btn-primary btn-sm mt-3"
              >
                {busy === 'create' ? <Spinner size={12} /> : null}
                {config.mode === 'record' ? 'Create payment record' : `Pay ${config.mode === 'escrow' ? 'into escrow' : 'the seller'}`}
              </button>
            )}
          </div>
        )}

        {payment && (
          <>
            {payment.instructions && (
              <p className="mt-4 text-[12px] leading-relaxed text-ink-2">{payment.instructions}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {payment.mode === 'record' && payment.status === 'recorded' && viewerRole === 'buyer' && (
                <>
                  <input
                    value={settleNote}
                    onChange={(e) => setSettleNote(e.target.value)}
                    className="input h-8 max-w-[260px] py-0 text-[11.5px]"
                    placeholder="Reference, e.g. MoMo 882341"
                    aria-label="Payment reference"
                  />
                  <button type="button" disabled={busy === 'settle'} className="btn btn-primary btn-sm"
                    onClick={() => act('settle', `/payments/${payment.publicId}/settle`, { note: settleNote.trim() }, 'Marked as settled.')}>
                    {busy === 'settle' ? <Spinner size={12} /> : null} Mark as settled
                  </button>
                </>
              )}

              {canRelease && (
                <button type="button" disabled={busy === 'release'} className="btn btn-primary btn-sm"
                  onClick={() => act('release', `/payments/${payment.publicId}/release`, {}, 'Funds released to the seller.')}>
                  {busy === 'release' ? <Spinner size={12} /> : null} Release the funds
                </button>
              )}

              {payment.mode === 'escrow' && payment.status === 'held' && viewerRole === 'buyer'
                && !['delivered', 'completed'].includes(transactionStatus) && (
                  <p className="flex items-start gap-1.5 text-[11px] text-muted">
                    <Clock3 size={13} className="mt-0.5 shrink-0" />
                    Release becomes available once the transaction is marked delivered.
                  </p>
                )}

              {isSimulator && ['pending', 'processing'].includes(payment.status) && (
                <div className="flex items-center gap-2 rounded-[4px] border border-dashed border-line-2 px-2.5 py-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Test provider</span>
                  <button type="button" disabled={busy === 'sim-ok'} className="btn btn-quiet btn-sm border border-line"
                    onClick={() => act('sim-ok', `/payments/${payment.publicId}/simulate`, { outcome: 'success' }, 'Simulated a successful payment.')}>
                    {busy === 'sim-ok' ? <Spinner size={12} /> : null} Succeed
                  </button>
                  <button type="button" disabled={busy === 'sim-fail'} className="btn btn-quiet btn-sm border border-line"
                    onClick={() => act('sim-fail', `/payments/${payment.publicId}/simulate`, { outcome: 'failure' }, 'Simulated a failed payment.')}>
                    Fail
                  </button>
                </div>
              )}

              {canRequestRefund && !showRefund && (
                <button type="button" onClick={() => setShowRefund(true)} className="btn btn-quiet btn-sm border border-line">
                  Request a refund
                </button>
              )}
            </div>

            {showRefund && canRequestRefund && (
              <div className="mt-3 rounded-[4px] border border-line p-3">
                <p className="text-[11.5px] font-semibold">Why is a refund needed?</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  An administrator reviews this and moves the money. A refund is not automatic.
                </p>
                <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} rows={2} className="textarea mt-2"
                  placeholder="Material did not match the listing, quantity short, delivery never arrived…" maxLength={400} />
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy === 'refund' || refundReason.trim().length < 10} className="btn btn-primary btn-sm"
                    onClick={() => act('refund', `/payments/${payment.publicId}/refund`, { reason: refundReason.trim() }, 'Refund requested.')}>
                    {busy === 'refund' ? <Spinner size={12} /> : null} Send request
                  </button>
                  <button type="button" onClick={() => setShowRefund(false)} className="btn btn-quiet btn-sm">Cancel</button>
                </div>
              </div>
            )}

            {payment.status === 'refund_pending' && (
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted">
                <AlertCircle size={13} className="mt-0.5 shrink-0" />
                Waiting for an administrator to complete the refund. The provider or bank reference is recorded when it is done.
              </p>
            )}

            {payment.mode === 'escrow' && payment.status === 'released' && (
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-brand-700" />
                {payment.payoutStatus === 'paid'
                  ? `Paid out to the seller${payment.payoutRef ? ` — reference ${payment.payoutRef}` : ''}.`
                  : 'Released. The payout to the seller is queued and its reference appears here once sent.'}
              </p>
            )}

            <ol className="mt-4 space-y-0 border-t border-line pt-3">
              {payment.events.map((e, i) => (
                <li key={`${e.status}-${i}`} className="relative flex gap-2.5 pb-3 last:pb-0">
                  {i < payment.events.length - 1 && <span className="absolute start-[5px] top-3 h-full w-px bg-line" />}
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${i === payment.events.length - 1 ? 'bg-brand-600' : 'bg-line-2'}`} />
                  <div>
                    <p className="text-[11.5px] font-medium">{LABEL[e.status] || e.status}</p>
                    {e.note && <p className="text-[10.5px] leading-relaxed text-muted">{e.note}</p>}
                    <p className="text-[10px] text-muted num">{dateTime(e.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
