import crypto from 'node:crypto';
import { all, get, run, nowIso, tx } from './db.js';
import { uid, notify, audit } from './util.js';

/**
 * Payment modes. The mode is a deployment decision, never a request parameter:
 * a client must not be able to choose "record" and then claim it paid, nor
 * choose escrow and hand SUKURA custody of money it is not licensed to hold.
 *
 *   record      money moves outside the platform; the row proves what was agreed
 *   collection  the provider debits the buyer and pays the seller
 *   escrow      the provider debits the buyer, SUKURA holds, buyer releases
 */
export const MODES = ['record', 'collection', 'escrow'];

export const mode = () => {
  const configured = (process.env.PAYMENTS_MODE || 'record').toLowerCase();
  return MODES.includes(configured) ? configured : 'record';
};

export const provider = () => (process.env.PAYMENTS_PROVIDER || 'none').toLowerCase();

// Escrow means holding other people's money. That needs a licence, a refund
// policy and a dispute process, so it stays off until somebody turns it on
// deliberately and says they have those.
export const escrowEnabled = () =>
  process.env.PAYMENTS_ESCROW_ENABLED === 'true' && ['paypack', 'simulator'].includes(provider());

export const activeMode = () => {
  const wanted = mode();
  if (wanted === 'escrow' && !escrowEnabled()) return 'record';
  if (wanted !== 'record' && provider() === 'none') return 'record';
  return wanted;
};

export const config = () => ({
  mode: activeMode(),
  requestedMode: mode(),
  provider: provider(),
  escrowEnabled: escrowEnabled(),
  live: provider() === 'paypack',
  currency: 'RWF',
});

// A payment may only move along the edges drawn here. Anything else is a bug or
// an attack, and both deserve a 409 rather than a silent write.
const FLOW = {
  record: { recorded: ['settled'] },
  collection: {
    pending: ['processing', 'failed', 'cancelled'],
    processing: ['paid', 'failed', 'cancelled'],
    paid: ['refund_pending'],
    refund_pending: ['refunded'],
    failed: ['pending'],
    cancelled: [],
    refunded: [],
  },
  escrow: {
    pending: ['processing', 'held', 'failed', 'cancelled'],
    processing: ['held', 'failed', 'cancelled'],
    held: ['released', 'refund_pending'],
    refund_pending: ['refunded'],
    released: [],
    refunded: [],
    failed: ['pending'],
    cancelled: [],
  },
};

export const canMove = (payment, next) => (FLOW[payment.mode]?.[payment.status] || []).includes(next);

export function mapPayment(row, events = []) {
  if (!row) return null;
  return {
    publicId: row.public_id,
    mode: row.mode,
    provider: row.provider,
    status: row.status,
    amount: row.amount,
    currency: row.currency,
    payerPhone: row.payer_phone,
    instructions: row.instructions,
    payoutStatus: row.payout_status,
    payoutRef: row.payout_ref,
    releasedAt: row.released_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    events: events.map((e) => ({
      status: e.status, note: e.note, createdAt: e.created_at,
    })),
  };
}

export const paymentFor = (transactionId) => get('SELECT * FROM payments WHERE transaction_id = ?', transactionId);

export const paymentEvents = (paymentId) =>
  all('SELECT * FROM payment_events WHERE payment_id = ? ORDER BY created_at, id', paymentId);

function writeEvent(paymentId, status, { note = null, actorId = null, providerEventId = null, payload = null } = {}) {
  run(
    'INSERT INTO payment_events (payment_id, status, note, actor_id, provider_event_id, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    paymentId, status, note, actorId, providerEventId, payload ? JSON.stringify(payload).slice(0, 4000) : null, nowIso()
  );
}

/** Applies a state change, refusing anything the flow does not allow. */
export function move(payment, next, { actorId = null, note = null, providerEventId = null, payload = null, extra = null } = {}) {
  if (!canMove(payment, next)) {
    const err = new Error(`A ${payment.mode} payment in "${payment.status}" cannot move to "${next}".`);
    err.status = 409;
    throw err;
  }
  const now = nowIso();
  return tx(() => {
    const fields = ['status = ?', 'updated_at = ?'];
    const values = [next, now];
    if (extra) {
      for (const [column, value] of Object.entries(extra)) {
        fields.push(`${column} = ?`);
        values.push(value);
      }
    }
    run(`UPDATE payments SET ${fields.join(', ')} WHERE id = ?`, ...values, payment.id);
    writeEvent(payment.id, next, { note, actorId, providerEventId, payload });
    return get('SELECT * FROM payments WHERE id = ?', payment.id);
  });
}

