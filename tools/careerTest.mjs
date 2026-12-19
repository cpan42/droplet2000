import { createWorld, computeMatchSummary, ShipState, stepWorld } from '../src/core/world.js';
import assert from 'node:assert/strict';
import { medalHistory, readCareer, recordCareer, recordMilestone, summarizeDailyStreak, readDailyStreak, medals } from '../src/core/career.js';
import { collectMoments, battleClips, clipSpeed } from '../src/core/highlights.js';
import { saveBattleRecord, deleteBattleRecord } from '../src/core/replay.js';

const memory = new Map();
const store = {
  setStorage(k, v) { memory.set(k, JSON.stringify(v)); return true; },
  getStorage(k, def) { return memory.has(k) ? JSON.parse(memory.get(k)) : def; },
};
const rec = { createdAt: 100, actions: [] };
const battle = (playerSide, escaped, extra) => ({
  seedCode: 'TEST', totalShips: 2000, rank: 'A', score: 50, playerSide,
  destroyed: 2000 - escaped, escaped, overGEscaped: 0, ...extra,
});
const play = (summary, record = rec, moments = {}) => recordCareer(store, summary, record, 'custom', moments);
assert.equal(medals.length, 24);
assert.equal(medals.filter(m => m[1] === 'fleet').length, 11);
assert(!medals.some(m => m[1] === 'fleet' && m[7]));
assert.equal(medals.length, new Set(medals.map(item => item[0])).size);
assert.equal(play(battle('fleet', 10), { ...rec, featured: true }), null);
assert.equal(play(battle('fleet', 10, { seedCode: 'TUT-01' })), null);
assert.equal(play(battle('droplet', 0, { destroyed: 1 })), null);
assert.equal(memory.size, 0);
assert.equal(readCareer(store).fleetGames, 0);
assert.equal(play(battle('fleet', 1)).status, 'first');
assert.equal(play(battle('fleet', 1, { score: 60 })).status, 'tie');
assert.equal(readCareer(store).fleet.score, 60);
assert.equal(play(battle('fleet', 0)).status, 'behind');
assert.equal(readCareer(store).fleetGames, 3);
const oldProfile = { fleet: readCareer(store).fleet };
assert.equal(readCareer({ getStorage: () => oldProfile }).fleetGames, 1);
const fleet = play(battle('fleet', 248, { heroEscaped: 2 }), { createdAt: 123, actions: [[1,'Z']] });
assert.equal(fleet.delta, 247);
assert.deepEqual(fleet.earned, ['echo','spark','cloud','beacon','earth','dawn']);
assert.deepEqual(play(battle('fleet', 248)).earned, []);
assert.equal(readCareer(store).awards.contact, 100);
assert.equal(play(battle('droplet', 8)).status, 'first');
assert.equal(play(battle('droplet', 2)).delta, 6);
const dead = play(battle('droplet', 0, { destroyed: 1999, overGEscaped: 1 }));
assert(!dead.earned.includes('zero'));
assert.equal(play(battle('droplet', 1)).status, 'behind');
assert.equal(readCareer(store).droplet.escaped, 0);
assert.equal(readCareer(store).fleetGames, 5);
assert.equal(readCareer(store).fleet.escaped, 248);
for (let i = 0; i < 26; i++) saveBattleRecord(store, { id: i });
const updated = saveBattleRecord(store, { id: 8 });
assert.deepEqual(updated.map(b => b.id), Array.from({ length: 24 }, (_, i) => 25 - i));
assert.equal(saveBattleRecord({ ...store, setStorage: () => false }, { id: 26 }), null);
const imported = { id: 'imp_a', seed: 'DF-2201', _source: 'import', actions: [[5, 'S']] };
saveBattleRecord(store, imported);
assert.equal(saveBattleRecord(store, { ...imported, id: 'imp_b' })[0].id, imported.id);
assert.equal(saveBattleRecord(store, { ...imported, actions: [[6, 'S']] })[1].id, imported.id);
deleteBattleRecord(store, 25);
assert.equal(readCareer(store).fleet.escaped, 248);
assert.equal(recordCareer({ ...store, setStorage: () => false }, battle('droplet', 0), rec, 'custom', {}).status, 'unavailable');
assert(!readCareer(store).awards.zero);

