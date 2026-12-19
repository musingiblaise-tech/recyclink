import { Router } from 'express';
import { all, get, run, nowIso, tx } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { uid, str, num, int, audit, notify, json, paginate } from '../lib/util.js';

const router = Router();

const FLOW = {
  open: ['provider_assigned', 'cancelled'],
  provider_assigned: ['collection_scheduled', 'cancelled'],
  collection_scheduled: ['collected', 'cancelled'],
  collected: ['in_transit'],
  in_transit: ['delivered'],
  delivered: ['completed'],
  completed: [],
  cancelled: [],
};

function mapRequest(row, quotes = []) {
  return {
    id: row.id,
    publicId: row.public_id,
    material: row.material,
    quantity: row.quantity,
    unit: row.unit,
    pickupLocation: row.pickup_location,
    destination: row.destination,
    preferredDate: row.preferred_date,
    vehicleType: row.vehicle_type,
    notes: row.notes,
    contact: row.contact,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    requester: { name: row.requester_name, publicId: row.requester_public_id },
    provider: row.provider_name ? { name: row.provider_name, publicId: row.provider_public_id } : null,
    transaction: row.transaction_public_id || null,
    quotes,
    nextStatuses: FLOW[row.status] || [],
  };
}

const REQUEST_SELECT = `
  SELECT cr.*, u.name AS requester_name, u.public_id AS requester_public_id,
         lp.name AS provider_name, lp.public_id AS provider_public_id, lp.id AS provider_id,
         t.public_id AS transaction_public_id
  FROM collection_requests cr JOIN users u ON u.id = cr.requester_id
  LEFT JOIN logistics_providers lp ON lp.id = cr.provider_id
  LEFT JOIN transactions t ON t.id = cr.transaction_id`;

router.get('/logistics/providers', (req, res) => {
  const where = ['1=1'];
  const params = [];
  if (req.query.q) {
    where.push('(lower(name) LIKE ? OR lower(service_area) LIKE ? OR lower(vehicles) LIKE ?)');
    const like = `%${str(req.query.q).toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (req.query.verified === 'true') where.push('verified = 1');
  const rows = all(`SELECT * FROM logistics_providers WHERE ${where.join(' AND ')} ORDER BY verified DESC, rating DESC`, ...params);
  res.json({
    providers: rows.map((p) => ({
      id: p.id, publicId: p.public_id, name: p.name, serviceArea: p.service_area,
      vehicles: json(p.vehicles, []), phone: p.phone, email: p.email, verified: !!p.verified,
      rating: p.rating, completedJobs: p.completed_jobs,
    })),
  });
});

router.post('/logistics/providers', requireAuth, (req, res) => {
  const user = currentUser(req);
  if (get('SELECT id FROM logistics_providers WHERE user_id = ?', user.id)) {
    return res.status(409).json({ error: 'You already have a logistics profile.' });
  }
  const name = str(req.body.name, 140);
  if (!name) return res.status(400).json({ error: 'Enter the provider name.', field: 'name' });
  const id = Number(run(
    `INSERT INTO logistics_providers (public_id, user_id, business_id, name, service_area, vehicles, phone, email, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('lsp_'), user.id, int(req.body.businessId) || null, name, str(req.body.serviceArea, 200),
    JSON.stringify(req.body.vehicles || []), str(req.body.phone, 40), str(req.body.email, 120), nowIso()
  ).lastInsertRowid);
  audit(user.id, 'logistics_provider.create', 'logistics_provider', id, null, req.ip);
  res.status(201).json({ id });
});

