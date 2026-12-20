/**
 * Critical-path checks against a real server and a throwaway database.
 *
 * SUKURA_DATA_DIR points the API at its own copy of the schema, so a test run never
 * touches working data. Run with: npm test
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 12099;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASSWORD = 'TestPassw0rd!123';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sukura-test-'));
let server;
let cookie = '';

const call = (p, init = {}) =>
  fetch(BASE + p, {
    ...init,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(init.headers || {}) },
  });

const wait = async () => {
  for (let i = 0; i < 100; i += 1) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
};

before(async () => {
  const seed = spawn('node', ['server/seed-demo.js'], {
    env: { ...process.env, SUKURA_DATA_DIR: dir, ADMIN_PASSWORD },
    stdio: 'ignore',
  });
  await new Promise((resolve, reject) => {
    seed.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed exited ${code}`))));
  });
  server = spawn('node', ['server/index.js'], {
    env: { ...process.env, SUKURA_DATA_DIR: dir, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: 'ignore',
  });
  await wait();
});

after(() => {
  server?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('foundation', () => {
  it('reports health and a live database', async () => {
    const r = await call('/api/health');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.ok, true);
    assert.equal(body.checks.database, true);
  });

  it('refuses an unknown language for translation', async () => {
    const r = await call('/api/i18n/translate', { method: 'POST', body: JSON.stringify({ lang: 'xx', strings: ['hello'] }) });
    assert.equal(r.status, 400);
  });
});

describe('marketplace', () => {
  it('returns listings with facets', async () => {
    const r = await call('/api/listings');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(Array.isArray(body.listings));
    assert.ok(body.facets);
  });

  it('returns candles with a basis statement rather than an empty grid', async () => {
    const r = await call('/api/intelligence/candles?range=all');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(Array.isArray(body.series));
    assert.equal(typeof body.basis.statement, 'string');
    assert.ok(body.basis.statement.length > 10);
  });
});

describe('administration', () => {
  it('refuses the purge without a session', async () => {
    const r = await call('/api/admin/demo-data', { method: 'DELETE' });
    assert.ok([401, 403].includes(r.status), `expected 401 or 403, got ${r.status}`);
  });

  it('signs the administrator in and purges sample data', async () => {
    const login = await call('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'iskyee5@gmail.com', password: ADMIN_PASSWORD }),
    });
    assert.equal(login.status, 200);
    cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(cookie, 'expected a session cookie');

    const me = await call('/api/auth/me');
    assert.equal(me.status, 200);

    const purge = await call('/api/admin/demo-data', { method: 'DELETE' });
    assert.equal(purge.status, 200);
    const body = await purge.json();
    assert.equal(body.ok, true);

    const after = await call('/api/listings');
    const listings = await after.json();
    assert.equal(listings.total, 0, 'sample listings should be gone');
  });
});
