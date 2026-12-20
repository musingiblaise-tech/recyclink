/**
 * The whole trade, through the real API. This is the blueprint's acceptance standard:
 * if this breaks, the marketplace is decorative.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 12096;
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sukura-trade-'));
const jars = {};
let server;

const call = async (who, p, init = {}) => {
  const r = await fetch(BASE + p, {
    ...init,
    headers: { 'content-type': 'application/json', ...(jars[who] ? { cookie: jars[who] } : {}), ...(init.headers || {}) },
  });
  const cookie = r.headers.get('set-cookie');
  if (cookie) jars[who] = cookie.split(';')[0];
  let body = null;
  try { body = await r.json(); } catch { /* empty */ }
  return { status: r.status, body };
};

before(async () => {
  const seed = spawn('node', ['server/seed.js'], { env: { ...process.env, SUKURA_DATA_DIR: dir }, stdio: 'ignore' });
  await new Promise((resolve, reject) => seed.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`seed ${c}`)))));
  server = spawn('node', ['server/index.js'], { env: { ...process.env, SUKURA_DATA_DIR: dir, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
});

after(() => {
  server?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('marketplace', () => {
  it('takes a listing from offer to completed with an impact record and a candle', async () => {
    for (const [who, email] of [['seller', 'seller@example.com'], ['buyer', 'buyer@example.com']]) {
      const r = await call(who, '/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: who, email, password: 'TestPassw0rd!123', country: 'RW', language: 'en', accountType: 'individual' }),
      });
      assert.ok(r.status < 400, `register ${who}: ${r.status} ${JSON.stringify(r.body)}`);
    }

    const cats = await call('seller', '/api/categories');
    const plastics = (cats.body.categories || []).find((c) => /plastic/i.test(c.name));
    assert.ok(plastics, 'expected a plastics category in the seeded catalogue');

    const created = await call('seller', '/api/listings', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'material', title: 'Clean HDPE flakes, washed',
        description: 'Washed and sorted HDPE flakes from a collection point in Kigali.',
        categoryId: plastics.id, quantity: 500, unit: 'kg', condition: 'clean', quality: 'sorted',
        price: 450, currency: 'RWF', priceType: 'fixed', moq: 50,
        country: 'RW', province: 'Kigali', district: 'Gasabo',
      }),
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const listingId = created.body.listing.publicId;

    const offer = await call('buyer', '/api/offers', {
      method: 'POST',
      body: JSON.stringify({ listingId, quantity: 200, price: 420, message: 'Can collect this week.' }),
    });
    assert.equal(offer.status, 201, JSON.stringify(offer.body));

    const accepted = await call('seller', `/api/offers/${offer.body.offer.publicId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action: 'accept' }),
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));

    const tx = await call('buyer', '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ listingId, quantity: 200, note: 'Agreed at 420 per kg.' }),
    });
    assert.equal(tx.status, 201, JSON.stringify(tx.body));
    const txId = tx.body.transaction.publicId;

    for (const status of ['confirmed', 'collection_requested', 'collection_scheduled', 'collected', 'in_transit', 'delivered', 'completed']) {
      const step = await call('seller', `/api/transactions/${txId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      assert.equal(step.status, 200, `moving to ${status}: ${JSON.stringify(step.body)}`);
    }

    const impact = await call('seller', '/api/impact/me');
    assert.equal(impact.status, 200);
    assert.equal(impact.body.totals.count, 1, 'completing a trade must leave one impact record');
    assert.equal(impact.body.totals.quantity, 200);

    const candles = await call('seller', '/api/intelligence/candles?range=all');
    assert.equal(candles.status, 200);
    assert.ok(candles.body.series.length >= 1, 'a completed trade must produce a candle');
    assert.ok(candles.body.series[0].close > 0, 'the candle must carry the agreed price');
  });
});
