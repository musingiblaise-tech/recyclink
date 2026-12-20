import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth, requireAdmin, rateLimit } from '../lib/auth.js';
import { uid, str, audit, notify } from '../lib/util.js';
import {
  config, paymentFor, paymentEvents, mapPayment, createPayment, move,
  fetchProviderStatus, mapProviderStatus, verifyWebhookSignature, applyProviderResult,
  releasePayment, requestRefund, completeRefund, activeMode,
} from '../lib/payments.js';

const router = Router();

const TX_SELECT = `
  SELECT t.*, l.title AS listing_title, l.public_id AS listing_public_id,
         bu.name AS buyer_name, se.name AS seller_name
  FROM transactions t JOIN listings l ON l.id = t.listing_id
  JOIN users bu ON bu.id = t.buyer_id JOIN users se ON se.id = t.seller_id`;

function loadPayment(publicId) {
  const payment = get('SELECT * FROM payments WHERE public_id = ?', publicId);
  if (!payment) return null;
  const transaction = get(`${TX_SELECT} WHERE t.id = ?`, payment.transaction_id);
  return { payment, transaction };
}

const isParty = (payment, user) => payment.payer_id === user.id || payment.payee_id === user.id;

const shape = (payment) => mapPayment(payment, paymentEvents(payment.id));

router.get('/config', (_req, res) => {
  res.json(config());
});

router.post('/', requireAuth, async (req, res) => {
  const user = currentUser(req);
  if (!rateLimit(`pay:${user.id}`, 10, 3600_000)) {
    return res.status(429).json({ error: 'Too many payment attempts. Try again later.' });
  }
  const transaction = get(`${TX_SELECT} WHERE t.public_id = ?`, str(req.body.transactionId, 60));
  if (!transaction) return res.status(404).json({ error: 'Transaction not found.' });
  if (transaction.buyer_id !== user.id) {
    return res.status(403).json({ error: 'Only the buyer on a transaction can start the payment.' });
  }
  if (!['agreement', 'confirmed'].includes(transaction.status)) {
    return res.status(409).json({ error: `A transaction that is "${transaction.status.replace(/_/g, ' ')}" is not open for payment.` });
  }
  const existing = paymentFor(transaction.id);
  if (existing) return res.status(409).json({ error: 'This transaction already has a payment record.', payment: shape(existing) });

  const seller = get('SELECT id, name FROM users WHERE id = ?', transaction.seller_id);
  try {
    const { payment, error } = await createPayment({
      transaction, buyer: user, seller, phone: str(req.body.phone, 20) || null,
    });
    if (error) {
      return res.status(502).json({ error, payment: shape(get('SELECT * FROM payments WHERE id = ?', payment.id)) });
    }
    notify(transaction.seller_id, 'payment', 'Payment started',
      `${user.name} started a payment of ${payment.amount.toLocaleString('en-RW')} ${payment.currency} (${payment.mode}).`,
      `/transactions/${transaction.public_id}`);
    audit(user.id, 'payment.create', 'payment', payment.id, { mode: payment.mode, amount: payment.amount }, req.ip);
    res.status(201).json({ payment: shape(payment), mode: activeMode() });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/mine', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(
    `SELECT p.*, t.public_id AS transaction_public_id, t.status AS transaction_status, l.title AS listing_title
     FROM payments p JOIN transactions t ON t.id = p.transaction_id JOIN listings l ON l.id = t.listing_id
     WHERE p.payer_id = ? OR p.payee_id = ? ORDER BY p.updated_at DESC`,
    user.id, user.id
  );
  res.json({
    config: config(),
    payments: rows.map((row) => ({
      ...shape(row),
      transactionPublicId: row.transaction_public_id,
      transactionStatus: row.transaction_status,
      listingTitle: row.listing_title,
      role: row.payer_id === user.id ? 'payer' : 'payee',
    })),
  });
});

router.get('/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  if (!isParty(found.payment, user) && user.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have access to this payment.' });
  }
  res.json({ payment: shape(found.payment), config: config() });
});

