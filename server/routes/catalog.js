import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { LISTING_SELECT, mapListing } from '../lib/serialize.js';
import { uid, str, num, int, audit, notify, paginate, json, setting } from '../lib/util.js';
import { upload } from '../lib/upload.js';
import { thumbFor } from '../lib/transform-media.js';
import { listingWhere, searchTextFor } from '../lib/search.js';

const router = Router();

const QUALITY = ['New / unused', 'Clean and sorted', 'Mixed but recoverable', 'Requires sorting', 'Requires cleaning', 'Processed', 'Ready for manufacturing', 'Reusable', 'Not yet verified'];
const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Mixed', 'Unknown'];
const UNITS = ['kg', 'tonne', 'piece', 'litre', 'metre', 'bale'];

router.get('/meta', (_req, res) => {
  res.json({ quality: QUALITY, conditions: CONDITIONS, units: UNITS });
});

router.get('/categories', (req, res) => {
  const rows = all(
    `SELECT c.*, (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status = 'active') AS listing_count
     FROM categories c WHERE c.active = 1 AND c.division <> 'fashion' ${req.query.division ? 'AND c.division = ?' : ''} ORDER BY c.sort, c.name`,
    ...(req.query.division ? [req.query.division] : [])
  );
  res.json({
    categories: rows.map((c) => ({
      id: c.id, slug: c.slug, name: c.name, division: c.division, parentId: c.parent_id,
      unit: c.unit, listingCount: c.listing_count,
    })),
  });
});

