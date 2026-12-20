/**
 * Nightly snapshot. VACUUM INTO writes a consistent copy without stopping the API,
 * unlike copying the file, which can capture a half-written page.
 *
 *   node server/backup.js [directory]
 *
 * Keep 14 days, then delete. Point the directory at a mounted bucket to get the
 * copy off the machine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dir = process.argv[2] || path.join(process.cwd(), 'backups');
const source = path.join(process.cwd(), 'server', 'data', 'sukura.db');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const target = path.join(dir, `sukura-${stamp}.db`);

fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(source)) {
  console.error(`No database at ${source}`);
  process.exit(1);
}

const db = new DatabaseSync(source, { readOnly: true });
db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
db.close();

const size = (fs.statSync(target).size / 1024 / 1024).toFixed(1);
console.log(`Snapshot ${target} (${size} MB)`);

const keepDays = 14;
const cutoff = Date.now() - keepDays * 864e5;
for (const name of fs.readdirSync(dir)) {
  if (!name.startsWith('sukura-') || !name.endsWith('.db')) continue;
  const file = path.join(dir, name);
  if (fs.statSync(file).mtimeMs < cutoff) {
    fs.unlinkSync(file);
    console.log(`Removed ${name}`);
  }
}
