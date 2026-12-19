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
await import('./seed.js');
