// Exercise the actual migration, including the boundary between places 20 and 21.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleSubmitDaily, handleGetDaily, handleGetReplay, handleInternalPending } from '../worker/daily.js';
import { handleGetSharedReplay } from '../worker/replays.js';
import { DatabaseSync } from 'node:sqlite';
import {
  THREE_BODY_CALLSIGNS, generateDailyCallsign, getOrCreateDailyNickname,
  sanitizeClientCallsign, setSavedDailyNickname,
} from '../src/core/dailyApi.js';

import { ENGINE_VER as GAME_VERSION } from '../src/core/world.js';
import { ENGINE_VER, sanitizeNickname } from '../worker/validate.js';
import { arenaEntryTime, arenaTarget, submissionRegion } from '../src/ui/dailyModal.js';

assert.equal(ENGINE_VER, GAME_VERSION);
const podium = [{ escaped: 2 }, { escaped: 11 }, { escaped: 18 }];
const fourth = { position: 4, escaped: 29 };
assert.equal(arenaTarget('droplet', { position: 1 }, podium), null);
assert.deepEqual(arenaTarget('droplet', fourth, podium), { position: 3, delta: 12 });
assert.deepEqual(arenaTarget('fleet', { position: 4, escaped: 156 }, [{}, {}, { escaped: 163 }]), { position: 3, delta: 8 });
assert.deepEqual(arenaTarget('droplet', { position: 2, escaped: 0 }, [{ escaped: 0 }]), { position: 1, delta: 0 });
assert.deepEqual(arenaTarget('fleet', { position: 21, escaped: 4 }, Array(20).fill({ escaped: 5 })), { position: 20, delta: 2 });
assert.equal(arenaTarget('droplet', fourth, []), null);
assert.deepEqual(submissionRegion(' us '), { code: 'US', name: 'US' });
for (const invalid of [null, '', 'XX', 'ZZ', 'T1', 'UN', 'EU', 'USA']) assert.equal(submissionRegion(invalid), null);

assert.equal(new Set(THREE_BODY_CALLSIGNS).size, THREE_BODY_CALLSIGNS.length);
assert.ok(THREE_BODY_CALLSIGNS.includes('YangDong'));
for (const retired of ['AiAA', 'WuYue']) assert.ok(!THREE_BODY_CALLSIGNS.includes(retired));
for (const base of THREE_BODY_CALLSIGNS) {
  const name = base + '-078';
  assert.equal(sanitizeNickname(name), name);
  assert.equal(sanitizeClientCallsign(name), name);
  const next = generateDailyCallsign(name);
  assert.match(next, /^[A-Za-z]+-(?!000)\d{3}$/);
  assert.notEqual(next.split('-')[0], base);
}
const saved = new Map();
const platform = { getStorage: k => saved.get(k), setStorage: (k, v) => saved.set(k, v) };
for (const [name, auto] of [['Pilot-9', false], ['Singer-87', true]]) {
  setSavedDailyNickname(platform, name, auto);
  assert.equal(getOrCreateDailyNickname(platform), name);
}

assert.equal(arenaEntryTime(Date.parse('2027-01-01T01:02:03+08:00')), '2026-12-31T17:02:03.000Z');
for (const missing of [undefined, null, 0, NaN, Number.MAX_SAFE_INTEGER]) assert.equal(arenaEntryTime(missing), '');

const db = new DatabaseSync(':memory:');
const apply = file => db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
for (const file of fs.readdirSync('migrations').sort()) if (/^000[1-7]_/.test(file)) apply(file);

const insert = db.prepare(`INSERT INTO daily_entries
  (id,engine_ver,daily_key,seed,player_side,player_token_hash,nickname,rank,score,destroyed,escaped,
   elapsed_sec,action_count,replay_ddr1,replay_hash,verify_status,created_at,updated_at)
  VALUES (?,?,'2026-12-13','D-20261213',?,?, ?,'S',1000,?,?,200,8,'',?,?,1,1)`);