// Hidden log requires these two specific crews in one human fleet battle.
const pair = createWorld({ seed: 'DF-2208', playerSide: 'fleet' });
const bronze = pair.ships[pair.heroMap.bronze];
const quantum = pair.ships[pair.heroMap.quantum];
const pairResult = () => computeMatchSummary(pair).survivorPair;
bronze.state = ShipState.ESCAPED;
pair.ships[pair.heroMap.ark].state = ShipState.ESCAPED;
assert.equal(pairResult(), false);
quantum.state = ShipState.AHEAD_FOUR;
assert.equal(pairResult(), false);
bronze.state = ShipState.DESTROYED;
quantum.state = ShipState.ESCAPED;
assert.equal(pairResult(), false);
bronze.state = ShipState.ESCAPED;
for (const ship of [bronze, quantum]) {
  ship.overGDead = true;
  assert.equal(pairResult(), false);
  ship.overGDead = false;
}
pair.playerSide = 'droplet';
assert.equal(pairResult(), false);
pair.playerSide = 'fleet';
assert.equal(pairResult(), true);
const twin = battle('fleet', 3, { survivorPair: pairResult() });
assert.equal(play(twin, { ...rec, featured: true }), null);
assert.equal(play({ ...twin, seedCode: 'TUT-01' }), null);
assert.deepEqual(play(twin).earned, ['twinLights']);
assert.deepEqual(play(twin).earned, []);
assert.equal(readCareer(store).awards.twinLights, 100);

// Single-battle, crewed flagships only. No credit from the retired one-ship medal.
function flagshipCrossing(overload) {
  const w = createWorld({ seed: 'DF-2208', playerSide: 'fleet' });
  for (const ship of w.ships) {
    if (!ship.heroId) {
      ship.state = ShipState.DESTROYED;
      w.stats.destroyed++;
      continue;
    }
    ship.state = ShipState.AHEAD_FOUR;
    ship.aheadFourTimer = w.cfg.aheadFourEscapeDuration;
    ship.overGDead = ship.heroId === overload;
  }
  stepWorld(w);
  return computeMatchSummary(w);
}
const stars = flagshipCrossing();
const five = flagshipCrossing('ark');
assert.equal(stars.heroEscaped, 6);
assert.equal(five.heroEscaped, 5);
assert.equal(five.overGEscaped, 1);
assert(!readCareer(store).awards.lone);
assert.equal(play(stars, { ...rec, featured: true }), null);
assert.equal(play({ ...stars, seedCode: 'TUT-01' }), null);
assert.deepEqual(play({ ...stars, playerSide: 'droplet', survivorPair: false }).earned, []);
assert.deepEqual(play(flagshipCrossing('northern')).earned, ['noSacrifice', 'lastLight']);
assert.deepEqual(play(flagshipCrossing('kunpeng')).earned, []);
assert.deepEqual(play(five).earned, ['firstTruth']);
assert.deepEqual(play(five).earned, []);
assert.deepEqual(play(stars).earned, ['sixStars']);
assert.deepEqual(play(stars).earned, []);

const legacy = { data: { awards: { lone: 42 } }, getStorage() { return this.data; },
  setStorage(key, data) { this.data = data; return true; } };
assert.equal(medalHistory.find(([id]) => id === 'lone')[2], '幸存者');
assert(!medals.some(([id]) => id === 'lone'));
assert(!readCareer(legacy).awards.sixStars);
assert(!recordCareer(legacy, flagshipCrossing('einstein'), rec, 'custom', {}).earned.includes('noSacrifice'));
assert.deepEqual(recordCareer(legacy, stars, rec, 'custom', {}).earned, ['echo', 'noSacrifice', 'sixStars']);
assert.equal(readCareer(legacy).awards.lone, 42);
assert.equal(readCareer(legacy).awards.sixStars, 100);