router.get('/listings', (req, res) => {
  const { page, limit, offset } = paginate(req, 12, 48);
  const where = [`l.status = 'active'`];
  const params = [];
  // Garments and accessories belong to SUKURA Fashion. They stay out of the
  // catalogue unless a caller asks for that kind explicitly.
  const wantsFashion = req.query.kind === 'fashion';
  const q = str(req.query.q, 120);
  if (q) {
    // The same lexicon the search page uses, so "amapoto" filters by meaning here too.
    const match = listingWhere(q);
    if (match.sql) { where.push(match.sql); params.push(...match.params); }
    else return res.json({ listings: [], total: 0, page, pages: 0, facets: { provinces: [], categories: [] } });
  }
  if (req.query.kind) { where.push('l.kind = ?'); params.push(req.query.kind); }
  else where.push("(l.kind IS NULL OR l.kind <> 'fashion')");
  if (req.query.category) {
    const cat = get('SELECT id FROM categories WHERE slug = ?', req.query.category);
    if (!cat) return res.json({ listings: [], total: 0, page, pages: 0 });
    where.push('(l.category_id = ? OR c.parent_id = ?)');
    params.push(cat.id, cat.id);
  }
  if (req.query.subtype) { where.push('lower(l.subtype) = ?'); params.push(str(req.query.subtype).toLowerCase()); }
  if (req.query.province) { where.push('l.province = ?'); params.push(req.query.province); }
  if (req.query.district) { where.push('l.district = ?'); params.push(req.query.district); }
  if (req.query.quality) { where.push('l.quality = ?'); params.push(req.query.quality); }
  if (req.query.condition) { where.push('l.condition = ?'); params.push(req.query.condition); }
  if (req.query.minPrice) { where.push('l.price >= ?'); params.push(num(req.query.minPrice, 0)); }
  if (req.query.maxPrice) { where.push('l.price <= ?'); params.push(num(req.query.maxPrice, 1e12)); }
  if (req.query.minQty) { where.push('l.quantity >= ?'); params.push(num(req.query.minQty, 0)); }
  if (req.query.maxQty) { where.push('l.quantity <= ?'); params.push(num(req.query.maxQty, 1e12)); }
  if (req.query.verified === 'true') where.push('b.verified = 1');
  if (req.query.seller) { where.push('u.public_id = ?'); params.push(req.query.seller); }
  if (req.query.business) { where.push('b.slug = ?'); params.push(req.query.business); }
  if (req.query.featured === 'true') where.push('l.featured = 1');

  const sortMap = {
    newest: 'l.created_at DESC',
    oldest: 'l.created_at ASC',
    price_asc: 'l.price IS NULL, l.price ASC',
    price_desc: 'l.price DESC',
    quantity: 'l.quantity DESC',
    popular: 'l.views DESC',
  };
  const order = sortMap[req.query.sort] || 'l.featured DESC, l.created_at DESC';

  const total = get(
    `SELECT COUNT(*) AS n FROM listings l JOIN categories c ON c.id = l.category_id
     JOIN users u ON u.id = l.seller_id LEFT JOIN businesses b ON b.id = l.business_id
     WHERE ${where.join(' AND ')}`, ...params
  ).n;

  const rows = all(
    `${LISTING_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
    ...params, limit, offset
  );

  res.json({
    listings: rows.map(mapListing),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    facets: {
      // Facet counts follow the same rule as the results, otherwise a category
      // advertises items the list cannot show.
      provinces: all(`SELECT province, COUNT(*) n FROM listings WHERE status='active' AND province IS NOT NULL${wantsFashion ? '' : " AND (kind IS NULL OR kind <> 'fashion')"} GROUP BY province ORDER BY n DESC`),
      categories: all(`SELECT c.slug, c.name, COUNT(l.id) n FROM categories c LEFT JOIN listings l ON l.category_id = c.id AND l.status='active'${wantsFashion ? '' : " AND (l.kind IS NULL OR l.kind <> 'fashion')"} GROUP BY c.id ORDER BY n DESC`),
    },
  });
});

router.get('/listings/:publicId', (req, res) => {
  const row = get(`${LISTING_SELECT} WHERE l.public_id = ?`, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'This listing could not be found.' });
  const user = currentUser(req);
  run('UPDATE listings SET views = views + 1 WHERE id = ?', row.id);
  const favorite = user ? !!get('SELECT 1 AS x FROM favorites WHERE user_id = ? AND listing_id = ?', user.id, row.id) : false;
  const related = all(
    `${LISTING_SELECT} WHERE l.status='active' AND l.category_id = ? AND l.id != ? ORDER BY l.created_at DESC LIMIT 4`,
    row.category_id, row.id
  ).map(mapListing);
  const sellerStats = get(
    `SELECT COUNT(*) AS listings, COALESCE(SUM(views),0) AS views FROM listings WHERE seller_id = ? AND status='active'`,
    row.seller_id
  );
  const sellerProfile = get('SELECT bio, created_at, country FROM users WHERE id = ?', row.seller_id);
  // A material listing is also an answer to "what could this become?", so the
  // page carries the published projects for that material.
  const pathways = row.kind === 'material'
    ? all(
      `SELECT slug, title, product, minutes, safety, difficulty FROM transform_pathways
       WHERE material_slug = ? AND status = 'published'
       ORDER BY CASE safety WHEN 'household' THEN 0 WHEN 'workshop' THEN 1 ELSE 2 END, difficulty
       LIMIT 3`,
      row.category_slug
    ).map((p) => ({ ...p, media: thumbFor(p.slug) }))
    : [];
  res.json({
    listing: { ...mapListing(row), views: row.views + 1, favorite },
    pathways,
    related,
    seller: {
      ...mapListing(row).seller,
      bio: sellerProfile?.bio,
      memberSince: sellerProfile?.created_at,
      activeListings: sellerStats.listings,
    },
  });
});

function validateListing(body) {
  const errors = {};
  if (str(body.title).length < 6) errors.title = 'Give the listing a clear title of at least 6 characters.';
  if (str(body.description).length < 20) errors.description = 'Describe the material or product in at least 20 characters.';
  if (!int(body.categoryId)) errors.categoryId = 'Choose a category.';
  if (!['material', 'product', 'fashion'].includes(body.kind)) errors.kind = 'Choose a listing type.';
  if (body.kind !== 'fashion') {
    if (!num(body.quantity) || num(body.quantity) <= 0) errors.quantity = 'Enter the available quantity.';
    if (!str(body.unit)) errors.unit = 'Choose a unit.';
  }
  if (body.priceType !== 'quote' && (num(body.price) == null || num(body.price) < 0)) {
    errors.price = 'Enter a price, or choose "Request quotes".';
  }
  return errors;
}

router.post('/listings', requireAuth, (req, res) => {
  const user = currentUser(req);
  const errors = validateListing(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', errors });
  const category = get('SELECT * FROM categories WHERE id = ?', int(req.body.categoryId));
  if (!category) return res.status(400).json({ error: 'That category does not exist.', errors: { categoryId: 'Choose a valid category.' } });
  const business = req.body.businessId
    ? get('SELECT * FROM business_members WHERE business_id = ? AND user_id = ?', int(req.body.businessId), user.id)
    : null;
  const now = nowIso();
  const id = Number(run(
    `INSERT INTO listings (public_id, seller_id, business_id, kind, title, description, category_id, subtype, quantity, unit,
      condition, quality, price, currency, price_type, moq, country, province, district, city, images, video_url, tags,
      size, colour, composition, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('lst_'), user.id, business ? business.business_id : null, req.body.kind,
    str(req.body.title, 160), str(req.body.description, 6000), category.id, str(req.body.subtype, 80),
    num(req.body.quantity), str(req.body.unit, 20) || category.unit, str(req.body.condition, 40),
    str(req.body.quality, 60), req.body.priceType === 'quote' ? null : num(req.body.price, 0),
    str(req.body.currency, 3) || 'RWF', req.body.priceType || 'negotiable', num(req.body.moq),
    str(req.body.country, 2).toUpperCase() || 'RW', str(req.body.province, 60), str(req.body.district, 60),
    str(req.body.city, 60), JSON.stringify((req.body.images || []).slice(0, 6)),
    str(req.body.videoUrl, 300), JSON.stringify((req.body.tags || []).slice(0, 10)),
    str(req.body.size, 40), str(req.body.colour, 40), str(req.body.composition, 120),
    req.body.status === 'draft' ? 'draft' : 'active', now, now
  ).lastInsertRowid);

  (req.body.images || []).slice(0, 6).forEach((url, i) => {
    if (typeof url === 'string') run('INSERT INTO listing_images (listing_id, url, sort) VALUES (?, ?, ?)', id, url, i);
  });
  const created = get('SELECT * FROM listings WHERE id = ?', id);
  run('UPDATE listings SET search_text = ? WHERE id = ?', searchTextFor(created), id);
  audit(user.id, 'listing.create', 'listing', id, { kind: req.body.kind }, req.ip);
  res.status(201).json({ listing: mapListing(get(`${LISTING_SELECT} WHERE l.id = ?`, id)) });
});

