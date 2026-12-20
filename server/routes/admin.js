import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { requireAdmin } from '../lib/auth.js';
import { str, int, audit, notify, slugify } from '../lib/util.js';
import { recentDeliveries, mailTransport, mailConfigured } from '../lib/mail.js';
import { config as paymentConfig, mapPayment, paymentEvents, fetchProviderStatus, mapProviderStatus, applyProviderResult } from '../lib/payments.js';

const router = Router();
router.use(requireAdmin);

router.get('/overview', (_req, res) => {
  const counts = {
    users: get('SELECT COUNT(*) n FROM users').n,
    activeUsers: get("SELECT COUNT(*) n FROM users WHERE status = 'active'").n,
    businesses: get('SELECT COUNT(*) n FROM businesses').n,
    verifiedBusinesses: get('SELECT COUNT(*) n FROM businesses WHERE verified = 1').n,
    listings: get('SELECT COUNT(*) n FROM listings').n,
    activeListings: get("SELECT COUNT(*) n FROM listings WHERE status='active'").n,
    transactions: get('SELECT COUNT(*) n FROM transactions').n,
    completed: get("SELECT COUNT(*) n FROM transactions WHERE status='completed'").n,
    reels: get('SELECT COUNT(*) n FROM reels').n,
    reportsOpen: get("SELECT COUNT(*) n FROM reports WHERE status='open'").n,
    verificationsPending: get("SELECT COUNT(*) n FROM business_verifications WHERE status='pending'").n,
    impactRecords: get('SELECT COUNT(*) n FROM impact_records').n,
    demoListings: get('SELECT COUNT(*) n FROM listings WHERE is_demo=1').n,
  };
  const recentUsers = all('SELECT id, name, email, account_type, status, created_at FROM users ORDER BY created_at DESC LIMIT 6');
  const recentListings = all(
    `SELECT l.id, l.title, l.status, l.created_at, u.name AS seller FROM listings l JOIN users u ON u.id = l.seller_id
     ORDER BY l.created_at DESC LIMIT 6`
  );
  const recentReports = all(
    `SELECT r.*, u.name AS reporter FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
     WHERE r.status = 'open' ORDER BY r.created_at DESC LIMIT 6`
  );
  const recentAudit = all(
    `SELECT a.*, u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC LIMIT 10`
  );
  res.json({ counts, recentUsers, recentListings, recentReports, recentAudit });
});

router.get('/users', (req, res) => {
  const where = ['1=1'];
  const params = [];
  if (req.query.q) {
    where.push('(lower(name) LIKE ? OR lower(email) LIKE ?)');
    const like = `%${str(req.query.q).toLowerCase()}%`;
    params.push(like, like);
  }
  if (req.query.status) { where.push('status = ?'); params.push(req.query.status); }
  if (req.query.role) { where.push('role = ?'); params.push(req.query.role); }
  const rows = all(
    `SELECT u.*, (SELECT COUNT(*) FROM listings l WHERE l.seller_id = u.id) AS listings,
            (SELECT name FROM businesses b JOIN business_members m ON m.business_id = b.id WHERE m.user_id = u.id LIMIT 1) AS business
     FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT 200`, ...params
  );
  res.json({
    users: rows.map((u) => ({
      id: u.id, name: u.name, email: u.email, accountType: u.account_type, role: u.role,
      status: u.status, country: u.country, language: u.language, listings: u.listings,
      business: u.business, emailVerified: !!u.email_verified, createdAt: u.created_at,
    })),
  });
});

router.patch('/users/:id', (req, res) => {
  const id = int(req.params.id);
  const user = get('SELECT * FROM users WHERE id = ?', id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const fields = [];
  const values = [];
  if (req.body.status && ['active', 'suspended'].includes(req.body.status)) {
    if (id === req.user?.id) return res.status(400).json({ error: 'You cannot suspend your own account.' });
    fields.push('status = ?'); values.push(req.body.status);
    if (req.body.status === 'suspended') run('DELETE FROM sessions WHERE user_id = ?', id);
  }
  if (req.body.role && ['user', 'admin', 'moderator'].includes(req.body.role)) {
    fields.push('role = ?'); values.push(req.body.role);
  }
  if (req.body.emailVerified !== undefined) { fields.push('email_verified = ?'); values.push(req.body.emailVerified ? 1 : 0); }
  if (!fields.length) return res.status(400).json({ error: 'No changes submitted.' });
  run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, ...values, id);
  audit(req.user.id, 'admin.user_update', 'user', id, req.body, req.ip);
  res.json({ ok: true });
});

