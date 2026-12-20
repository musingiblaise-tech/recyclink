import { Router } from 'express';
import { all, get, run, nowIso, tx } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { LISTING_SELECT, mapListing, mapBusiness } from '../lib/serialize.js';
import { uid, str, num, int, audit, notify, paginate, slugify } from '../lib/util.js';

const router = Router();

// Dashboard links are built from the public id (biz_…), the API speaks in numeric
// ids. Accept either so a pasted link never resolves to NaN.
function resolveBusinessId(value) {
  const raw = String(value ?? '').trim();
  if (/^\d+$/.test(raw)) return Number(raw);
  const row = get('SELECT id FROM businesses WHERE public_id = ? OR slug = ?', raw, raw);
  return row ? row.id : 0;
}

function membership(user, businessId) {
  if (!user) return null;
  return get('SELECT * FROM business_members WHERE business_id = ? AND user_id = ?', businessId, user.id);
}

function requireMember(req, res, businessId) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  const member = membership(user, businessId);
  if (!member && user.role !== 'admin') {
    res.status(403).json({ error: 'You do not have access to this business.' });
    return null;
  }
  return user;
}

router.get('/businesses', (req, res) => {
  const { page, limit, offset } = paginate(req, 12, 48);
  const where = [`b.status = 'active'`];
  const params = [];
  if (req.query.q) {
    where.push('(lower(b.name) LIKE ? OR lower(b.industry) LIKE ? OR lower(b.description) LIKE ? OR lower(b.city) LIKE ?)');
    const like = `%${str(req.query.q).toLowerCase()}%`;
    params.push(like, like, like, like);
  }
  if (req.query.country) { where.push('b.country = ?'); params.push(str(req.query.country, 2).toUpperCase()); }
  if (req.query.industry) { where.push('lower(b.industry) LIKE ?'); params.push(`%${str(req.query.industry).toLowerCase()}%`); }
  if (req.query.verified === 'true') where.push('b.verified = 1');
  if (req.query.exclude) { where.push('b.id != ?'); params.push(int(req.query.exclude)); }
  const total = get(`SELECT COUNT(*) n FROM businesses b WHERE ${where.join(' AND ')}`, ...params).n;
  const rows = all(
    `SELECT b.*, (SELECT COUNT(*) FROM listings l WHERE l.business_id = b.id AND l.status='active') AS listing_count,
            (SELECT COUNT(*) FROM follows f WHERE f.business_id = b.id) AS follower_count
     FROM businesses b WHERE ${where.join(' AND ')} ORDER BY b.verified DESC, b.name LIMIT ? OFFSET ?`,
    ...params, limit, offset
  );
  res.json({
    businesses: rows.map(mapBusiness), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    industries: all(`SELECT industry, COUNT(*) n FROM businesses WHERE industry IS NOT NULL AND status='active' GROUP BY industry ORDER BY n DESC`),
    countries: all(`SELECT country, COUNT(*) n FROM businesses WHERE status='active' GROUP BY country ORDER BY n DESC`),
  });
});

router.get('/businesses/:slug', (req, res) => {
  const row = get(
    `SELECT b.*, (SELECT COUNT(*) FROM listings l WHERE l.business_id = b.id AND l.status='active') AS listing_count,
            (SELECT COUNT(*) FROM follows f WHERE f.business_id = b.id) AS follower_count
     FROM businesses b WHERE b.slug = ? OR b.public_id = ?`, req.params.slug, req.params.slug
  );
  if (!row) return res.status(404).json({ error: 'Business not found.' });
  const listings = all(`${LISTING_SELECT} WHERE l.business_id = ? AND l.status='active' ORDER BY l.created_at DESC`, row.id).map(mapListing);
  const designer = get('SELECT * FROM designers WHERE business_id = ?', row.id);
  const collections = designer
    ? all('SELECT * FROM collections WHERE designer_id = ? AND status = ? ORDER BY published_at DESC', designer.id, 'published')
    : [];
  const reviews = all(
    `SELECT r.*, u.name AS author_name FROM reviews r JOIN users u ON u.id = r.author_id
     WHERE r.target_type = 'business' AND r.target_id = ? ORDER BY r.created_at DESC LIMIT 8`, row.id
  );
  const impact = get(
    `SELECT COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2 FROM impact_records WHERE business_id = ?`, row.id
  );
  res.json({
    business: mapBusiness(row),
    listings,
    designer: designer ? { ...designer, services: designer.services, materials: designer.materials } : null,
    collections: collections.map((c) => ({ publicId: c.public_id, title: c.title, slug: c.slug, cover: c.cover_image, season: c.season })),
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.author_name, createdAt: r.created_at })),
    impact: { quantity: impact.qty, co2eKg: Math.round(impact.co2 * 10) / 10 },
    followerCount: row.follower_count,
  });
});