router.patch('/listings/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const row = get('SELECT * FROM listings WHERE public_id = ?', req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Listing not found.' });
  if (row.seller_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'You can only edit your own listings.' });

  const fields = [];
  const values = [];
  const set = (col, val) => { fields.push(`${col} = ?`); values.push(val); };
  const map = {
    title: ['title', (v) => str(v, 160)],
    description: ['description', (v) => str(v, 6000)],
    subtype: ['subtype', (v) => str(v, 80)],
    quantity: ['quantity', (v) => num(v)],
    unit: ['unit', (v) => str(v, 20)],
    condition: ['condition', (v) => str(v, 40)],
    quality: ['quality', (v) => str(v, 60)],
    price: ['price', (v) => num(v)],
    currency: ['currency', (v) => str(v, 3)],
    priceType: ['price_type', (v) => str(v, 20)],
    moq: ['moq', (v) => num(v)],
    province: ['province', (v) => str(v, 60)],
    district: ['district', (v) => str(v, 60)],
    city: ['city', (v) => str(v, 60)],
    size: ['size', (v) => str(v, 40)],
    colour: ['colour', (v) => str(v, 40)],
    composition: ['composition', (v) => str(v, 120)],
    status: ['status', (v) => (['active', 'paused', 'sold', 'draft'].includes(v) ? v : 'active')],
  };
  for (const [key, [col, cast]] of Object.entries(map)) {
    if (req.body[key] !== undefined) set(col, cast(req.body[key]));
  }
  if (req.body.categoryId) set('category_id', int(req.body.categoryId));
  if (req.body.images) set('images', JSON.stringify(req.body.images.slice(0, 6)));
  if (req.body.tags) set('tags', JSON.stringify(req.body.tags.slice(0, 10)));
  if (req.body.featured !== undefined && user.role === 'admin') set('featured', req.body.featured ? 1 : 0);
  if (!fields.length) return res.status(400).json({ error: 'No changes submitted.' });
  set('updated_at', nowIso());
  run(`UPDATE listings SET ${fields.join(', ')} WHERE id = ?`, ...values, row.id);
  run('UPDATE listings SET search_text = ? WHERE id = ?', searchTextFor(get('SELECT * FROM listings WHERE id = ?', row.id)), row.id);
  audit(user.id, 'listing.update', 'listing', row.id, null, req.ip);
  res.json({ listing: mapListing(get(`${LISTING_SELECT} WHERE l.id = ?`, row.id)) });
});

router.delete('/listings/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const row = get('SELECT * FROM listings WHERE public_id = ?', req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Listing not found.' });
  if (row.seller_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'You can only remove your own listings.' });
  run('DELETE FROM listings WHERE id = ?', row.id);
  audit(user.id, 'listing.delete', 'listing', row.id, null, req.ip);
  res.json({ ok: true });
});

router.get('/my/listings', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(`${LISTING_SELECT} WHERE l.seller_id = ? ORDER BY l.created_at DESC`, user.id);
  const offers = all(
    `SELECT o.listing_id, COUNT(*) n FROM offers o WHERE o.seller_id = ? AND o.status = 'pending' GROUP BY o.listing_id`, user.id
  );
  const map = Object.fromEntries(offers.map((o) => [o.listing_id, o.n]));
  res.json({ listings: rows.map((r) => ({ ...mapListing(r), pendingOffers: map[r.id] || 0 })) });
});

