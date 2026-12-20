#!/usr/bin/env node
// Put a snapshot back. Refuses to run while the API answers on PORT, and keeps
// the current database and uploads in a .pre-restore-<timestamp> folder first.
//
//   npm run restore -- backups/sukura-2026-12-20T05-00-00
//   npm run restore -- backups/sukura-... --force     # API is still up

import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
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
const PORT = Number(process.env.PORT || 12001);

const args = process.argv.slice(2);
const force = args.includes('--force');
const dir = args.find((a) => !a.startsWith('--'));
if (!dir) {
  console.error('Usage: npm run restore -- <backup-folder> [--force]');
  process.exit(1);
}

const manifestPath = path.join(dir, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error(`${dir} has no manifest.json. Point this at a folder made by npm run backup.`);
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const snapshot = path.join(dir, manifest.database.file);
const actual = createHash('sha256').update(fs.readFileSync(snapshot)).digest('hex');
if (actual !== manifest.database.sha256) {
  console.error('The snapshot does not match its manifest checksum. Refusing to restore a damaged file.');
  process.exit(1);
}

const apiUp = await new Promise((resolve) => {
  const socket = net.connect({ host: '127.0.0.1', port: PORT });
  socket.setTimeout(800);
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('timeout', () => { socket.destroy(); resolve(false); });
  socket.once('error', () => resolve(false));
});

if (apiUp && !force) {
  console.error(`The API is answering on :${PORT}. Stop it first, or pass --force if you know it is not writing.`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const safety = path.join(DATA, `.pre-restore-${stamp}`);
fs.mkdirSync(safety, { recursive: true });
for (const suffix of ['', '-wal', '-shm']) {
  const file = `${DB}${suffix}`;
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(safety, path.basename(file)));
}
if (fs.existsSync(UPLOADS)) {
  execFileSync('tar', ['-czf', path.join(safety, 'uploads.tar.gz'), '-C', UPLOADS, '.'], { stdio: 'pipe' });
}

for (const suffix of ['-wal', '-shm']) fs.rmSync(`${DB}${suffix}`, { force: true });
fs.copyFileSync(snapshot, DB);

fs.mkdirSync(UPLOADS, { recursive: true });
execFileSync('tar', ['-xzf', path.join(dir, manifest.uploads.file), '-C', UPLOADS], { stdio: 'pipe' });

const db = new DatabaseSync(DB, { readOnly: true });
const counts = Object.fromEntries(
  ['users', 'businesses', 'listings', 'transactions', 'reels', 'impact_records'].map((table) => {
    try { return [table, db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n]; } catch { return [table, null]; }
  })
);
const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
db.close();

console.log(`Restored ${manifest.createdAt} snapshot from ${dir}`);
console.log(`  ${Object.entries(counts).map(([k, v]) => `${k} ${v ?? '?'}`).join(', ')}, admins ${admins}`);
console.log(`  previous state kept in ${safety}`);
console.log('Start the API again with: npm start   (or npm run dev)');
