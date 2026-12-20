import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// SUKURA_DATA_DIR lets a second instance, or a test run, use its own copy of
// the database and uploads without touching the working data.
const dataDir = process.env.SUKURA_DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'sukura.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'individual',
  role TEXT NOT NULL DEFAULT 'user',
  country TEXT NOT NULL DEFAULT 'RW',
  language TEXT NOT NULL DEFAULT 'en',
  phone TEXT,
  bio TEXT,
  avatar_color TEXT DEFAULT '#1a7f3c',
  status TEXT NOT NULL DEFAULT 'active',
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS email_verifications (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Every attempt to send mail, kept so a failed password reset is visible to an
-- administrator instead of scrolling past in a server log.
CREATE TABLE IF NOT EXISTS mail_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  transport TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);

-- One payment per transaction. mode decides who holds the money: record means
-- nobody does, collection means the seller is paid through the provider, escrow
-- means SUKURA holds it until the buyer confirms delivery.
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  payer_id INTEGER NOT NULL REFERENCES users(id),
  payee_id INTEGER NOT NULL REFERENCES users(id),
  provider_ref TEXT,
  payer_phone TEXT,
  instructions TEXT,
  payout_status TEXT NOT NULL DEFAULT 'none',
  payout_ref TEXT,
  released_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_transaction ON payments(transaction_id);

CREATE TABLE IF NOT EXISTS payment_events (
  id INTEGER PRIMARY KEY,
  payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  actor_id INTEGER REFERENCES users(id),
  provider_event_id TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

-- Provider webhooks repeat. A repeated event must not move the money twice.
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_provider
  ON payment_events(payment_id, provider_event_id);

CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  region TEXT NOT NULL,
  dial TEXT
);

