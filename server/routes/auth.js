import { Router } from 'express';
import { get, run, nowIso } from '../lib/db.js';
import {
  hashPassword, verifyPassword, createSession, sessionCookie, clearCookie,
  currentUser, publicUser, requireAuth, rateLimit, clearRateLimit,
} from '../lib/auth.js';
import { uid, slugify, str, emailOk, audit } from '../lib/util.js';
import { sendMail, mailConfigured, esc } from '../lib/mail.js';

const router = Router();

const appBase = () => process.env.APP_URL || 'http://localhost:12000';

// One verification link per user at a time: issuing a new one retires the old,
// so a forwarded email cannot be used after the address was confirmed.
async function sendVerification(user) {
  const token = uid('ver_');
  run('UPDATE email_verifications SET used = 1 WHERE user_id = ? AND used = 0', user.id);
  run('INSERT INTO email_verifications (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    token, user.id, new Date(Date.now() + 48 * 3600_000).toISOString(), nowIso());
  const link = `${appBase()}/verify?token=${token}`;
  const mail = await sendMail({
    to: user.email,
    subject: 'Confirm your SUKURA email address',
    text: `Hello ${user.name},\n\nConfirm this address to finish setting up your SUKURA account. The link works for 48 hours.\n\n${link}\n\nIf you did not create a SUKURA account, ignore this message and nothing happens.`,
    html: `<p>Hello ${esc(user.name)},</p><p>Confirm this address to finish setting up your SUKURA account. The link works for 48 hours.</p><p><a href="${esc(link)}">Confirm my email address</a></p><p>If you did not create a SUKURA account, ignore this message and nothing happens.</p>`,
  });
  if (!mail.ok) console.error('[mail] verification not delivered:', mail.error);
  return { mail, token };
}

router.post('/register', async (req, res) => {

  const ip = req.ip;
  if (!rateLimit(`register:${ip}`, 10, 3600_000)) {
    return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  }
  const name = str(req.body.name, 120);
  const email = str(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const accountType = ['individual', 'collector', 'business', 'designer', 'logistics'].includes(req.body.accountType)
    ? req.body.accountType : 'individual';
  const country = str(req.body.country, 2).toUpperCase() || 'RW';
  const language = ['en', 'rw', 'fr', 'sw', 'ar'].includes(req.body.language) ? req.body.language : 'en';

  if (name.length < 2) return res.status(400).json({ error: 'Enter your full name.', field: 'name' });
  if (!emailOk(email)) return res.status(400).json({ error: 'Enter a valid email address.', field: 'email' });
  if (password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters for your password.', field: 'password' });
  if (get('SELECT id FROM users WHERE email = ?', email)) {
    return res.status(409).json({ error: 'An account with this email already exists.', field: 'email' });
  }

  const now = nowIso();
  const colors = ['#1a7f3c', '#6b4bd8', '#2563eb', '#a9502c', '#a9852c', '#d23b52'];
  const userId = Number(run(
    `INSERT INTO users (public_id, name, email, password_hash, account_type, country, language, avatar_color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uid('usr_'), name, email, hashPassword(password), accountType, country, language,
    colors[Math.floor(Math.random() * colors.length)], now, now
  ).lastInsertRowid);

  let businessId = null;
  const businessName = str(req.body.businessName, 140);
  if (accountType === 'business' || accountType === 'designer' || businessName) {
    if (!businessName) return res.status(400).json({ error: 'Enter your business name.', field: 'businessName' });
    let slug = slugify(businessName);
    if (get('SELECT id FROM businesses WHERE slug = ?', slug)) slug = `${slug}-${uid()}`;
    businessId = Number(run(
      `INSERT INTO businesses (public_id, owner_id, name, slug, industry, country, city, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      uid('biz_'), userId, businessName, slug,
      accountType === 'designer' ? 'Circular fashion' : 'Recycling & materials', country, str(req.body.city, 80), now
    ).lastInsertRowid);
    run('INSERT INTO business_members (business_id, user_id, role) VALUES (?, ?, ?)', businessId, userId, 'owner');
  }

  const { token, expires } = createSession(userId);
  res.setHeader('Set-Cookie', sessionCookie(token, expires));
  audit(userId, 'user.register', 'user', userId, { accountType }, ip);
  const user = get('SELECT * FROM users WHERE id = ?', userId);

  // The account is usable immediately; confirming the address only proves the
  // person can receive mail at it, so the response does not wait for the send.
  const verification = await sendVerification(user);
  res.status(201).json({
    user: publicUser({ ...user, business: businessId ? get('SELECT * FROM businesses WHERE id = ?', businessId) : null }),
    verificationSent: verification.mail.ok,
    verificationTransport: verification.mail.transport,
    // Without a mail provider nobody outside this machine can read the link.
    verificationToken: mailConfigured() ? undefined : verification.token,
  });
});

router.post('/verify-email', (req, res) => {
  const token = str(req.body.token, 120);
  if (!token) return res.status(400).json({ error: 'This confirmation link is incomplete.' });
  const row = get('SELECT * FROM email_verifications WHERE token = ? AND used = 0', token);
  if (!row) return res.status(400).json({ error: 'This link has already been used or is not valid.' });
  if (row.expires_at < nowIso()) return res.status(400).json({ error: 'This link has expired. Ask for a new one from your account settings.' });
  run('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?', nowIso(), row.user_id);
  run('UPDATE email_verifications SET used = 1 WHERE token = ?', token);
  audit(row.user_id, 'user.email_verified', 'user', row.user_id, null, req.ip);
  res.json({ ok: true });
});

router.post('/resend-verification', requireAuth, async (req, res) => {
  const user = currentUser(req);
  if (user.email_verified) return res.status(409).json({ error: 'This address is already confirmed.' });
  if (!rateLimit(`verify:${user.id}`, 3, 3600_000)) {
    return res.status(429).json({ error: 'Three messages were already sent in the last hour. Try again later.' });
  }
  const { mail, token } = await sendVerification(user);
  if (!mail.ok) {
    return res.status(502).json({ error: `The message could not be sent: ${mail.error}` });
  }
  res.json({
    ok: true,
    transport: mail.transport,
    verificationToken: mailConfigured() ? undefined : token,
    message: mailConfigured()
      ? 'Confirmation sent. Check your inbox, including the spam folder.'
      : 'Mail is not configured here, so the link was written to server/data/outbox.log.',
  });
});

router.post('/login', (req, res) => {
  const email = str(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const limitKey = `login:${req.ip}:${email}`;
  if (!rateLimit(limitKey, 8, 900_000)) {
    return res.status(429).json({ error: 'Too many sign-in attempts. Wait a few minutes and try again.' });
  }
  const user = get('SELECT * FROM users WHERE email = ?', email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is suspended. Contact support for help.' });
  }
  clearRateLimit(limitKey);
  const { token, expires } = createSession(user.id);
  res.setHeader('Set-Cookie', sessionCookie(token, expires));
  audit(user.id, 'user.login', 'user', user.id, null, req.ip);
  const business = get(
    `SELECT b.* FROM businesses b JOIN business_members m ON m.business_id = b.id
     WHERE m.user_id = ? AND m.role IN ('owner','admin') LIMIT 1`, user.id
  );
  res.json({ user: publicUser({ ...user, business: business || null }) });
});

router.post('/logout', (req, res) => {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/sukura_session=([^;]+)/);
  if (match) run('DELETE FROM sessions WHERE token = ?', match[1]);
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  res.json({ user: publicUser(currentUser(req)) });
});

router.patch('/me', requireAuth, (req, res) => {
  const user = currentUser(req);
  const fields = [];
  const values = [];
  const set = (column, value) => { fields.push(`${column} = ?`); values.push(value); };

  if (req.body.name !== undefined) {
    const name = str(req.body.name, 120);
    if (name.length < 2) return res.status(400).json({ error: 'Enter your full name.', field: 'name' });
    set('name', name);
  }
  if (req.body.phone !== undefined) set('phone', str(req.body.phone, 40));
  if (req.body.bio !== undefined) set('bio', str(req.body.bio, 600));
  if (req.body.language !== undefined && ['en', 'rw', 'fr', 'sw', 'ar'].includes(req.body.language)) {
    set('language', req.body.language);
  }
  if (req.body.avatarColor !== undefined) set('avatar_color', str(req.body.avatarColor, 9));
  if (!fields.length) return res.status(400).json({ error: 'No changes submitted.' });

  set('updated_at', nowIso());
  run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, ...values, user.id);
  const updated = get('SELECT * FROM users WHERE id = ?', user.id);
  res.json({ user: publicUser({ ...updated, business: user.business }) });
});

router.post('/change-password', requireAuth, (req, res) => {
  const user = currentUser(req);
  const current = String(req.body.currentPassword || '');
  const next = String(req.body.newPassword || '');
  if (!verifyPassword(current, user.password_hash)) {
    return res.status(400).json({ error: 'Your current password is incorrect.', field: 'currentPassword' });
  }
  if (next.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.', field: 'newPassword' });
  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(next), nowIso(), user.id);
  audit(user.id, 'user.password_change', 'user', user.id, null, req.ip);
  res.json({ ok: true });
});

router.post('/forgot-password', async (req, res) => {
  const email = str(req.body.email, 160).toLowerCase();
  if (!rateLimit(`reset:${req.ip}`, 5, 900_000)) return res.status(429).json({ error: 'Too many requests. Try again later.' });
  const generic = { ok: true, message: 'If that address is registered, a reset link is on its way. It expires in one hour.' };
  const user = get('SELECT id, name FROM users WHERE email = ?', email);
  if (!user) return res.json(generic);

  const token = uid('rst_');
  run('INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)',
    token, user.id, new Date(Date.now() + 3600_000).toISOString());

  const link = `${appBase()}/signin?reset=${token}`;
  const mail = await sendMail({
    to: email,
    subject: 'Reset your SUKURA password',
    text: `Hello ${user.name},\n\nUse this link to choose a new password. It expires in one hour and can be used once.\n\n${link}\n\nIf you did not ask for this, ignore the message — your password stays unchanged.`,
    html: `<p>Hello ${esc(user.name)},</p><p>Use this link to choose a new password. It expires in one hour and can be used once.</p><p><a href="${esc(link)}">Reset your password</a></p><p>If you did not ask for this, ignore the message — your password stays unchanged.</p>`,
  });
  // A failed send is recorded in mail_deliveries and shown to administrators;
  // the person asking still gets the neutral answer so the endpoint cannot be
  // used to discover which addresses have accounts.
  if (!mail.ok) console.error('[mail] password reset not delivered:', mail.error);

  // Without a mail provider the link is only visible to the operator, so the
  // token comes back for local testing. Never do this when mail is configured.
  if (!mailConfigured()) {
    return res.json({
      ...generic,
      delivery: 'console',
      resetToken: token,
      message: 'Mail is not configured here, so the reset link was written to server/data/outbox.log. It expires in one hour.',
    });
  }
  res.json(generic);
});

router.post('/reset-password', (req, res) => {
  const token = str(req.body.token, 120);
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.', field: 'password' });
  const row = get('SELECT * FROM password_resets WHERE token = ? AND used = 0', token);
  if (!row || row.expires_at < nowIso()) return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(password), nowIso(), row.user_id);
  run('UPDATE password_resets SET used = 1 WHERE token = ?', token);
  run('DELETE FROM sessions WHERE user_id = ?', row.user_id);
  res.json({ ok: true });
});

export default router;
