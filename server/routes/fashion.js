import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { LISTING_SELECT, mapListing } from '../lib/serialize.js';
import { uid, str, int, slugify, audit, paginate, json } from '../lib/util.js';

const router = Router();

const DESIGNER_SELECT = `
  SELECT d.*, b.name AS business_name, b.slug AS business_slug, b.verified AS business_verified,
         (SELECT COUNT(*) FROM collections c WHERE c.designer_id = d.id AND c.status='published') AS collection_count,
         (SELECT COUNT(*) FROM listings l JOIN collections c ON c.id IN (SELECT collection_id FROM collection_items WHERE listing_id = l.id)
          WHERE c.designer_id = d.id AND l.status='active') AS product_count
  FROM designers d LEFT JOIN businesses b ON b.id = d.business_id`;

router.get('/fashion/overview', (_req, res) => {
  const designers = all(`${DESIGNER_SELECT} ORDER BY d.verified DESC, d.created_at DESC LIMIT 4`);
  const collections = all(
    `SELECT c.*, d.brand AS designer_brand, d.slug AS designer_slug,
            (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS item_count
     FROM collections c JOIN designers d ON d.id = c.designer_id
     WHERE c.status = 'published' ORDER BY c.published_at DESC LIMIT 3`
  );
  const arrivals = all(`${LISTING_SELECT} WHERE l.kind = 'fashion' AND l.status='active' ORDER BY l.created_at DESC LIMIT 8`).map(mapListing);
  const textile = all(
    `${LISTING_SELECT} WHERE l.status='active' AND c.slug = 'textiles' ORDER BY l.created_at DESC LIMIT 4`
  ).map(mapListing);
  const stats = {
    designers: get('SELECT COUNT(*) n FROM designers').n,
    products: get("SELECT COUNT(*) n FROM listings WHERE kind='fashion' AND status='active'").n,
    collections: get("SELECT COUNT(*) n FROM collections WHERE status='published'").n,
  };
  res.json({
    designers: designers.map((d) => ({
      publicId: d.public_id, brand: d.brand, slug: d.slug, bio: d.bio, location: d.location,
      coverImage: d.cover_image, verified: !!d.verified, materials: d.materials,
      collectionCount: d.collection_count, productCount: d.product_count,
      business: d.business_name ? { name: d.business_name, slug: d.business_slug, verified: !!d.business_verified } : null,
    })),
    collections: collections.map((c) => ({
      publicId: c.public_id, title: c.title, slug: c.slug, description: c.description, cover: c.cover_image,
      season: c.season, publishedAt: c.published_at, itemCount: c.item_count,
      designer: { brand: c.designer_brand, slug: c.designer_slug },
    })),
    arrivals,
    textile,
    stats,
  });
});

router.get('/designers', (req, res) => {
  const { page, limit, offset } = paginate(req, 12, 48);
  const where = ['1=1'];
  const params = [];
  if (req.query.q) {
    where.push('(lower(d.brand) LIKE ? OR lower(d.bio) LIKE ? OR lower(d.materials) LIKE ?)');
    const like = `%${str(req.query.q).toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (req.query.verified === 'true') where.push('d.verified = 1');
  const total = get(`SELECT COUNT(*) n FROM designers d WHERE ${where.join(' AND ')}`, ...params).n;
  const rows = all(`${DESIGNER_SELECT} WHERE ${where.join(' AND ')} ORDER BY d.verified DESC, d.brand LIMIT ? OFFSET ?`, ...params, limit, offset);
  res.json({ designers: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

router.get('/designers/:slug', (req, res) => {
  const d = get(`${DESIGNER_SELECT} WHERE d.slug = ?`, req.params.slug);
  if (!d) return res.status(404).json({ error: 'Designer not found.' });
  const collections = all('SELECT * FROM collections WHERE designer_id = ? AND status = ? ORDER BY published_at DESC', d.id, 'published');
  const products = all(
    `${LISTING_SELECT} WHERE l.kind = 'fashion' AND l.status = 'active' AND l.id IN
     (SELECT ci.listing_id FROM collection_items ci JOIN collections c ON c.id = ci.collection_id WHERE c.designer_id = ?)
     ORDER BY l.created_at DESC`, d.id
  ).map(mapListing);
  const loose = all(`${LISTING_SELECT} WHERE l.kind='fashion' AND l.status='active' AND l.business_id = ? ORDER BY l.created_at DESC`, d.business_id || 0).map(mapListing);
  res.json({
    designer: {
      ...d, verified: !!d.verified,
      services: json(d.services, []), materials: d.materials,
      collectionCount: d.collection_count, productCount: d.product_count,
    },
    collections: collections.map((c) => ({
      ...c, itemCount: get('SELECT COUNT(*) n FROM collection_items WHERE collection_id = ?', c.id).n,
    })),
    products: [...products, ...loose.filter((p) => !products.some((x) => x.id === p.id))],
  });
});

router.post('/designers', requireAuth, (req, res) => {
  const user = currentUser(req);
  const brand = str(req.body.brand, 120);
  if (brand.length < 2) return res.status(400).json({ error: 'Enter your brand or studio name.', field: 'brand' });
  if (get('SELECT id FROM designers WHERE user_id = ?', user.id)) {
    return res.status(409).json({ error: 'You already have a designer profile.' });
  }
  let slug = slugify(brand);
  if (get('SELECT id FROM designers WHERE slug = ?', slug)) slug = `${slug}-${uid().slice(0, 5)}`;
  const id = Number(run(
    `INSERT INTO designers (public_id, user_id, business_id, brand, slug, bio, location, city, country, cover_image, materials, services, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('dsg_'), user.id, int(req.body.businessId) || null, brand, slug, str(req.body.bio, 3000),
    str(req.body.location, 120), str(req.body.city, 80), str(req.body.country, 2).toUpperCase() || 'RW',
    str(req.body.coverImage, 300), str(req.body.materials, 500), JSON.stringify(req.body.services || []), nowIso()
  ).lastInsertRowid);
  audit(user.id, 'designer.create', 'designer', id, null, req.ip);
  res.status(201).json({ designer: get('SELECT * FROM designers WHERE id = ?', id) });
});