router.post('/businesses', requireAuth, (req, res) => {
  const user = currentUser(req);
  const name = str(req.body.name, 140);
  if (name.length < 2) return res.status(400).json({ error: 'Enter the business name.', field: 'name' });
  let slug = slugify(name);
  if (get('SELECT id FROM businesses WHERE slug = ?', slug)) slug = `${slug}-${uid().slice(0, 5)}`;
  const id = Number(run(
    `INSERT INTO businesses (public_id, owner_id, name, slug, tagline, description, industry, country, city, district, province, phone, email, website, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('biz_'), user.id, name, slug, str(req.body.tagline, 160), str(req.body.description, 4000),
    str(req.body.industry, 80), str(req.body.country, 2).toUpperCase() || 'RW', str(req.body.city, 80),
    str(req.body.district, 80), str(req.body.province, 80), str(req.body.phone, 40), str(req.body.email, 120),
    str(req.body.website, 200), nowIso()
  ).lastInsertRowid);
  run("INSERT INTO business_members (business_id, user_id, role) VALUES (?, ?, 'owner')", id, user.id);
  audit(user.id, 'business.create', 'business', id, null, req.ip);
  res.status(201).json({ business: mapBusiness(get('SELECT * FROM businesses WHERE id = ?', id)) });
});

router.patch('/businesses/:id', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const business = get('SELECT * FROM businesses WHERE id = ?', id);
  if (!business) return res.status(404).json({ error: 'Business not found.' });
  const fields = [];
  const values = [];
  const set = (col, val) => { fields.push(`${col} = ?`); values.push(val); };
  const map = {
    name: ['name', (v) => str(v, 140)], tagline: ['tagline', (v) => str(v, 160)],
    description: ['description', (v) => str(v, 4000)], industry: ['industry', (v) => str(v, 80)],
    city: ['city', (v) => str(v, 80)], district: ['district', (v) => str(v, 80)],
    province: ['province', (v) => str(v, 80)], phone: ['phone', (v) => str(v, 40)],
    email: ['email', (v) => str(v, 120)], website: ['website', (v) => str(v, 200)],
    foundedYear: ['founded_year', (v) => int(v)], employees: ['employees', (v) => str(v, 40)],
    logoColor: ['logo_color', (v) => str(v, 9)], coverImage: ['cover_image', (v) => str(v, 300)],
  };
  for (const [key, [col, cast]] of Object.entries(map)) {
    if (req.body[key] !== undefined) set(col, cast(req.body[key]));
  }
  if (!fields.length) return res.status(400).json({ error: 'No changes submitted.' });
  run(`UPDATE businesses SET ${fields.join(', ')} WHERE id = ?`, ...values, id);
  audit(user.id, 'business.update', 'business', id, null, req.ip);
  res.json({ business: mapBusiness(get('SELECT * FROM businesses WHERE id = ?', id)) });
});

router.post('/businesses/:id/verification', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const docName = str(req.body.documentName, 140);
  if (!docName) return res.status(400).json({ error: 'Describe the document you are submitting.', field: 'documentName' });
  const existing = get("SELECT * FROM business_verifications WHERE business_id = ? AND status = 'pending'", id);
  if (existing) return res.status(409).json({ error: 'A verification request is already waiting for review.' });
  run(
    'INSERT INTO business_verifications (business_id, document_name, document_ref, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, docName, str(req.body.documentRef, 200), str(req.body.notes, 1000), 'pending', nowIso()
  );
  run("UPDATE businesses SET verification_status = 'pending' WHERE id = ?", id);
  const admins = all("SELECT id FROM users WHERE role = 'admin'");
  admins.forEach((a) => notify(a.id, 'verification', 'New business verification request', `${get('SELECT name FROM businesses WHERE id = ?', id).name} submitted documents for review.`, '/admin/verifications'));
  audit(user.id, 'business.verification_submit', 'business', id, { docName }, req.ip);
  res.status(201).json({ ok: true, message: 'Submitted. An administrator will review the documents.' });
});

router.get('/businesses/:id/orders', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const members = all('SELECT user_id FROM business_members WHERE business_id = ?', id).map((m) => m.user_id);
  const placeholders = members.map(() => '?').join(',') || 'NULL';
  const rows = all(
    `SELECT t.*, l.title AS listing_title, l.unit AS listing_unit,
            bu.name AS buyer_name, bu.public_id AS buyer_public_id,
            se.name AS seller_name, se.public_id AS seller_public_id,
            CASE WHEN t.seller_id IN (${placeholders}) THEN 'sale' ELSE 'purchase' END AS side
     FROM transactions t JOIN listings l ON l.id = t.listing_id
     JOIN users bu ON bu.id = t.buyer_id JOIN users se ON se.id = t.seller_id
     WHERE t.seller_id IN (${placeholders}) OR t.buyer_id IN (${placeholders})
     ORDER BY t.updated_at DESC LIMIT 100`,
    ...members, ...members, ...members
  );
  res.json({
    orders: rows.map((r) => ({
      publicId: r.public_id, listing: r.listing_title, side: r.side, status: r.status,
      quantity: r.quantity, unit: r.unit, value: r.agreed_price * r.quantity, currency: r.currency,
      buyer: r.buyer_name, seller: r.seller_name, updatedAt: r.updated_at,
    })),
  });
});

router.get('/businesses/:id/customers', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const rows = all(
    `SELECT u.public_id, u.name, u.email, COUNT(t.id) AS orders,
            SUM(t.agreed_price * t.quantity) AS value, MAX(t.updated_at) AS last_order,
            SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed
     FROM transactions t
     JOIN users u ON u.id = t.buyer_id
     JOIN listings l ON l.id = t.listing_id
     WHERE l.business_id = ? AND t.buyer_id NOT IN (SELECT user_id FROM business_members WHERE business_id = ?)
     GROUP BY u.id ORDER BY value DESC`,
    id, id
  );
  res.json({
    customers: rows.map((r) => ({
      publicId: r.public_id, name: r.name, email: r.email, orders: r.orders,
      completed: r.completed, value: r.value, lastOrder: r.last_order,
    })),
  });
});

router.get('/businesses/:id/dashboard', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const business = get('SELECT * FROM businesses WHERE id = ?', id);
  if (!business) return res.status(404).json({ error: 'Business not found.' });

  const listings = all(`${LISTING_SELECT} WHERE l.business_id = ? ORDER BY l.created_at DESC`, id).map(mapListing);
  const inventory = all('SELECT * FROM inventory WHERE business_id = ? ORDER BY name', id);
  const lowStock = inventory.filter((i) => i.quantity <= (i.reorder_level || 0));
  const sales = all('SELECT * FROM sales WHERE business_id = ? ORDER BY sold_at DESC', id);
  const purchases = all('SELECT * FROM purchases WHERE business_id = ? ORDER BY purchased_at DESC', id);
  const expenses = all('SELECT * FROM expenses WHERE business_id = ? ORDER BY incurred_on DESC', id);
  const offers = all(
    `SELECT o.*, l.title AS listing_title FROM offers o JOIN listings l ON l.id = o.listing_id
     WHERE o.seller_id IN (SELECT user_id FROM business_members WHERE business_id = ?) ORDER BY o.created_at DESC LIMIT 8`, id
  );
  const transactions = all(
    `SELECT t.*, l.title AS listing_title FROM transactions t JOIN listings l ON l.id = t.listing_id
     WHERE l.business_id = ? OR t.buyer_id IN (SELECT user_id FROM business_members WHERE business_id = ?)
     ORDER BY t.updated_at DESC LIMIT 8`, id, id
  );
  const revenue = sales.filter((s) => s.status === 'paid').reduce((sum, s) => sum + Number(s.unit_price || 0) * Number(s.quantity || 0), 0);
  const spend = purchases.reduce((sum, p) => sum + Number(p.unit_price || 0) * Number(p.quantity || 0), 0);
  const expenseTotal = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const views = listings.reduce((sum, l) => sum + l.views, 0);
  const pendingOffers = get("SELECT COUNT(*) n FROM offers o JOIN listings l ON l.id=o.listing_id WHERE l.business_id = ? AND o.status='pending'", id).n;
  const impact = get('SELECT COALESCE(SUM(landfill_kg),0) qty, COALESCE(SUM(co2e_kg),0) co2 FROM impact_records WHERE business_id = ?', id);

  res.json({
    business: mapBusiness(business),
    metrics: {
      revenue, spend, expenses: expenseTotal, margin: revenue - expenseTotal - spend,
      activeListings: listings.filter((l) => l.status === 'active').length,
      views, pendingOffers, lowStock: lowStock.length,
      inventoryItems: inventory.length,
      impactQuantity: impact.qty, impactCo2e: Math.round(impact.co2 * 10) / 10,
    },
    listings: listings.slice(0, 6),
    inventory: inventory.slice(0, 6),
    lowStock: lowStock.slice(0, 5),
    offers: offers.map((o) => ({
      publicId: o.public_id, listing: o.listing_title, quantity: o.quantity, unit: o.unit,
      price: o.price, currency: o.currency, status: o.status, createdAt: o.created_at,
    })),
    transactions: transactions.map((t) => ({
      publicId: t.public_id, listing: t.listing_title, quantity: t.quantity, unit: t.unit,
      price: t.agreed_price, currency: t.currency, status: t.status, updatedAt: t.updated_at,
    })),
    sales: sales.slice(0, 5),
    expenses: expenses.slice(0, 5),
  });
});

router.get('/businesses/:id/inventory', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  res.json({
    inventory: all(
      `SELECT i.*, c.name AS category_name FROM inventory i LEFT JOIN categories c ON c.id = i.category_id
       WHERE i.business_id = ? ORDER BY i.name`, id
    ).map((i) => ({
      id: i.id, name: i.name, category: i.category_name, quantity: i.quantity, unit: i.unit,
      condition: i.condition, reorderLevel: i.reorder_level, location: i.location,
      costPrice: i.cost_price, updatedAt: i.updated_at, low: i.quantity <= (i.reorder_level || 0),
    })),
    movements: all(
      `SELECT m.*, i.name AS item_name, u.name AS actor_name FROM inventory_movements m
       JOIN inventory i ON i.id = m.inventory_id LEFT JOIN users u ON u.id = m.actor_id
       WHERE i.business_id = ? ORDER BY m.created_at DESC LIMIT 20`, id
    ),
  });
});

router.post('/businesses/:id/inventory', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const name = str(req.body.name, 140);
  if (!name) return res.status(400).json({ error: 'Enter an item name.', field: 'name' });
  const quantity = num(req.body.quantity, 0);
  const now = nowIso();
  const invId = Number(run(
    `INSERT INTO inventory (business_id, name, category_id, quantity, unit, condition, reorder_level, location, cost_price, updated_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, name, int(req.body.categoryId) || null, quantity, str(req.body.unit, 20) || 'kg',
    str(req.body.condition, 60), num(req.body.reorderLevel, 0), str(req.body.location, 100),
    num(req.body.costPrice), now, now
  ).lastInsertRowid);
  run('INSERT INTO inventory_movements (inventory_id, type, quantity, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    invId, 'in', quantity, 'Opening balance', user.id, now);
  audit(user.id, 'inventory.create', 'inventory', invId, null, req.ip);
  res.status(201).json({ id: invId });
});

router.post('/businesses/:id/inventory/:itemId/movements', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const item = get('SELECT * FROM inventory WHERE id = ? AND business_id = ?', int(req.params.itemId), id);
  if (!item) return res.status(404).json({ error: 'Inventory item not found.' });
  const type = ['in', 'out', 'adjust'].includes(req.body.type) ? req.body.type : 'in';
  const quantity = num(req.body.quantity);
  if (!quantity || quantity <= 0) return res.status(400).json({ error: 'Enter a quantity.', field: 'quantity' });
  const next = type === 'out' ? Math.max(0, item.quantity - quantity) : type === 'in' ? item.quantity + quantity : quantity;
  const now = nowIso();
  tx(() => {
    run('UPDATE inventory SET quantity = ?, updated_at = ? WHERE id = ?', next, now, item.id);
    run('INSERT INTO inventory_movements (inventory_id, type, quantity, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      item.id, type, quantity, str(req.body.note, 300), user.id, now);
  });
  res.json({ ok: true, quantity: next });
});

router.patch('/businesses/:id/inventory/:itemId', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  const item = get('SELECT * FROM inventory WHERE id = ? AND business_id = ?', int(req.params.itemId), id);
  if (!item) return res.status(404).json({ error: 'Inventory item not found.' });
  const fields = [];
  const values = [];
  const set = (c, v) => { fields.push(`${c} = ?`); values.push(v); };
  if (req.body.name !== undefined) set('name', str(req.body.name, 140));
  if (req.body.unit !== undefined) set('unit', str(req.body.unit, 20));
  if (req.body.condition !== undefined) set('condition', str(req.body.condition, 60));
  if (req.body.reorderLevel !== undefined) set('reorder_level', num(req.body.reorderLevel, 0));
  if (req.body.location !== undefined) set('location', str(req.body.location, 100));
  if (req.body.costPrice !== undefined) set('cost_price', num(req.body.costPrice));
  if (!fields.length) return res.status(400).json({ error: 'No changes submitted.' });
  set('updated_at', nowIso());
  run(`UPDATE inventory SET ${fields.join(', ')} WHERE id = ?`, ...values, item.id);
  res.json({ ok: true });
});

router.delete('/businesses/:id/inventory/:itemId', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  run('DELETE FROM inventory WHERE id = ? AND business_id = ?', int(req.params.itemId), id);
  res.json({ ok: true });
});