CREATE TABLE IF NOT EXISTS businesses (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  tagline TEXT,
  description TEXT,
  industry TEXT,
  logo_color TEXT DEFAULT '#123a2b',
  cover_image TEXT,
  country TEXT NOT NULL DEFAULT 'RW',
  city TEXT,
  district TEXT,
  province TEXT,
  website TEXT,
  phone TEXT,
  email TEXT,
  founded_year INTEGER,
  employees TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  status TEXT NOT NULL DEFAULT 'active',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS business_members (
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'staff',
  PRIMARY KEY (business_id, user_id)
);

CREATE TABLE IF NOT EXISTS business_verifications (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  document_name TEXT NOT NULL,
  document_ref TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  division TEXT NOT NULL DEFAULT 'material',
  parent_id INTEGER REFERENCES categories(id),
  unit TEXT DEFAULT 'kg',
  icon TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  seller_id INTEGER NOT NULL REFERENCES users(id),
  business_id INTEGER REFERENCES businesses(id),
  kind TEXT NOT NULL DEFAULT 'material',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  subtype TEXT,
  quantity REAL,
  unit TEXT DEFAULT 'kg',
  condition TEXT,
  quality TEXT,
  price REAL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  price_type TEXT NOT NULL DEFAULT 'negotiable',
  moq REAL,
  country TEXT NOT NULL DEFAULT 'RW',
  province TEXT,
  district TEXT,
  city TEXT,
  images TEXT NOT NULL DEFAULT '[]',
  video_url TEXT,
  tags TEXT DEFAULT '[]',
  size TEXT,
  colour TEXT,
  composition TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  featured INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listing_images (
  id INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  seller_id INTEGER NOT NULL REFERENCES users(id),
  quantity REAL,
  unit TEXT,
  price REAL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  listing_id INTEGER NOT NULL REFERENCES listings(id),
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  seller_id INTEGER NOT NULL REFERENCES users(id),
  quantity REAL,
  unit TEXT,
  agreed_price REAL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  status TEXT NOT NULL DEFAULT 'agreement',
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_events (
  id INTEGER PRIMARY KEY,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  actor_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  listing_id INTEGER REFERENCES listings(id),
  subject TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  attachment TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reels (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES users(id),
  business_id INTEGER REFERENCES businesses(id),
  title TEXT NOT NULL,
  description TEXT,
  video_url TEXT,
  poster TEXT,
  category TEXT,
  listing_id INTEGER REFERENCES listings(id),
  hashtags TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published',
  views INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reel_likes (
  reel_id INTEGER NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (reel_id, user_id)
);

CREATE TABLE IF NOT EXISTS reel_comments (
  id INTEGER PRIMARY KEY,
  reel_id INTEGER NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reel_saves (
  reel_id INTEGER NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (reel_id, user_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, business_id)
);

CREATE TABLE IF NOT EXISTS designers (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  business_id INTEGER REFERENCES businesses(id),
  brand TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  bio TEXT,
  location TEXT,
  city TEXT,
  country TEXT NOT NULL DEFAULT 'RW',
  cover_image TEXT,
  materials TEXT,
  services TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  designer_id INTEGER NOT NULL REFERENCES designers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  cover_image TEXT,
  season TEXT,
  published_at TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collection_items (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, listing_id)
);

CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  quantity REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'kg',
  condition TEXT,
  reorder_level REAL DEFAULT 0,
  location TEXT,
  cost_price REAL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id INTEGER PRIMARY KEY,
  inventory_id INTEGER NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  quantity REAL NOT NULL,
  note TEXT,
  actor_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  listing_id INTEGER REFERENCES listings(id),
  buyer_name TEXT NOT NULL,
  item TEXT NOT NULL,
  quantity REAL,
  unit TEXT,
  unit_price REAL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  status TEXT NOT NULL DEFAULT 'paid',
  sold_at TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  item TEXT NOT NULL,
  quantity REAL,
  unit TEXT,
  unit_price REAL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  status TEXT NOT NULL DEFAULT 'received',
  purchased_at TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  incurred_on TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY,
  business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact TEXT,
  material TEXT,
  location TEXT,
  rating REAL,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS logistics_providers (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id),
  business_id INTEGER REFERENCES businesses(id),
  name TEXT NOT NULL,
  service_area TEXT,
  vehicles TEXT DEFAULT '[]',
  phone TEXT,
  email TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  rating REAL,
  completed_jobs INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collection_requests (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  requester_id INTEGER NOT NULL REFERENCES users(id),
  transaction_id INTEGER REFERENCES transactions(id),
  provider_id INTEGER REFERENCES logistics_providers(id),
  material TEXT NOT NULL,
  quantity REAL,
  unit TEXT,
  pickup_location TEXT NOT NULL,
  destination TEXT NOT NULL,
  preferred_date TEXT,
  vehicle_type TEXT,
  notes TEXT,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transport_quotes (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  request_id INTEGER NOT NULL REFERENCES collection_requests(id) ON DELETE CASCADE,
  provider_id INTEGER NOT NULL REFERENCES logistics_providers(id),
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'RWF',
  message TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS delivery_events (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES collection_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS impact_records (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  business_id INTEGER REFERENCES businesses(id),
  transaction_id INTEGER REFERENCES transactions(id),
  material_category TEXT,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  co2e_kg REAL,
  landfill_kg REAL,
  method TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  period TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  kind TEXT NOT NULL,
  input_summary TEXT,
  output_json TEXT,
  provider TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_reports (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id),
  type TEXT NOT NULL,
  period_from TEXT,
  period_to TEXT,
  params TEXT,
  summary TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  author_id INTEGER NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  transaction_id INTEGER REFERENCES transactions(id),
  rating INTEGER NOT NULL,
  body TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY,
  reporter_id INTEGER REFERENCES users(id),
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  resolution_note TEXT,
  resolved_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  meta TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);

-- What people looked for, so the box can offer it back. Kept per user, trimmed
-- to the most recent twenty, and never shown to anyone else.
CREATE TABLE IF NOT EXISTS search_history (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  results INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_search_history_user ON search_history(user_id, created_at);

CREATE TABLE IF NOT EXISTS saved_searches (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  query TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Interface strings translated on demand and kept, so a phrase is machine
-- translated once per language for the whole platform.
CREATE TABLE IF NOT EXISTS ui_translations (
  lang TEXT NOT NULL,
  hash TEXT NOT NULL,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  provider TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (lang, hash)
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_listings_kind_status ON listings(kind, status);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category_id);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_listings_created ON listings(created_at);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_offers_seller ON offers(seller_id, status);
CREATE INDEX IF NOT EXISTS idx_transactions_parties ON transactions(buyer_id, seller_id);
CREATE INDEX IF NOT EXISTS idx_impact_user ON impact_records(user_id);
CREATE INDEX IF NOT EXISTS idx_reels_status ON reels(status, created_at);

CREATE TABLE IF NOT EXISTS transform_pathways (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  material_slug TEXT NOT NULL,
  material_name TEXT NOT NULL,
  product TEXT NOT NULL,
  summary TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  safety TEXT NOT NULL,
  minutes INTEGER,
  skills TEXT NOT NULL DEFAULT '[]',
  tools TEXT NOT NULL DEFAULT '[]',
  materials TEXT NOT NULL DEFAULT '[]',
  steps TEXT NOT NULL DEFAULT '[]',
  quality_checks TEXT NOT NULL DEFAULT '[]',
  mistakes TEXT NOT NULL DEFAULT '[]',
  buyers TEXT NOT NULL DEFAULT '[]',
  safety_notes TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transform_sources (
  id INTEGER PRIMARY KEY,
  pathway_id INTEGER REFERENCES transform_pathways(id),
  label TEXT NOT NULL,
  url TEXT,
  publisher TEXT,
  kind TEXT NOT NULL,
  claim TEXT
);

CREATE TABLE IF NOT EXISTS transform_scans (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id),
  material_slug TEXT,
  material_name TEXT,
  subtype TEXT,
  confidence INTEGER,
  condition TEXT,
  method TEXT,
  model TEXT,
  notes TEXT,
  candidates_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transform_plans (
  id INTEGER PRIMARY KEY,
  public_id TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  pathway_id INTEGER NOT NULL REFERENCES transform_pathways(id),
  scan_id INTEGER REFERENCES transform_scans(id),
  level TEXT NOT NULL DEFAULT 'beginner',
  status TEXT NOT NULL DEFAULT 'active',
  completed_steps TEXT NOT NULL DEFAULT '[]',
  product_json TEXT,
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transform_pathways_material ON transform_pathways(material_slug, status);
CREATE INDEX IF NOT EXISTS idx_transform_plans_user ON transform_plans(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_transform_scans_created ON transform_scans(created_at);
CREATE INDEX IF NOT EXISTS idx_mail_deliveries_created ON mail_deliveries(created_at);
CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id, used);

CREATE TABLE IF NOT EXISTS user_follows (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, creator_id)
);

CREATE INDEX IF NOT EXISTS idx_user_follows_creator ON user_follows(creator_id);
`);


// Columns added after the first release. `CREATE TABLE IF NOT EXISTS` never
// touches an existing table, so each one is checked and added here.
function ensureColumn(table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((row) => row.name === column);
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

ensureColumn('reviews', 'transaction_id', 'INTEGER REFERENCES transactions(id)');
ensureColumn('impact_records', 'verified_at', 'TEXT');
// Normalised text for search. Written by the application on every listing change
// so a query can match whole words instead of substrings ("desk" is not "desktop").
ensureColumn('listings', 'search_text', 'TEXT');

// Created after the column exists, so an older database upgrades cleanly.
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_transaction_author ON reviews(transaction_id, author_id) WHERE transaction_id IS NOT NULL');

export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const get = (sql, ...params) => db.prepare(sql).get(...params);
export const run = (sql, ...params) => db.prepare(sql).run(...params);

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const nowIso = () => new Date().toISOString();

// Videos an administrator has watched and chosen for a project. A row here replaces the
// search result, because someone at SUKURA has stood behind it.
db.exec(`
CREATE TABLE IF NOT EXISTS pathway_videos (
  id INTEGER PRIMARY KEY,
  pathway_id INTEGER NOT NULL REFERENCES transform_pathways(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel TEXT,
  note TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pathway_videos ON pathway_videos(pathway_id, position);
`);
