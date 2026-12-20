import crypto from 'node:crypto';
import { all, get, run, nowIso } from './db.js';

const SESSION_COOKIE = 'sukura_session';
const SESSION_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', token, userId, nowIso(), expires);
  return { token, expires };
}

// Browsers only send Secure cookies over HTTPS; behind a TLS proxy this is safe,
// and it keeps a plain-HTTP deployment working locally.
function secureCookie() {
  return process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== '0';
}

export function sessionCookie(token, expires) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${secureCookie() ? '; Secure' : ''}; Expires=${new Date(expires).toUTCString()}`;
}

export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function readCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  return Object.fromEntries(
    header.split(';').map((part) => {
      const idx = part.indexOf('=');
      return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1))];
    })
  );
}

export function currentUser(req) {
  if (req.user !== undefined) return req.user;
  const token = readCookies(req)[SESSION_COOKIE];
  if (!token) return (req.user = null);
  const row = get(
    `SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    token
  );
  if (!row || row.expires_at < nowIso() || row.status !== 'active') return (req.user = null);
  const business = get(
    `SELECT b.* FROM businesses b JOIN business_members m ON m.business_id = b.id WHERE m.user_id = ? AND m.role IN ('owner','admin') LIMIT 1`,
    row.id
  );
  req.user = { ...row, business: business || null };
  return req.user;
}

export function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

export function requireAdmin(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (user.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.' });
  req.user = user;
  next();
}

export function requireBusiness(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  const id = Number(req.params.id || req.body.business_id || req.query.business_id);
  const member = get(
    'SELECT * FROM business_members WHERE business_id = ? AND user_id = ?',
    id,
    user.id
  );
  if (!member) return res.status(403).json({ error: 'You do not have access to this business.' });
  req.businessMember = member;
  next();
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    publicId: user.public_id,
    name: user.name,
    email: user.email,
    accountType: user.account_type,
    role: user.role,
    country: user.country,
    language: user.language,
    phone: user.phone,
    bio: user.bio,
    avatarColor: user.avatar_color,
    emailVerified: !!user.email_verified,
    createdAt: user.created_at,
    business: user.business
      ? {
          id: user.business.id,
          publicId: user.business.public_id,
          name: user.business.name,
          slug: user.business.slug,
          verified: !!user.business.verified,
          verificationStatus: user.business.verification_status,
          logoColor: user.business.logo_color,
        }
      : null,
  };
}

const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

// A correct password clears the attempt counter so ordinary sign-ins (new
// device, cleared cookies) never lock a legitimate user out.
export function clearRateLimit(key) {
  buckets.delete(key);
}

export function sweepSessions() {
  run('DELETE FROM sessions WHERE expires_at < ?', nowIso());
}