router.post('/businesses/:id/sales', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  if (!str(req.body.item, 140) || !str(req.body.buyerName, 120)) {
    return res.status(400).json({ error: 'Item and buyer name are required.' });
  }
  const saleId = Number(run(
    `INSERT INTO sales (business_id, listing_id, buyer_name, item, quantity, unit, unit_price, currency, status, sold_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, int(req.body.listingId) || null, str(req.body.buyerName, 120), str(req.body.item, 140),
    num(req.body.quantity, 0), str(req.body.unit, 20) || 'kg', num(req.body.unitPrice, 0),
    str(req.body.currency, 3) || 'RWF', str(req.body.status, 20) || 'paid',
    str(req.body.soldAt, 30) || nowIso().slice(0, 10), str(req.body.notes, 500)
  ).lastInsertRowid);
  audit(user.id, 'sale.create', 'sale', saleId, null, req.ip);
  res.status(201).json({ id: saleId });
});

router.get('/businesses/:id/sales', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  res.json({ sales: all('SELECT * FROM sales WHERE business_id = ? ORDER BY sold_at DESC', id) });
});

router.post('/businesses/:id/purchases', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  if (!str(req.body.item, 140) || !str(req.body.supplierName, 120)) {
    return res.status(400).json({ error: 'Item and supplier are required.' });
  }
  const pid = Number(run(
    `INSERT INTO purchases (business_id, supplier_name, item, quantity, unit, unit_price, currency, status, purchased_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, str(req.body.supplierName, 120), str(req.body.item, 140), num(req.body.quantity, 0),
    str(req.body.unit, 20) || 'kg', num(req.body.unitPrice, 0), str(req.body.currency, 3) || 'RWF',
    str(req.body.status, 20) || 'received', str(req.body.purchasedAt, 30) || nowIso().slice(0, 10), str(req.body.notes, 500)
  ).lastInsertRowid);
  audit(user.id, 'purchase.create', 'purchase', pid, null, req.ip);
  res.status(201).json({ id: pid });
});

