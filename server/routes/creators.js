/**
 * Public seller and creator profiles.
 *
 * A reel is only useful if you can reach the person who made it: see what else
 * they sell, message them, and follow their new material. This is the page
 * behind the avatar on a reel and behind the seller line on a listing.
 */
import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { LISTING_SELECT, mapListing, mapReel } from '../lib/serialize.js';
import { str } from '../lib/util.js';

const router = Router();

function followState(viewerId, creator) {
  if (!viewerId || viewerId === creator.id) return { following: false, own: viewerId === creator.id };
  const row = creator.business_id
    ? get('SELECT 1 AS x FROM follows WHERE follower_id = ? AND business_id = ?', viewerId, creator.business_id)
    : get('SELECT 1 AS x FROM user_follows WHERE follower_id = ? AND creator_id = ?', viewerId, creator.id);
  return { following: !!row, own: false };
}

function followerCount(creator) {
  if (creator.business_id) {
    return get('SELECT COUNT(*) n FROM follows WHERE business_id = ?', creator.business_id).n;
  }
  return get('SELECT COUNT(*) n FROM user_follows WHERE creator_id = ?', creator.id).n;
}

router.get('/creators/:publicId', (req, res) => {
  const viewer = currentUser(req);
  const creator = get('SELECT * FROM users WHERE public_id = ?', str(req.params.publicId, 60));
  if (!creator || creator.status === 'suspended') return res.status(404).json({ error: 'This account could not be found.' });

  const business = get(
    'SELECT * FROM businesses WHERE id IN (SELECT business_id FROM business_members WHERE user_id = ?) LIMIT 1',
    creator.id
  );

  const listings = all(
    `${LISTING_SELECT} WHERE l.seller_id = ? AND l.status = 'active' ORDER BY l.featured DESC, l.created_at DESC LIMIT 24`,
    creator.id
  ).map(mapListing);

  const reels = all(
    `SELECT r.*, u.name AS creator_name, u.public_id AS creator_public_id, u.avatar_color AS creator_color
     FROM reels r JOIN users u ON u.id = r.creator_id
     WHERE r.creator_id = ? AND r.status = 'published'
     ORDER BY r.created_at DESC LIMIT 12`,
    creator.id
  ).map(mapReel);

  const stats = {
    listings: listings.length,
    reels: get("SELECT COUNT(*) n FROM reels WHERE creator_id = ? AND status = 'published'", creator.id).n,
    completed: get("SELECT COUNT(*) n FROM transactions WHERE seller_id = ? AND status = 'completed'", creator.id).n,
    followers: followerCount({ ...creator, business_id: business?.id }),
  };

  const record = get(
    'SELECT COALESCE(SUM(quantity),0) qty FROM impact_records WHERE user_id = ?',
    creator.id
  );

  res.json({
    creator: {
      id: creator.id,
      publicId: creator.public_id,
      name: creator.name,
      accountType: creator.account_type,
      avatarColor: creator.avatar_color,
      country: creator.country,
      district: creator.district,
      memberSince: creator.created_at,
      bio: creator.bio || null,
      business: business
        ? { slug: business.slug, name: business.name, verified: !!business.verified, logoColor: business.logo_color, industry: business.industry }
        : null,
    },
    stats: { ...stats, recordedKg: Math.round(record.qty) },
    listings,
    reels,
    ...followState(viewer?.id, { ...creator, business_id: business?.id }),
  });
});

router.post('/creators/:publicId/follow', requireAuth, (req, res) => {
  const viewer = currentUser(req);
  const creator = get('SELECT * FROM users WHERE public_id = ?', str(req.params.publicId, 60));
  if (!creator) return res.status(404).json({ error: 'This account could not be found.' });
  if (creator.id === viewer.id) return res.status(400).json({ error: 'You cannot follow your own account.' });

  const business = get(
    'SELECT * FROM businesses WHERE id IN (SELECT business_id FROM business_members WHERE user_id = ?) LIMIT 1',
    creator.id
  );
  const now = nowIso();
  if (business) {
    run('INSERT OR IGNORE INTO follows (follower_id, business_id, created_at) VALUES (?, ?, ?)', viewer.id, business.id, now);
  } else {
    run('INSERT OR IGNORE INTO user_follows (follower_id, creator_id, created_at) VALUES (?, ?, ?)', viewer.id, creator.id, now);
  }
  res.json({ following: true, followers: followerCount({ ...creator, business_id: business?.id }) });
});

router.delete('/creators/:publicId/follow', requireAuth, (req, res) => {
  const viewer = currentUser(req);
  const creator = get('SELECT * FROM users WHERE public_id = ?', str(req.params.publicId, 60));
  if (!creator) return res.status(404).json({ error: 'This account could not be found.' });

  const business = get(
    'SELECT * FROM businesses WHERE id IN (SELECT business_id FROM business_members WHERE user_id = ?) LIMIT 1',
    creator.id
  );
  if (business) {
    run('DELETE FROM follows WHERE follower_id = ? AND business_id = ?', viewer.id, business.id);
  } else {
    run('DELETE FROM user_follows WHERE follower_id = ? AND creator_id = ?', viewer.id, creator.id);
  }
  res.json({ following: false, followers: followerCount({ ...creator, business_id: business?.id }) });
});

// Accounts the viewer follows, newest first. Used by the dashboard rail.
router.get('/following', requireAuth, (req, res) => {
  const viewer = currentUser(req);
  const businesses = all(
    `SELECT b.slug, b.name, b.logo_color, b.verified FROM follows f JOIN businesses b ON b.id = f.business_id
     WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 30`,
    viewer.id
  );
  const people = all(
    `SELECT u.public_id, u.name, u.avatar_color FROM user_follows uf JOIN users u ON u.id = uf.creator_id
     WHERE uf.follower_id = ? ORDER BY uf.created_at DESC LIMIT 30`,
    viewer.id
  );
  res.json({
    businesses: businesses.map((b) => ({ slug: b.slug, name: b.name, logoColor: b.logo_color, verified: !!b.verified })),
    people: people.map((p) => ({ publicId: p.public_id, name: p.name, avatarColor: p.avatar_color })),
  });
});

export default router;