router.post('/favorites/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const listing = get('SELECT id FROM listings WHERE public_id = ?', req.params.publicId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const existing = get('SELECT 1 AS x FROM favorites WHERE user_id = ? AND listing_id = ?', user.id, listing.id);
  if (existing) {
    run('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?', user.id, listing.id);
    return res.json({ favorite: false });
  }
  run('INSERT INTO favorites (user_id, listing_id, created_at) VALUES (?, ?, ?)', user.id, listing.id, nowIso());
  res.json({ favorite: true });
});

router.get('/favorites', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(
    `${LISTING_SELECT} JOIN favorites f ON f.listing_id = l.id WHERE f.user_id = ? ORDER BY f.created_at DESC`, user.id
  );
  res.json({ listings: rows.map(mapListing) });
});

router.get('/saved-searches', requireAuth, (req, res) => {
  res.json({ searches: all('SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC', currentUser(req).id) });
});

router.post('/saved-searches', requireAuth, (req, res) => {
  const name = str(req.body.name, 80) || 'Saved search';
  const query = str(req.body.query, 400);
  if (!query) return res.status(400).json({ error: 'Nothing to save yet.' });
  const id = Number(run('INSERT INTO saved_searches (user_id, name, query, created_at) VALUES (?, ?, ?, ?)',
    currentUser(req).id, name, query, nowIso()).lastInsertRowid);
  res.status(201).json({ search: get('SELECT * FROM saved_searches WHERE id = ?', id) });
});

router.delete('/saved-searches/:id', requireAuth, (req, res) => {
  run('DELETE FROM saved_searches WHERE id = ? AND user_id = ?', int(req.params.id), currentUser(req).id);
  res.json({ ok: true });
});

router.post('/uploads', requireAuth, upload.array('files', 6), (req, res) => {
  const files = (req.files || []).map((f) => ({
    url: `/uploads/${f.filename}`,
    type: f.mimetype.startsWith('video') ? 'video' : 'image',
    name: f.originalname,
    size: f.size,
  }));
  if (!files.length) return res.status(400).json({ error: 'No files were uploaded.' });
  res.status(201).json({ files });
});

router.get('/home', (_req, res) => {
  const visible = "l.status='active' AND (l.kind IS NULL OR l.kind <> 'fashion')";
  const featured = all(`${LISTING_SELECT} WHERE ${visible} AND l.featured=1 ORDER BY l.created_at DESC LIMIT 4`).map(mapListing);
  const latest = all(`${LISTING_SELECT} WHERE ${visible} ORDER BY l.created_at DESC LIMIT 8`).map(mapListing);
  const categories = all(
    `SELECT c.slug, c.name, c.division, COUNT(l.id) n FROM categories c
     LEFT JOIN listings l ON l.category_id = c.id AND l.status='active'
     WHERE c.division = 'material' GROUP BY c.id ORDER BY n DESC`
  );
  const counts = {
    listings: get(`SELECT COUNT(*) n FROM listings WHERE status='active' AND (kind IS NULL OR kind <> 'fashion')`).n,
    businesses: get(`SELECT COUNT(*) n FROM businesses WHERE status='active'`).n,
    materialsKg: Math.round(get(`SELECT COALESCE(SUM(CASE WHEN unit='kg' THEN quantity WHEN unit='tonne' THEN quantity*1000 ELSE 0 END),0) n FROM listings WHERE status='active' AND (kind IS NULL OR kind <> 'fashion')`).n),
    provinces: get(`SELECT COUNT(DISTINCT province) n FROM listings WHERE status='active' AND (kind IS NULL OR kind <> 'fashion')`).n,
  };
  const reels = all(
    `SELECT r.*, u.name AS creator_name, u.public_id AS creator_public_id, u.avatar_color AS creator_color,
            b.name AS business_name, b.slug AS business_slug, b.verified AS business_verified,
            (SELECT COUNT(*) FROM reel_likes rl WHERE rl.reel_id = r.id) AS like_count,
            (SELECT COUNT(*) FROM reel_comments rc WHERE rc.reel_id = r.id) AS comment_count
     FROM reels r JOIN users u ON u.id = r.creator_id LEFT JOIN businesses b ON b.id = r.business_id
     WHERE r.status='published' ORDER BY r.created_at DESC LIMIT 3`
  ).map((r) => ({
    id: r.id, publicId: r.public_id, title: r.title, poster: r.poster, category: r.category,
    views: r.views, likes: r.like_count, creator: { name: r.creator_name, color: r.creator_color },
  }));
  res.json({
    featured, latest, categories, counts, reels,
    platform: {
      demoDataPresent: get(`SELECT COUNT(*) n FROM listings WHERE is_demo=1`).n > 0,
      impactMethodology: '/impact#methodology',
      announcement: setting('announcement', null),
    },
  });
});

export default router;