function add(side, place, state, version = 'V4.8') {
  const key = side + place;
  const escaped = side === 'fleet' ? 300 - place : place;
  insert.run(key, version, side, key, key, 2000 - escaped, escaped, key, state);
}
const sides = ['droplet', 'fleet'];
for (const side of sides) {
  for (let i = 1; i <= 21; i++) add(side, i, 'verified');
  add(side, 0, 'pending');
  add(side, -1, 'rejected');
  add(side, -2, 'verified', 'older');
}
apply('0008_arena_honors.sql');
const earned = id => db.prepare('SELECT earned_at FROM arena_honors WHERE player_token_hash = ?').get(id)?.earned_at;
const update = (id, state, when) => db.prepare('UPDATE daily_entries SET verify_status = ?, updated_at = ? WHERE id = ?').run(state, when, id);

assert.equal(db.prepare('SELECT COUNT(*) AS n FROM arena_honors').get().n, 40);
for (const side of sides) {
  const at = earned(side + 20);
  assert(at > 0);
  for (const n of [-2,-1,0,21]) assert.equal(earned(side + n), undefined);
  update(side + 0, 'verified', 101);
  assert.equal(earned(side + 0), 101);
  assert.equal(earned(side + 20), at);
  assert.equal(earned(side + 21), undefined);
  update(side + 0, 'pending', 102);
  update(side + 3, 'pending', 103);
  assert.equal(earned(side + 21), 103);
  update(side + 0, 'verified', 104);
  assert.equal(earned(side + 0), 101);
  // Active engine version (e.g. V5.0+) triggers independently of historical V4.8 backfill.
  if (ENGINE_VER !== 'V4.8') {
    const curKey = `${side}_${ENGINE_VER}_1`;
    insert.run(curKey, ENGINE_VER, side, curKey, curKey, 1998, 2, curKey, 'pending');
    assert.equal(earned(curKey), undefined);
    update(curKey, 'verified', 205);
    assert.equal(earned(curKey), 205);
  }
}
apply('0009_verified_bests.sql');
for (const side of sides) {
  const id = side + 3;
  update(id, 'verified', 300);
  const get = () => db.prepare('SELECT * FROM daily_entries WHERE id = ?').get(id);
  const prior = () => db.prepare('SELECT * FROM daily_verified WHERE id = ?').get(id + '_pb');
  const improve = hash => db.prepare(`UPDATE daily_entries SET replay_hash = ?, replay_ddr1 = ?,
    verify_status = 'pending', score = score + 1, attempts = attempts + 1 WHERE id = ?`).run(hash, hash, id);
  const original = get();
  improve(id + 'B');
  improve(id + 'C');
  assert.equal(prior().replay_hash, original.replay_hash);
  assert.equal(get().replay_hash, id + 'C');
  update(id, 'rejected', 305);
  assert.equal(prior(), undefined);
  assert.deepEqual({...get()}, {...original, attempts: original.attempts + 2, updated_at: 305});
  improve(id + 'D');
  update(id, 'verified', 306);
  assert.equal(get().replay_ddr1, id + 'D');
  assert.equal(prior(), undefined);
}
apply('0010_arena_review.sql');
db.exec(`INSERT INTO callsigns VALUES
  ('old','Old','pilot',1,1), ('recent','Recent','pilot',2,4), ('third','Third','pilot',3,3)`);
