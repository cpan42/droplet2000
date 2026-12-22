// End-to-end test against REAL local Cloudflare Wrangler + local D1 SQLite (wrangler.local.jsonc)
// AND real 60Hz deterministic replay verification (tools/verifyDailyReplays.mjs).
// Usage: node tools/workerLocalE2E.mjs (assumes site-dist built and local D1 migrations applied).

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { ENGINE_VER, utcDateKey, dailySeedFromKey } from '../worker/validate.js';
import { MATCH_TICKS, createWorld, stepWorld, computeMatchSummary } from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { createCoachState, stepDropletMasterCoach } from '../src/ai/masterCoach.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  finalizeReplayRecord,
  encodeReplayToShareCode,
} from '../src/core/replay.js';
import { runVerifierBatchLoop } from './verifyDailyReplays.mjs';

const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_TOKEN = 'local-e2e-admin-secret';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function recordHumanStyleDropletRun(seed, offsetTick = 0) {
  const world = createWorld({ seed, playerSide: 'droplet', difficulty: 'normal' });
  const recorder = createReplayRecorder({ seed, playerSide: 'droplet', difficulty: 'normal' });
  const t1 = 100 + offsetTick;
  const t2 = 580 + offsetTick;
  const t3 = 1480 + offsetTick;

  while (!world.finished && world.tick < MATCH_TICKS + 10) {
    if (world.tick === t1) dispatchPlayerAction(world, recorder, 'B', -320, -240, 320, 240);
    if (world.tick === t2) dispatchPlayerAction(world, recorder, 'S');
    if (world.tick === t3) dispatchPlayerAction(world, recorder, 'F');
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }
  assert.equal(world.finished, true, 'Real human-style run must finish naturally');
  const summary = computeMatchSummary(world);
  const rec = finalizeReplayRecord(recorder, summary, { exactTicks: world.tick, author: 'E2EHuman' });
  return { rec, ddr1: encodeReplayToShareCode(rec) };
}