router.get('/listings', (req, res) => {
  const where = ['1=1'];
  const params = [];
  if (req.query.status) { where.push('l.status = ?'); params.push(req.query.status); }
  if (req.query.q) { where.push('lower(l.title) LIKE ?'); params.push(`%${str(req.query.q).toLowerCase()}%`); }
  const rows = all(
    `SELECT l.id, l.public_id, l.title, l.kind, l.status, l.featured, l.is_demo, l.views, l.created_at,
            l.price, l.currency, c.name AS category, u.name AS seller
     FROM listings l JOIN categories c ON c.id = l.category_id JOIN users u ON u.id = l.seller_id
     WHERE ${where.join(' AND ')} ORDER BY l.created_at DESC LIMIT 200`, ...params
  );
  res.json({ listings: rows });
});

router.post('/listings/:id/feature', (req, res) => {
  const id = int(req.params.id);
  const listing = get('SELECT * FROM listings WHERE id = ?', id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  run('UPDATE listings SET featured = ?, updated_at = ? WHERE id = ?', listing.featured ? 0 : 1, nowIso(), id);
  audit(req.user.id, 'admin.listing_feature', 'listing', id, { featured: !listing.featured }, req.ip);
  res.json({ featured: !listing.featured });
});

router.delete('/listings/:id', (req, res) => {
  const id = int(req.params.id);
  const listing = get('SELECT * FROM listings WHERE id = ?', id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  run('DELETE FROM listings WHERE id = ?', id);
  notify(listing.seller_id, 'moderation', 'Listing removed', `Your listing "${listing.title}" was removed by an administrator.`, '/help');
  audit(req.user.id, 'admin.listing_remove', 'listing', id, { title: listing.title }, req.ip);
  res.json({ ok: true });
});

router.get('/verifications', (_req, res) => {
  const rows = all(
    `SELECT v.*, b.name AS business_name, b.id AS business_id, b.country, b.city, b.industry, b.verified,
            u.name AS owner_name, u.email AS owner_email
     FROM business_verifications v JOIN businesses b ON b.id = v.business_id
     JOIN users u ON u.id = b.owner_id ORDER BY CASE v.status WHEN 'pending' THEN 0 ELSE 1 END, v.created_at DESC`
  );
  res.json({ verifications: rows });
});

router.post('/verifications/:id/decision', (req, res) => {
  const id = int(req.params.id);
  const record = get('SELECT * FROM business_verifications WHERE id = ?', id);
  if (!record) return res.status(404).json({ error: 'Request not found.' });
  const decision = req.body.decision === 'approve' ? 'approved' : req.body.decision === 'reject' ? 'rejected' : null;
  if (!decision) return res.status(400).json({ error: 'Choose approve or reject.' });
  run('UPDATE business_verifications SET status = ?, reviewed_by = ?, reviewed_at = ?, notes = COALESCE(?, notes) WHERE id = ?',
    decision, req.user.id, nowIso(), str(req.body.note, 800) || null, id);
  run('UPDATE businesses SET verified = ?, verification_status = ? WHERE id = ?',
    decision === 'approved' ? 1 : 0, decision, record.business_id);
  const business = get('SELECT * FROM businesses WHERE id = ?', record.business_id);
  notify(business.owner_id, 'verification', `Verification ${decision}`,
    decision === 'approved'
      ? `${business.name} is now verified. The badge is visible on your profile.`
      : `${business.name} was not verified. Review the note and submit again.`,
    '/business/verification');
  audit(req.user.id, `admin.verification_${decision}`, 'business', record.business_id, { note: req.body.note }, req.ip);
  res.json({ ok: true });
});

router.get('/reports', (_req, res) => {
  const rows = all(
    `SELECT r.*, u.name AS reporter FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
     ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 200`
  );
  res.json({ reports: rows });
});

router.post('/reports/:id/resolve', (req, res) => {
  const id = int(req.params.id);
  const report = get('SELECT * FROM reports WHERE id = ?', id);
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  const action = ['remove_content', 'dismiss', 'restrict_account'].includes(req.body.action) ? req.body.action : 'dismiss';
  if (action === 'remove_content') {
    if (report.target_type === 'listing') run('DELETE FROM listings WHERE id = ?', report.target_id);
    if (report.target_type === 'reel') run('DELETE FROM reels WHERE id = ?', report.target_id);
    if (report.target_type === 'comment') run('DELETE FROM reel_comments WHERE id = ?', report.target_id);
  }
  if (action === 'restrict_account' && report.target_type === 'user') {
    run("UPDATE users SET status = 'suspended' WHERE id = ?", report.target_id);
  }
  run("UPDATE reports SET status = 'resolved', resolution_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
    `${action}: ${str(req.body.note, 500)}`, req.user.id, nowIso(), id);
  audit(req.user.id, 'admin.report_resolve', 'report', id, { action }, req.ip);
  res.json({ ok: true });
});

router.get('/categories', (_req, res) => {
  res.json({
    categories: all(
      `SELECT c.*, (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id) AS listings
       FROM categories c ORDER BY c.division, c.sort, c.name`
    ),
  });
});

router.post('/categories', (req, res) => {
  const name = str(req.body.name, 80);
  const division = ['material', 'product', 'fashion'].includes(req.body.division) ? req.body.division : 'material';
  if (!name) return res.status(400).json({ error: 'Enter a category name.' });
  let slug = slugify(name);
  if (get('SELECT id FROM categories WHERE slug = ?', slug)) return res.status(409).json({ error: 'That category already exists.' });
  const id = Number(run(
    'INSERT INTO categories (slug, name, division, parent_id, unit, sort, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
    slug, name, division, int(req.body.parentId) || null, str(req.body.unit, 20) || 'kg', int(req.body.sort, 99)
  ).lastInsertRowid);
  audit(req.user.id, 'admin.category_create', 'category', id, { name }, req.ip);
  res.status(201).json({ id });
});

router.patch('/categories/:id', (req, res) => {
  const id = int(req.params.id);
  const category = get('SELECT * FROM categories WHERE id = ?', id);
  if (!category) return res.status(404).json({ error: 'Category not found.' });
  run('UPDATE categories SET name = ?, unit = ?, active = ?, sort = ? WHERE id = ?',
    str(req.body.name, 80) || category.name, str(req.body.unit, 20) || category.unit,
    req.body.active === undefined ? category.active : req.body.active ? 1 : 0,
    req.body.sort === undefined ? category.sort : int(req.body.sort), id);
  audit(req.user.id, 'admin.category_update', 'category', id, req.body, req.ip);
  res.json({ ok: true });
});

router.get('/settings', (_req, res) => {
  const rows = all('SELECT * FROM system_settings ORDER BY key');
  res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])) });
});

