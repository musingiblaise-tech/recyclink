// Deleting only sukura.db leaves the WAL and shared-memory files behind, and the
// next open replays stale pages over an empty database. Remove all three, then
// seed. Stop the dev server first: it holds the database open.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
for (const file of ['sukura.db', 'sukura.db-wal', 'sukura.db-shm']) {
  fs.rmSync(path.join(dataDir, file), { force: true });
}
console.log('Removed the previous database (including WAL and SHM files).');

// `npm run reset` builds reference data and no accounts. `npm run reset:demo`
// adds the optional sample catalogue, which creates the @demo.sukura.rw accounts.
const demo = process.argv.includes('--demo');
await import(demo ? './seed-demo.js' : './seed.js');
if (!demo) console.log('Next: open /setup and create your administrator account.');