function recordBuiltinCoachDropletRun(seed) {
  const world = createWorld({ seed, playerSide: 'droplet', difficulty: 'normal' });
  const recorder = createReplayRecorder({ seed, playerSide: 'droplet', difficulty: 'normal' });
  const coach = createCoachState();
  const dispatch = (code, ...args) => dispatchPlayerAction(world, recorder, code, ...args);

  while (!world.finished && world.tick < MATCH_TICKS + 10) {
    stepDropletMasterCoach(world, coach, dispatch);
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }
  assert.equal(world.finished, true, 'Real coach run must finish naturally');
  const summary = computeMatchSummary(world);
  const rec = finalizeReplayRecord(recorder, summary, { exactTicks: world.tick, author: 'E2ECoach' });
  return { rec, ddr1: encodeReplayToShareCode(rec) };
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
  const config = await fetch(BASE + '/api/daily/config');
  assert.equal(config.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await config.json(), { turnstileEnabled: false });
  const htmlRes = await fetch(`${BASE}/`);
  assert.equal(htmlRes.status, 200);
  const policy = htmlRes.headers.get('content-security-policy');
  assert.ok(policy?.includes("script-src 'sha256-"), 'Missing static script policy');
  const htmlText = await htmlRes.text();
  assert.ok(htmlText.includes('window.__DROPLET_ONLINE__ = true'));
  assert.doesNotMatch(htmlText, /<script[^>]+src=.*challenges\.cloudflare\.com/);

  const favRes = await fetch(`${BASE}/favicon.svg`);
  assert.equal(favRes.status, 200);

  // 2. GET /api/daily initial state
  const today = utcDateKey();
  const seed = dailySeedFromKey(today);
  const initRes = await fetch(`${BASE}/api/daily?day=${today}&side=droplet`);
  assert.equal(initRes.status, 200);
  const initData = await initRes.json();
  assert.equal(initData.todaySeed, seed);

  // 3. Record a REAL human-style run + a TAMPERED copy + a BUILT-IN AI COACH clone
  const { rec: realRec, ddr1: realDdr1 } = recordHumanStyleDropletRun(seed, Math.floor(Math.random() * 40));
  const tamperedRec = {
    ...realRec,
    summary: { ...realRec.summary, score: realRec.summary.score + 700 + Math.floor(Math.random() * 250) },
  };
  const tamperedDdr1 = encodeReplayToShareCode(tamperedRec);
  const { ddr1: coachDdr1 } = recordBuiltinCoachDropletRun(seed);

  const realToken = `e2e_real_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const fakeToken = `e2e_fake_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const coachToken = `e2e_coach_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const realNick = `Singer-${Math.floor(Math.random() * 800) + 100}`;
  // 4. Submit REAL run -> 201 pending
  const subRealRes = await fetch(`${BASE}/api/daily/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      dailyKey: today,
      playerSide: 'droplet',
      nickname: realNick,
      autoNickname: true,
      playerToken: realToken,
      replayDdr1: realDdr1,
    }),
  });
  assert.ok(subRealRes.status === 201 || subRealRes.status === 200);
  const subReal = await subRealRes.json();
  const realId = subReal.entry.id;
  const claimedRealNick = subReal.claimedNickname;

  // 5. Submit TAMPERED run with SAME callsign & autoNickname=false -> 409 CALLSIGN_TAKEN!
  const takenRes = await fetch(`${BASE}/api/daily/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      dailyKey: today,
      playerSide: 'droplet',
      nickname: claimedRealNick,
      autoNickname: false,
      playerToken: fakeToken,
      replayDdr1: tamperedDdr1,
    }),
  });
  assert.equal(takenRes.status, 409);

  // 5b. Submit TAMPERED run with SAME callsign & autoNickname=true -> auto-bumps to next clean number!
  const subFakeRes = await fetch(`${BASE}/api/daily/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      dailyKey: today,
      playerSide: 'droplet',
      nickname: claimedRealNick,
      autoNickname: true,
      playerToken: fakeToken,
      replayDdr1: tamperedDdr1,
    }),
  });
  assert.ok(subFakeRes.status === 201 || subFakeRes.status === 200);
  const subFake = await subFakeRes.json();
  if (!subFake.duplicate) {
    assert.equal(subFake.reassigned, true);
    assert.notEqual(subFake.claimedNickname.toLowerCase(), claimedRealNick.toLowerCase());
  }
  const fakeId = subFake.entry.id;

  // 5c. Submit BUILT-IN AI COACH clone -> verifier must reject it!
  const subCoachRes = await fetch(`${BASE}/api/daily/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      dailyKey: today,
      playerSide: 'droplet',
      nickname: `CoachBot-${Math.floor(Math.random() * 800) + 100}`,
      autoNickname: true,
      playerToken: coachToken,
      replayDdr1: coachDdr1,
    }),
  });
  const subCoach = await subCoachRes.json();
  const alreadyRejected = subCoachRes.status === 400 && ['INVALID_REPLAY', 'DUPLICATE_REPLAY'].includes(subCoach.code);
  assert.ok(subCoachRes.ok || alreadyRejected);
  const coachId = subCoach.entry?.id;

  // 6. Run REAL deterministic replay verifier against local Wrangler + D1!
  const verStats = await runVerifierBatchLoop({
    origin: BASE,
    token: ADMIN_TOKEN,
    limit: 25,
    maxBatches: 2,
  });
  assert.ok(verStats.totalVerified >= 1 || subReal.duplicate);
  assert.ok(verStats.totalRejected >= 1 || subCoach.duplicate || alreadyRejected);
  assert.ok(verStats.totalReview >= 1 || subFake.duplicate);

  // 7. Confirm REAL run is verified on GET /api/daily and replay is downloadable
  const afterRealRes = await fetch(`${BASE}/api/daily?day=${today}&side=droplet&token=${realToken}`);
  assert.equal(afterRealRes.status, 200);
  const afterReal = await afterRealRes.json();
  const realEntry = afterReal.leaderboard.find((e) => e.id === realId);
  assert.ok(realEntry, 'Expected real verified run on daily leaderboard');
  assert.equal(realEntry.verifyStatus, 'verified');
  if (!subReal.duplicate) {
    assert.equal(afterReal.myEntry.verifyStatus, 'verified');
    assert.equal(afterReal.myEntry.isMe, true);
    assert.ok(afterReal.arenaHonorAt > 0);
    const honor = await fetch(`${BASE}/api/daily?mode=honor&token=${realToken}`);
    assert.equal(honor.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await honor.json(), { arenaHonorAt: afterReal.arenaHonorAt });
  }

  const repRealRes = await fetch(`${BASE}/api/daily/replay/${realId}`);
  assert.equal(repRealRes.status, 200);
  const repReal = await repRealRes.json();
  assert.equal(repReal.replayDdr1, realDdr1);

  // 8. Confirm TAMPERED run is hidden from GET /api/daily and returns 404 on replay fetch!
  const afterFakeRes = await fetch(`${BASE}/api/daily?day=${today}&side=droplet&token=${fakeToken}`);
  assert.equal(afterFakeRes.status, 200);
  const afterFake = await afterFakeRes.json();
  assert.equal(afterFake.arenaHonorAt, null);
  assert.equal(afterFake.myEntry, null);
  assert.ok(afterFake.myReview);
  assert.equal(afterReal.myReview, null);
  assert.ok(!afterFake.leaderboard.some((e) => e.id === fakeId));

  const repFakeRes = await fetch(`${BASE}/api/daily/replay/${fakeId}`);
  assert.equal(repFakeRes.status, 404);

  // 9. Confirm All-Time Top 20 (mode=alltime) contains verified human run and excludes rejected tampered & AI Coach runs
  const hallRes = await fetch(`${BASE}/api/daily?mode=alltime&side=droplet&token=${realToken}`);
  assert.equal(hallRes.status, 200);
  const hall = await hallRes.json();
  assert.equal(hall.mode, 'alltime');
  assert.ok(hall.leaderboard.some((e) => e.id === realId && e.verifyStatus === 'verified' && e.dailyKey === today));
  assert.ok(!hall.leaderboard.some((e) => e.id === fakeId));
  if (!subCoach.duplicate && !alreadyRejected) {
    assert.ok(!hall.leaderboard.some((e) => e.id === coachId), 'Built-in AI Coach clone must be rejected and hidden');
  }

  // Race two replacements against a previously certified personal best.
  if (!subReal.duplicate) {
    const headers = { Authorization: 'Bearer ' + ADMIN_TOKEN, 'Content-Type': 'application/json' };
    async function replace(delta) {
      const replayDdr1 = encodeReplayToShareCode({
        ...realRec, summary: { ...realRec.summary, score: realRec.summary.score + delta },
      });
      const res = await fetch(BASE + '/api/daily/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engineVer: ENGINE_VER, dailyKey: today, playerSide: 'droplet',
          nickname: claimedRealNick, playerToken: realToken, replayDdr1 }),
      });
      assert.equal((await res.json()).improved, true);
      const pending = await (await fetch(BASE + '/api/internal/pending', { headers })).json();
      return pending.items.find(item => item.id === realId).replayHash;
    }
    const previous = await replace(100);
    const current = await replace(200);
    assert.ok(previous && current && previous !== current);
    const interim = await (await fetch(BASE + '/api/daily?mode=alltime&side=droplet&token=' + realToken)).json();
    assert.equal(interim.myEntry.score, realEntry.score);
    const retained = await (await fetch(BASE + '/api/daily/replay/' + interim.myEntry.id)).json();
    assert.equal(retained.replayDdr1, realDdr1);
    const stale = await fetch(BASE + '/api/internal/verify-results', {
      method: 'POST', headers,
      body: JSON.stringify({ results: [{ id: realId, replayHash: previous, status: 'verified' }] }),
    });
    assert.equal((await stale.json()).updated, 0);
    const stats = await runVerifierBatchLoop({ origin: BASE, token: ADMIN_TOKEN, limit: 25, maxBatches: 1 });
    assert.equal(stats.totalReview, 1);
    const personal = await (await fetch(BASE + '/api/daily?side=droplet&token=' + realToken)).json();
    assert.equal(personal.myEntry.verifyStatus, 'verified');
    assert.equal(personal.myReview.score, realEntry.score + 200);
    const restored = await (await fetch(BASE + '/api/daily/replay/' + realId)).json();
    assert.equal(restored.replayDdr1, realDdr1);
  }

  // 10. Shareable Battle Short URLs (/api/replays/share, /api/replays/:code, /r/:code dynamic OG)
  const verifiedEntry = hall.leaderboard.find((e) => e.id === realId);
  assert.ok(verifiedEntry.shareCode && verifiedEntry.shareCode.length >= 6, 'Daily entry must include shareCode');

  const dailyShortPage = await fetch(`${BASE}/r/${verifiedEntry.shareCode}`);
  assert.equal(dailyShortPage.status, 200);
  assert.equal(dailyShortPage.headers.get('content-security-policy'), policy);
  const dailyShortHtml = await dailyShortPage.text();
  assert.ok(dailyShortHtml.includes(`<meta name="droplet-replay" content="${verifiedEntry.shareCode}"`));
  assert.ok(dailyShortHtml.includes(verifiedEntry.nickname));

  const customSeed = `DF-E2E${Math.floor(Math.random() * 90) + 10}`;
  const { ddr1: customDdr1 } = recordHumanStyleDropletRun(customSeed, 5);
  const shareRes = await fetch(`${BASE}/api/replays/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      engineVer: ENGINE_VER,
      nickname: 'E2ESharer-88',
      replayDdr1: customDdr1,
    }),
  });
  assert.equal(shareRes.status, 201);
  const shareData = await shareRes.json();
  assert.equal(shareData.shareCode.length, 8);

  const shareGet = await fetch(`${BASE}/api/replays/${shareData.shareCode}`);
  assert.equal(shareGet.status, 200);
  const shareGetBody = await shareGet.json();
  assert.equal(shareGetBody.seed, customSeed);
  assert.equal(shareGetBody.replayDdr1, customDdr1);

  const shareHtmlRes = await fetch(`${BASE}/r/${shareData.shareCode}`);
  assert.equal(shareHtmlRes.status, 200);
  assert.equal(shareHtmlRes.headers.get('content-security-policy'), policy);
  const shareHtml = await shareHtmlRes.text();
  assert.ok(shareHtml.includes(`#${customSeed}`));
  assert.ok(shareHtml.includes(`<meta name="droplet-replay" content="${shareData.shareCode}"`));

  const missing = await fetch(`${BASE}/r/missing-replay`);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('content-security-policy'), policy);
  const missingHtml = await missing.text();
  assert.ok(missingHtml.includes('<meta name="droplet-replay" content=""'));
  const scripts = page => page.match(/<script\b[^>]*>[\s\S]*?<\/script>/g);
  for (const page of [dailyShortHtml, shareHtml, missingHtml]) {
    assert.deepEqual(scripts(page), scripts(htmlText), 'The share page changed trusted scripts');
  }

  // 11. Gameplay telemetry beacon (POST /api/metrics -> 204)
  const metRes = await fetch(`${BASE}/api/metrics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event: 'match_end',
      side: 'droplet',
      mode: 'daily',
      rank: 'A',
      score: 12000,
      destroyed: 1960,
      escaped: 38,
      elapsedSec: 310,
      avgDistKm: 172,
      lang: 'zh',
      mobile: false,
    }),
  });
  assert.equal(metRes.status, 204);

  // 12. Confirm private stats routes are NOT exposed on the public main game Worker
  const noStatsApi = await fetch(`${BASE}/api/internal/stats`);
  assert.equal(noStatsApi.status, 404);

  console.log('LOCAL WRANGLER + D1 + REAL 60HZ VERIFIER + ALL-TIME TOP 20 + SHARE URL E2E TEST PASSED!');
} catch (err) {
  console.error('E2E FAILED:', err);
  console.error('wrangler logs:\n', logs.slice(-2000));
  process.exitCode = 1;
} finally {
  proc.kill('SIGTERM');
  await sleep(300);
  try { proc.kill('SIGKILL'); } catch {}
}