router.put('/settings', (req, res) => {
  const key = str(req.body.key, 80);
  if (!key) return res.status(400).json({ error: 'Enter a setting key.' });
  run(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key, JSON.stringify(req.body.value), nowIso()
  );
  audit(req.user.id, 'admin.setting_update', 'setting', key, { value: req.body.value }, req.ip);
  res.json({ ok: true });
});

router.get('/audit', (req, res) => {
  const rows = all(
    `SELECT a.*, u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC LIMIT ?`, Math.min(500, int(req.query.limit, 100))
  );
  res.json({ logs: rows });
});

// Deliveries, newest first. A failed password reset is the kind of thing that
// used to be a line in a log nobody read; here it is a row with the reason.
router.get('/mail', (req, res) => {
  res.json({
    transport: mailTransport(),
    configured: mailConfigured(),
    deliveries: recentDeliveries(Math.min(200, int(req.query.limit, 50))),
    totals: {
      sent: get("SELECT COUNT(*) n FROM mail_deliveries WHERE status = 'sent'").n,
      console: get("SELECT COUNT(*) n FROM mail_deliveries WHERE status = 'console'").n,
      failed: get("SELECT COUNT(*) n FROM mail_deliveries WHERE status = 'failed'").n,
    },
  });
});

router.get('/payments', (req, res) => {
  const status = str(req.query.status, 30);
  const rows = all(
    `SELECT p.*, t.public_id AS transaction_public_id, t.status AS transaction_status, l.title AS listing_title,
            bu.name AS payer_name, se.name AS payee_name
     FROM payments p JOIN transactions t ON t.id = p.transaction_id JOIN listings l ON l.id = t.listing_id
     JOIN users bu ON bu.id = p.payer_id JOIN users se ON se.id = p.payee_id
     ${status ? 'WHERE p.status = ?' : ''}
     ORDER BY p.updated_at DESC LIMIT 200`,
    ...(status ? [status] : [])
  );
  res.json({
    config: paymentConfig(),
    payments: rows.map((row) => ({
      ...mapPayment(row, paymentEvents(row.id)),
      transactionPublicId: row.transaction_public_id,
      transactionStatus: row.transaction_status,
      listingTitle: row.listing_title,
      payerName: row.payer_name,
      payeeName: row.payee_name,
    })),
    totals: {
      held: get("SELECT COUNT(*) n FROM payments WHERE status = 'held'").n,
      pendingRefund: get("SELECT COUNT(*) n FROM payments WHERE status = 'refund_pending'").n,
      payoutDue: get("SELECT COUNT(*) n FROM payments WHERE payout_status = 'pending'").n,
      failed: get("SELECT COUNT(*) n FROM payments WHERE status = 'failed'").n,
    },
  });
});

