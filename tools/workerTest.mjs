// Zero-dependency unit & handler test suite for Daily Battle Cloudflare Worker (runs in Node 22+ & CI).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../worker/index.js';
import { timelinePage } from '../worker/timeline.js';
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
  sha256Hex,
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
import { getBuiltinCoachActions, runVerifierBatchLoop, verifySingleDailyItem } from './verifyDailyReplays.mjs';

// Minimal stand-in for the Worker's streaming HTMLRewriter in Node.
globalThis.HTMLRewriter = class {
  on(tag, handler) { assert.equal(tag, 'html'); this.handler = handler; return this; }
  transform(response) {
    const attrs = [];
    this.handler.element({ setAttribute(name, value) { attrs.push(name + '=' + value); } });
    const page = new Response(response.body, response);
    page.headers.set('Test-Attributes',attrs.join(' '));
    return page;
  }
};

function regionalPage(country, headers = {}, isEUCountry, includeTimeline = true) {
  const req = new Request('https://droplet2000.com/', { headers });
  req.cf = { country, isEUCountry };
  const res = timelinePage(req, { TIMELINE_COUNTRIES:'US,FR' }, new Response('<html></html>',
    { headers:{ 'Content-Type':'text/html', 'ETag':'shared' } }), includeTimeline);
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(res.headers.has('ETag'),false);
  return res.headers.get('Test-Attributes') || '';
}
for (const country of 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ')) {
  assert.equal(regionalPage(country), country === 'FR' ? 'data-timeline= data-learning=ask' : 'data-learning=ask');
}
for (const country of [undefined, 'xx', 'XX', 'T1', 'ZZ', 'AA', null]) {
  assert.equal(regionalPage(country, { 'CF-IPCountry':'US' }), 'data-learning=auto');
  assert.equal(regionalPage(country, {}, '1'), 'data-learning=ask');
  assert.equal(regionalPage(country, { DNT:'1' }), 'data-learning=off');
  assert.equal(regionalPage(country, { 'Sec-GPC':'1' }), 'data-learning=off');
}
for (const country of ['GB','CA','JP','SG','CN','TW','AU','BR','IN','CH','NO']) {
  assert.equal(regionalPage(country), 'data-learning=auto');
}
assert.equal(regionalPage('US', {}, '1'), 'data-timeline= data-learning=ask');
assert.equal(regionalPage('US'), 'data-timeline= data-learning=auto');
assert.equal(regionalPage('US', {}, undefined, false), 'data-learning=auto');
for (const headers of [{DNT:'1'},{'Sec-GPC':'1'},{'User-Agent':'preview bot'}]) {
  assert.equal(regionalPage('US',headers), 'data-learning=off');
}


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
  const sharedReplays = [];
  const metricsDaily = new Map();
  const metricsMinute = new Map();
  const stats = new Map();
  const rateLimits = new Map();
  const callsigns = new Map();
  function recordName(owner, nickname) {
    const key = nickname.toLowerCase();
    if (callsigns.has(key) && callsigns.get(key) !== owner) {
      throw new Error('UNIQUE constraint failed: callsigns.nickname_lower');
    }
    for (const [name, player] of callsigns) if (player === owner) callsigns.delete(name);
    callsigns.set(key, owner);
  }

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
    _turnstile: 'false',
    _entries: entries,
    _rateLimits: rateLimits,
    _metricsDaily: metricsDaily,
    _metricsMinute: metricsMinute,
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
    prepare(sql) {
      const q = sql.replace(/\s+/g, ' ').trim().replace('FROM daily_verified', 'FROM daily_entries');
      const db = this;
      let args = [];
      const stmt = {
        bind(...params) {
          args = params;
          return stmt;
        },
        async first() {
          if (q.startsWith('SELECT value FROM runtime_settings')) {
            return db._turnstile == null ? null : { value: db._turnstile };
          }
          if (q.startsWith('SELECT earned_at FROM arena_honors')) return null;
          if (q.startsWith('INSERT INTO daily_rate_limits')) {
            const key = `${args[0]}:${args[1]}`;
            const next = (rateLimits.get(key) || 0) + 1;
            rateLimits.set(key, next);
            return { cnt: next };
          }
          if (q.startsWith('SELECT COUNT(*) AS cnt FROM callsigns')) {
            return { cnt: callsigns.size };
          }
          if (q.startsWith('SELECT COUNT(*) AS cnt, COALESCE(SUM(views), 0) AS total_views FROM shared_replays')) {
            return {
              cnt: sharedReplays.length,
              total_views: sharedReplays.reduce((s, r) => s + Number(r.views || 0), 0),
            };
          }
          if (q.startsWith("SELECT COUNT(*) AS total, SUM(CASE WHEN verify_status = 'verified'")) {
            return {
              total: entries.length,
              verified: entries.filter((e) => e.verify_status === 'verified').length,
              pending: entries.filter((e) => e.verify_status === 'pending').length,
              rejected: entries.filter((e) => e.verify_status === 'rejected').length,
              active_days: new Set(entries.map((e) => e.daily_key)).size,
            };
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
          if (q.includes('SELECT share_code FROM daily_entries WHERE replay_hash = ?1')) {
            return (
              entries.find(
                (e) =>
                  e.replay_hash === args[0] &&
                  (e.verify_status === 'verified' || e.verify_status === 'pending') &&
                  e.share_code
              ) || null
            );
          }
          if (q.includes('SELECT share_code FROM shared_replays WHERE replay_hash = ?1')) {
            return sharedReplays.find((r) => r.replay_hash === args[0]) || null;
          }
          if (q.includes('SELECT 1 AS hit FROM daily_entries WHERE share_code = ?1')) {
            return entries.some((e) => e.share_code === args[0]) ? { hit: 1 } : null;
          }
          if (q.includes('FROM daily_entries WHERE share_code = ?1 AND verify_status IN')) {
            return (
              entries.find(
                (e) => e.share_code === args[0] && (e.verify_status === 'verified' || e.verify_status === 'pending')
              ) || null
            );
          }
          if (q.includes('FROM shared_replays WHERE share_code = ?1')) {
            return sharedReplays.find((r) => r.share_code === args[0]) || null;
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
          if (q.startsWith('SELECT day, metric, dim, cnt, sum1, sum2, sum3 FROM metrics_daily')) {
            const fromDay = args[0];
            const out = [...metricsDaily.values()]
              .filter((r) => r.day >= fromDay)
              .sort((a, b) => a.day.localeCompare(b.day));
            return { results: out };
          }
          if (q.startsWith('SELECT share_code, seed, player_side, nickname, rank, score, destroyed, escaped, views, created_at FROM shared_replays')) {
            const out = sharedReplays
              .slice()
              .sort((a, b) => (b.views - a.views) || (b.created_at - a.created_at))
              .slice(0, 10);
            return { results: out };
          }
          throw new Error(`Unhandled mock D1 all(): ${q}`);
        },
        async run() {
          if (q.startsWith('INSERT INTO metrics_minute')) {
            const key = `${args[0]}|${args[1]}`;
            const cur = metricsMinute.get(key) || { bucket_min: args[0], metric: args[1], cnt: 0 };
            cur.cnt += Number(args[2] || 0);
            metricsMinute.set(key, cur);
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('DELETE FROM metrics_minute')) {
            const cutoff = Number(args[0]);
            for (const [k, v] of metricsMinute.entries()) {
              if (v.bucket_min < cutoff) metricsMinute.delete(k);
            }
            return { meta: { changes: 0 } };
          }
          if (q.startsWith('INSERT INTO metrics_daily')) {
            const key = `${args[0]}|${args[1]}|${args[2]}`;
            const cur = metricsDaily.get(key) || {
              day: args[0],
              metric: args[1],
              dim: args[2],
              cnt: 0,
              sum1: 0,
              sum2: 0,
              sum3: 0,
            };
            cur.cnt += Number(args[3] || 0);
            cur.sum1 += Number(args[4] || 0);
            cur.sum2 += Number(args[5] || 0);
            cur.sum3 += Number(args[6] || 0);
            metricsDaily.set(key, cur);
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
          if (q.startsWith('INSERT INTO shared_replays')) {
            if (sharedReplays.some((r) => r.share_code === args[0])) return { meta: { changes: 0 } };
            sharedReplays.push({
              share_code: args[0],
              engine_ver: args[1],
              seed: args[2],
              player_side: args[3],
              nickname: args[4],
              rank: args[5],
              score: args[6],
              destroyed: args[7],
              escaped: args[8],
              over_g_escaped: args[9],
              avg_dist_km: args[10],
              elapsed_sec: args[11],
              exact_ticks: args[12],
              action_count: args[13],
              replay_ddr1: args[14],
              replay_hash: args[15],
              views: 0,
              created_at: args[16],
            });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE shared_replays SET views = views + 1')) {
            const row = sharedReplays.find((r) => r.share_code === args[0]);
            if (row) row.views += 1;
            return { meta: { changes: row ? 1 : 0 } };
          }
          if (q.startsWith('INSERT INTO daily_entries')) {
            recordName(args[6], args[7]);
            entries.push({
              id: args[0],
              share_code: args[1],
              engine_ver: args[2],
              daily_key: args[3],
              seed: args[4],
              player_side: args[5],
              player_token_hash: args[6],
              nickname: args[7],
              country: args[8],
              rank: args[9],
              score: args[10],
              destroyed: args[11],
              escaped: args[12],
              over_g_escaped: args[13],
              avg_dist_km: args[14],
              elapsed_sec: args[15],
              exact_ticks: args[16],
              action_count: args[17],
              replay_ddr1: args[18],
              replay_hash: args[19],
              verify_status: 'pending',
              verify_error: '',
              attempts: 1,
              created_at: args[20],
              updated_at: args[20],
            });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE daily_entries SET nickname = ?1, country = ?2')) {
            const row = entries.find((e) => e.id === args[14]);
            if (!row) return { meta: { changes: 0 } };
            recordName(row.player_token_hash, args[0]);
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
            recordName(row.player_token_hash, args[0]);
            row.nickname = args[0];
            row.attempts += 1;
            if (row.verify_status !== 'pending') row.updated_at = args[1];
            return { meta: { changes: 1 } };
          }
          if (q.startsWith('UPDATE daily_entries SET verify_status = ?1')) {
            const row = entries.find((e) => e.id === args[3] && e.verify_status === 'pending' && e.replay_hash === args[4] && e.engine_ver === args[5]);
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
  const sql3 = fs.readFileSync('migrations/0003_shared_replays.sql', 'utf8');
  assert.ok(sql3.includes('CREATE TABLE IF NOT EXISTS shared_replays'));
  assert.ok(sql3.includes('ADD COLUMN share_code'));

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
  const archive = JSON.parse(Buffer.from(goodDdr1.slice(5), 'base64url'));
  const hudArchive = 'DDR1:' + Buffer.from(JSON.stringify({ ...archive, hud4: true })).toString('base64url');
  assert.equal(decodeAndValidateDdr1(hudArchive, { expectedSeed: 'D-20261208' }).ok, false);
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
  const MOCK_HTML =
    '<!doctype html><html><head><title>BASE</title>' +
    '<meta name="description" content="BASE_DESC" />' +
    '<link rel="canonical" href="https://droplet2000.com/" />' +
    '<meta property="og:url" content="https://droplet2000.com/" />' +
    '<meta property="og:title" content="BASE_OG" />' +
    '<meta property="og:description" content="BASE_OG_DESC" />' +
    '<meta name="twitter:title" content="BASE_TW" />' +
    '<meta name="twitter:description" content="BASE_TW_DESC" />' +
    '</head><body>static</body></html>';
  const env = {
    DB: db,
    VERIFY_ADMIN_TOKEN: 'test-admin-secret-token',
    IP_HASH_SALT: 'test-salt',
    ASSETS: {
      async fetch() {
        return new Response(MOCK_HTML, { status: 200, headers: { 'Content-Type': 'text/html' } });
      },
    },
  };

  // Static fallback
  const staticRes = await worker.fetch(new Request('https://droplet2000.com/'), env, dummyCtx);
  assert.equal(staticRes.status, 200);
  assert.equal(await staticRes.text(), MOCK_HTML);

  // Health check
  const healthRes = await worker.fetch(new Request('https://droplet2000.com/api/health'), env, dummyCtx);
  assert.equal(healthRes.status, 200);
  assert.equal((await healthRes.json()).engineVer, ENGINE_VER);

  const today = utcDateKey();
  const todaySeed = dailySeedFromKey(today);

  async function snapshot(escaped, score, overGEscaped = 2) {
    const replayDdr1 = makeDdr1({ seed: todaySeed, side: 'droplet', rank: escaped ? 'S' : 'SSS', escaped, destroyed: 2000 - escaped - overGEscaped, overGEscaped, score });
    const res = await worker.fetch(new Request('https://droplet2000.com/api/replays/share', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.9' },
      body: JSON.stringify({ engineVer: ENGINE_VER, nickname: 'DingYi', replayDdr1 }),
    }), env, dummyCtx);
    assert.ok(res.ok);
    return (await res.json()).shareCode;
  }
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

  const firstCode = await snapshot(4, 15200);
  assert.notEqual(firstCode, sub1Body.entry.shareCode);
  // Submit Player 1 worse run (escaped=8) -> Best-Only preserves escaped=4
  const pendingEntry = db._entries.find(r => r.id === sub1Body.entry.id);
  const queuedAt = pendingEntry.updated_at -= 60000;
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
  assert.equal(pendingEntry.updated_at, queuedAt);
  const sub1WorseBody = await sub1Worse.json();
  assert.equal(sub1WorseBody.improved, false);
  assert.equal(sub1WorseBody.entry.escaped, 4);

  const worseCode = await snapshot(8, 13000);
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
  const bestCode = await snapshot(0, 17500);
  assert.equal(await snapshot(4, 15200), firstCode);
  for (const [code, escaped] of [[firstCode, 4], [worseCode, 8], [bestCode, 0]]) {
    const reply = await worker.fetch(new Request('https://droplet2000.com/api/replays/' + code), env, dummyCtx);
    assert.equal((await reply.json()).escaped, escaped);
  }
  assert.equal(sub1BetterBody.improved, true);
  assert.ok(pendingEntry.updated_at > queuedAt);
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
  assert.ok(pendData.items.every(x => Number.isSafeInteger(x.queuedAt)));

  const pendingHash = id => pendData.items.find(row => row.id === id).replayHash;
  const verRes = await worker.fetch(
    new Request('https://droplet2000.com/api/internal/verify-results', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-admin-secret-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        results: [
          { id: sub1Body.entry.id, status: 'rejected', replayHash: 'outdated' },
          { id: sub1Body.entry.id, status: 'rejected' },
          { id: sub1Body.entry.id, replayHash: pendingHash(sub1Body.entry.id), status: 'verified', queuedAt: Date.now() - 65000 },
          { id: sub2Body.entry.id, replayHash: pendingHash(sub2Body.entry.id), status: 'rejected', error: 'score mismatch' },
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
        nickname: 'ZhangBeihai-078',
        autoNickname: true,
        playerToken: p3Token,
        replayDdr1: makeDdr1({ seed: todaySeed, side: 'droplet', rank: 'A', escaped: 12, destroyed: 1986, overGEscaped: 2, score: 13100 }),
      }),
    }),
    env,
    dummyCtx
  );
  assert.equal(auto1Res.status, 201);
  assert.equal((await auto1Res.json()).claimedNickname, 'ZhangBeihai-078');

  const auto2Res = await worker.fetch(
    new Request('https://droplet2000.com/api/daily/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '5.5.5.5' },
      body: JSON.stringify({
        engineVer: ENGINE_VER,
        dailyKey: today,
        playerSide: 'droplet',
        nickname: 'ZhangBeihai-078',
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
  assert.equal(auto2Body.claimedNickname, 'ZhangBeihai-079');
  assert.equal(auto2Body.entry.nickname, 'ZhangBeihai-079');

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
  assert.equal(hall.leaderboard.length, 2); // Only the 2 verified entries (pending ZhangBeihai-078/079 & rejected ZhangBeihai excluded!)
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

    const config = async () => {
      const res = await worker.fetch(new Request('https://droplet2000.com/api/daily/config'), tsEnv, dummyCtx);
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      return res.json();
    };
    assert.deepEqual(await config(), { turnstileEnabled: false });
    for (const value of [null, 'invalid', 'true']) {
      db._turnstile = value;
      assert.deepEqual(await config(), { turnstileEnabled: true });
    }
    const secret = tsEnv.TURNSTILE_SECRET;
    delete tsEnv.TURNSTILE_SECRET;
    assert.equal((await postTs('tok-no-secret')).status, 403);
    tsEnv.TURNSTILE_SECRET = secret;
    db._rateLimits.clear();
    const missing = await postTs('');
    assert.equal(missing.status, 403);
    assert.equal((await missing.json()).code, 'TURNSTILE_REQUIRED');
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
    db._turnstile = 'false';
    assert.equal((await postTs('')).status, 200);
    assert.equal((await postTs('')).status, 429); // off still enforces the same limit
  } finally {
    globalThis.fetch = origFetch;
  }

  // 15. Deterministic 60Hz Replay Verifier:
  // (a) Built-in masterCoach replays (exact & near-clones) are automatically REJECTED!
  const archived = JSON.parse(fs.readFileSync('tools/fixtures/ai-m03-v51.json', 'utf8'));
  const verdict = verifySingleDailyItem({ ...archived, replayDdr1: encodeReplayToShareCode(archived) });
  assert.equal(verdict.status, 'rejected');
  assert.match(verdict.error, /Engine version mismatch/);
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

    // Compare both the curated example and the unmodified live coach, including
    // a copy of the example with its first command removed.
    for (const actions of [rec.actions.slice(1), getBuiltinCoachActions(rec.seed, rec.playerSide)]) {
      const replayDdr1 = encodeReplayToShareCode({ ...rec, actions });
      const clone = verifySingleDailyItem({ ...baseItem, replayDdr1 });
      assert.equal(clone.status, 'rejected');
      assert.match(clone.error, /Matches built-in AI Coach/);
    }

    // With rejectBuiltinCoach=false, bit-exact replay verification passes & tampered score fails
    const exactVerdict = verifySingleDailyItem(baseItem, { rejectBuiltinCoach: false });
    assert.equal(exactVerdict.status, 'verified', `Expected ${rec.id} bit-exact verify, got: ${exactVerdict.error}`);

    const tamperedVerdict = verifySingleDailyItem(
      { ...baseItem, claimed: { ...baseItem.claimed, score: baseItem.claimed.score + 500 } },
      { rejectBuiltinCoach: false }
    );
    assert.equal(tamperedVerdict.status, 'review');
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
    const human = {
      id: 'human_run_1',
      replayHash: 'test-replay-hash',
      queuedAt: 12345,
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
    };

    // Public CI gets totals only. Per-entry verdicts still go to the Worker.
    const invalid = { ...human, id: 'invalid_run', replayDdr1: 'invalid' };
    const originalFetch = globalThis.fetch;
    const originalLog = console.log;
    const logs = [];
    let results;
    try {
      console.log = (...args) => logs.push(args.join(' '));
      globalThis.fetch = async (url, init) => {
        if (init.method === 'POST') {
          results = JSON.parse(init.body).results;
          return Response.json({ ok: true, updated: results.length });
        }
        return Response.json({ items: [human, invalid] });
      };
      const options = { origin: 'https://example.org', token: 'test-only' };
      await runVerifierBatchLoop(options);
      assert.deepEqual(results.map(r => [r.id, r.status]), [[human.id, 'verified'], [invalid.id, 'rejected']]);
      assert.equal(results[0].replayHash, human.replayHash);
      assert.equal(results[0].queuedAt, human.queuedAt);
      assert.match(results[1].error, /Invalid DDR1/);
      globalThis.fetch = async () => Response.json({ error: 'private details' }, { status: 503 });
      await assert.rejects(runVerifierBatchLoop(options), { message: 'Failed to fetch pending items (HTTP 503)' });
      assert.equal(logs.length, 1);
      assert.match(logs[0], /^Verification complete: processed=2, verified=1, rejected=1, review=0 \(\d+ms\)$/);
    } finally {
      globalThis.fetch = originalFetch;
      console.log = originalLog;
    }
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

  // 17. Shareable Battle Short URLs (/api/replays/share, /api/replays/:code, /r/:code dynamic OG)
  {
    // (a) Daily Battle entries automatically receive a shareCode and resolve via /api/replays/:code & /r/:code
    const dailyShareCode = sub1Body.entry.shareCode;
    assert.ok(dailyShareCode && dailyShareCode.length === 8, `Expected 8-char daily shareCode, got ${dailyShareCode}`);

    const getDailyByCode = await worker.fetch(
      new Request(`https://droplet2000.com/api/replays/${dailyShareCode}`),
      env,
      dummyCtx
    );
    assert.equal(getDailyByCode.status, 200);
    const dailyByCodeData = await getDailyByCode.json();
    assert.equal(dailyByCodeData.source, 'daily');
    assert.equal(dailyByCodeData.nickname, 'DingYi');

    // (b) Personal custom-seed battle share -> 201 creates short URL, repeat share reuses identical code
    const customDdr1 = makeDdr1({
      seed: 'DF-U6S7',
      side: 'fleet',
      rank: 'SSS',
      score: 15638,
      destroyed: 1846,
      escaped: 152,
      overGEscaped: 2,
      avgDistPerKill: 170,
      elapsedSec: 310,
    });
    const shareRes1 = await worker.fetch(
      new Request('https://droplet2000.com/api/replays/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' },
        body: JSON.stringify({
          engineVer: ENGINE_VER,
          nickname: 'Dongfang-101',
          replayDdr1: customDdr1,
        }),
      }),
      env,
      dummyCtx
    );
    assert.equal(shareRes1.status, 201);
    const shareData1 = await shareRes1.json();
    assert.equal(shareData1.reused, false);
    assert.equal(shareData1.source, 'shared');
    assert.equal(shareData1.shareCode.length, 8);
    assert.equal(shareData1.url, `https://droplet2000.com/r/${shareData1.shareCode}`);

    const shareRes2 = await worker.fetch(
      new Request('https://droplet2000.com/api/replays/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' },
        body: JSON.stringify({
          engineVer: ENGINE_VER,
          nickname: 'Dongfang-101',
          replayDdr1: customDdr1,
        }),
      }),
      env,
      dummyCtx
    );
    assert.equal(shareRes2.status, 200);
    const shareData2 = await shareRes2.json();
    assert.equal(shareData2.reused, true);
    assert.equal(shareData2.shareCode, shareData1.shareCode);

    // (c) GET /api/replays/:code resolves custom shared replay
    const getShared = await worker.fetch(
      new Request(`https://droplet2000.com/api/replays/${shareData1.shareCode}`),
      env,
      dummyCtx
    );
    assert.equal(getShared.status, 200);
    const sharedBody = await getShared.json();
    assert.equal(sharedBody.seed, 'DF-U6S7');
    assert.equal(sharedBody.playerSide, 'fleet');
    assert.equal(sharedBody.escaped, 152);
    assert.equal(sharedBody.replayDdr1, customDdr1);

    // (d) GET /r/:code rewrites <title> & OG meta tags dynamically and carries the replay code as data
    const pageRes = await worker.fetch(
      new Request(`https://droplet2000.com/r/${shareData1.shareCode}`),
      env,
      dummyCtx
    );
    assert.equal(pageRes.status, 200);
    const pageHtml = await pageRes.text();
    assert.ok(pageHtml.includes('SSS · 人类联合舰队 · Joint Fleet (15,638)'));
    assert.ok(pageHtml.includes('Dongfang-101 · #DF-U6S7 · 152 escaped'));
    assert.doesNotMatch(pageHtml, /<script\b/i, 'Share metadata must not add scripts');
    assert.ok(pageHtml.includes(`<meta name="droplet-replay" content="${shareData1.shareCode}"`));

    // (e) Unknown /r/:code returns 404 HTML with NOT_FOUND flag
    const missPage = await worker.fetch(
      new Request('https://droplet2000.com/r/notfound99'),
      env,
      dummyCtx
    );
    assert.equal(missPage.status, 404);
    const missingHtml = await missPage.text();
    assert.doesNotMatch(missingHtml, /<script\b/i);
    assert.ok(missingHtml.includes('<meta name="droplet-replay" content=""'));

    // (f) POST /api/replays/share stays frictionless without Turnstile even when TURNSTILE_SECRET is set,
    //     while enforcing per-IP daily share allocation cap (50/day) on fresh replays
    const tsShareEnv = {
      ...env,
      TURNSTILE_SECRET: 'dummy-secret',
      TURNSTILE_HOSTNAMES: 'droplet2000.com',
    };
    const noTsShareRes = await worker.fetch(
      new Request('https://droplet2000.com/api/replays/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.8' },
        body: JSON.stringify({
          engineVer: ENGINE_VER,
          nickname: 'Dongfang-101',
          replayDdr1: customDdr1,
        }),
      }),
      tsShareEnv,
      dummyCtx
    );
    assert.equal(noTsShareRes.status, 200);
    const noTsShareData = await noTsShareRes.json();
    assert.equal(noTsShareData.shareCode, shareData1.shareCode);
    assert.equal(noTsShareData.reused, true);

    // Pre-fill daily share quota to 50 for IP 9.9.9.7 and verify 51st fresh share returns 429
    const quotaDayEndMin = (Math.floor(Date.now() / 86_400_000) + 1) * 1440;
    const quotaKey = await sha256Hex(`${env.IP_HASH_SALT}:share_day:9.9.9.7`);
    db._rateLimits.set(`${quotaKey}:${quotaDayEndMin}`, 50);
    const freshCustomDdr1 = makeDdr1({
      seed: 'DF-Q51A',
      side: 'fleet',
      rank: 'S',
      score: 12000,
      destroyed: 1898,
      escaped: 100,
      overGEscaped: 2,
      avgDistPerKill: 170,
      elapsedSec: 280,
    });
    const capRes = await worker.fetch(
      new Request('https://droplet2000.com/api/replays/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.7' },
        body: JSON.stringify({
          engineVer: ENGINE_VER,
          nickname: 'Dongfang-101',
          replayDdr1: freshCustomDdr1,
        }),
      }),
      tsShareEnv,
      dummyCtx
    );
    assert.equal(capRes.status, 429);
    assert.ok(Number(capRes.headers.get('Retry-After')) >= 60);
  }

  // 18. Observability: Structured JSON Logs + Analytics Engine data points + POST /api/metrics
  {
    const points = [];
    const logged = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origErr = console.error;
    console.log = (...a) => logged.push(['info', a.join(' ')]);
    console.warn = (...a) => logged.push(['warn', a.join(' ')]);
    console.error = (...a) => logged.push(['error', a.join(' ')]);
    const obsEnv = {
      ...env,
      ANALYTICS: {
        writeDataPoint(dp) {
          points.push(dp);
        },
      },
    };
    try {
      // (a) match_start & match_end beacons via POST /api/metrics
      const msRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.4.4', 'CF-IPCountry': 'JP' },
          body: JSON.stringify({ event: 'match_start', side: 'droplet', mode: 'daily', lang: 'zh', mobile: false, controls: 'left1' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(msRes.status, 204);

      const meRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.4.4', 'CF-IPCountry': 'JP' },
          body: JSON.stringify({
            event: 'match_end',
            side: 'fleet',
            mode: 'custom',
            rank: 'SSS',
            active: true,
            engine: ENGINE_VER, trained: true, savedFlagships: ['quantum', 'bronze'],
            brake: { warnings: 8, interrupts: 3, saved: 2, clouds: 4 },
            score: 18200,
            destroyed: 1820,
            escaped: 178,
            elapsedSec: 295,
            avgDistKm: 180,
            lang: 'en',
            mobile: true,
          }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(meRes.status, 204);

      // (b) Invalid event rejected with 400
      const badMetRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.4.4' },
          body: JSON.stringify({ event: 'arbitrary_event' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(badMetRes.status, 400);

      // (b2) Allowlisted ui_action -> 204; unknown ui_action -> 400
      const uiOkRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.99', 'CF-IPCountry': 'JP' },
          body: JSON.stringify({ event: 'ui_action', action: 'manual_open', side: 'droplet', lang: 'zh', mobile: false }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(uiOkRes.status, 204);
      const uiBadRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.99' },
          body: JSON.stringify({ event: 'ui_action', action: 'arbitrary_junk' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(uiBadRes.status, 400);

      // (b3) Cross-origin / cross-site POST /api/metrics -> 403; same-origin -> 204
      const crossOriginRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://evil-clone.example',
            'CF-Connecting-IP': '10.0.0.99',
          },
          body: JSON.stringify({ event: 'ui_action', action: 'manual_open' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(crossOriginRes.status, 403);
      const crossSiteRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Sec-Fetch-Site': 'cross-site',
            'CF-Connecting-IP': '10.0.0.99',
          },
          body: JSON.stringify({ event: 'ui_action', action: 'manual_open' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(crossSiteRes.status, 403);
      const sameOriginRes = await worker.fetch(
        new Request('https://droplet2000.com/api/metrics', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://droplet2000.com',
            'Sec-Fetch-Site': 'same-origin',
            'CF-Connecting-IP': '10.0.0.99',
          },
          body: JSON.stringify({ event: 'ui_action', action: 'manual_open' }),
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(sameOriginRes.status, 204);

      // (c) Social bot preview detection on GET /r/:code
      const botShareCode = db._entries[0]?.share_code;
      assert.ok(botShareCode);
      const botRes = await worker.fetch(
        new Request(`https://droplet2000.com/r/${botShareCode}`, {
          headers: { 'User-Agent': 'Twitterbot/1.0', 'CF-IPCountry': 'US' },
        }),
        obsEnv,
        dummyCtx
      );
      assert.equal(botRes.status, 200);

      // (d) Unhandled error returns 500 + logs level='error' + writes Analytics Engine 'error' point
      const brokenEnv = {
        ...obsEnv,
        DB: {
          prepare() {
            throw new Error('simulated_d1_boom');
          },
        },
      };
      const errRes = await worker.fetch(
        new Request('https://droplet2000.com/api/daily?side=droplet', {
          headers: { 'CF-IPCountry': 'DE' },
        }),
        brokenEnv,
        dummyCtx
      );
      assert.equal(errRes.status, 500);
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origErr;
    }

    const startPt = points.find((p) => p.indexes?.[0] === 'match_start');
    assert.ok(startPt);
    assert.deepEqual(startPt.blobs.slice(0, 6), ['match_start', 'droplet', 'daily', '', 'JP', 'zh:desktop']);

    const endPt = points.find((p) => p.indexes?.[0] === 'match_end');
    assert.ok(endPt);
    assert.deepEqual(endPt.blobs.slice(0, 6), ['match_end', 'fleet', 'custom', 'SSS', 'JP', 'en:mobile']);
    assert.deepEqual(endPt.doubles, [18200, 178, 1820, 295, 180]);

    const botPt = points.find((p) => p.indexes?.[0] === 'share_page_open');
    assert.ok(botPt);
    assert.equal(botPt.blobs[5], 'bot');

    const errPt = points.find((p) => p.indexes?.[0] === 'error' && p.blobs[6] === 'unhandled_error');
    assert.ok(errPt);
    assert.equal(errPt.doubles[0], 500);
    assert.ok(logged.some(([lvl, line]) => lvl === 'error' && line.includes('"event":"worker_unhandled_error"') && line.includes('simulated_d1_boom')));
  }

  // 19. Verify permanent D1 daily metric rollups.
  {
    const rows = [...db._metricsDaily.values()];
    assert.ok(rows.some((r) => r.metric === 'match_start' && r.dim === 'droplet:daily' && r.cnt >= 1));
    assert.ok(rows.some(r => r.metric === 'fleet_tactics' && r.dim === 'brake' && r.cnt === 1 && r.sum1 === 8 && r.sum2 === 3 && r.sum3 === 2));
    assert.ok(rows.some(r => r.metric === 'fleet_tactics' && r.dim === 'cloud' && r.sum1 === 4));
    assert.ok(rows.some((r) => r.metric === 'match_end' && r.dim === 'fleet:SSS' && r.sum1 === 18200));
    assert.ok(rows.some((r) => r.metric === 'daily_submit' && r.cnt >= 1));
    assert.ok(rows.some((r) => r.metric === 'replay_shared' && r.cnt >= 1));
    assert.ok(rows.some((r) => r.metric === 'share_page_open' && r.dim.endsWith(':bot') && r.cnt >= 1));
    assert.ok(rows.some((r) => r.metric === 'geo' && r.dim === 'JP' && r.cnt >= 1));
    assert.ok(rows.some((r) => r.metric === 'ui_action' && r.dim === 'manual_open' && r.cnt >= 1));

    assert.ok(rows.some(r => r.metric === 'journey' && r.dim === 'bal:' + ENGINE_VER + ':f:1:1:178:SSS'));
    assert.ok(rows.some(r => r.dim === 'ships:' + ENGINE_VER + ':f:1:1:3'));
    const minRows = [...db._metricsMinute.values()];
    assert.ok(minRows.some((r) => r.metric === 'j:controls:left1:d' && r.cnt === 1));
    assert.ok(minRows.some((r) => r.metric === 'match_start' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'match_end' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'daily_submit' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'replay_shared' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'share_page_open_bot' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'error_4xx' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'ui:manual_open' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'ms:droplet' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'rk:f:SSS' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'geo:JP' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'cli:zh:desktop' && r.cnt >= 1));
    assert.ok(minRows.some((r) => r.metric === 'err:metrics_origin_blocked:403' && r.cnt >= 1));

    const perfDB = createMockD1();
    const perfWrites = [];
    const submit = body => worker.fetch(new Request('https://droplet2000.com/api/metrics', {
      method: 'POST', body: JSON.stringify(body),
    }), { ...env, DB: perfDB }, { waitUntil: task => perfWrites.push(task) });
    const baseline = { mobile: false, fps: 1, minute: Math.floor(Date.now() / 60000) - 5 };
    const quality = { event: 'quality', ...baseline, frames: 80, slow: 30, mp: 3 };
    for (const bad of [{ fps: 5 }, { mp: -1 }, { slow: 81 }, { frames: 1e8 }, { mobile: 1 }]) {
      assert.equal((await submit({ ...quality, ...bad })).status, 400);
    }
    assert.equal((await submit({ event: 'batch', items: [quality,
      { ...quality, minute: undefined, mobile: true, fps: 4, mp: 0, slow: 0 },
      { event: 'match_end', side: 'fleet', baseline },
    ] })).status, 204);
    await Promise.all(perfWrites);
    const perfHot = [...perfDB._metricsMinute.values()];
    for (const [key, cnt] of Object.entries({ 'd:frames': 80, 'd:slow': 30, 'd:base:1': 1,
      'd:end:1': 1, 'd:mp:3': 1, 'd:fps:1': 1, 'm:fps:4': 1, 'm:mp:0': 1 })) {
      const sample = perfHot.find(r => r.metric === 'j:perf:' + key);
      assert.equal(sample?.cnt, cnt, key);
      if (key.startsWith('d:')) assert.equal(sample.bucket_min, baseline.minute);
      assert.ok([...perfDB._metricsDaily.values()].some(r => r.dim === 'perf:' + key && r.cnt === cnt));
    }
    assert.ok(!perfHot.some(r => /^j:perf:m:(base|slow)/.test(r.metric)));

    assert.ok(!perfHot.some(r => r.metric.startsWith('j:render:')));
    for (const build of ['bad-build', '6591cfea']) {
      assert.equal((await submit({ event: 'batch', build, items: [quality,
        { ...quality, minute: undefined, mobile: true, fps: 4, mp: 0, slow: 0 },
      ] })).status, 204);
    }
    await Promise.all(perfWrites);
    const tagged = [...perfDB._metricsMinute.values()].filter(r => r.metric.startsWith('j:render:'));
    assert.equal(tagged.length, 5);
    for (const [key, cnt] of Object.entries({ 'd:3:open1': 1, 'd:3:frames': 80, 'd:3:slow': 30,
      'm:0:play4': 1, 'm:0:frames': 80 })) {
      const dim = 'render:6591cfea:' + key;
      const sample = tagged.find(r => r.metric === 'j:' + dim);
      assert.equal(sample?.cnt, cnt, key);
      if (key.startsWith('d:')) assert.equal(sample.bucket_min, baseline.minute);
      assert.ok([...perfDB._metricsDaily.values()].some(r => r.dim === dim && r.cnt === cnt));
    }

    const detailed = { ...quality, fps:0, fine:1, timing:[19, 50, 125, 10, 0] };
    for (const bad of [{fine:4}, {fine:-1}, {timing:'invalid'}, {timing:[99]}, {timing:[1,2,3,101,0]}]) {
      assert.equal((await submit({ ...detailed, ...bad })).status,400);
    }
    assert.equal((await submit({ event:'batch', items:[detailed,
      {event:'match_end',side:'droplet',baseline:{ ...baseline, fps:0, fine:1 }}] })).status,204);
    await Promise.all(perfWrites);
    for (const field of ['fine:1','opening:1','completed:1','logic:0','paint:2','pace:4','lost:2','tactical:0']) {
      const dim = 'perf:d:' + field;
      assert.ok([...perfDB._metricsMinute.values()].some(r => r.metric === 'j:' + dim &&
        r.bucket_min === baseline.minute && r.cnt === 1),dim);
      assert.ok([...perfDB._metricsDaily.values()].some(r => r.dim === dim && r.cnt === 1),dim);
    }

    for (const key of ['box:d:shown','box:d:tapHint','box:d:tapBox','box:f:pan','box:f:under10','perf:d:drop:2:3']) {
      assert.equal((await submit({event:'journey', key, minute:baseline.minute})).status,204);
      await Promise.all(perfWrites);
      const hot = [...perfDB._metricsMinute.values()].find(r => r.metric === 'j:' + key);
      assert.equal(hot?.cnt,1);
      if (key.startsWith('box:')) assert.equal(hot.bucket_min,baseline.minute);
      assert.ok([...perfDB._metricsDaily.values()].some(r => r.dim === key && r.cnt === 1));
    }
    for (const key of ['box:x:shown','box:f:tapHint','box:f:tapBox','box:d:coords','perf:d:drop:4:4','perf:m:drop:1:5']) {
      assert.equal((await submit({event:'journey', key})).status,400);
    }
    const isolated = createMockD1();
    const writes = [];
    const fleet = {
      event: 'match_end', side: 'fleet', active: true, trained: false, rank: 'A',
      engine: ENGINE_VER, escaped: 12, brake: { warnings: 4, interrupts: 2, saved: 1, clouds: 3 },
    };
    const res = await worker.fetch(new Request('https://droplet2000.com/api/metrics', {
      method: 'POST', body: JSON.stringify({ event: 'batch', items: [
        { ...fleet, savedFlagships: [] },
        { ...fleet, savedFlagships: ['quantum','bronze','northern','kunpeng','einstein','ark'] },
        { ...fleet, active: false, savedFlagships: ['ark', 'ark'] },
        { ...fleet, engine: undefined, brake: undefined },
        { ...fleet, engine: 'untrusted', brake: undefined },
        { ...fleet, side: 'droplet', rank: 'S', escaped: 2, destroyed: 1800, avgDistKm: 105 },
        { event: 'title_view', visit: { source: 'hn', lang: 'en' } },
        { event: 'ui_action', action: 'flight_log_open' },
      ] }),
    }), { ...env, DB: isolated }, { waitUntil: task => writes.push(task) });
    assert.equal(res.status, 204);
    await Promise.all(writes);
    const hot = Object.fromEntries([...isolated._metricsMinute.values()].map(r => [r.metric, r.cnt]));
    assert.equal(hot['fleet:brake:0'], 2);
    assert.equal(hot['fleet:brake:1'], 8);
    assert.equal(hot['fleet:brake:2'], 4);
    assert.equal(hot['fleet:brake:3'], 2);
    assert.equal(hot['fleet:cloud:1'], 6);
    assert.equal(hot['j:bal:' + ENGINE_VER + ':f:1:0:12:A'], 2);
    assert.equal(hot['j:bal:' + ENGINE_VER + ':d:1:0:2:S'], 1);
    assert.equal(hot['j:kms:' + ENGINE_VER + ':d:1:0'], 105);
    assert.equal(hot['j:ships:' + ENGINE_VER + ':f:1:0:0'], 1);
    assert.equal(hot['j:ships:' + ENGINE_VER + ':f:1:0:63'], 1);
    assert.equal(Object.keys(hot).filter(k => k.startsWith('j:ships:')).length, 2);
    assert.ok(Object.keys(hot).some(k => k.startsWith('aq:visit:hn:')));
    assert.equal(hot['ui:flight_log_open'], 1);
    assert.ok(!JSON.stringify(hot).includes('untrusted'));

    // Confirm /api/internal/stats is NOT exposed on the public main game Worker
    const noStatsApi = await worker.fetch(new Request('https://droplet2000.com/api/internal/stats'), env, dummyCtx);
    assert.equal(noStatsApi.status, 404);

    // 20. Canonical host redirect: www.droplet2000.com -> https://droplet2000.com preserving path & query
    const wwwRoot = await worker.fetch(new Request('https://www.droplet2000.com/'), env, dummyCtx);
    assert.equal(wwwRoot.status, 301);
    assert.equal(wwwRoot.headers.get('location'), 'https://droplet2000.com/');

    const wwwShare = await worker.fetch(new Request('http://www.droplet2000.com/r/abc12345?lang=en'), env, dummyCtx);
    assert.equal(wwwShare.status, 301);
    assert.equal(wwwShare.headers.get('location'), 'https://droplet2000.com/r/abc12345?lang=en');

    const wwwPost = await worker.fetch(new Request('https://www.droplet2000.com/api/likes', { method: 'POST' }), env, dummyCtx);
    assert.equal(wwwPost.status, 308);
    assert.equal(wwwPost.headers.get('location'), 'https://droplet2000.com/api/likes');
  }

  console.log('WORKER DAILY BATTLE UNIT & HANDLER TESTS PASSED!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