router.get('/collections', (_req, res) => {
  const rows = all(
    `SELECT c.*, d.brand AS designer_brand, d.slug AS designer_slug,
       (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS item_count
     FROM collections c JOIN designers d ON d.id = c.designer_id
     WHERE c.status = 'published' ORDER BY c.published_at DESC`
  );
  res.json({ collections: rows });
});

router.get('/collections/:slug', (req, res) => {
  const c = get(
    `SELECT c.*, d.brand AS designer_brand, d.slug AS designer_slug, d.bio AS designer_bio, d.verified AS designer_verified
     FROM collections c JOIN designers d ON d.id = c.designer_id WHERE c.slug = ?`, req.params.slug
  );
  if (!c) return res.status(404).json({ error: 'Collection not found.' });
  const items = all(
    `${LISTING_SELECT} JOIN collection_items ci ON ci.listing_id = l.id WHERE ci.collection_id = ? ORDER BY ci.sort`, c.id
  ).map(mapListing);
  res.json({ collection: c, items });
});

router.post('/collections', requireAuth, (req, res) => {
  const user = currentUser(req);
  const designer = get('SELECT * FROM designers WHERE user_id = ?', user.id);
  if (!designer && user.role !== 'admin') return res.status(403).json({ error: 'Create a designer profile first.' });
  const title = str(req.body.title, 140);
  if (title.length < 2) return res.status(400).json({ error: 'Give the collection a title.', field: 'title' });
  let slug = slugify(title);
  if (get('SELECT id FROM collections WHERE slug = ?', slug)) slug = `${slug}-${uid().slice(0, 5)}`;
  const id = Number(run(
    `INSERT INTO collections (public_id, designer_id, title, slug, description, cover_image, season, published_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('col_'), designer.id, title, slug, str(req.body.description, 3000), str(req.body.coverImage, 300),
    str(req.body.season, 60), req.body.status === 'draft' ? null : nowIso(), req.body.status === 'draft' ? 'draft' : 'published', nowIso()
  ).lastInsertRowid);
  res.status(201).json({ collection: get('SELECT * FROM collections WHERE id = ?', id) });
});

router.post('/collections/:id/items', requireAuth, (req, res) => {
  const user = currentUser(req);
  const collection = get('SELECT * FROM collections WHERE id = ?', int(req.params.id));
  if (!collection) return res.status(404).json({ error: 'Collection not found.' });
  const designer = get('SELECT * FROM designers WHERE id = ?', collection.designer_id);
  if (designer.user_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'This collection is not yours.' });
  const listing = get('SELECT * FROM listings WHERE public_id = ?', str(req.body.listingId, 60));
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'You can only add your own products.' });
  run('INSERT OR IGNORE INTO collection_items (collection_id, listing_id, sort) VALUES (?, ?, ?)',
    collection.id, listing.id, get('SELECT COUNT(*) n FROM collection_items WHERE collection_id = ?', collection.id).n);
  res.status(201).json({ ok: true });
});

export default router;