// Ask the provider what actually happened, for a payment whose callback never
// arrived. The answer is applied only if it is a legal move.
router.post('/payments/:publicId/refresh', async (req, res) => {
  const payment = get('SELECT * FROM payments WHERE public_id = ?', req.params.publicId);
  if (!payment) return res.status(404).json({ error: 'Payment not found.' });
  const checked = await fetchProviderStatus(payment);
  if (!checked.ok) return res.status(502).json({ error: checked.error });
  if (!checked.status) return res.json({ applied: false, reason: 'The provider has no status for this reference yet.' });
  const result = applyProviderResult(payment, mapProviderStatus(payment, checked.status), {
    eventId: checked.eventId || null,
    note: `Checked with the provider: ${checked.status}.`,
  });
  audit(req.user.id, 'payment.refresh', 'payment', payment.id, { status: checked.status }, req.ip);
  res.json({ applied: result.changed, reason: result.reason || null, providerStatus: checked.status });
});

router.post('/impact/:id/verify', (req, res) => {
  const id = int(req.params.id);
  const record = get('SELECT * FROM impact_records WHERE id = ?', id);
  if (!record) return res.status(404).json({ error: 'Impact record not found.' });
  run(
    'UPDATE impact_records SET verified = ?, verified_at = ? WHERE id = ?',
    record.verified ? 0 : 1, record.verified ? null : nowIso(), id
  );
  audit(req.user.id, 'admin.impact_verify', 'impact', id, { verified: !record.verified }, req.ip);
  res.json({ verified: !record.verified });
});

router.get('/impact', (_req, res) => {
  const rows = all(
    `SELECT i.*, u.name AS seller, b.name AS business, t.public_id AS transaction_public_id
     FROM impact_records i LEFT JOIN users u ON u.id = i.user_id LEFT JOIN businesses b ON b.id = i.business_id
     LEFT JOIN transactions t ON t.id = i.transaction_id ORDER BY i.created_at DESC LIMIT 200`
  );
  res.json({ records: rows });
});

router.get('/demo-data', (_req, res) => {
  res.json({
    listings: get('SELECT COUNT(*) n FROM listings WHERE is_demo = 1').n,
    businesses: get('SELECT COUNT(*) n FROM businesses WHERE is_demo = 1').n,
    reels: get('SELECT COUNT(*) n FROM reels WHERE is_demo = 1').n,
    designers: get('SELECT COUNT(*) n FROM designers WHERE is_demo = 1').n,
    note: 'Demonstration records are flagged in the database and labelled in the interface. Removing them keeps real accounts intact.',
  });
});

