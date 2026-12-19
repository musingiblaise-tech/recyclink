/**
 * Interface translation.
 *
 * The reviewed catalogue in src/lib/i18n.tsx covers navigation and the main
 * labels. Every other string on a page reaches this route once per language,
 * is translated by the configured model (or MyMemory), and is stored, so the
 * second visitor pays nothing. Nothing is invented: when no provider answers,
 * the string stays in English and the client keeps showing the original.
 */
import { Router } from 'express';
import crypto from 'node:crypto';
import { get, run, nowIso } from '../lib/db.js';
import { providerChain, chatCompletion } from '../lib/llm.js';
import { rateLimit } from '../lib/auth.js';

const router = Router();

const LANGS = { rw: 'Kinyarwanda', fr: 'French', sw: 'Swahili', ar: 'Modern Standard Arabic' };
const MAX_STRINGS = 60;
const MAX_LENGTH = 400;

const hashOf = (lang, source) => crypto.createHash('sha1').update(`${lang}\u0000${source}`).digest('hex');
const tidy = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

async function translateWithModel(lang, strings) {
  const chain = providerChain();
  if (!chain.length) return null;
  const messages = [
    {
      role: 'system',
      content: [
        `You translate interface text for SUKURA, a circular-economy marketplace in Rwanda, into ${LANGS[lang]}.`,
        'Translate meaning, not words. Keep product names, place names, numbers, units, prices and acronyms unchanged.',
        'Use the vocabulary a trader would use, not formal literary language.',
        'Return a JSON array of strings with exactly the same length and order as the input. No commentary.',
      ].join(' '),
    },
    { role: 'user', content: JSON.stringify(strings) },
  ];
  for (const provider of chain) {
    try {
      const reply = await chatCompletion(provider, messages, { maxTokens: 2600, temperature: 0 });
      const start = reply.indexOf('[');
      const end = reply.lastIndexOf(']');
      if (start < 0 || end < 0) throw new Error('no array in the reply');
      const parsed = JSON.parse(reply.slice(start, end + 1));
      if (!Array.isArray(parsed) || parsed.length !== strings.length) throw new Error('array length mismatch');
      return parsed.map((item, i) => (typeof item === 'string' && item.trim() ? item : strings[i]));
    } catch (err) {
      console.error(`[i18n] ${provider.name} could not translate: ${err.message}`);
    }
  }
  return null;
}

async function translateWithMyMemory(lang, strings) {
  const out = [];
  for (const text of strings) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=en|${lang}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      out.push(data?.responseStatus === 200 && translated ? translated : text);
    } catch {
      out.push(text);
    }
  }
  return out;
}

router.get('/status', (_req, res) => {
  res.json({
    provider: providerChain()[0]?.name || 'mymemory',
    cached: get('SELECT COUNT(*) n FROM ui_translations').n,
    languages: Object.keys(LANGS),
  });
});

router.post('/translate', async (req, res) => {
  const lang = String(req.body?.lang || '');
  if (!LANGS[lang]) return res.status(400).json({ error: 'Unsupported language.' });
  if (!rateLimit(`i18n:${req.ip}`, 600, 3600_000)) {
    return res.status(429).json({ error: 'Too many translation requests. Try again shortly.' });
  }

  const incoming = Array.isArray(req.body?.strings) ? req.body.strings : [];
  const strings = [...new Set(incoming.map(tidy))]
    .filter((s) => s.length > 1 && s.length <= MAX_LENGTH)
    .slice(0, MAX_STRINGS);

  const translations = {};
  const missing = [];
  for (const source of strings) {
    const row = get('SELECT target FROM ui_translations WHERE lang = ? AND hash = ?', lang, hashOf(lang, source));
    if (row) translations[source] = row.target;
    else missing.push(source);
  }

  let provider = 'cache';
  if (missing.length) {
    const fromModel = await translateWithModel(lang, missing);
    provider = fromModel ? providerChain()[0].name : 'mymemory';
    const results = fromModel || await translateWithMyMemory(lang, missing);
    const now = nowIso();
    missing.forEach((source, i) => {
      const target = tidy(results[i]);
      if (!target || target === source) return;
      run(
        `INSERT INTO ui_translations (lang, hash, source, target, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(lang, hash) DO UPDATE SET target = excluded.target`,
        lang, hashOf(lang, source), source, target, provider, now
      );
      translations[source] = target;
    });
  }

  res.json({ translations, provider, requested: strings.length, cached: strings.length - missing.length });
});

export default router;