router.get('/logistics/requests', requireAuth, (req, res) => {
  const user = currentUser(req);
  const provider = get('SELECT * FROM logistics_providers WHERE user_id = ?', user.id);
  let rows;
  if (req.query.scope === 'open') {
    rows = all(`${REQUEST_SELECT} WHERE cr.status = 'open' ORDER BY cr.created_at DESC`);
  } else if (req.query.scope === 'provider' && provider) {
    rows = all(`${REQUEST_SELECT} WHERE cr.provider_id = ? OR cr.status = 'open' ORDER BY cr.created_at DESC`, provider.id);
  } else {
    rows = all(`${REQUEST_SELECT} WHERE cr.requester_id = ? ORDER BY cr.created_at DESC`, user.id);
  }
  res.json({
    requests: rows.map((r) => mapRequest(r, all(
      `SELECT q.*, lp.name AS provider_name FROM transport_quotes q JOIN logistics_providers lp ON lp.id = q.provider_id
       WHERE q.request_id = ? ORDER BY q.amount`, r.id
    ).map((q) => ({
      publicId: q.public_id, provider: q.provider_name, amount: q.amount, currency: q.currency,
      message: q.message, status: q.status, createdAt: q.created_at,
    })))),
    providerProfile: provider ? { id: provider.id, name: provider.name, verified: !!provider.verified } : null,
  });
});

