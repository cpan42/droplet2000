// Zero-dependency unit & handler test suite for Daily Battle Cloudflare Worker (runs in Node 22+ & CI).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../worker/index.js';
import {
  ENGINE_VER,
  MAX_SUBMIT_BYTES,
  utcDateKey,
  prevUtcDateKey,
  dailySeedFromKey,
  isValidDayKey,
  isAllowedSubmitDay,
  sanitizeNickname,
  validatePlayerToken,
  decodeAndValidateDdr1,
  isBetterEntry,
  timingSafeEqualStrings,
  readBoundedJson,
} from '../worker/validate.js';
import { FEATURED_REPLAYS } from '../src/core/featuredReplays.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  finalizeReplayRecord,
  encodeReplayToShareCode,
} from '../src/core/replay.js';
import { MATCH_TICKS, createWorld, stepWorld, computeMatchSummary } from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { verifySingleDailyItem } from './verifyDailyReplays.mjs';

function makeDdr1({
  seed = 'D-20261208',
  side = 'droplet',
  diff = 'n',
  rank = 'S',
  score = 15200,
  destroyed = 1994,
  escaped = 4,
  overGEscaped = 2,
  avgDistPerKill = 152,
  elapsedSec = 310,
  exactTicks = 18600,
  actions = [[0, 'B', -200, -100, 200, 100], [600, 'S']],
} = {}) {
  const payload = {
    v: 1,
    t: '',
    te: '',
    a: '',
    s: seed,
    p: side === 'fleet' ? 'f' : 'd',
    d: diff,
    k: exactTicks,
    sm: { rank, score, destroyed, escaped, overGEscaped, avgDistPerKill, elapsedSec },
    ac: actions,
  };
  return 'DDR1:' + Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

// Lightweight faithful in-memory D1 adapter covering all SQL statements used by worker/daily.js & worker/rateLimit.js.
function createMockD1() {
  const entries = [];
  const stats = new Map();
  const rateLimits = new Map();
  const callsigns = new Map();

  function sortRows(rows, side) {
    return rows.slice().sort((a, b) => {
      if (side === 'droplet') {
        return (
          a.escaped - b.escaped ||
          b.score - a.score ||
          a.avg_dist_km - b.avg_dist_km ||
          a.elapsed_sec - b.elapsed_sec ||
          a.created_at - b.created_at
        );
      }
      return b.escaped - a.escaped || b.score - a.score || a.elapsed_sec - b.elapsed_sec || a.created_at - b.created_at;
    });
  }

  return {
    _entries: entries,
    prepare(sql) {
      const q = sql.replace(/\s+/g, ' ').trim();
      let args = [];
      const stmt = {
        bind(...params) {
          args = params;
          return stmt;
        },
        async first() {
          if (q.startsWith('INSERT INTO daily_rate_limits')) {
            const key = `${args[0]}:${args[1]}`;
            const next = (rateLimits.get(key) || 0) + 1;
            rateLimits.set(key, next);
            return { cnt: next };
          }
          if (q.startsWith('SELECT nickname, player_token_hash FROM callsigns WHERE nickname_lower = ?1')) {
            return callsigns.get(args[0]) || null;
          }
          if (q.includes('SELECT COUNT(*) AS better_cnt FROM daily_entries')) {
            const isAllTime = !q.includes('AND daily_key = ?2');
            const isDroplet = q.includes("player_side = 'droplet'");
            const engineVer = args[0];
            const dailyKey = isAllTime ? null : args[1];
            const pool = entries.filter(
              (e) =>
                e.engine_ver === engineVer &&
                (isAllTime ? e.verify_status === 'verified' : e.daily_key === dailyKey && (e.verify_status === 'verified' || e.verify_status === 'pending')) &&
                e.player_side === (isDroplet ? 'droplet' : 'fleet')
            );
            const off = isAllTime ? 1 : 2;
            const cnt = pool.filter((e) => {
              if (isDroplet) {
                const esc = args[off], sc = args[off + 1], dist = args[off + 2], sec = args[off + 3], ts = args[off + 4];
                return (
                  e.escaped < esc ||
                  (e.escaped === esc && e.score > sc) ||
                  (e.escaped === esc && e.score === sc && e.avg_dist_km < dist) ||
                  (e.escaped === esc && e.score === sc && e.avg_dist_km === dist && e.elapsed_sec < sec) ||
                  (e.escaped === esc && e.score === sc && e.avg_dist_km === dist && e.elapsed_sec === sec && e.created_at < ts)
                );
              }
              const esc = args[off], sc = args[off + 1], sec = args[off + 2], ts = args[off + 3];
              return (
                e.escaped > esc ||
                (e.escaped === esc && e.score > sc) ||
                (e.escaped === esc && e.score === sc && e.elapsed_sec < sec) ||
                (e.escaped === esc && e.score === sc && e.elapsed_sec === sec && e.created_at < ts)
              );
            }).length;
            return { better_cnt: cnt };
          }
          if (q.includes('SELECT COUNT(*) AS total_entries, COUNT(DISTINCT daily_key) AS total_days')) {
            const [engineVer, side] = args;
            const pool = entries.filter(
              (e) => e.engine_ver === engineVer && e.player_side === side && e.verify_status === 'verified'
            );
            const days = new Set(pool.map((e) => e.daily_key)).size;
            const avg = pool.length ? pool.reduce((s, e) => s + e.escaped, 0) / pool.length : null;
            return { total_entries: pool.length, total_days: days, avg_escaped: avg };
          }
          if (q.includes('SELECT COUNT(*) AS total_entries, AVG(escaped) AS avg_escaped')) {
            const [engineVer, dailyKey, side] = args;
            const pool = entries.filter(
              (e) =>
                e.engine_ver === engineVer &&
                e.daily_key === dailyKey &&
                e.player_side === side &&
                (e.verify_status === 'verified' || e.verify_status === 'pending')
            );
            const avg = pool.length ? pool.reduce((s, e) => s + e.escaped, 0) / pool.length : null;
            return { total_entries: pool.length, avg_escaped: avg };
          }
          if (q.includes('SELECT COUNT(*) AS total_entries FROM daily_entries')) {
            const [engineVer, dailyKey, side] = args;
            const pool = entries.filter(
              (e) =>
                e.engine_ver === engineVer &&
                e.daily_key === dailyKey &&
                e.player_side === side &&
                (e.verify_status === 'verified' || e.verify_status === 'pending')
            );
            return { total_entries: pool.length };
          }
          if (q.includes('FROM daily_stats')) {
            const key = `${args[0]}:${args[1]}:${args[2]}`;
            return stats.get(key) || null;
          }
          if (q.includes('WHERE replay_hash = ?1')) {
            return entries.find((e) => e.replay_hash === args[0]) || null;
          }
          if (q.includes("AND verify_status = 'verified' AND player_token_hash = ?3")) {
            const [engineVer, side, hash] = args;
            const pool = entries.filter(
              (e) =>
                e.engine_ver === engineVer &&
                e.player_side === side &&
                e.verify_status === 'verified' &&
                e.player_token_hash === hash
            );
            return sortRows(pool, side)[0] || null;
          }
          if (q.includes('AND player_token_hash = ?4')) {
            return (
              entries.find(
                (e) =>
                  e.engine_ver === args[0] &&
                  e.daily_key === args[1] &&
                  e.player_side === args[2] &&
                  e.player_token_hash === args[3]
              ) || null
            );
          }
          if (q.includes('WHERE id = ?1 AND verify_status IN')) {
            return (
              entries.find(
                (e) => e.id === args[0] && (e.verify_status === 'verified' || e.verify_status === 'pending')
              ) || null
            );
          }
          throw new Error(`Unhandled mock D1 first(): ${q}`);
        },
        async all() {
          if (q.includes("WHERE verify_status = 'pending' AND engine_ver = ?1")) {
            const [engineVer, limit] = args;
            const rows = entries
              .filter((e) => e.verify_status === 'pending' && e.engine_ver === engineVer)
              .sort((a, b) => a.created_at - b.created_at)
              .slice(0, limit);
            return { results: rows };
          }
          if (q.includes("FROM daily_entries WHERE engine_ver = ?1 AND player_side = ?2 AND verify_status = 'verified'")) {
            const [engineVer, side, limit] = args;
            const pool = entries.filter(
              (e) => e.engine_ver === engineVer && e.player_side === side && e.verify_status === 'verified'
            );
            return { results: sortRows(pool, side).slice(0, limit) };
          }
          if (q.includes('FROM daily_entries WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3')) {
            const [engineVer, dailyKey, side, limit] = args;
            const pool = entries.filter(
              (e) =>
                e.engine_ver === engineVer &&
                e.daily_key === dailyKey &&
                e.player_side === side &&
                (e.verify_status === 'verified' || e.verify_status === 'pending')
            );
            return { results: sortRows(pool, side).slice(0, limit) };
          }
          throw new Error(`Unhandled mock D1 all(): ${q}`);
        },
        async run() {
          if (q.startsWith('INSERT INTO callsigns')) {
            const lower = args[0];
            if (callsigns.has(lower)) return { meta: { changes: 0 } };
            callsigns.set(lower, { nickname: args[1], player_token_hash: args[2], created_at: args[3], updated_at: args[3] });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE callsigns SET nickname = ?1')) {
            const cur = callsigns.get(args[2]);
            if (!cur) return { meta: { changes: 0 } };
            cur.nickname = args[0];
            cur.updated_at = args[1];
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('DELETE FROM daily_rate_limits')) {
            const cutoff = args[0];
            for (const k of rateLimits.keys()) {
              const win = Number(k.split(':').pop());
              if (win < cutoff) rateLimits.delete(k);
            }
            return { meta: { changes: 0 } };
          }
          if (q.startsWith('INSERT INTO daily_entries')) {
            entries.push({
              id: args[0],
              engine_ver: args[1],
              daily_key: args[2],
              seed: args[3],
              player_side: args[4],
              player_token_hash: args[5],
              nickname: args[6],
              country: args[7],
              rank: args[8],
              score: args[9],
              destroyed: args[10],
              escaped: args[11],
              over_g_escaped: args[12],
              avg_dist_km: args[13],
              elapsed_sec: args[14],
              exact_ticks: args[15],
              action_count: args[16],
              replay_ddr1: args[17],
              replay_hash: args[18],
              verify_status: 'pending',
              verify_error: '',
              attempts: 1,
              created_at: args[19],
              updated_at: args[19],
            });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE daily_entries SET nickname = ?1, country = ?2')) {
            const row = entries.find((e) => e.id === args[14]);
            if (!row) return { meta: { changes: 0 } };
            Object.assign(row, {
              nickname: args[0],
              country: args[1],
              rank: args[2],
              score: args[3],
              destroyed: args[4],
              escaped: args[5],
              over_g_escaped: args[6],
              avg_dist_km: args[7],
              elapsed_sec: args[8],
              exact_ticks: args[9],
              action_count: args[10],
              replay_ddr1: args[11],
              replay_hash: args[12],
              verify_status: 'pending',
              verify_error: '',
              attempts: row.attempts + 1,
              updated_at: args[13],
            });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE daily_entries SET nickname = ?1, attempts = attempts + 1')) {
            const row = entries.find((e) => e.id === args[2]);
            if (!row) return { meta: { changes: 0 } };
            row.nickname = args[0];
            row.attempts += 1;
            row.updated_at = args[1];
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE daily_entries SET verify_status = ?1')) {
            const row = entries.find((e) => e.id === args[3] && e.verify_status === 'pending');
            if (!row) return { meta: { changes: 0 } };
            row.verify_status = args[0];
            row.verify_error = args[1];
            row.updated_at = args[2];
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('INSERT INTO daily_stats')) {
            const key = `${args[0]}:${args[1]}:${args[2]}`;
            const cur = stats.get(key) || { submissions: 0, unique_players: 0, sum_escaped: 0, sum_score: 0 };
            cur.submissions += 1;
            cur.unique_players += args[3];
            cur.sum_escaped += args[4];
            cur.sum_score += args[5];
            stats.set(key, cur);
            return { meta: { changes: 1 } };
          }
          throw new Error(`Unhandled mock D1 run(): ${q}`);
        },
      };
      return stmt;
    },
  };
}

const dummyCtx = {
  waitUntil(p) {
    Promise.resolve(p).catch(() => {});
  },
};

async function runTests() {
  // 1. Validate SQL migration files presence & required tables
  const sql = fs.readFileSync('migrations/0001_daily_battle.sql', 'utf8');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS daily_entries'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS daily_stats'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS daily_rate_limits'));
  const sql2 = fs.readFileSync('migrations/0002_hall_of_fame_and_callsigns.sql', 'utf8');
  assert.ok(sql2.includes('CREATE TABLE IF NOT EXISTS callsigns'));
  assert.ok(sql2.includes('idx_daily_alltime_droplet'));
  assert.ok(sql2.includes('idx_daily_alltime_fleet'));

  // 2. Pure validation tests
  const tMidnight = Date.UTC(2026, 11, 8, 0, 10, 0); // 10 min after UTC midnight
  assert.equal(utcDateKey(tMidnight), '2026-12-08');
  assert.equal(prevUtcDateKey(tMidnight), '2026-12-07');
  assert.equal(dailySeedFromKey('2026-12-08'), 'D-20261208');
  assert.equal(isValidDayKey('2026-02-28'), true);
  assert.equal(isValidDayKey('2026-02-30'), false);
  assert.equal(isAllowedSubmitDay('2026-12-08', tMidnight), true);
  assert.equal(isAllowedSubmitDay('2026-12-07', tMidnight), true); // within 15-min grace
  assert.equal(isAllowedSubmitDay('2026-12-07', Date.UTC(2026, 11, 8, 0, 20, 0)), false); // past grace

  assert.equal(sanitizeNickname('  <b>Luo Ji</b>  '), '');
  assert.equal(sanitizeNickname('<script>'), '');
  assert.equal(sanitizeNickname('a'), '');
  assert.equal(sanitizeNickname('  丁仪  '), '');
  assert.equal(sanitizeNickname('  Singer-74  '), 'Singer-74');
  assert.equal(sanitizeNickname('YunTianming-233'), 'YunTianming-233');
  assert.equal(sanitizeNickname('Commander  Pan'), 'Commander Pan');
  assert.equal(validatePlayerToken('short'), '');
  assert.equal(validatePlayerToken('valid_player_token_123456'), 'valid_player_token_123456');

  // DDR1 validation
  const goodDdr1 = makeDdr1({ seed: 'D-20261208', side: 'droplet' });
  const okCheck = decodeAndValidateDdr1(goodDdr1, { expectedSeed: 'D-20261208', expectedSide: 'droplet' });
  assert.equal(okCheck.ok, true);
  assert.equal(okCheck.summary.destroyed + okCheck.summary.escaped + okCheck.summary.overGEscaped, 2000);

  // Conservation violation rejected
  const badSum = makeDdr1({ destroyed: 1999, escaped: 10, overGEscaped: 0 });
  assert.equal(decodeAndValidateDdr1(badSum, { expectedSeed: 'D-20261208', expectedSide: 'droplet' }).ok, false);

  // Zero-action AFK rejected
  const afkDdr1 = makeDdr1({ actions: [] });
  assert.equal(decodeAndValidateDdr1(afkDdr1, { expectedSeed: 'D-20261208', expectedSide: 'droplet' }).ok, false);

  // Best-Only comparators
  assert.equal(
    isBetterEntry({ escaped: 1, score: 15000, avgDistKm: 150, elapsedSec: 300 }, { escaped: 2, score: 17000, avgDistKm: 130, elapsedSec: 280 }, 'droplet'),
    true
  );
  assert.equal(
    isBetterEntry({ escaped: 160, score: 18000, elapsedSec: 300 }, { escaped: 150, score: 20000, elapsedSec: 280 }, 'fleet'),
    true
  );

  // Constant-time secret equality
  assert.equal(await timingSafeEqualStrings('secret-xyz', 'secret-xyz'), true);
  assert.equal(await timingSafeEqualStrings('secret-xyz', 'secret-xy'), false);

  // Bounded body reader rejects > maxBytes with 413
  const oversizedReq = new Request('https://droplet2000.com/api/daily/submit', {
    method: 'POST',
    body: JSON.stringify({ pad: 'x'.repeat(MAX_SUBMIT_BYTES + 100) }),
  });
  const bounded = await readBoundedJson(oversizedReq, MAX_SUBMIT_BYTES);
  assert.equal(bounded.ok, false);
  assert.equal(bounded.status, 413);

  // 3. Full Worker HTTP handler flow against mock D1
  const db = createMockD1();
  const env = {
    DB: db,
    VERIFY_ADMIN_TOKEN: 'test-admin-secret-token',
    IP_HASH_SALT: 'test-salt',
    ASSETS: {
      async fetch() {
        return new Response('<html>static</html>', { status: 200 });
      },
    },
  };

  // Static fallback
  const staticRes = await worker.fetch(new Request('https://droplet2000.com/'), env, dummyCtx);
  assert.equal(staticRes.status, 200);
  assert.equal(await staticRes.text(), '<html>static</html>');

  // Health check
  const healthRes = await worker.fetch(new Request('https://droplet2000.com/api/health'), env, dummyCtx);
  assert.equal(healthRes.status, 200);

  const today = utcDateKey();
  const todaySeed = dailySeedFromKey(today);

  // Submit Player 1 initial run (escaped=4)
  const p1Token = 'player_one_token_0001';
  const sub1 = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.1' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'DingYi',
        playerToken: p1Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', escaped: 4, destroyed: 1994, overGEscaped: 2, score: 15200 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(sub1.status, 201);
  const sub1Body = await sub1.json();
  assert.equal(sub1Body.improved, true);
  assert.equal(sub1Body.entry.position, 1);
  assert.equal(sub1Body.entry.verifyStatus, 'pending');

  // Submit Player 1 worse run (escaped=8) -> Best-Only preserves escaped=4
  const sub1Worse = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.1' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'DingYi',
        playerToken: p1Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', escaped: 8, destroyed: 1990, overGEscaped: 2, score: 13000 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(sub1Worse.status, 200);
  const sub1WorseBody = await sub1Worse.json();
  assert.equal(sub1WorseBody.improved, false);
  assert.equal(sub1WorseBody.entry.escaped, 4);

  // Submit Player 1 improved PB (escaped=0) -> updates entry
  const sub1Better = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.1' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'DingYi',
        playerToken: p1Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'SSS', escaped: 0, destroyed: 1998, overGEscaped: 2, score: 17500 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(sub1Better.status, 200);
  const sub1BetterBody = await sub1Better.json();
  assert.equal(sub1BetterBody.improved, true);
  assert.equal(sub1BetterBody.entry.escaped, 0);

  // Submit Player 2 (escaped=2)
  const p2Token = 'player_two_token_0002';
  const sub2 = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '2.2.2.2' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'ZhangBeihai',
        playerToken: p2Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'SSS', escaped: 2, destroyed: 1996, overGEscaped: 2, score: 16800 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(sub2.status, 201);
  const sub2Body = await sub2.json();
  assert.equal(sub2Body.entry.position, 2);

  // Fetch leaderboard
  const lbRes = await worker.fetch(
    new Request(`https://droplet2000.com/api/daily?day=${today}&side=droplet&token=${p2Token}`),
    env,
    dummyCtx
  );
  assert.equal(lbRes.status, 200);
  const lb = await lbRes.json();
  assert.equal(lb.leaderboard.length, 2);
  assert.equal(lb.leaderboard[0].nickname, 'DingYi');
  assert.equal(lb.leaderboard[1].nickname, 'ZhangBeihai');
  assert.equal(lb.myEntry.position, 2);
  assert.equal(lb.myEntry.isMe, true);

  // Fetch replay
  const repRes = await worker.fetch(
    new Request(`https://droplet2000.com/api/daily/replay/${sub1Body.entry.id}`),
    env,
    dummyCtx
  );
  assert.equal(repRes.status, 200);
  const repData = await repRes.json();
  assert.ok(repData.replayDdr1.startsWith('DDR1:'));

  // Internal auth rejected without token
  const unauthRes = await worker.fetch(new Request('https://droplet2000.com/api/internal/pending'), env, dummyCtx);
  assert.equal(unauthRes.status, 401);

  // Internal pending + verify-results (verify Player 1, reject Player 2)
  const pendRes = await worker.fetch(
    new Request('https://droplet2000.com/api/internal/pending', {
      headers: { Authorization: 'Bearer test-admin-secret-token' },
    }),
    env,
    dummyCtx
  );
  assert.equal(pendRes.status, 200);
  const pendData = await pendRes.json();
  assert.equal(pendData.items.length, 2);

  const verRes = await worker.fetch(
    new Request('https://droplet2000.com/api/internal/verify-results', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-admin-secret-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        results: [
          { id: sub1Body.entry.id, status: 'verified' },
          { id: sub2Body.entry.id, status: 'rejected', error: 'score mismatch' },
        ],
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(verRes.status, 200);
  const verData = await verRes.json();
  assert.equal(verData.updated, 2);

  // Verify rejected entry is auto-hidden from leaderboard & replay endpoint
  const lbAfterRes = await worker.fetch(
    new Request(`https://droplet2000.com/api/daily?day=${today}&side=droplet`),
    env,
    dummyCtx
  );
  const lbAfter = await lbAfterRes.json();
  assert.equal(lbAfter.leaderboard.length, 1);
  assert.equal(lbAfter.leaderboard[0].verifyStatus, 'verified');

  const rejRepRes = await worker.fetch(
    new Request(`https://droplet2000.com/api/daily/replay/${sub2Body.entry.id}`),
    env,
    dummyCtx
  );
  assert.equal(rejRepRes.status, 404);

  // 13b. Global unique callsign enforcement:
  // - Custom callsign already taken by another player -> 409 CALLSIGN_TAKEN
  const p3Token = 'player_three_token_0003';
  const takenRes = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '3.3.3.3' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'dingyi', // case-insensitive collision with Player 1 'DingYi'
        autoNickname: false,
        playerToken: p3Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 12, destroyed: 1986, overGEscaped: 2, score: 13000 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(takenRes.status, 409);
  const takenBody = await takenRes.json();
  assert.equal(takenBody.code, 'CALLSIGN_TAKEN');

  // - Auto-generated callsign collision -> silently bumped to next clean number!
  const p4Token = 'player_four_token_0004';
  const auto1Res = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '4.4.4.4' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'Singer-74',
        autoNickname: true,
        playerToken: p3Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 12, destroyed: 1986, overGEscaped: 2, score: 13100 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(auto1Res.status, 201);
  assert.equal((await auto1Res.json()).claimedNickname, 'Singer-74');

  const auto2Res = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '5.5.5.5' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'Singer-74',
        autoNickname: true,
        playerToken: p4Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 14, destroyed: 1984, overGEscaped: 2, score: 12900 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(auto2Res.status, 201);
  const auto2Body = await auto2Res.json();
  assert.equal(auto2Body.reassigned, true);
  assert.equal(auto2Body.claimedNickname, 'Singer-75');
  assert.equal(auto2Body.entry.nickname, 'Singer-75');

  // 13c. All-Time Top 20 (mode=alltime): verified-only, excludes pending/rejected, allows multi-day same-player entries!
  db._entries.push({
    ...db._entries[0],
    id: 'historical_verified_day2',
    daily_key: '2026-12-07',
    seed: 'D-20261207',
    escaped: 1,
    score: 16900,
    verify_status: 'verified',
    replay_hash: 'hist_hash_1',
  });
  const hallRes = await worker.fetch(
    new Request(`https://droplet2000.com/api/daily?mode=alltime&side=droplet&token=${p1Token}`),
    env,
    dummyCtx
  );
  assert.equal(hallRes.status, 200);
  const hall = await hallRes.json();
  assert.equal(hall.mode, 'alltime');
  assert.equal(hall.leaderboard.length, 2); // Only the 2 verified entries (pending Singer-74/75 & rejected ZhangBeihai excluded!)
  assert.equal(hall.leaderboard[0].nickname, 'DingYi');
  assert.equal(hall.leaderboard[0].dailyKey, today);
  assert.equal(hall.leaderboard[1].nickname, 'DingYi'); // Same player allowed across multiple dates!
  assert.equal(hall.leaderboard[1].dailyKey, '2026-12-07');
  assert.equal(hall.stats.entries, 2);
  assert.equal(hall.stats.days, 2);

  // 14. Turnstile server-side Siteverify enforcement (fail-closed on missing/invalid/action/hostname)
  const tsEnv = {
    ...env,
    TURNSTILE_SECRET: 'dummy-turnstile-secret-for-unit-test',
    TURNSTILE_HOSTNAMES: 'droplet2000.com,www.droplet2000.com',
  };
  const origFetch = globalThis.fetch;
  let mockTurnstileReply = { success: true, action: 'daily_submit', hostname: 'droplet2000.com' };
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
      return new Response(JSON.stringify(mockTurnstileReply), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return origFetch(url, init);
  };
  try {
    const p5Token = 'player_five_token_0005';
    const tsDdr1 = makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 15, destroyed: 1983, overGEscaped: 2, score: 12800 });
    const postTs = (tok) =>
      worker.fetch(
        new Request('https://droplet2000.com/api/daily/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '6.6.6.6' },
          body: JSON.stringify({
            engineVer: ENGINE_VER,
            dailyKey: today,
            playerSide: 'droplet',
            nickname: 'LuoJi-88',
            autoNickname: true,
            playerToken: p5Token,
            replayDdr1: tsDdr1,
            'cf-turnstile-response': tok,
          }),
        }),
        tsEnv,
        dummyCtx
      );

    // Missing token -> 403
    assert.equal((await postTs('')).status, 403);
    // Siteverify success=false -> 403
    mockTurnstileReply = { success: false, 'error-codes': ['invalid-input-response'] };
    assert.equal((await postTs('tok-bad')).status, 403);
    // Wrong action -> 403
    mockTurnstileReply = { success: true, action: 'wrong_action', hostname: 'droplet2000.com' };
    assert.equal((await postTs('tok-wrong-act')).status, 403);
    // Wrong hostname (localhost rejected in prod allowlist!) -> 403
    mockTurnstileReply = { success: true, action: 'daily_submit', hostname: 'localhost' };
    assert.equal((await postTs('tok-localhost')).status, 403);
    // Valid Turnstile response -> 201!
    mockTurnstileReply = { success: true, action: 'daily_submit', hostname: 'droplet2000.com' };
    const tsOkRes = await postTs('tok-valid-live');
    assert.equal(tsOkRes.status, 201);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 15. Deterministic 60Hz Replay Verifier:
  // (a) Built-in masterCoach replays (exact & near-clones) are automatically REJECTED!
  for (const rec of FEATURED_REPLAYS) {
    const ddr1 = encodeReplayToShareCode(rec);
    const baseItem = {
      id: `test_${rec.id}`,
      dailyKey: today,
      seed: rec.seed,
      playerSide: rec.playerSide,
      replayDdr1: ddr1,
      claimed: {
        rank: rec.summary.rank,
        score: rec.summary.score,
        destroyed: rec.summary.destroyed,
        escaped: rec.summary.escaped,
        overGEscaped: rec.summary.overGEscaped ?? Math.max(0, 2000 - rec.summary.destroyed - rec.summary.escaped),
        avgDistKm: rec.summary.avgDistPerKill || 0,
        elapsedSec: Math.round(rec.summary.elapsedSec || 0),
        exactTicks: rec.exactTicks,
      },
    };

    // Default rejectBuiltinCoach=true rejects built-in AI Coach clones!
    const aiCloneVerdict = verifySingleDailyItem(baseItem);
    assert.equal(aiCloneVerdict.status, 'rejected', `Expected built-in AI replay ${rec.id} to be rejected`);
    assert.ok(aiCloneVerdict.error.includes('Matches built-in AI Coach'));

    // With rejectBuiltinCoach=false, bit-exact replay verification passes & tampered score fails
    const exactVerdict = verifySingleDailyItem(baseItem, { rejectBuiltinCoach: false });
    assert.equal(exactVerdict.status, 'verified', `Expected ${rec.id} bit-exact verify, got: ${exactVerdict.error}`);

    const tamperedVerdict = verifySingleDailyItem(
      { ...baseItem, claimed: { ...baseItem.claimed, score: baseItem.claimed.score + 500 } },
      { rejectBuiltinCoach: false }
    );
    assert.equal(tamperedVerdict.status, 'rejected');
    assert.ok(tamperedVerdict.error.includes('Mismatch on score'));
  }

  // (b) Genuine non-AI human-style run passes full verification (with rejectBuiltinCoach=true)!
  {
    const hSeed = 'D-20261208';
    const w = createWorld({ seed: hSeed, playerSide: 'droplet', difficulty: 'normal' });
    const recorder = createReplayRecorder({ seed: hSeed, playerSide: 'droplet', difficulty: 'normal' });
    while (!w.finished && w.tick < MATCH_TICKS + 10) {
      if (w.tick === 120) dispatchPlayerAction(w, recorder, 'B', -300, -250, 300, 250);
      if (w.tick === 600) dispatchPlayerAction(w, recorder, 'S');
      if (w.tick === 1500) dispatchPlayerAction(w, recorder, 'F');
      stepWorld(w, updateDropletAI, updateFleetAI);
      w.events.length = 0;
    }
    const sm = computeMatchSummary(w);
    const hRec = finalizeReplayRecord(recorder, sm, { exactTicks: w.tick, author: 'HumanTest' });
    const hDdr1 = encodeReplayToShareCode(hRec);
    const hVerdict = verifySingleDailyItem({
      id: 'human_run_1',
      dailyKey: '2026-12-08',
      seed: hSeed,
      playerSide: 'droplet',
      replayDdr1: hDdr1,
      claimed: {
        rank: sm.rank,
        score: sm.score,
        destroyed: sm.destroyed,
        escaped: sm.escaped,
        overGEscaped: sm.overGEscaped || 0,
        avgDistKm: sm.avgDistPerKill || 0,
        elapsedSec: sm.elapsedSec,
        exactTicks: w.tick,
      },
    });
    assert.equal(hVerdict.status, 'verified', `Expected genuine human-style run to verify, got: ${hVerdict.error}`);
  }

  // 16. Event-driven GitHub workflow_dispatch trigger (fires once per 15s bucket on new/improved runs)
  {
    const dispatchCalls = [];
    const pendingWaits = [];
    const waitCtx = {
      waitUntil(p) {
        pendingWaits.push(Promise.resolve(p));
      },
    };
    const origFetch2 = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('api.github.com/repos/cpan42/droplet2000/actions/workflows/verify-daily.yml/dispatches')) {
        dispatchCalls.push({ url: String(url), method: init?.method, auth: init?.headers?.Authorization, body: init?.body });
        return new Response(null, { status: 204 });
      }
      return origFetch2(url, init);
    };
    try {
      const ghEnv = {
        ...env,
        GITHUB_REPO: 'cpan42/droplet2000',
        GITHUB_DISPATCH_TOKEN: 'dummy-gh-dispatch-token',
      };
      const p6Token = 'player_six_token_00006';
      const p7Token = 'player_seven_token_007';
      const d1 = makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 18, destroyed: 1980, overGEscaped: 2, score: 12100 });
      const d2 = makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 19, destroyed: 1979, overGEscaped: 2, score: 12000 });

      const r1 = await worker.fetch(
        new Request('https://droplet2000.com/api/daily/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '7.7.7.7' },
          body: JSON.stringify({
            engineVer: ENGINE_VER,
            dailyKey: today,
            playerSide: 'droplet',
            nickname: 'WangMiao-11',
            autoNickname: true,
            playerToken: p6Token,
            replayDdr1: d1,
          }),
        }),
        ghEnv,
        waitCtx
      );
      assert.equal(r1.status, 201);

      // Second submission in the same 15s window should be cleanly throttled!
      const r2 = await worker.fetch(
        new Request('https://droplet2000.com/api/daily/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.8.8' },
          body: JSON.stringify({
            engineVer: ENGINE_VER,
            dailyKey: today,
            playerSide: 'droplet',
            nickname: 'YeWenjie-22',
            autoNickname: true,
            playerToken: p7Token,
            replayDdr1: d2,
          }),
        }),
        ghEnv,
        waitCtx
      );
      assert.equal(r2.status, 201);
      await Promise.all(pendingWaits);
      assert.equal(dispatchCalls.length, 1);
      assert.equal(dispatchCalls[0].method, 'POST');
      assert.equal(dispatchCalls[0].auth, 'Bearer dummy-gh-dispatch-token');
      assert.equal(dispatchCalls[0].body, JSON.stringify({ ref: 'main' }));
    } finally {
      globalThis.fetch = origFetch2;
    }
  }

  console.log('WORKER DAILY BATTLE UNIT & HANDLER TESTS PASSED!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
