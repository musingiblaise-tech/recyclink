import crypto from 'node:crypto';
import { get, run, nowIso } from './db.js';

export const uid = (prefix = '') => prefix + crypto.randomBytes(8).toString('hex');

export const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 70) || uid('item-');

export const json = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export const str = (value, max = 5000) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

export const num = (value, fallback = null) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const int = (value, fallback = 0) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

export const bool = (value) => value === true || value === 1 || value === '1' || value === 'true';

export const emailOk = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || ''));

export function audit(actorId, action, entity, entityId, meta, ip) {
  run(
    'INSERT INTO audit_logs (actor_id, action, entity, entity_id, meta, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    actorId || null,
    action,
    entity || null,
    entityId != null ? String(entityId) : null,
    meta ? JSON.stringify(meta) : null,
    ip || null,
    nowIso()
  );
}

export function notify(userId, type, title, body, link) {
  if (!userId) return;
  run(
    'INSERT INTO notifications (user_id, type, title, body, link, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    userId,
    type,
    title,
    body || null,
    link || null,
    nowIso()
  );
}

export function paginate(req, defaultLimit = 12, maxLimit = 60) {
  const page = Math.max(1, int(req.query.page, 1));
  const limit = Math.min(maxLimit, Math.max(1, int(req.query.limit, defaultLimit)));
  return { page, limit, offset: (page - 1) * limit };
}

export function setting(key, fallback = null) {
  const row = get('SELECT value FROM system_settings WHERE key = ?', key);
  if (!row) return fallback;
  return json(row.value, row.value);
}

export function setSetting(key, value) {
  run(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    JSON.stringify(value),
    nowIso()
  );
}

export const CURRENCY_RATES = { RWF: 1, USD: 1300, EUR: 1420, KES: 10.1, UGX: 0.35, TZS: 0.51 };

export function toRwf(amount, currency) {
  const rate = CURRENCY_RATES[currency] || 1;
  return Math.round(Number(amount || 0) * rate);
}

export function formatMoney(amount, currency = 'RWF') {
  const n = Number(amount || 0);
  if (currency === 'RWF') return `RWF ${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `${currency} ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
