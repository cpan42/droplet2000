// End-to-end test against REAL local Cloudflare Wrangler + local D1 SQLite (wrangler.local.jsonc).
// Usage: node tools/workerLocalE2E.mjs (assumes site-dist built and local D1 migrations applied).

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { ENGINE_VER, utcDateKey, dailySeedFromKey } from '../worker/validate.js';

const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_TOKEN = 'local-e2e-admin-secret';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeDdr1({ seed, side = 'droplet', rank = 'SSS', score = 17100, destroyed = 1998, escaped = 0, overGEscaped = 2, avgDistPerKill = 149, elapsedSec = 308, actions = [[0, 'B', -200, -100, 200, 100]] }) {
  const payload = {
    v: 1,
    t: '',
    te: '',
    a: '',
    s: seed,
    p: side === 'fleet' ? 'f' : 'd',
    d: 'n',
    k: elapsedSec * 60,
    sm: { rank, score, destroyed, escaped, overGEscaped, avgDistPerKill, elapsedSec },
    ac: actions,
  };
  return 'DDR1:' + Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

async function waitForReady(proc) {
  for (let i = 0; i < 60; i++) {
    if (proc.exitCode !== null) throw new Error(`wrangler dev exited early with code ${proc.exitCode}`);
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // still booting
    }
    await sleep(300);
  }
  throw new Error('Timed out waiting for wrangler dev');
}

const proc = spawn(
  'wrangler',
  [
    'dev',
    '--local',
    '--config',
    'wrangler.local.jsonc',
    '--port',
    String(PORT),
    '--ip',
    '127.0.0.1',
    '--var',
    `VERIFY_ADMIN_TOKEN:${ADMIN_TOKEN}`,
    '--var',
    'IP_HASH_SALT:local-e2e-salt',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] }
);

let logs = '';
proc.stdout.on('data', (c) => { logs += c.toString(); });
proc.stderr.on('data', (c) => { logs += c.toString(); });

try {
  await waitForReady(proc);
  console.log('wrangler dev --local ready on', BASE);

  // 1. Static asset served cleanly
  const htmlRes = await fetch(`${BASE}/`);
  assert.equal(htmlRes.status, 200);
  const htmlText = await htmlRes.text();
  assert.ok(htmlText.includes('DOOMSDAY') || htmlText.includes('水滴'));

  const favRes = await fetch(`${BASE}/favicon.svg`);
  assert.equal(favRes.status, 200);

  // 2. GET /api/daily initial state
  const today = utcDateKey();
  const seed = dailySeedFromKey(today);
  const initRes = await fetch(`${BASE}/api/daily?day=${today}&side=droplet`);
  assert.equal(initRes.status, 200);
  const initData = await initRes.json();
  assert.equal(initData.todaySeed, seed);

  // 3. Submit unique player run to REAL local D1
  const token = `e2e_token_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const ddr1 = makeDdr1({
    seed,
    side: 'droplet',
    rank: 'S',
    score: 15900,
    destroyed: 1995,
    escaped: 3,
    overGEscaped: 2,
    actions: [[0, 'B', -200, -100, 200, 100], [Math.floor(Math.random() * 500) + 100, 'S']],
  });
  const subRes = await fetch(`${BASE}/api/daily/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      dailyKey: today,
      playerSide: 'droplet',
      nickname: 'E2ECommander',
      playerToken: token,
      replayDdr1: ddr1,
    }),
  });
  assert.equal(subRes.status, 201);
  const subData = await subRes.json();
  assert.equal(subData.improved, true);
  assert.equal(subData.entry.verifyStatus, 'pending');

  // 4. Fetch replay from D1
  const repRes = await fetch(`${BASE}/api/daily/replay/${subData.entry.id}`);
  assert.equal(repRes.status, 200);
  const repData = await repRes.json();
  assert.equal(repData.replayDdr1, ddr1);

  // 5. Internal pending & verify-results against D1
  const pendRes = await fetch(`${BASE}/api/internal/pending`, {
    headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
  });
  assert.equal(pendRes.status, 200);
  const pendData = await pendRes.json();
  assert.ok(pendData.items.some((it) => it.id === subData.entry.id));

  const verRes = await fetch(`${BASE}/api/internal/verify-results`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ADMIN_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      results: [{ id: subData.entry.id, status: 'verified' }],
    }),
  });
  assert.equal(verRes.status, 200);
  const verData = await verRes.json();
  assert.equal(verData.updated, 1);

  // 6. Confirm verified badge shows on GET /api/daily
  const afterRes = await fetch(`${BASE}/api/daily?day=${today}&side=droplet&token=${token}`);
  assert.equal(afterRes.status, 200);
  const afterData = await afterRes.json();
  assert.equal(afterData.myEntry.verifyStatus, 'verified');
  assert.equal(afterData.myEntry.isMe, true);

  console.log('LOCAL WRANGLER + D1 E2E TEST PASSED!');
} catch (err) {
  console.error('E2E FAILED:', err);
  console.error('wrangler logs:\n', logs.slice(-2000));
  process.exitCode = 1;
} finally {
  proc.kill('SIGTERM');
  await sleep(300);
  try { proc.kill('SIGKILL'); } catch {}
}
