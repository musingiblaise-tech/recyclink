import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { str, uid, int, json } from '../lib/util.js';

const router = Router();

const PROVINCES = ['Kigali City', 'Northern Province', 'Southern Province', 'Eastern Province', 'Western Province'];

function rangeStart(range) {
  const days = range === '365' ? 365 : range === '90' ? 90 : range === '30' ? 30 : null;
  if (!days) return null;
  return new Date(Date.now() - days * 864e5).toISOString();
}

function buildFilters(req) {
  const range = ['30', '90', '365', 'all'].includes(req.query.range) ? req.query.range : '90';
  const since = rangeStart(range);
  const where = ["l.status = 'active'"];
  const params = [];
  // The fashion division is retired; its legacy rows must not surface in market analysis.
  where.push("c.division <> 'fashion'");
  if (since) { where.push('l.created_at >= ?'); params.push(since); }
  if (req.query.category) { where.push('c.slug = ?'); params.push(req.query.category); }
  if (req.query.province) { where.push('l.province = ?'); params.push(req.query.province); }
  return { range, since, where, params };
}

router.get('/overview', (req, res) => {
  const { range, since, where, params } = buildFilters(req);
  const base = `FROM listings l JOIN categories c ON c.id = l.category_id LEFT JOIN businesses b ON b.id = l.business_id WHERE ${where.join(' AND ')}`;

  const supply = get(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN l.unit = 'kg' THEN l.quantity WHEN l.unit = 'tonne' THEN l.quantity * 1000 ELSE 0 END),0) qty ${base}`, ...params);
  const byCategory = all(
    `SELECT c.slug, c.name, COUNT(l.id) listings,
            COALESCE(SUM(CASE WHEN l.unit = 'kg' THEN l.quantity WHEN l.unit = 'tonne' THEN l.quantity * 1000 ELSE 0 END),0) qty,
            COALESCE(AVG(l.price),0) avg_price
     ${base} GROUP BY c.id ORDER BY listings DESC`, ...params
  );
  const byProvince = all(
    `SELECT COALESCE(l.province,'Unspecified') province, COUNT(*) listings,
            COALESCE(SUM(CASE WHEN l.unit = 'kg' THEN l.quantity WHEN l.unit = 'tonne' THEN l.quantity * 1000 ELSE 0 END),0) qty
     ${base} GROUP BY l.province ORDER BY listings DESC`, ...params
  );
  const suppliers = get(
    `SELECT COUNT(DISTINCT l.seller_id) n, COUNT(DISTINCT CASE WHEN b.verified = 1 THEN b.id END) verified ${base}`, ...params
  );
  const offers = get(
    `SELECT COUNT(*) n, COUNT(DISTINCT o.buyer_id) buyers FROM offers o
     JOIN listings l ON l.id = o.listing_id JOIN categories c ON c.id = l.category_id
     WHERE ${where.join(' AND ')}`, ...params
  );
  const completed = get(
    `SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN t.unit='kg' THEN t.quantity WHEN t.unit='tonne' THEN t.quantity*1000 ELSE 0 END),0) qty, COALESCE(SUM(t.agreed_price * t.quantity),0) value
     FROM transactions t JOIN listings l ON l.id = t.listing_id JOIN categories c ON c.id = l.category_id
     WHERE t.status = 'completed' AND ${where.join(' AND ')}`, ...params
  );
  const inquiries = get(
    `SELECT COUNT(*) n FROM conversations cv JOIN listings l ON l.id = cv.listing_id
     JOIN categories c ON c.id = l.category_id WHERE ${where.join(' AND ')}`, ...params
  );
  const demand = all(
    `SELECT c.slug, c.name, COUNT(o.id) offers, COUNT(DISTINCT o.buyer_id) buyers
     FROM offers o JOIN listings l ON l.id = o.listing_id JOIN categories c ON c.id = l.category_id
     WHERE ${where.join(' AND ')} GROUP BY c.id ORDER BY offers DESC`, ...params
  );

  const demandMap = Object.fromEntries(demand.map((d) => [d.slug, d]));
  const signals = byCategory.map((c) => {
    const d = demandMap[c.slug] || { offers: 0, buyers: 0 };
    return {
      category: c.name, slug: c.slug, listings: c.listings, offers: d.offers,
      buyers: d.buyers, quantity: c.qty,
      demandIndex: c.listings ? Math.round((d.offers / c.listings) * 100) / 100 : null,
    };
  });

  res.json({
    filters: { range, category: req.query.category || null, province: req.query.province || null },
    metrics: {
      activeListings: supply.n,
      materialQuantity: Math.round(supply.qty),
      activeSuppliers: suppliers.n,
      verifiedBusinesses: suppliers.verified || 0,
      buyersEngaged: offers.buyers || 0,
      offers: offers.n,
      inquiries: inquiries.n,
      completedTransactions: completed.n,
      completedQuantity: completed.qty,
      completedValue: completed.value,
      provincesCovered: byProvince.filter((p) => p.province !== 'Unspecified').length,
    },
    byCategory: byCategory.map((c) => ({ ...c, avg_price: Math.round(c.avg_price) })),
    byProvince,
    signals,
    sources: [
      { name: 'SUKURA marketplace records', type: 'internal', status: 'live', note: 'Listings, offers, conversations and completed transactions on this deployment.' },
      { name: 'National Institute of Statistics of Rwanda', type: 'external', status: 'not_connected', note: 'Integration point prepared; no dataset imported.' },
      { name: 'Rwanda Environment Management Authority', type: 'external', status: 'not_connected', note: 'Integration point prepared; no dataset imported.' },
      { name: 'Rwanda Development Board', type: 'external', status: 'not_connected', note: 'Integration point prepared; no dataset imported.' },
    ],
    generatedAt: nowIso(),
  });
});

/**
 * Weekly candles from completed transactions only.
 *
 * A candle is open, high, low and close of the price actually paid, per unit, so a
 * week with two sales is reported as thin rather than drawn as a confident body.
 * Asking prices are deliberately excluded: they belong on a different chart.
 */
router.get('/candles', (req, res) => {
  const { range, where, params } = buildFilters(req);
  const rows = all(
    `SELECT t.created_at, t.agreed_price, t.quantity, t.unit, strftime('%Y-%W', t.created_at) AS week
       FROM transactions t
       JOIN listings l ON l.id = t.listing_id
       JOIN categories c ON c.id = l.category_id
      WHERE t.status = 'completed' AND ${where.join(' AND ')}
      ORDER BY t.created_at`,
    ...params
  );

  const weeks = new Map();
  for (const r of rows) {
    if (!r.quantity || r.quantity <= 0 || r.agreed_price == null) continue;
    const price = r.agreed_price / r.quantity;
    let w = weeks.get(r.week);
    if (!w) {
      w = { week: r.week, open: price, close: price, high: price, low: price, volume: 0, count: 0, unit: r.unit };
      weeks.set(r.week, w);
    }
    w.close = price;
    w.high = Math.max(w.high, price);
    w.low = Math.min(w.low, price);
    w.volume += r.quantity;
    w.count += 1;
  }

  const series = [...weeks.values()]
    .sort((a, b) => a.week.localeCompare(b.week))
    .map((w) => ({ ...w, thin: w.count < 5 }));

  res.json({
    series,
    period: { range },
    basis: {
      source: 'completed transactions',
      transactions: rows.length,
      weeks: series.length,
      thinWeeks: series.filter((w) => w.thin).length,
      statement: series.length
        ? `Prices actually paid, from ${rows.length} completed transaction${rows.length === 1 ? '' : 's'} across ${series.length} week${series.length === 1 ? '' : 's'}.`
        : 'No completed transactions in this period, so there is no paid price to chart.',
    },
  });
});

router.get('/trends', (req, res) => {
  const { range, since, where, params } = buildFilters(req);
  const weeks = all(
    `SELECT strftime('%Y-%W', l.created_at) week, COUNT(*) listings
     ${`FROM listings l JOIN categories c ON c.id = l.category_id LEFT JOIN businesses b ON b.id = l.business_id WHERE ${where.join(' AND ')}`}
     GROUP BY week ORDER BY week`, ...params
  );
  const offers = all(
    `SELECT strftime('%Y-%W', o.created_at) week, COUNT(*) offers FROM offers o
     JOIN listings l ON l.id = o.listing_id JOIN categories c ON c.id = l.category_id
     WHERE ${where.join(' AND ')} GROUP BY week ORDER BY week`, ...params
  );
  const completions = all(
    `SELECT strftime('%Y-%W', t.updated_at) week, COUNT(*) completed, COALESCE(SUM(CASE WHEN t.unit='kg' THEN t.quantity WHEN t.unit='tonne' THEN t.quantity*1000 ELSE 0 END),0) qty
     FROM transactions t JOIN listings l ON l.id = t.listing_id JOIN categories c ON c.id = l.category_id
     WHERE t.status='completed' AND ${where.join(' AND ')} GROUP BY week ORDER BY week`, ...params
  );
  const offerMap = Object.fromEntries(offers.map((o) => [o.week, o.offers]));
  const compMap = Object.fromEntries(completions.map((c) => [c.week, c]));
  const series = weeks.map((w) => ({
    week: w.week,
    listings: w.listings,
    offers: offerMap[w.week] || 0,
    completed: compMap[w.week]?.completed || 0,
    completedQuantity: compMap[w.week]?.qty || 0,
  }));

  const half = Math.floor(series.length / 2);
  const recent = series.slice(half).reduce((s, w) => s + w.listings, 0);
  const prior = series.slice(0, half).reduce((s, w) => s + w.listings, 0);
  const change = prior === 0 ? null : Math.round(((recent - prior) / prior) * 1000) / 10;

  res.json({
    series,
    period: { range, since },
    insight: {
      listingsChangePct: change,
      statement: change == null
        ? 'Not enough history to compare listing activity between periods.'
        : `New listings are ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% in the recent half of this period compared with the earlier half.`,
      basis: `${series.length} weekly observations from SUKURA marketplace records.`,
    },
  });
});

const REPORT_TYPES = {
  marketplace: 'Rwanda marketplace overview',
  supply: 'Material supply report',
  demand: 'Buyer demand report',
  regional: 'Regional activity report',
  products: 'Recycled product report',
  fashion: 'Fashion and textile recovery report',
  impact: 'Environmental contribution report',
};

router.get('/reports', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  const rows = all('SELECT * FROM market_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', user.id);
  res.json({ types: REPORT_TYPES, reports: rows });
});

router.post('/reports', requireAuth, (req, res) => {
  const user = currentUser(req);
  const type = REPORT_TYPES[req.body.type] ? req.body.type : 'marketplace';
  const range = ['30', '90', '365', 'all'].includes(req.body.range) ? req.body.range : '90';
  const since = rangeStart(range);
  const generatedAt = nowIso();

  let rows = [];
  let columns = [];
  if (type === 'supply' || type === 'marketplace' || type === 'regional') {
    columns = ['Category', 'Province', 'Listings', 'Quantity (kg)', 'Avg asking price'];
    rows = all(
      `SELECT c.name category, COALESCE(l.province,'Unspecified') province, COUNT(*) listings,
              COALESCE(SUM(CASE WHEN l.unit = 'kg' THEN l.quantity WHEN l.unit = 'tonne' THEN l.quantity * 1000 ELSE 0 END),0) qty,
              COALESCE(AVG(l.price),0) price
       FROM listings l JOIN categories c ON c.id = l.category_id
       WHERE l.status='active' ${since ? 'AND l.created_at >= ?' : ''}
       GROUP BY c.id, l.province ORDER BY c.name, listings DESC`, ...(since ? [since] : [])
    ).map((r) => [r.category, r.province, r.listings, Math.round(r.qty), Math.round(r.price)]);
  } else if (type === 'demand') {
    columns = ['Category', 'Offers', 'Distinct buyers', 'Avg offer value'];
    rows = all(
      `SELECT c.name category, COUNT(o.id) offers, COUNT(DISTINCT o.buyer_id) buyers,
              COALESCE(AVG(o.price * o.quantity),0) value
       FROM offers o JOIN listings l ON l.id = o.listing_id JOIN categories c ON c.id = l.category_id
       ${since ? 'WHERE o.created_at >= ?' : ''} GROUP BY c.id ORDER BY offers DESC`, ...(since ? [since] : [])
    ).map((r) => [r.category, r.offers, r.buyers, Math.round(r.value)]);
  } else if (type === 'products' || type === 'fashion') {
    columns = ['Category', 'Active listings', 'Total views', 'Avg price'];
    rows = all(
      `SELECT c.name category, COUNT(*) listings, COALESCE(SUM(l.views),0) views, COALESCE(AVG(l.price),0) price
       FROM listings l JOIN categories c ON c.id = l.category_id
       WHERE l.status='active' AND l.kind = ? ${since ? 'AND l.created_at >= ?' : ''}
       GROUP BY c.id ORDER BY listings DESC`, type === 'fashion' ? 'fashion' : 'product', ...(since ? [since] : [])
    ).map((r) => [r.category, r.listings, r.views, Math.round(r.price)]);
  } else if (type === 'impact') {
    columns = ['Category', 'Records', 'Quantity', 'CO₂e (kg, estimate)', 'Verified records'];
    rows = all(
      `SELECT material_category category, COUNT(*) records, COALESCE(SUM(quantity),0) qty,
              COALESCE(SUM(co2e_kg),0) co2, SUM(CASE WHEN verified=1 THEN 1 ELSE 0 END) verified
       FROM impact_records ${since ? 'WHERE created_at >= ?' : ''} GROUP BY material_category ORDER BY qty DESC`,
      ...(since ? [since] : [])
    ).map((r) => [r.category, r.records, Math.round(r.qty), Math.round(r.co2), r.verified || 0]);
  }

  const summary = rows.length
    ? `${REPORT_TYPES[type]} generated from ${rows.length} aggregated rows of SUKURA records.`
    : 'No records matched this report. Nothing is estimated or invented when the data is empty.';

  const publicId = uid('rpt_');
  run(
    'INSERT INTO market_reports (public_id, user_id, type, period_from, period_to, params, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    publicId, user.id, type, since, generatedAt, JSON.stringify({ range }), summary, generatedAt
  );
  res.status(201).json({
    report: {
      publicId, type, title: REPORT_TYPES[type], range, generatedAt,
      columns, rows, summary,
      sources: ['SUKURA marketplace records'],
      disclaimer: 'Aggregated from live platform records only. External datasets are not connected to this report.',
    },
  });
});

router.get('/reports/:publicId/csv', requireAuth, (req, res) => {
  const user = currentUser(req);
  const report = get('SELECT * FROM market_reports WHERE public_id = ? AND user_id = ?', req.params.publicId, user.id);
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  // Regenerate the same aggregate for export.
  const since = report.period_from;
  const rows = all(
    `SELECT c.name category, COUNT(*) listings FROM listings l JOIN categories c ON c.id = l.category_id
     WHERE l.status='active' ${since ? 'AND l.created_at >= ?' : ''} GROUP BY c.id ORDER BY listings DESC`,
    ...(since ? [since] : [])
  );
  const csv = ['Category,Active listings', ...rows.map((r) => `"${r.category}",${r.listings}`)].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sukura-${report.type}-${report.public_id}.csv"`);
  res.send(csv);
});

router.get('/external-sources', (_req, res) => {
  res.json({
    sources: [
      { name: 'National Institute of Statistics of Rwanda', status: 'not_connected', url: 'https://www.statistics.gov.rw', note: 'Official statistics. Requires an approved data-sharing arrangement.' },
      { name: 'Rwanda Environment Management Authority', status: 'not_connected', url: 'https://www.rema.gov.rw', note: 'Environmental datasets and regulations.' },
      { name: 'Rwanda Development Board', status: 'not_connected', url: 'https://www.rdb.rw', note: 'Investment and business registration information.' },
      { name: 'OpenStreetMap', status: 'available', url: 'https://www.openstreetmap.org', note: 'Location reference data (ODbL). Not yet imported.' },
    ],
  });
});

export default router;