router.post('/logistics/requests', requireAuth, (req, res) => {
  const user = currentUser(req);
  const material = str(req.body.material, 140);
  const pickup = str(req.body.pickupLocation, 200);
  const destination = str(req.body.destination, 200);
  if (!material) return res.status(400).json({ error: 'Describe the material being moved.', field: 'material' });
  if (!pickup) return res.status(400).json({ error: 'Enter the collection location.', field: 'pickupLocation' });
  if (!destination) return res.status(400).json({ error: 'Enter the destination.', field: 'destination' });
  const transaction = req.body.transactionId ? get('SELECT * FROM transactions WHERE public_id = ?', str(req.body.transactionId, 60)) : null;
  if (transaction && transaction.buyer_id !== user.id && transaction.seller_id !== user.id) {
    return res.status(403).json({ error: 'You are not part of that transaction.' });
  }
  const id = Number(run(
    `INSERT INTO collection_requests (public_id, requester_id, transaction_id, material, quantity, unit, pickup_location,
      destination, preferred_date, vehicle_type, notes, contact, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    uid('req_'), user.id, transaction?.id || null, material, num(req.body.quantity), str(req.body.unit, 20) || 'kg',
    pickup, destination, str(req.body.preferredDate, 30), str(req.body.vehicleType, 60),
    str(req.body.notes, 800), str(req.body.contact, 120), nowIso(), nowIso()
  ).lastInsertRowid);
  run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)',
    id, 'open', 'Collection request created', nowIso());
  const providers = all("SELECT user_id FROM logistics_providers WHERE user_id IS NOT NULL");
  providers.forEach((p) => notify(p.user_id, 'logistics', 'New collection request',
    `${material} from ${pickup} to ${destination}.`, '/logistics'));
  audit(user.id, 'logistics.request_create', 'collection_request', id, null, req.ip);
  res.status(201).json({ request: { publicId: get('SELECT public_id FROM collection_requests WHERE id = ?', id).public_id } });
});

router.get('/logistics/requests/:publicId', (req, res) => {
  const row = get(`${REQUEST_SELECT} WHERE cr.public_id = ?`, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Request not found.' });
  const events = all('SELECT * FROM delivery_events WHERE request_id = ? ORDER BY created_at', row.id);
  const quotes = all(
    `SELECT q.*, lp.name AS provider_name, lp.verified AS provider_verified FROM transport_quotes q
     JOIN logistics_providers lp ON lp.id = q.provider_id WHERE q.request_id = ? ORDER BY q.amount`, row.id
  );
  res.json({
    request: mapRequest(row, quotes.map((q) => ({
      publicId: q.public_id, provider: q.provider_name, providerVerified: !!q.provider_verified,
      amount: q.amount, currency: q.currency, message: q.message, status: q.status, createdAt: q.created_at,
    }))),
    events,
  });
});

router.post('/logistics/requests/:publicId/quotes', requireAuth, (req, res) => {
  const user = currentUser(req);
  const provider = get('SELECT * FROM logistics_providers WHERE user_id = ?', user.id);
  if (!provider) return res.status(403).json({ error: 'Create a logistics provider profile first.' });
  const request = get('SELECT * FROM collection_requests WHERE public_id = ?', req.params.publicId);
  if (!request) return res.status(404).json({ error: 'Request not found.' });
  if (!['open', 'provider_assigned'].includes(request.status)) return res.status(400).json({ error: 'This request is no longer accepting quotes.' });
  const amount = num(req.body.amount);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Enter a quotation amount.', field: 'amount' });
  const id = Number(run(
    `INSERT INTO transport_quotes (public_id, request_id, provider_id, amount, currency, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?)`,
    uid('qte_'), request.id, provider.id, amount, str(req.body.currency, 3) || 'RWF', str(req.body.message, 600), nowIso()
  ).lastInsertRowid);
  notify(request.requester_id, 'logistics', 'New transport quotation',
    `${provider.name} quoted ${str(req.body.currency, 3) || 'RWF'} ${amount.toLocaleString()} for ${request.material}.`,
    `/logistics/requests/${request.public_id}`);
  res.status(201).json({ quote: { publicId: get('SELECT public_id FROM transport_quotes WHERE id = ?', id).public_id } });
});

router.post('/logistics/quotes/:publicId/accept', requireAuth, (req, res) => {
  const user = currentUser(req);
  const quote = get('SELECT * FROM transport_quotes WHERE public_id = ?', req.params.publicId);
  if (!quote) return res.status(404).json({ error: 'Quotation not found.' });
  const request = get('SELECT * FROM collection_requests WHERE id = ?', quote.request_id);
  if (request.requester_id !== user.id) return res.status(403).json({ error: 'Only the requester can accept a quotation.' });
  const provider = get('SELECT * FROM logistics_providers WHERE id = ?', quote.provider_id);
  tx(() => {
    run("UPDATE transport_quotes SET status = 'accepted' WHERE id = ?", quote.id);
    run("UPDATE transport_quotes SET status = 'declined' WHERE request_id = ? AND id != ?", request.id, quote.id);
    run("UPDATE collection_requests SET provider_id = ?, status = 'provider_assigned', updated_at = ? WHERE id = ?",
      provider.id, nowIso(), request.id);
    run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)',
      request.id, 'provider_assigned', `${provider.name} assigned`, nowIso());
    notify(provider.user_id, 'logistics', 'Quotation accepted', `You have been assigned to ${request.material}.`, '/logistics');
  });
  res.json({ ok: true });
});

router.post('/logistics/requests/:publicId/status', requireAuth, (req, res) => {
  const user = currentUser(req);
  const request = get('SELECT * FROM collection_requests WHERE public_id = ?', req.params.publicId);
  if (!request) return res.status(404).json({ error: 'Request not found.' });
  const provider = request.provider_id ? get('SELECT * FROM logistics_providers WHERE id = ?', request.provider_id) : null;
  const isParty = request.requester_id === user.id || provider?.user_id === user.id || user.role === 'admin';
  if (!isParty) return res.status(403).json({ error: 'You do not have access to this request.' });
  const next = str(req.body.status, 30);
  if (!(FLOW[request.status] || []).includes(next)) {
    return res.status(400).json({ error: `A request in "${request.status}" cannot move to "${next}".` });
  }
  tx(() => {
    run('UPDATE collection_requests SET status = ?, updated_at = ? WHERE id = ?', next, nowIso(), request.id);
    run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)',
      request.id, next, str(req.body.note, 400), nowIso());
    if (next === 'completed' && provider) run('UPDATE logistics_providers SET completed_jobs = completed_jobs + 1 WHERE id = ?', provider.id);
    const otherId = request.requester_id === user.id ? provider?.user_id : request.requester_id;
    notify(otherId, 'logistics', 'Collection updated', `${request.material}: ${next.replace(/_/g, ' ')}.`, `/logistics/requests/${request.public_id}`);
    audit(user.id, `logistics.${next}`, 'collection_request', request.id, null, req.ip);
  });
  res.json({ ok: true });
});

export default router;
