// Exercise the actual migration, including the boundary between places 20 and 21.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ENGINE_VER } from '../worker/validate.js';
import { arenaEntryTime } from '../src/ui/dailyModal.js';

assert.equal(arenaEntryTime(Date.parse('2027-01-01T01:02:03+08:00')), '2026-12-31T17:02:03.000Z');
for (const missing of [undefined, null, 0, NaN, Number.MAX_SAFE_INTEGER]) assert.equal(arenaEntryTime(missing), '');

const db = new DatabaseSync(':memory:');
const apply = file => db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
for (const file of fs.readdirSync('migrations').sort()) if (/^000[1-7]_/.test(file)) apply(file);

const insert = db.prepare(`INSERT INTO daily_entries
  (id,engine_ver,daily_key,seed,player_side,player_token_hash,nickname,rank,score,destroyed,escaped,
   elapsed_sec,action_count,replay_ddr1,replay_hash,verify_status,created_at,updated_at)
  VALUES (?,?,'2026-12-13','D-20261213',?,?, 'Demo','S',1000,?,?,200,8,'',?,?,1,1)`);
function add(side, place, state, version = ENGINE_VER) {
  const key = side + place;
  const escaped = side === 'fleet' ? 300 - place : place;
  insert.run(key, version, side, key, 2000 - escaped, escaped, key, state);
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
}
db.close();
console.log('PASS arena honors: verified Top 20 on each side, backfill, first entry, displacement and promotion');
