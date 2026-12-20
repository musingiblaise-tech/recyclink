import { Router } from 'express';
import { MEDIA } from '../lib/transform-media.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser } from '../lib/auth.js';
import { str, emailOk, setting } from '../lib/util.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const COUNTRIES = [
  { code: 'RW', name: 'Rwanda', currency: 'RWF', region: 'East Africa', dial: '+250' },
  { code: 'BI', name: 'Burundi', currency: 'BIF', region: 'East Africa', dial: '+257' },
  { code: 'CD', name: 'DR Congo', currency: 'CDF', region: 'Central Africa', dial: '+243' },
  { code: 'KE', name: 'Kenya', currency: 'KES', region: 'East Africa', dial: '+254' },
  { code: 'TZ', name: 'Tanzania', currency: 'TZS', region: 'East Africa', dial: '+255' },
  { code: 'UG', name: 'Uganda', currency: 'UGX', region: 'East Africa', dial: '+256' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR', region: 'Southern Africa', dial: '+27' },
  { code: 'NG', name: 'Nigeria', currency: 'NGN', region: 'West Africa', dial: '+234' },
  { code: 'GH', name: 'Ghana', currency: 'GHS', region: 'West Africa', dial: '+233' },
  { code: 'NL', name: 'Netherlands', currency: 'EUR', region: 'Europe', dial: '+31' },
  { code: 'DE', name: 'Germany', currency: 'EUR', region: 'Europe', dial: '+49' },
  { code: 'BE', name: 'Belgium', currency: 'EUR', region: 'Europe', dial: '+32' },
  { code: 'FR', name: 'France', currency: 'EUR', region: 'Europe', dial: '+33' },
  { code: 'IN', name: 'India', currency: 'INR', region: 'Asia', dial: '+91' },
  { code: 'CN', name: 'China', currency: 'CNY', region: 'Asia', dial: '+86' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', region: 'Middle East', dial: '+971' },
  { code: 'TR', name: 'Türkiye', currency: 'TRY', region: 'Middle East', dial: '+90' },
  { code: 'US', name: 'United States', currency: 'USD', region: 'North America', dial: '+1' },
  { code: 'BR', name: 'Brazil', currency: 'BRL', region: 'South America', dial: '+55' },
];

COUNTRIES.forEach((c) => {
  run('INSERT OR IGNORE INTO countries (code, name, currency, region, dial) VALUES (?, ?, ?, ?, ?)',
    c.code, c.name, c.currency, c.region, c.dial);
});

const PROVINCES = {
  'Kigali City': ['Gasabo', 'Kicukiro', 'Nyarugenge'],
  'Northern Province': ['Burera', 'Gakenke', 'Gicumbi', 'Musanze', 'Rulindo'],
  'Southern Province': ['Gisagara', 'Huye', 'Kamonyi', 'Muhanga', 'Nyamagabe', 'Nyanza', 'Nyaruguru', 'Ruhango'],
  'Eastern Province': ['Bugesera', 'Gatsibo', 'Kayonza', 'Kirehe', 'Ngoma', 'Nyagatare', 'Rwamagana'],
  'Western Province': ['Karongi', 'Ngororero', 'Nyabihu', 'Nyamasheke', 'Rubavu', 'Rusizi', 'Rutsiro'],
};

router.get('/countries', (_req, res) => {
  res.json({ countries: all('SELECT * FROM countries ORDER BY region, name'), provinces: PROVINCES });
});

router.get('/platform', (req, res) => {
  const user = currentUser(req);
  res.json({
    name: 'SUKURA',
    tagline: 'The circular economy platform',
    languages: [
      { code: 'en', label: 'English', native: 'English', dir: 'ltr' },
      { code: 'rw', label: 'Kinyarwanda', native: 'Ikinyarwanda', dir: 'ltr' },
      { code: 'fr', label: 'French', native: 'Français', dir: 'ltr' },
      { code: 'sw', label: 'Swahili', native: 'Kiswahili', dir: 'ltr' },
      { code: 'ar', label: 'Arabic', native: 'العربية', dir: 'rtl' },
    ],
    announcement: setting('announcement', null),
    maintenance: setting('maintenance', false),
    demoMode: setting('demo_mode', true),
    signedIn: !!user,
  });
});

router.get('/stats', (_req, res) => {
  const listings = get("SELECT COUNT(*) n FROM listings WHERE status='active'").n;
  const businesses = get("SELECT COUNT(*) n FROM businesses WHERE status='active'").n;
  const verified = get('SELECT COUNT(*) n FROM businesses WHERE verified=1').n;
  const districts = get("SELECT COUNT(DISTINCT district) n FROM listings WHERE status='active' AND district IS NOT NULL").n;
  const completed = get("SELECT COUNT(*) n FROM transactions WHERE status='completed'").n;
  const impact = get('SELECT COALESCE(SUM(quantity),0) qty, COALESCE(SUM(co2e_kg),0) co2 FROM impact_records');
  const materials = get("SELECT COALESCE(SUM(quantity),0) qty FROM listings WHERE status='active' AND unit IN ('kg','tonne')").qty;
  res.json({
    listings, businesses, verifiedBusinesses: verified, districts, completedTransactions: completed,
    impact: { quantity: Math.round(impact.qty), co2eKg: Math.round(impact.co2 * 10) / 10 },
    listedMaterialKg: Math.round(materials),
    demoDataPresent: get('SELECT COUNT(*) n FROM listings WHERE is_demo=1').n > 0,
    updatedAt: nowIso(),
  });
});

router.get('/credits', (_req, res) => {
  const file = path.join(__dirname, '..', 'data', 'credits.json');
  const base = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { images: [], note: 'No credits file is present.' };
  // Tutorial videos are third-party uploads: the channel keeps the rights, so
  // they are attributed next to the photographs rather than buried in a modal.
  res.json({
    ...base,
    videos: Object.values(MEDIA).map((m) => ({
      title: m.video.title, author: m.video.author, url: m.video.url, poster: m.video.poster,
    })),
  });
});

router.post('/contact', (req, res) => {
  const name = str(req.body.name, 120);
  const email = str(req.body.email, 160);
  const message = str(req.body.message, 4000);
  if (!name || !emailOk(email) || message.length < 10) {
    return res.status(400).json({ error: 'Add your name, a valid email and a message of at least 10 characters.' });
  }
  run('INSERT INTO contact_messages (name, email, topic, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    name, email, str(req.body.topic, 80), message, 'new', nowIso());
  res.status(201).json({
    ok: true,
    message: 'Message recorded. Support replies are sent from the address published on the Contact page.',
  });
});

router.get('/legal', (_req, res) => {
  res.json({
    updated: '2026-01-12',
    documents: ['terms', 'privacy', 'cookies', 'acceptable-use'],
    dataController: 'SUKURA Ltd (registration in progress), Kigali, Rwanda',
    contact: 'legal@sukura.rw',
  });
});

export default router;
