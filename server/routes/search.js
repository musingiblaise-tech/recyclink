import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth, rateLimit } from '../lib/auth.js';
import { LISTING_SELECT, mapListing } from '../lib/serialize.js';
import { str, int, paginate } from '../lib/util.js';
import {
  expand, detect, listingWhere, scoreListing, searchOthers, countOthers, suggest,
  translateQuery, guessLanguage, normalize, prefixConcepts,
} from '../lib/search.js';

const router = Router();

const MAX_MATCHES = 300;

/** Ranked listings for a query. Bounded, and the response says when it was hit. */
function findListings(query, { limit = MAX_MATCHES } = {}) {
  const { groups } = expand(query);
  if (!groups.length) return { rows: [], groups, capped: false };
  const match = listingWhere(query);
  const rows = all(
    `${LISTING_SELECT} WHERE l.status = 'active' AND ${match.sql} LIMIT ${limit}`,
    ...match.params
  );
  const scored = rows
    .map((row) => ({ row, score: scoreListing({ ...row, verified: row.business_verified }, groups) }))
    .sort((a, b) => b.score - a.score || String(b.row.created_at).localeCompare(String(a.row.created_at)));
  return { rows: scored.map((s) => s.row), groups, capped: rows.length === limit };
}

function recordHistory(user, query, results) {
  if (!user || query.length < 2) return;
  const existing = get('SELECT id FROM search_history WHERE user_id = ? AND query = ?', user.id, query);
  if (existing) {
    run('UPDATE search_history SET created_at = ?, results = ? WHERE id = ?', nowIso(), results, existing.id);
  } else {
    run('INSERT INTO search_history (user_id, query, results, created_at) VALUES (?, ?, ?, ?)', user.id, query, results, nowIso());
    const extra = all(
      'SELECT id FROM search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT -1 OFFSET 20', user.id
    );
    for (const row of extra) run('DELETE FROM search_history WHERE id = ?', row.id);
  }
}

const historyFor = (user) => (user
  ? all('SELECT query, results, created_at FROM search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 8', user.id)
    .map((r) => ({ query: r.query, results: r.results, createdAt: r.created_at }))
  : []);

// Rows leave the database with snake_case columns; the client reads one shape.
const mapOthers = (others) => ({
  businesses: (others.businesses || []).map((b) => ({
    id: b.id, slug: b.slug, name: b.name, industry: b.industry,
    city: b.city, country: b.country, verified: !!b.verified, logoColor: b.logo_color,
  })),
  designers: (others.designers || []).map((d) => ({
    id: d.id, slug: d.slug, brand: d.brand, bio: d.bio, verified: !!d.verified,
  })),
  reels: (others.reels || []).map((r) => ({
    id: r.id, publicId: r.public_id, title: r.title, poster: r.poster,
    category: r.category, creatorName: r.creator_name,
  })),
  collections: (others.collections || []).map((c) => ({
    id: c.id, slug: c.slug, title: c.title, brand: c.brand, coverImage: c.cover_image,
  })),
  logistics: (others.logistics || []).map((p) => ({
    id: p.id, publicId: p.public_id, name: p.name, serviceArea: p.service_area,
    vehicles: p.vehicles, verified: !!p.verified,
  })),
  pathways: (others.pathways || []).map((p) => ({
    id: p.id, slug: p.slug, title: p.title, material: p.material_name, product: p.product,
  })),
});

function shapeSearch({ query, listings, total, capped, page, pages, concepts, leftover, others, counts, extra = {} }) {
  return {
    query,
    concepts: concepts.map((c) => ({
      key: c.key, label: c.label, matched: c.matched, categories: c.categories,
      href: c.categories[0] ? `/marketplace?category=${c.categories[0]}` : null,
    })),
    leftover,
    listings: listings.map(mapListing),
    total,
    page,
    pages,
    capped,
    others: mapOthers(others),
    counts,
    ...extra,
  };
}

/**
 * The universal search. One query, six kinds of thing, and a plain account of
 * what the query was understood to mean.
 */