router.get('/businesses/:id/purchases', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  res.json({ purchases: all('SELECT * FROM purchases WHERE business_id = ? ORDER BY purchased_at DESC', id) });
});

router.post('/businesses/:id/expenses', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = requireMember(req, res, id);
  if (!user) return;
  const amount = num(req.body.amount);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Enter the expense amount.', field: 'amount' });
  const eid = Number(run(
    'INSERT INTO expenses (business_id, category, description, amount, currency, incurred_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, str(req.body.category, 60) || 'Other', str(req.body.description, 300), amount,
    str(req.body.currency, 3) || 'RWF', str(req.body.incurredOn, 30) || nowIso().slice(0, 10), nowIso()
  ).lastInsertRowid);
  audit(user.id, 'expense.create', 'expense', eid, null, req.ip);
  res.status(201).json({ id: eid });
});

router.get('/businesses/:id/expenses', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  res.json({ expenses: all('SELECT * FROM expenses WHERE business_id = ? ORDER BY incurred_on DESC', id) });
});

router.post('/businesses/:id/suppliers', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  if (!str(req.body.name, 120)) return res.status(400).json({ error: 'Enter the supplier name.' });
  const sid = Number(run(
    'INSERT INTO suppliers (business_id, name, contact, material, location, rating, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, str(req.body.name, 120), str(req.body.contact, 120), str(req.body.material, 120),
    str(req.body.location, 120), num(req.body.rating), str(req.body.notes, 500), nowIso()
  ).lastInsertRowid);
  res.status(201).json({ id: sid });
});