router.delete('/demo-data', (req, res) => {
  // Sample accounts live on their own domain (server/seed-demo.js), so this does
  // not depend on a list of addresses that could drift or catch a real user.
  const demoUsers = all("SELECT id FROM users WHERE email LIKE '%@demo.sukura.rw'");
  const ids = demoUsers.map((u) => u.id);
  const marks = ids.map(() => '?').join(',');

  // Deleting a user pulls on every row that points at them, so enforcement is
  // lifted for the length of the purge and the dependants are cleared first.
  // Each cleanup is best-effort: a table or column this build does not have is
  // skipped instead of aborting the purge half-done.
  run('PRAGMA foreign_keys = OFF');
  const cleared = [];
  try {
    if (ids.length) {
      const dependants = [
        'messages:sender_id', 'conversation_members:user_id', 'notifications:user_id',
        'saved_items:user_id', 'listing_favorites:user_id', 'reel_likes:user_id',
        'reel_comments:user_id', 'reel_saves:user_id', 'follows:follower_id',
        'follows:creator_id', 'reviews:author_id', 'offers:buyer_id',
        'offers:seller_id', 'inquiries:buyer_id', 'inquiries:seller_id',
        'transactions:buyer_id', 'transactions:seller_id', 'impact_records:user_id',
        'ai_requests:user_id', 'transform_scans:user_id', 'transform_plans:user_id',
      ];
      for (const spec of dependants) {
        const [table, column] = spec.split(':');
        try {
          const n = run(`DELETE FROM ${table} WHERE ${column} IN (${marks})`, ...ids).changes;
          if (n) cleared.push(`${table}.${column}: ${n}`);
        } catch { /* table not in this build */ }
      }
    }

    const demoRows = [
      ['reel_comments', 'reel_id IN (SELECT id FROM reels WHERE is_demo = 1)'],
      ['reel_likes', 'reel_id IN (SELECT id FROM reels WHERE is_demo = 1)'],
      ['reel_saves', 'reel_id IN (SELECT id FROM reels WHERE is_demo = 1)'],
      ['listing_images', 'listing_id IN (SELECT id FROM listings WHERE is_demo = 1)'],
      ['listing_favorites', 'listing_id IN (SELECT id FROM listings WHERE is_demo = 1)'],
      ['listing_views', 'listing_id IN (SELECT id FROM listings WHERE is_demo = 1)'],
    ];
    for (const [table, where] of demoRows) {
      try { run(`DELETE FROM ${table} WHERE ${where}`); } catch { /* optional table */ }
    }

    run('DELETE FROM listings WHERE is_demo = 1');
    run('DELETE FROM reels WHERE is_demo = 1');
    run('DELETE FROM designers WHERE is_demo = 1');
    run('DELETE FROM logistics_providers WHERE is_demo = 1');
    run('DELETE FROM businesses WHERE is_demo = 1');
    if (ids.length) run(`DELETE FROM users WHERE id IN (${marks})`, ...ids);
  } finally {
    run('PRAGMA foreign_keys = ON');
  }

  audit(req.user.id, 'admin.demo_purge', 'system', null, { users: ids.length, cleared }, req.ip);
  res.json({ ok: true, removed: ids.length, cleared });
});


/* ------------------------------------------------------------ AI transform */

router.get('/transform/scans', (_req, res) => {
  const scans = all(
    `SELECT s.public_id, s.material_slug, s.material_name, s.subtype, s.confidence, s.condition,
            s.method, s.model, s.created_at, u.name AS user_name
     FROM transform_scans s LEFT JOIN users u ON u.id = s.user_id
     ORDER BY s.created_at DESC LIMIT 40`
  );
  res.json({
    scans,
    summary: {
      total: get('SELECT COUNT(*) n FROM transform_scans').n,
      unmatched: get("SELECT COUNT(*) n FROM transform_scans WHERE material_slug IS NULL").n,
      plans: get('SELECT COUNT(*) n FROM transform_plans').n,
      completed: get("SELECT COUNT(*) n FROM transform_plans WHERE status='completed'").n,
    },
  });
});

router.get('/transform/pathways', (_req, res) => {
  const rows = all(
    `SELECT w.*, (SELECT COUNT(*) FROM transform_plans p WHERE p.pathway_id = w.id) AS plan_count
     FROM transform_pathways w ORDER BY w.material_slug, w.title`
  );
  res.json({
    pathways: rows.map((w) => ({
      id: w.id, slug: w.slug, title: w.title, materialName: w.material_name, product: w.product,
      difficulty: w.difficulty, safety: w.safety, status: w.status, reviewedBy: w.reviewed_by,
      reviewedAt: w.reviewed_at, planCount: w.plan_count,
    })),
    sources: all('SELECT kind, COUNT(*) n FROM transform_sources GROUP BY kind'),
  });
});

router.patch('/transform/pathways/:id', (req, res) => {
  const row = get('SELECT * FROM transform_pathways WHERE id = ?', int(req.params.id));
  if (!row) return res.status(404).json({ error: 'Pathway not found.' });
  const status = ['published', 'draft', 'flagged'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Choose published, draft or flagged.' });
  const reviewer = req.user.name;
  run('UPDATE transform_pathways SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?', status, reviewer, nowIso(), row.id);
  audit(req.user.id, 'transform.pathway_review', 'transform_pathway', String(row.id), { status }, req.ip);
  res.json({ id: row.id, status, reviewedBy: reviewer, reviewedAt: nowIso() });
});

export default router;
