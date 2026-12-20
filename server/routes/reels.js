import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { mapReel } from '../lib/serialize.js';
import { uid, str, int, audit, paginate } from '../lib/util.js';
import { upload } from '../lib/upload.js';

const router = Router();

const REEL_SELECT = `
  SELECT r.*, u.name AS creator_name, u.public_id AS creator_public_id, u.avatar_color AS creator_color,
         b.name AS business_name, b.slug AS business_slug, b.verified AS business_verified,
         l.public_id AS listing_public_id, l.title AS listing_title, l.price AS listing_price,
         l.currency AS listing_currency, l.images AS listing_images,
         (SELECT COUNT(*) FROM reel_likes rl WHERE rl.reel_id = r.id) AS like_count,
         (SELECT COUNT(*) FROM reel_comments rc WHERE rc.reel_id = r.id) AS comment_count,
         (SELECT COUNT(*) FROM reel_likes rl WHERE rl.reel_id = r.id AND rl.user_id = ?) AS liked,
         (SELECT COUNT(*) FROM reel_saves rs WHERE rs.reel_id = r.id AND rs.user_id = ?) AS saved
  FROM reels r JOIN users u ON u.id = r.creator_id
  LEFT JOIN businesses b ON b.id = r.business_id
  LEFT JOIN listings l ON l.id = r.listing_id`;

router.get('/reels', (req, res) => {
  const user = currentUser(req);
  const uidParam = user?.id || 0;
  const where = ["r.status = 'published'"];
  const params = [uidParam, uidParam];
  if (req.query.category) { where.push('r.category = ?'); params.push(str(req.query.category, 40)); }
  if (req.query.creator) { where.push('u.public_id = ?'); params.push(str(req.query.creator, 40)); }
  if (req.query.following === 'true' && user) {
    where.push('r.business_id IN (SELECT business_id FROM follows WHERE follower_id = ?)');
    params.push(user.id);
  }
  const rows = all(`${REEL_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC LIMIT 30`, ...params);
  res.json({
    reels: rows.map(mapReel),
    categories: all("SELECT category, COUNT(*) n FROM reels WHERE status='published' GROUP BY category ORDER BY n DESC"),
  });
});

router.get('/reels/mine', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(`${REEL_SELECT} WHERE r.creator_id = ? ORDER BY r.created_at DESC`, user.id, user.id, user.id);
  res.json({ reels: rows.map(mapReel) });
});

router.get('/reels/:publicId', (req, res) => {
  const user = currentUser(req);
  const u = user?.id || 0;
  const row = get(`${REEL_SELECT} WHERE r.public_id = ?`, u, u, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Reel not found.' });
  const comments = all(
    `SELECT rc.*, u.name AS author_name, u.avatar_color AS author_color FROM reel_comments rc
     JOIN users u ON u.id = rc.user_id WHERE rc.reel_id = ? ORDER BY rc.created_at DESC`, row.id
  );
  res.json({
    reel: mapReel(row),
    comments: comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, author: { name: c.author_name, color: c.author_color } })),
  });
});

router.post('/reels', requireAuth, (req, res) => {
  const user = currentUser(req);
  const title = str(req.body.title, 140);
  if (title.length < 4) return res.status(400).json({ error: 'Give your reel a title.', field: 'title' });
  if (!str(req.body.videoUrl, 300)) return res.status(400).json({ error: 'Upload a video first.', field: 'videoUrl' });
  const listing = req.body.listingId ? get('SELECT * FROM listings WHERE public_id = ?', str(req.body.listingId, 60)) : null;
  const id = Number(run(
    `INSERT INTO reels (public_id, creator_id, business_id, title, description, video_url, poster, category, listing_id, hashtags, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('reel_'), user.id, listing?.business_id || user.business?.id || null, title,
    str(req.body.description, 2000), str(req.body.videoUrl, 300), str(req.body.poster, 300),
    str(req.body.category, 40) || 'Recycling', listing?.id || null,
    JSON.stringify((req.body.hashtags || []).slice(0, 8)), 'published', nowIso()
  ).lastInsertRowid);
  audit(user.id, 'reel.create', 'reel', id, null, req.ip);
  res.status(201).json({ reel: get('SELECT public_id FROM reels WHERE id = ?', id) });
});

router.post('/reels/upload', requireAuth, upload.single('video'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a video file to upload.' });
  res.status(201).json({ url: `/uploads/${req.file.filename}`, type: req.file.mimetype });
});

router.post('/reels/:publicId/like', requireAuth, (req, res) => {
  const user = currentUser(req);
  const reel = get('SELECT * FROM reels WHERE public_id = ?', req.params.publicId);
  if (!reel) return res.status(404).json({ error: 'Reel not found.' });
  const existing = get('SELECT 1 AS x FROM reel_likes WHERE reel_id = ? AND user_id = ?', reel.id, user.id);
  if (existing) {
    run('DELETE FROM reel_likes WHERE reel_id = ? AND user_id = ?', reel.id, user.id);
    return res.json({ liked: false });
  }
  run('INSERT INTO reel_likes (reel_id, user_id, created_at) VALUES (?, ?, ?)', reel.id, user.id, nowIso());
  res.json({ liked: true });
});

router.post('/reels/:publicId/save', requireAuth, (req, res) => {
  const user = currentUser(req);
  const reel = get('SELECT * FROM reels WHERE public_id = ?', req.params.publicId);
  if (!reel) return res.status(404).json({ error: 'Reel not found.' });
  const existing = get('SELECT 1 AS x FROM reel_saves WHERE reel_id = ? AND user_id = ?', reel.id, user.id);
  if (existing) {
    run('DELETE FROM reel_saves WHERE reel_id = ? AND user_id = ?', reel.id, user.id);
    return res.json({ saved: false });
  }
  run('INSERT INTO reel_saves (reel_id, user_id, created_at) VALUES (?, ?, ?)', reel.id, user.id, nowIso());
  res.json({ saved: true });
});

router.post('/reels/:publicId/comments', requireAuth, (req, res) => {
  const user = currentUser(req);
  const body = str(req.body.body, 1200);
  if (!body) return res.status(400).json({ error: 'Write a comment first.' });
  const reel = get('SELECT * FROM reels WHERE public_id = ?', req.params.publicId);
  if (!reel) return res.status(404).json({ error: 'Reel not found.' });
  const id = Number(run('INSERT INTO reel_comments (reel_id, user_id, body, created_at) VALUES (?, ?, ?, ?)',
    reel.id, user.id, body, nowIso()).lastInsertRowid);
  res.status(201).json({ comment: { id, body, author: { name: user.name, color: user.avatar_color }, createdAt: nowIso() } });
});

router.post('/reels/:publicId/view', (req, res) => {
  const reel = get('SELECT id FROM reels WHERE public_id = ?', req.params.publicId);
  if (reel) run('UPDATE reels SET views = views + 1 WHERE id = ?', reel.id);
  res.json({ ok: true });
});

router.delete('/reels/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const reel = get('SELECT * FROM reels WHERE public_id = ?', req.params.publicId);
  if (!reel) return res.status(404).json({ error: 'Reel not found.' });
  if (reel.creator_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'You can only delete your own reels.' });
  run('DELETE FROM reels WHERE id = ?', reel.id);
  audit(user.id, 'reel.delete', 'reel', reel.id, null, req.ip);
  res.json({ ok: true });
});

export default router;