router.get('/', async (req, res) => {
  const user = currentUser(req);
  const query = str(req.query.q, 120).trim();
  const { page, limit, offset } = paginate(req, 12, 48);
  const started = Date.now();

  if (!query) {
    return res.json(shapeSearch({
      query: '', listings: [], total: 0, capped: false, page, pages: 0,
      concepts: [], leftover: [], others: {}, counts: {},
      extra: { recent: historyFor(user), tookMs: 0 },
    }));
  }

  if (!rateLimit(`search:${user?.id || req.ip}`, 90, 60_000)) {
    return res.status(429).json({ error: 'Too many searches in a minute. Give it a moment.' });
  }

  let { rows, capped } = findListings(query);
  let others = searchOthers(query);
  let counts = countOthers(query);
  let usedQuery = query;
  let translatedFrom = null;

  const empty = rows.length === 0 && Object.values(others).every((list) => list.length === 0);
  if (empty) {
    const language = guessLanguage(query);
    const translated = await translateQuery(query, language || 'rw');
    if (translated) {
      const retry = findListings(translated);
      const retryOthers = searchOthers(translated);
      if (retry.rows.length || Object.values(retryOthers).some((list) => list.length)) {
        rows = retry.rows;
        capped = retry.capped;
        others = retryOthers;
        counts = countOthers(translated);
        translatedFrom = { language: language || 'rw', text: translated };
        usedQuery = translated;
      }
    }
  }

  const total = rows.length;
  const pageRows = rows.slice(offset, offset + limit);
  const suggestions = total === 0 ? suggest(query) : [];

  recordHistory(user, query, total);
  const reading = detect(usedQuery);

  res.json(shapeSearch({
    query,
    listings: pageRows,
    total,
    capped,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    concepts: reading.concepts,
    leftover: reading.leftover,
    others,
    counts,
    extra: {
      translatedFrom,
      suggestions,
      recent: historyFor(user),
      tookMs: Date.now() - started,
    },
  }));
});

/** Type-ahead: what the box offers while someone is still typing. */
router.get('/suggest', (req, res) => {
  const query = str(req.query.q, 80).trim();
  if (query.length < 2) return res.json({ concepts: [], listings: [], suggestions: [] });
  let { concepts } = expand(query);
  // Still typing a word: offer what it could become.
  if (!concepts.length) concepts = prefixConcepts(query);
  const match = listingWhere(query);
  const listings = match.sql
    ? all(`SELECT l.public_id, l.title FROM listings l JOIN categories c ON c.id = l.category_id
           WHERE l.status = 'active' AND ${match.sql} LIMIT 5`, ...match.params)
    : [];
  res.json({
    concepts: concepts.map((c) => ({ key: c.key, label: c.label, matched: c.matched, href: c.categories[0] ? `/marketplace?category=${c.categories[0]}` : null })),
    listings: listings.map((l) => ({ publicId: l.public_id, title: l.title })),
    suggestions: listings.length ? [] : suggest(query),
  });
});

router.get('/history', requireAuth, (req, res) => {
  res.json({ history: historyFor(currentUser(req)) });
});

router.delete('/history', requireAuth, (req, res) => {
  run('DELETE FROM search_history WHERE user_id = ?', currentUser(req).id);
  res.json({ ok: true });
});

router.delete('/history/:id', requireAuth, (req, res) => {
  run('DELETE FROM search_history WHERE id = ? AND user_id = ?', int(req.params.id), currentUser(req).id);
  res.json({ ok: true });
});

/** Saved searches keep the filters as well as the words, so reopening one works. */
router.get('/saved', requireAuth, (req, res) => {
  res.json({
    saved: all('SELECT id, name, query, created_at FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC', currentUser(req).id)
      .map((s) => ({ id: s.id, name: s.name, query: s.query, createdAt: s.created_at, href: `/search?q=${encodeURIComponent(s.query)}` })),
  });
});

router.post('/saved', requireAuth, (req, res) => {
  const query = str(req.body.query, 200).trim();
  if (normalize(query).length < 2) return res.status(400).json({ error: 'Search for something first.', field: 'query' });
  const name = str(req.body.name, 80) || query;
  const existing = get('SELECT id FROM saved_searches WHERE user_id = ? AND query = ?', currentUser(req).id, query);
  if (existing) return res.status(409).json({ error: 'That search is already saved.' });
  const id = Number(run('INSERT INTO saved_searches (user_id, name, query, created_at) VALUES (?, ?, ?, ?)',
    currentUser(req).id, name, query, nowIso()).lastInsertRowid);
  res.status(201).json({ saved: { id, name, query } });
});

router.delete('/saved/:id', requireAuth, (req, res) => {
  run('DELETE FROM saved_searches WHERE id = ? AND user_id = ?', int(req.params.id), currentUser(req).id);
  res.json({ ok: true });
});

export default router;