const escrowCopy = (amount, currency) =>
  `SUKURA holds ${amount.toLocaleString('en-RW')} ${currency} until you confirm the material arrived as described. Release it from this page after delivery.`;

const collectionCopy = (payeeName) =>
  `The provider debits your mobile money account and pays ${payeeName} directly. SUKURA does not hold the money.`;

export async function createPayment({ transaction, buyer, seller, phone }) {
  const wanted = activeMode();
  const now = nowIso();
  const amount = Number(transaction.agreed_price);
  if (!Number.isFinite(amount) || amount <= 0) {
    const err = new Error('This transaction has no agreed price to pay.');
    err.status = 400;
    throw err;
  }

  let instructions = null;
  if (wanted === 'record') {
    instructions = 'Pay the seller directly by mobile money or bank transfer, then mark it settled here so both sides have a record.';
  } else if (wanted === 'escrow') {
    instructions = escrowCopy(amount, transaction.currency || 'RWF');
  } else {
    instructions = collectionCopy(seller.name);
  }

  const id = Number(run(
    `INSERT INTO payments (public_id, transaction_id, mode, provider, status, amount, currency, payer_id, payee_id,
                           payer_phone, instructions, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('pay_'), transaction.id, wanted, provider(), wanted === 'record' ? 'recorded' : 'pending',
    amount, transaction.currency || 'RWF', buyer.id, seller.id, phone || null, instructions, now, now
  ).lastInsertRowid);

  let payment = get('SELECT * FROM payments WHERE id = ?', id);
  writeEvent(id, payment.status, {
    actorId: buyer.id,
    note: wanted === 'record'
      ? 'Payment recorded. Nothing is collected by SUKURA.'
      : wanted === 'escrow' ? 'Escrow opened. Funds are held until the buyer releases them.' : 'Collection started.',
  });

  if (wanted !== 'record') {
    const charge = await startCharge(payment, { phone });
    if (!charge.ok) {
      payment = move(payment, 'failed', { note: charge.error, actorId: buyer.id });
      return { payment, error: charge.error };
    }
    if (charge.ref) {
      payment = tx(() => {
        run('UPDATE payments SET provider_ref = ?, updated_at = ? WHERE id = ?', charge.ref, nowIso(), id);
        return get('SELECT * FROM payments WHERE id = ?', id);
      });
    }
    payment = move(payment, 'processing', { note: `Sent to ${payment.provider} (${charge.ref || 'no reference'}).` });
  }
  return { payment, error: null };
}

// --- providers -------------------------------------------------------------

const tokenCache = { token: null, expiresAt: 0 };

async function paypackToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 30_000) return tokenCache.token;
  const res = await fetch(`${paypackBase()}/auth/agents/authorize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ client_id: process.env.PAYPACK_CLIENT_ID, client_secret: process.env.PAYPACK_CLIENT_SECRET }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Paypack auth failed (${res.status}).`);
  const data = await res.json();
  const ttl = Number(data.expires || 900) * 1000;
  tokenCache.token = data.access;
  tokenCache.expiresAt = Date.now() + ttl;
  return tokenCache.token;
}

const paypackBase = () => process.env.PAYPACK_BASE || 'https://payments.paypack.rw/api';

async function startCharge(payment, { phone }) {
  if (payment.provider === 'simulator') {
    return { ok: true, ref: uid('sim_') };
  }
  if (payment.provider !== 'paypack') {
    return { ok: false, error: `No payment provider is configured (PAYMENTS_PROVIDER=${payment.provider}).` };
  }
  if (!phone) return { ok: false, error: 'A mobile money number is required to collect payment.' };
  try {
    const token = await paypackToken();
    const res = await fetch(`${paypackBase()}/transactions/cashin`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        // Paypack caps this at 32 characters; the public id is unique per payment.
        'idempotency-key': payment.public_id.slice(0, 32),
        ...(process.env.PAYPACK_WEBHOOK_MODE ? { 'x-webhook-mode': process.env.PAYPACK_WEBHOOK_MODE } : {}),
      },
      body: JSON.stringify({ amount: Math.round(payment.amount), number: phone }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: body.message || `Paypack responded ${res.status}.` };
    return { ok: true, ref: body.ref || null };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'Paypack did not answer in time.' : err.message };
  }
}

/**
 * The authoritative status, asked of the provider rather than believed from a
 * webhook body. A forged webhook can then only make us ask a question.
 */
export async function fetchProviderStatus(payment) {
  if (payment.provider === 'simulator') return { ok: true, status: null, raw: null };
  if (payment.provider !== 'paypack' || !payment.provider_ref) {
    return { ok: false, error: 'This payment has no provider reference to check.' };
  }
  try {
    const token = await paypackToken();
    const res = await fetch(`${paypackBase()}/events?ref=${encodeURIComponent(payment.provider_ref)}&limit=1`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, error: `Paypack responded ${res.status} while checking the payment.` };
    const body = await res.json();
    const latest = (body.transactions || [])[0];
    return { ok: true, status: latest?.data?.status || null, eventId: latest?.event_id || null, raw: body };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'Paypack did not answer in time.' : err.message };
  }
}

/** Maps a provider status onto ours, given the payment's mode. */
export function mapProviderStatus(payment, status) {
  if (!status) return null;
  const s = String(status).toLowerCase();
  if (['successful', 'success', 'paid', 'completed'].includes(s)) {
    return payment.mode === 'escrow' ? 'held' : 'paid';
  }
  if (['failed', 'error', 'rejected'].includes(s)) return 'failed';
  return null;
}

export function verifyWebhookSignature(providerName, rawBody, signature) {
  if (providerName === 'paypack') {
    const secret = process.env.PAYPACK_WEBHOOK_SECRET;
    if (!secret || !signature || !rawBody) return false;
    // Paypack signs the raw body with HMAC-SHA256 and base64-encodes the digest.
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
    const a = Buffer.from(expected);
    const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (providerName === 'simulator') {
    // The simulator only exists outside production and is guarded there too.
    return process.env.NODE_ENV !== 'production';
  }
  return false;
}

/** Applies a confirmed provider result to a payment, idempotently. */
export function applyProviderResult(payment, next, { eventId = null, note = null, payload = null } = {}) {
  if (!next) return { payment, changed: false, reason: 'nothing to apply' };
  if (payment.status === next) return { payment, changed: false, reason: 'already applied' };
  if (!canMove(payment, next)) {
    return { payment, changed: false, reason: `a ${payment.mode} payment in "${payment.status}" cannot become "${next}"` };
  }
  if (eventId && get('SELECT id FROM payment_events WHERE payment_id = ? AND provider_event_id = ?', payment.id, eventId)) {
    return { payment, changed: false, reason: 'duplicate provider event' };
  }
  const updated = move(payment, next, { note: note || `Provider reported ${next}.`, providerEventId: eventId, payload });
  if (next === 'held' || next === 'paid') {
    notify(payment.payee_id, 'payment', next === 'held' ? 'Payment held in escrow' : 'Payment received',
      `${updated.amount.toLocaleString('en-RW')} ${updated.currency} for your transaction.`, '/transactions');
  }
  return { payment: updated, changed: true };
}

/** Release, refund and payout are ordinary moves with rules around them. */
export function releasePayment(payment, { actorId, note }) {
  const updated = move(payment, 'released', {
    actorId,
    note: note || 'Buyer confirmed delivery and released the funds.',
    extra: { released_at: nowIso(), payout_status: 'pending' },
  });
  notify(payment.payee_id, 'payment', 'Funds released',
    `${payment.amount.toLocaleString('en-RW')} ${payment.currency} released to you. Payout is queued.`, '/transactions');
  audit(actorId, 'payment.release', 'payment', payment.id, { amount: payment.amount }, null);
  return updated;
}

export function requestRefund(payment, { actorId, note }) {
  const updated = move(payment, 'refund_pending', { actorId, note });
  notify(payment.payee_id, 'payment', 'Refund requested', note || 'A refund was requested on this payment.', '/transactions');
  audit(actorId, 'payment.refund_requested', 'payment', payment.id, { note }, null);
  return updated;
}

export function completeRefund(payment, { actorId, note, ref }) {
  const updated = move(payment, 'refunded', { actorId, note, extra: { payout_status: 'none' } });
  notify(payment.payer_id, 'payment', 'Refund completed',
    `${payment.amount.toLocaleString('en-RW')} ${payment.currency} refunded. ${ref ? `Provider reference ${ref}.` : ''}`, '/transactions');
  audit(actorId, 'payment.refunded', 'payment', payment.id, { note, ref }, null);
  return updated;
}