// Record mode has nothing to collect: the buyer marks the transfer they made
// outside the platform, and the seller sees the same record.
router.post('/:publicId/settle', requireAuth, (req, res) => {
  const user = currentUser(req);
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment } = found;
  if (payment.payer_id !== user.id) return res.status(403).json({ error: 'Only the buyer can mark this payment as settled.' });
  if (payment.mode !== 'record') return res.status(409).json({ error: 'This payment is collected by the provider, not recorded by hand.' });
  try {
    const updated = move(payment, 'settled', {
      actorId: user.id,
      note: str(req.body.note, 300) || 'Buyer recorded the transfer as complete.',
    });
    notify(payment.payee_id, 'payment', 'Payment marked settled',
      `${user.name} recorded the payment for ${found.transaction.listing_title} as settled.`, `/transactions/${found.transaction.public_id}`);
    audit(user.id, 'payment.settled', 'payment', payment.id, null, req.ip);
    res.json({ payment: shape(updated) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Stands in for the provider's callback while PAYMENTS_PROVIDER=simulator.
router.post('/:publicId/simulate', requireAuth, (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Not available.' });
  const user = currentUser(req);
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment } = found;
  if (payment.provider !== 'simulator') return res.status(404).json({ error: 'Not available.' });
  if (payment.payer_id !== user.id && user.role !== 'admin') {
    return res.status(403).json({ error: 'Only the buyer can settle this payment.' });
  }
  const outcome = req.body.outcome === 'failure' ? 'failed' : 'success';
  const next = outcome === 'failure' ? 'failed' : (payment.mode === 'escrow' ? 'held' : 'paid');
  try {
    const result = applyProviderResult(payment, next, {
      eventId: uid('sim_evt_'),
      note: outcome === 'failure' ? 'Simulated provider failure.' : 'Simulated provider confirmation.',
    });
    const updated = result.payment;
    res.json({ payment: shape(updated), applied: result.changed, reason: result.reason || null });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// The buyer, and only the buyer, decides the material arrived as described.
router.post('/:publicId/release', requireAuth, (req, res) => {
  const user = currentUser(req);
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment, transaction } = found;
  if (payment.mode !== 'escrow') return res.status(409).json({ error: 'Only escrow payments are released.' });
  if (payment.payer_id !== user.id) return res.status(403).json({ error: 'Only the buyer who paid can release the funds.' });
  if (payment.status !== 'held') return res.status(409).json({ error: `Funds are "${payment.status}", not held.` });
  if (!['delivered', 'completed'].includes(transaction.status)) {
    return res.status(409).json({ error: 'Mark the delivery as received on the transaction before releasing the funds.' });
  }
  const updated = releasePayment(payment, { actorId: user.id, note: str(req.body.note, 300) });
  res.json({ payment: shape(updated) });
});

// Either party can ask for a refund; an administrator moves the money.
router.post('/:publicId/refund', requireAuth, (req, res) => {
  const user = currentUser(req);
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment } = found;
  if (!isParty(payment, user) && user.role !== 'admin') return res.status(403).json({ error: 'You do not have access to this payment.' });
  const reason = str(req.body.reason, 400);
  if (reason.length < 10) return res.status(400).json({ error: 'Explain why the refund is needed (at least 10 characters).', field: 'reason' });
  try {
    const updated = requestRefund(payment, { actorId: user.id, note: reason });
    res.json({ payment: shape(updated) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// --- administration --------------------------------------------------------

router.post('/:publicId/refund/complete', requireAuth, requireAdmin, (req, res) => {
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment } = found;
  if (payment.status !== 'refund_pending') return res.status(409).json({ error: 'There is no refund waiting on this payment.' });
  const ref = str(req.body.reference, 120);
  if (!ref) return res.status(400).json({ error: 'Record the provider or bank reference for the refund.', field: 'reference' });
  try {
    const updated = completeRefund(payment, { actorId: currentUser(req).id, note: str(req.body.note, 400), ref });
    res.json({ payment: shape(updated) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/:publicId/payout', requireAuth, requireAdmin, (req, res) => {
  const found = loadPayment(req.params.publicId);
  if (!found) return res.status(404).json({ error: 'Payment not found.' });
  const { payment } = found;
  if (payment.status !== 'released') return res.status(409).json({ error: 'Only released escrow funds are paid out.' });
  if (payment.payout_status === 'paid') return res.status(409).json({ error: 'This payout is already recorded as paid.' });
  const ref = str(req.body.reference, 120);
  if (!ref) return res.status(400).json({ error: 'Record the transfer reference for the payout.', field: 'reference' });
  run('UPDATE payments SET payout_status = ?, payout_ref = ?, updated_at = ? WHERE id = ?', 'paid', ref, nowIso(), payment.id);
  notify(payment.payee_id, 'payment', 'Payout sent',
    `${payment.amount.toLocaleString('en-RW')} ${payment.currency} was sent to you. Reference ${ref}.`, '/transactions');
  audit(currentUser(req).id, 'payment.payout', 'payment', payment.id, { ref }, req.ip);
  res.json({ payment: shape(get('SELECT * FROM payments WHERE id = ?', payment.id)) });
});

// --- provider callback -----------------------------------------------------

// No session here: the provider is not a user. Authenticity comes from the
// signature, and the amount is never taken from the body — the status is
// re-read from the provider before anything moves.
router.post('/webhook/:provider', async (req, res) => {
  const name = String(req.params.provider || '').toLowerCase();
  const raw = req.rawBody || Buffer.from('');
  const signature = req.get('x-paypack-signature') || req.get('x-sukura-signature') || '';
  if (!verifyWebhookSignature(name, raw, signature)) {
    return res.status(401).json({ error: 'Signature check failed.' });
  }
  const body = req.body || {};
  const data = body.data && typeof body.data === 'object' ? body.data : body;
  const ref = str(data.ref, 120);
  if (!ref) return res.status(400).json({ error: 'No transaction reference in the payload.' });
  const payment = get('SELECT * FROM payments WHERE provider_ref = ?', ref);
  if (!payment) return res.status(202).json({ ok: true, note: 'No payment matches this reference.' });

  const checked = await fetchProviderStatus(payment);
  if (!checked.ok) {
    // The provider will retry. Better a retry than an unverified state change.
    return res.status(503).json({ error: checked.error });
  }
  const next = mapProviderStatus(payment, checked.status);
  const result = applyProviderResult(payment, next, {
    eventId: checked.eventId || str(body.event_id, 120) || null,
    note: `Provider reported ${checked.status || 'no status'}.`,
    payload: { event: body.event_kind || null, status: checked.status },
  });
  res.json({ ok: true, applied: result.changed, reason: result.reason || null });
});

export default router;
