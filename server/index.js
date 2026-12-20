// Load .env before anything reads process.env. Missing file is not an error.
try { process.loadEnvFile?.(); } catch { /* no .env in this checkout */ }

// loadEnvFile never overwrites a variable that already exists, so a host that
// injects AI_LLM_CHAIN wins over the file. That silently keeps revoked keys in
// play, so say it out loud instead.
try {
  const line = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n').find((l) => l.startsWith('AI_LLM_CHAIN='));
  const fileChain = line?.slice('AI_LLM_CHAIN='.length).trim();
  if (fileChain && process.env.AI_LLM_CHAIN && fileChain !== process.env.AI_LLM_CHAIN) {
    console.warn('[ai] AI_LLM_CHAIN is set in the environment and overrides .env; the keys in .env are not in use.');
  }
} catch { /* no .env to compare against */ }

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uploadsDir } from './lib/upload.js';
import { get } from './lib/db.js';
import { sweepSessions } from './lib/auth.js';
import { ensureReferenceData } from './lib/reference-data.js';

import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import searchRoutes from './routes/search.js';
import { ensureSearchIndex } from './lib/search.js';
import tradeRoutes from './routes/trade.js';
import paymentRoutes from './routes/payments.js';
import businessRoutes from './routes/business.js';
import fashionRoutes from './routes/fashion.js';
import reelsRoutes from './routes/reels.js';
import logisticsRoutes from './routes/logistics.js';
import impactRoutes from './routes/impact.js';
import intelligenceRoutes from './routes/intelligence.js';
import aiRoutes from './routes/ai.js';
import transformRoutes from './routes/transform.js';
import setupRoutes from './routes/setup.js';
import i18nRoutes from './routes/i18n.js';
import adminRoutes from './routes/admin.js';
import creatorsRoutes from './routes/creators.js';
import publicRoutes from './routes/public.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 12001;

app.disable('x-powered-by');
app.set('trust proxy', 1);
// The raw body is kept for webhooks: a signature is computed over the exact
// bytes the provider sent, not over a re-serialised object.
app.use(express.json({
  limit: '2mb',
  verify: (req, _res, buf) => { req.rawBody = buf; },
}));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "script-src 'self'",
  "connect-src 'self'",
  "font-src 'self' data: https://fonts.gstatic.com",
  // The Transform academy embeds external tutorials through the no-cookie
  // player, and only after the reader presses play.
  "frame-src https://www.youtube-nocookie.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // The dev server injects inline scripts for HMR, so the policy is production-only.
  if (process.env.NODE_ENV === 'production') res.setHeader('Content-Security-Policy', CSP);
  next();
});

app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

const APP_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;

// Probes the two things that actually break: the database and the uploads
// volume. Answers 503 when either fails, so an orchestrator can restart the
// container instead of sending traffic to a process that cannot serve it.
app.get('/api/health', (_req, res) => {
  const checks = { database: false, storage: false };
  try { checks.database = !!get('SELECT 1 AS ok'); } catch { /* reported below */ }
  try { fs.accessSync(uploadsDir, fs.constants.W_OK); checks.storage = true; } catch { /* reported below */ }
  const healthy = checks.database && checks.storage;
  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    service: 'sukura-api',
    version: APP_VERSION,
    environment: process.env.NODE_ENV || 'development',
    uptime: Math.round(process.uptime()),
    time: new Date().toISOString(),
    checks,
  });
});

app.use('/api/setup', setupRoutes);
app.use('/api/i18n', i18nRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/search', searchRoutes);
app.use('/api', catalogRoutes);
app.use('/api', tradeRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api', businessRoutes);
app.use('/api', fashionRoutes);
app.use('/api', reelsRoutes);
app.use('/api', logisticsRoutes);
app.use('/api/impact', impactRoutes);
app.use('/api/intelligence', intelligenceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api', transformRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', creatorsRoutes);
app.use('/api', publicRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

if (process.env.NODE_ENV === 'production') {
  const dist = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
}

app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || 'Something went wrong. Please try again.' });
});

sweepSessions();
setInterval(sweepSessions, 6 * 3600 * 1000);

// Categories, settings and the transformation catalogue are platform data, not
// sample data, so every boot makes sure they exist.
ensureReferenceData();
// Listings written before the search column existed get their text filled in
// once, here, rather than on every query.
ensureSearchIndex();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SUKURA API listening on :${PORT}`);
});
