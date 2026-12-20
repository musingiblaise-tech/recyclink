#!/usr/bin/env node
// Snapshot the database and the uploads directory into one restorable folder.
//
//   npm run backup                 → backups/sukura-<timestamp>/
//   npm run backup -- --out /mnt/x --keep 14
//
// The database is copied with VACUUM INTO rather than a file copy, so a running
// server can be backed up without stopping it and the result is a single,
// consistent file with no -wal or -shm beside it.

import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Same rule as the server: SUKURA_DATA_DIR holds the database and the uploads,
// so a hosted instance with a mounted volume is backed up, not an empty folder.
const DATA = process.env.SUKURA_DATA_DIR || path.join(ROOT, 'server', 'data');
const UPLOADS = process.env.SUKURA_DATA_DIR
  ? path.join(process.env.SUKURA_DATA_DIR, 'uploads')
  : path.join(ROOT, 'server', 'uploads');
const DB = path.join(DATA, 'sukura.db');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

const outRoot = path.resolve(flag('out', path.join(ROOT, 'backups')));
const keep = Number(flag('keep', 7));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const dir = path.join(outRoot, `sukura-${stamp}`);

if (!fs.existsSync(DB)) {
  console.error(`No database at ${DB}. Nothing to back up.`);
  process.exit(1);
}

fs.mkdirSync(dir, { recursive: true });

const snapshot = path.join(dir, 'sukura.db');
const db = new DatabaseSync(DB, { readOnly: true });
db.exec(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);
const counts = Object.fromEntries(
  ['users', 'businesses', 'listings', 'transactions', 'reels', 'impact_records'].map((table) => {
    try { return [table, db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n]; } catch { return [table, null]; }
  })
);
db.close();

const uploadsTar = path.join(dir, 'uploads.tar.gz');
let uploadBytes = 0;
if (fs.existsSync(UPLOADS)) {
  const files = fs.readdirSync(UPLOADS);
  uploadBytes = files.reduce((sum, f) => sum + (fs.statSync(path.join(UPLOADS, f)).size || 0), 0);
  execFileSync('tar', ['-czf', uploadsTar, '-C', UPLOADS, '.'], { stdio: 'pipe' });
} else {
  execFileSync('tar', ['-czf', uploadsTar, '-T', '/dev/null'], { stdio: 'pipe' });
}

const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const manifest = {
  createdAt: new Date().toISOString(),
  database: { file: 'sukura.db', bytes: fs.statSync(snapshot).size, sha256: sha(snapshot), counts },
  uploads: { file: 'uploads.tar.gz', bytes: fs.statSync(uploadsTar).size, sourceBytes: uploadBytes },
  app: JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version,
};
fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// Retention: keep the newest N snapshots in the target directory.
const all = fs.readdirSync(outRoot).filter((f) => f.startsWith('sukura-')).sort();
const stale = all.slice(0, Math.max(0, all.length - keep));
for (const name of stale) fs.rmSync(path.join(outRoot, name), { recursive: true, force: true });

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
console.log(`Backup written to ${dir}`);
console.log(`  database  ${mb(manifest.database.bytes)}  ${Object.entries(counts).map(([k, v]) => `${k} ${v ?? '?'}`).join(', ')}`);
console.log(`  uploads   ${mb(manifest.uploads.bytes)}`);
if (stale.length) console.log(`  removed   ${stale.length} older snapshot(s), keeping ${keep}`);
