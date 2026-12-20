import { Router } from 'express';
import { all, get, run } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { CATEGORY_FACTORS, METHODOLOGY_VERSION } from '../lib/impact.js';
import { int } from '../lib/util.js';

const router = Router();

router.get('/methodology', (_req, res) => {
  res.json({
    version: METHODOLOGY_VERSION,
    updated: '2026-01',
    principles: [
      'Only transactions completed on SUKURA produce an impact record.',
      'Figures are estimates calculated from weight and a category factor. They are not audited carbon credits.',
      'Records start unverified. A verified record has been reviewed by a SUKURA administrator.',
      'No figure is produced when the unit is not a weight or no reviewed factor exists.',
    ],
    factors: Object.entries(CATEGORY_FACTORS).map(([key, value]) => ({
      key, label: value.label, co2ePerKg: value.co2ePerKg, source: value.source,
    })),
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = currentUser(req);
  const records = all(
    `SELECT i.*, l.title AS listing_title, t.public_id AS transaction_public_id
     FROM impact_records i LEFT JOIN transactions t ON t.id = i.transaction_id
     LEFT JOIN listings l ON l.id = t.listing_id
     WHERE i.user_id = ? ORDER BY i.created_at DESC`, user.id
  );
  const totals = get(
    `SELECT COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2, COUNT(*) n,
            SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) verified
     FROM impact_records WHERE user_id = ?`, user.id
  );
  const byCategory = all(
    `SELECT material_category, COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2
     FROM impact_records WHERE user_id = ? GROUP BY material_category ORDER BY qty DESC`, user.id
  );
  const monthly = all(
    `SELECT period, COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2
     FROM impact_records WHERE user_id = ? GROUP BY period ORDER BY period`, user.id
  );
  res.json({
    records: records.map((r) => ({
      id: r.id, category: r.material_category, quantity: r.quantity, unit: r.unit,
      co2eKg: r.co2e_kg, landfillKg: r.landfill_kg, verified: !!r.verified, period: r.period,
      createdAt: r.created_at, listing: r.listing_title, transaction: r.transaction_public_id,
    })),
    totals: { quantity: totals.qty, co2eKg: Math.round(totals.co2 * 10) / 10, count: totals.n, verified: totals.verified || 0 },
    byCategory, monthly,
    certificates: records.filter((r) => r.verified).length,
  });
});

router.get('/business/:id', requireAuth, (req, res) => {
  const user = currentUser(req);
  const businessId = int(req.params.id);
  const member = get('SELECT * FROM business_members WHERE business_id = ? AND user_id = ?', businessId, user.id);
  if (!member && user.role !== 'admin') return res.status(403).json({ error: 'You do not have access to this business.' });
  const records = all(
    `SELECT i.*, t.public_id AS transaction_public_id FROM impact_records i
     LEFT JOIN transactions t ON t.id = i.transaction_id WHERE i.business_id = ? ORDER BY i.created_at DESC`, businessId
  );
  const totals = get(
    `SELECT COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2, COUNT(*) n,
            SUM(CASE WHEN verified=1 THEN 1 ELSE 0 END) verified FROM impact_records WHERE business_id = ?`, businessId
  );
  const byCategory = all(
    `SELECT material_category, COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2
     FROM impact_records WHERE business_id = ? GROUP BY material_category`, businessId
  );
  const procurement = get(
    `SELECT COALESCE(SUM(t.quantity),0) qty FROM transactions t JOIN listings l ON l.id = t.listing_id
     WHERE t.status = 'completed' AND l.business_id = ?`, businessId
  );
  res.json({
    records: records.map((r) => ({
      id: r.id, category: r.material_category, quantity: r.quantity, unit: r.unit,
      co2eKg: r.co2e_kg, verified: !!r.verified, period: r.period, createdAt: r.created_at,
      transaction: r.transaction_public_id,
    })),
    totals: { quantity: totals.qty, co2eKg: Math.round(totals.co2 * 10) / 10, count: totals.n, verified: totals.verified || 0 },
    byCategory, procurement: procurement.qty,
  });
});

router.get('/summary', (_req, res) => {
  const totals = get(
    `SELECT COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2, COUNT(*) n,
            SUM(CASE WHEN verified=1 THEN 1 ELSE 0 END) verified FROM impact_records`
  );
  const materials = all(
    `SELECT material_category, COALESCE(SUM(landfill_kg),0) qty FROM impact_records GROUP BY material_category ORDER BY qty DESC`
  );
  const participants = get('SELECT COUNT(DISTINCT user_id) n FROM impact_records').n;
  const completed = get("SELECT COUNT(*) n FROM transactions WHERE status = 'completed'").n;
  res.json({
    totals: {
      quantity: totals.qty, co2eKg: Math.round(totals.co2 * 10) / 10, records: totals.n,
      verified: totals.verified || 0, participants, completedTransactions: completed,
    },
    materials,
    methodology: METHODOLOGY_VERSION,
  });
});

router.get('/certificate/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const record = get(
    `SELECT i.*, t.public_id AS transaction_public_id, t.quantity AS tx_quantity, u.name AS seller_name
     FROM impact_records i LEFT JOIN transactions t ON t.id = i.transaction_id
     JOIN users u ON u.id = i.user_id WHERE t.public_id = ?`, req.params.publicId
  );
  if (!record) return res.status(404).json({ error: 'No impact record exists for this transaction.' });
  if (record.user_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'This certificate belongs to another account.' });
  if (!record.verified) {
    return res.status(409).json({ error: 'This record is not verified yet, so a certificate cannot be issued.' });
  }
  res.json({
    certificate: {
      id: record.id,
      holder: record.seller_name,
      category: record.material_category,
      quantity: record.quantity,
      unit: record.unit,
      co2eKg: record.co2e_kg,
      period: record.period,
      method: record.method,
      issuedAt: record.verified_at || record.created_at,
      verification: 'Verified by SUKURA administration',
      note: 'Estimate based on recorded weight and a category factor. Not an audited carbon credit.',
    },
  });
});

export default router;