const moments = {};
const world = { ships: [{ overGDead: true }, {}], droplet: { activeBox: { isAuto: true }, dragonTimer: 1 } };
const step = (tick, combo, shipId = 1) => {
  world.events = [{ tick, type:'nuke_kill', combo, shipId, x:tick, y:0, isSpearCut:true }];
  collectMoments(moments, world);
};
for (let i = 1; i <= 101; i++) step(i, i);
assert(!moments.postman);
world.droplet.activeBox = { isAuto: false };
for (let i = 1; i <= 99; i++) step(i+101, i+101);
assert(!moments.postman);
step(201, 201);
assert(moments.postman);
step(202, 202, 0);
assert.equal(moments.intercept.tick, 201);
world.events = [{ type: 'dragon_overheat' }];
collectMoments(moments, world);
const replay = { escapeEvents: [{tick: 996, shipId: 1}, {tick: 999, overGDead: true}], pivotalMaxChain: { tick: 202 } };
const clips = battleClips(moments, battle('droplet', 1, { replay, maxChain: 202 }), 1000);
assert.deepEqual(clips.map(c => c.kind), ['first','dragon','cut','chain']);
assert.equal(moments.lastHit.tick, 201);
world.ships[1] = { heroId: 'quantum', nameZh: '量子号', nameEn: 'Quantum' };
step(800, 1);
world.ships.push({});
step(920, 2, 2);
const hunt = battleClips(moments, battle('droplet', 1, { replay, maxChain: 202 }), 1000);
assert.equal(hunt.find(c => c.kind === 'flagship').shipId, 1);
assert(!hunt.some(c => c.kind === 'escape'));
assert.equal(new Set(hunt.map(c => c.tick)).size, hunt.length);
assert.equal(battleClips({ first: moments.first, lastHit: moments.lastHit }, { replay }, 1000).at(-1).tick, 920);
for (const clip of clips) {
  assert(clip.start >= 0 && clip.end <= 1000 && clip.start <= clip.tick && clip.end >= clip.tick);
  assert.equal(clipSpeed(clip, clip.tick), 0.4);
  assert.equal(clipSpeed(clip, clip.tick + 60), 1);
}
assert.deepEqual(battleClips({}, { replay: { escapeEvents: [{ overGDead: true }] } }, 100), []);
recordCareer(store, battle('droplet', 0, { deepSeaKills: 11 }), {
  createdAt: 200, actions: Array.from({ length: 10 }, (_, i) => [i, 'S']),
}, 'daily', moments);
assert.equal(recordMilestone(store, 'hall', null), false);
assert.equal(recordMilestone(store, 'contact', 231), false);
assert.equal(recordMilestone(store, 'signal', 301), true);
assert.equal(recordMilestone(store, 'signal', 302), false);
assert.equal(recordMilestone(store, 'hall', 300), true);
assert.equal(recordMilestone(store, 'hall', 400), false);
assert.equal(readCareer(store).awards.hall, 300);
assert.deepEqual(Object.keys(readCareer(store).awards), medals.map(m => m[0]));

// Daily Arena streak tracking: dedup, consecutive days, active yesterday, gap & cross-midnight seed
const streakStore = {
  data: new Map(),
  setStorage(k, v) { this.data.set(k, JSON.stringify(v)); return true; },
  getStorage(k, def) { return this.data.has(k) ? JSON.parse(this.data.get(k)) : def; },
};
assert.deepEqual(
  (({ completedToday, current, best, total }) => ({ completedToday, current, best, total }))(readDailyStreak(streakStore, '2026-12-15')),
  { completedToday: false, current: 0, best: 0, total: 0 }
);
// Same day twice (both sides) counts once; cross-UTC-midnight match with yesterday's seed credits yesterday!
recordCareer(streakStore, battle('droplet', 1, { seedCode: 'D-20261212' }), { createdAt: Date.parse('2026-12-12T10:00:00Z'), actions: [] }, 'daily', {});
recordCareer(streakStore, battle('droplet', 1, { seedCode: 'D-20261214' }), { createdAt: Date.parse('2026-12-15T00:08:00Z'), actions: [] }, 'daily', {});
recordCareer(streakStore, battle('fleet', 40, { seedCode: 'D-20261214' }), { createdAt: Date.parse('2026-12-15T00:10:00Z'), actions: [] }, 'daily', {});
let st = readDailyStreak(streakStore, '2026-12-15');
assert.equal(st.completedToday, false);
assert.equal(st.current, 1);
assert.equal(st.best, 1);
assert.equal(st.total, 2);
recordCareer(streakStore, battle('droplet', 0, { seedCode: 'D-20261215' }), { createdAt: Date.parse('2026-12-15T08:00:00Z'), actions: [] }, 'daily', {});
st = readDailyStreak(streakStore, '2026-12-15');
assert.equal(st.completedToday, true);
assert.equal(st.current, 2);
assert.equal(st.best, 2);
assert.equal(st.total, 3);
assert.equal(st.week.length, 7);
assert.equal(st.week[6].day, '2026-12-15');
assert.equal(st.week[6].done, true);
assert.equal(st.week[5].done, true);
assert.equal(st.week[4].done, false);
// Broken streak preserves best and total
const broken = summarizeDailyStreak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10'], '2026-12-15');
assert.equal(broken.current, 0);
assert.equal(broken.best, 3);
assert.equal(broken.total, 4);

console.log('PASS career: two sides, ties, storage, replay eviction, daily streak, all 24 achievements and five highlight types');