router.get('/businesses/:id/suppliers', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  res.json({ suppliers: all('SELECT * FROM suppliers WHERE business_id = ? ORDER BY name', id) });
});

router.get('/businesses/:id/analytics', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  if (!requireMember(req, res, id)) return;
  const sales = all('SELECT * FROM sales WHERE business_id = ? ORDER BY sold_at', id);
  const purchases = all('SELECT * FROM purchases WHERE business_id = ? ORDER BY purchased_at', id);
  const expenses = all('SELECT * FROM expenses WHERE business_id = ? ORDER BY incurred_on', id);
  const listings = all('SELECT title, views, status FROM listings WHERE business_id = ?', id);
  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setMonth(d.getMonth() - i, 1);
    months.push(d.toISOString().slice(0, 7));
  }
  const series = months.map((m) => ({
    month: m,
    revenue: sales.filter((s) => s.sold_at.startsWith(m)).reduce((sum, s) => sum + Number(s.unit_price || 0) * Number(s.quantity || 0), 0),
    spend: purchases.filter((p) => p.purchased_at.startsWith(m)).reduce((sum, p) => sum + Number(p.unit_price || 0) * Number(p.quantity || 0), 0)
      + expenses.filter((e) => e.incurred_on.startsWith(m)).reduce((sum, e) => sum + Number(e.amount || 0), 0),
  }));
  const expenseByCategory = {};
  expenses.forEach((e) => { expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + Number(e.amount || 0); });
  res.json({
    series,
    expenseByCategory: Object.entries(expenseByCategory).map(([category, amount]) => ({ category, amount })),
    listings: listings.sort((a, b) => b.views - a.views),
    totals: {
      revenue: series.reduce((s, m) => s + m.revenue, 0),
      spend: series.reduce((s, m) => s + m.spend, 0),
      salesCount: sales.length,
      purchaseCount: purchases.length,
    },
  });
});

router.post('/businesses/:id/follow', requireAuth, (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const user = currentUser(req);
  if (user.id === get('SELECT owner_id FROM businesses WHERE id = ?', id)?.owner_id) {
    return res.status(400).json({ error: 'You cannot follow your own business.' });
  }
  const existing = get('SELECT 1 AS x FROM follows WHERE follower_id = ? AND business_id = ?', user.id, id);
  if (existing) {
    run('DELETE FROM follows WHERE follower_id = ? AND business_id = ?', user.id, id);
    return res.json({ following: false });
  }
  run('INSERT INTO follows (follower_id, business_id, created_at) VALUES (?, ?, ?)', user.id, id, nowIso());
  res.json({ following: true });
});

router.get('/businesses/:id/reviews', (req, res) => {
  const id = resolveBusinessId(req.params.id);
  const rows = all(
    `SELECT r.*, u.name AS author_name FROM reviews r JOIN users u ON u.id = r.author_id
     WHERE r.target_type = 'business' AND r.target_id = ? ORDER BY r.created_at DESC`, id
  );
  res.json({ reviews: rows, average: rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : null });
});

export default router;