apply('0011_unified_callsign.sql');
apply('0012_runtime_settings.sql');
const flag = db.prepare("SELECT value FROM runtime_settings WHERE key='turnstile_enabled'");
assert.equal(flag.get().value, 'true');
assert.throws(() => db.exec("UPDATE runtime_settings SET value='invalid' WHERE key='turnstile_enabled'"));
db.exec("UPDATE runtime_settings SET value='false' WHERE key='turnstile_enabled'");
apply('0012_runtime_settings.sql');
assert.equal(flag.get().value, 'false');
assert.deepEqual(db.prepare('SELECT nickname FROM callsigns').all().map(row => row.nickname), ['Recent']);
// Run the Worker SQL against real tables, including the rank and promotion queries.
const env = { VERIFY_ADMIN_TOKEN: 'test-only', DB: {
  prepare(sql) {
    const stmt = db.prepare(sql.replace(/\?(\d+)/g, ':p$1'));
    let params = {};
    return {
      bind(...values) {
        params = Object.fromEntries(values.map((value, i) => ['p' + (i + 1), value]));
        return this;
      },
      first: () => stmt.get(params) ?? null,
      all: () => ({ results: stmt.all(params) }),
      run: () => ({ meta: stmt.run(params) }),
    };
  },
} };
async function queued(id) {
  const url = new URL('https://test/api/internal/pending?limit=50');
  const request = new Request(url, { headers: { Authorization: 'Bearer ' + env.VERIFY_ADMIN_TOKEN } });
  const queue = await (await handleInternalPending(request, env, url)).json();
  return queue.items.some(item => item.id === id);
}
const now = Date.parse('2026-12-20T15:00Z');
for (const side of sides) {
  const token = i => 'test-token-unique-' + side + i;
  const submit = async i => {
    const escaped = side === 'fleet' ? 200 - i : 100 + i;
    const payload = {
      v: 1, ev: ENGINE_VER, s: 'D-20261220', p: side[0], d: 'n', k: 12000,
      sm: { rank: 'S', score: 1000, destroyed: 2000 - escaped, escaped, elapsedSec: 200 },
      ac: [[100, side === 'fleet' ? 'O' : 'B', 0, 0, 10, 10]],
    };
    const response = await handleSubmitDaily(new Request('https://test/api/daily/submit', {
      method: 'POST', headers: { 'CF-Connecting-IP': '192.0.2.' + i },
      body: JSON.stringify({
        dailyKey: '2026-12-20', playerSide: side, engineVer: ENGINE_VER, playerToken: token(i),
        nickname: side + i, replayDdr1: 'DDR1:' + Buffer.from(JSON.stringify(payload)).toString('base64url'),
      }),
    }), env, null, now);
    const body = await response.json();
    assert.equal(response.status, 201, body.error);
    return body.entry;
  };
  const board = async query => {
    const url = new URL('https://test/api/daily?side=' + side + query);
    return (await handleGetDaily(new Request(url), env, url, now)).json();
  };
  const entries = [];
  for (let i = 1; i <= 11; i++) entries.push(await submit(i));
  // Even 11th place is queued when there are fewer than 20 better certified runs.
  assert.equal(entries[10].verifyStatus, 'pending');
  for (let i = 30; i < 50; i++) add(side, i, 'verified', ENGINE_VER);
  const ordinary = await submit(12);
  assert.equal(ordinary.position, 12);
  assert.equal(ordinary.verifyStatus, 'listed');
  assert.equal(await queued(ordinary.id), false);
  const replay = id => handleGetReplay(new Request('https://test/'), env, id);
  assert.equal((await replay(ordinary.id)).status, 200);
  assert.equal((await board('&mode=alltime')).leaderboard.some(e => e.id === ordinary.id), false);
  update(entries[0].id, 'review', now + 1);
  assert.equal((await replay(entries[0].id)).status, 404);
  const mine = await board('&token=' + token(1));
  assert.equal(mine.myEntry, null);
  assert.equal(mine.myReview.escaped, entries[0].escaped);
  assert.equal((await board('')).myReview, null);
  assert.equal(mine.leaderboard[10].verifyStatus, 'listed');
  update(entries[1].id, 'rejected', now + 2);
  const promoted = (await board('')).leaderboard[9];
  assert.equal(promoted.id, ordinary.id);
  assert.equal(promoted.verifyStatus, 'pending');
  assert.equal(await queued(ordinary.id), true);
}
// A callsign follows the player across sides and dates. Original replay
// bytes, queue timestamps and verified fallback scores must stay intact.
const owner = 'test-token-unique-droplet4';
const other = 'test-token-unique-fleet4';
const read = async (side, mode = 'day', day = '2026-12-20') => {
  const url = new URL(`https://test/api/daily?side=${side}&mode=${mode}&token=${owner}&day=${day}`);
  return (await (await handleGetDaily(new Request(url), env, url, now)).json()).myEntry;
};
let submittedAt = now;
const rename = async (nickname, escaped, token = owner) => {
  const payload = {
    v: 1, ev: ENGINE_VER, s: 'D-20261220', p: 'd', d: 'n', k: 12000,
    sm: { rank: 'S', score: 1000, destroyed: 2000 - escaped, escaped, elapsedSec: 200 },
    ac: [[100, 'B', 0, 0, 10, 10]],
  };
  return handleSubmitDaily(new Request('https://test/api/daily/submit', {
    method: 'POST', headers: { 'CF-Connecting-IP': token === owner ? '192.0.2.99' : '192.0.2.100' },
    body: JSON.stringify({
      dailyKey: '2026-12-20', playerSide: 'droplet', engineVer: ENGINE_VER, playerToken: token,
      nickname, replayDdr1: 'DDR1:' + Buffer.from(JSON.stringify(payload)).toString('base64url'),
    }),
  }), env, null, ++submittedAt);
};
const first = await read('droplet');
const hash = db.prepare('SELECT player_token_hash FROM daily_entries WHERE id=?').get(first.id).player_token_hash;
insert.run('yesterday', ENGINE_VER, 'fleet', hash, 'Legacy', 1500, 500, 'another', 'verified');
update(first.id, 'verified', now);
const replay = async id => (await handleGetReplay(new Request('https://test/'), env, id)).json();
const prev = await replay(first.id);
assert.equal((await rename('FLEET4', 1)).status, 409);
assert.deepEqual(await replay(first.id), prev);
assert.equal((await rename('Pilot-New', 2)).status, 200);
const queuedAt = submittedAt;
assert.equal((await read('droplet', 'alltime')).nickname, 'Pilot-New');
assert.equal((await read('fleet', 'day', '2026-12-13')).nickname, 'Pilot-New');
assert.equal((await replay(first.id + '_pb')).nickname, 'Pilot-New');
assert.equal((await rename('Pilot-Final', 500)).status, 200);
assert.equal((await read('droplet')).escaped, 2);
assert.equal((await read('fleet', 'alltime')).nickname, 'Pilot-Final');
assert.equal((await queued(first.id)), true);
assert.equal(db.prepare('SELECT updated_at FROM daily_entries WHERE id=?').get(first.id).updated_at, queuedAt);
const retry = await rename('Pilot-New', 2);
assert.equal((await retry.json()).claimedNickname, 'Pilot-Final');
assert.equal((await rename('Pilot-Final', 2, other)).status, 400);
assert.equal((await rename('Pilot-New', 501, other)).status, 201);
assert.equal((await rename('PILOT-NEW', 0)).status, 409);
assert.equal((await read('droplet')).nickname, 'Pilot-Final');
update(first.id, 'review', now + 2000);
assert.deepEqual(await replay(first.id), { ...prev, nickname: 'Pilot-Final' });
const shared = await handleGetSharedReplay(new Request('https://test/'), env, null, first.shareCode);
assert.equal((await shared.json()).nickname, 'Pilot-Final');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM callsigns WHERE player_token_hash=?').get(hash).n, 1);
console.log('PASS arena callsigns across dates, sides, prior bests, retries and replay links');
db.close();
console.log('PASS arena honors: verified Top 20 on each side, backfill, first entry, displacement and promotion');
