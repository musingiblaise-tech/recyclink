/**
 * First-run administration.
 *
 * SUKURA ships with no accounts. While the user table is empty, /setup can
 * create one administrator and nothing else; once any account exists these
 * routes refuse, so this is not a permanent back door.
 */
import { Router } from 'express';
import { run, get, nowIso } from '../lib/db.js';
import {
  hashPassword, createSession, sessionCookie, currentUser, publicUser, rateLimit,
} from '../lib/auth.js';
import { uid, str, emailOk, audit } from '../lib/util.js';

const router = Router();

const userCount = () => get('SELECT COUNT(*) n FROM users').n;
const reference = () => ({
  pathways: get('SELECT COUNT(*) n FROM transform_pathways').n,
  categories: get('SELECT COUNT(*) n FROM categories').n,
});

router.get('/status', (req, res) => {
  res.json({
    needsSetup: userCount() === 0,
    signedInAs: currentUser(req)?.name || null,
    reference: reference(),
  });
});

router.post('/', (req, res) => {
  if (!rateLimit(`setup:${req.ip}`, 5, 3600_000)) {
    return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  }
  if (userCount() > 0) {
    return res.status(409).json({ error: 'This platform already has an administrator. Ask an administrator to create your account.' });
  }

  const name = str(req.body.name, 120);
  const email = str(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const country = str(req.body.country, 2).toUpperCase() || 'RW';
  const language = ['en', 'rw', 'fr', 'sw', 'ar'].includes(req.body.language) ? req.body.language : 'en';

  if (name.length < 2) return res.status(400).json({ error: 'Enter your full name.', field: 'name' });
  if (!emailOk(email)) return res.status(400).json({ error: 'Enter a valid email address.', field: 'email' });
  if (password.length < 10) return res.status(400).json({ error: 'Use at least 10 characters for an administrator password.', field: 'password' });

  const now = nowIso();
  const userId = Number(run(
    `INSERT INTO users (public_id, name, email, password_hash, account_type, role, country, language, avatar_color, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'individual', 'admin', ?, ?, '#1a7f3c', 1, ?, ?)`,
    uid('usr_'), name, email, hashPassword(password), country, language, now, now
  ).lastInsertRowid);

  const { token, expires } = createSession(userId);
  res.setHeader('Set-Cookie', sessionCookie(token, expires));
  audit(userId, 'setup.admin_created', 'user', userId, null, req.ip);
  res.status(201).json({ user: publicUser(get('SELECT * FROM users WHERE id = ?', userId)) });
});

export default router;
