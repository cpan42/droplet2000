import { flagshipHistory } from '../src/config/quotes.js';
import { HERO_SHIP_DEFS } from '../src/core/names.js';
import assert from 'node:assert/strict';
import { ENGINE_VER, createWorld, computeMatchSummary, ShipState, stepWorld, commandFleetCloudCage } from '../src/core/world.js';
import { isLegacyReplay, encodeReplayToShareCode, decodeReplayInput } from '../src/core/replay.js';
import { battleClips, collectMoments, shipClip } from '../src/core/highlights.js';
import { fleetRoster, reportScene, twinSignals } from '../src/core/fleetReport.js';
import { reportEnding, fleetAdvice, reportRank, gradeGoal, keyEvents, isDemo, demoComparison } from '../src/ui/settlement.js';
import { createTranslator } from '../src/core/i18n.js';
import { createReplayWorldInstance } from '../src/core/battleReport.js';
import { ENGINE_VER as dailyVersion } from '../worker/validate.js';
import { recordingKey, updateBattleReports } from '../src/core/reportStore.js';
import { loadBattleReport } from '../src/core/reportLoader.js';

// Both sides and DDR1 playback must agree on the rescue objectives before tick 1.
assert.equal(ENGINE_VER, dailyVersion);
// These two casts produce staggered impacts, one normal and one critical.
for (const [seed, seconds] of [['CAST-1', 4], ['CAST-6', 5]]) {
  const world = createWorld({ seed, playerSide: 'fleet' });
  world.fleetState.phase = 1;
  assert.ok(commandFleetCloudCage(world));
  assert.equal(world.fleetState.energy, seconds === 5 ? 20 : 0);
  assert.equal(world.fleetState.cageSkillCd, 12.2);
  let firstHit, lastHit;
  while (world.tick < 420) {
    world.events.length = 0;
    stepWorld(world);
    if (world.events.some(e => e.type === 'kamikaze_impact')) {
      firstHit ??= world.tick;
      lastHit = world.tick;
    }
    const cloud = world.fleetState.cloudCage;
    if (!firstHit) assert.equal(cloud, null);
    else if (cloud) {
      assert.equal(cloud.maxTimer, seconds);
      assert.ok(Math.abs(cloud.timer - (seconds - (world.tick - firstHit) / 60)) < 1e-9);
    } else break;
  }
  assert.ok(lastHit > firstHit);
  assert.ok(Math.abs(world.tick - firstHit - seconds * 60) <= 1);
}

const layouts = new Set();
const positions = HERO_SHIP_DEFS.map(() => new Set());
for (let i = 0; i < 32; i++) {
  const seed = i ? 'DF-' + (2200 + i) : 'D-20261219';
  const rec = { seed, engineVer: ENGINE_VER, playerSide: 'fleet', actions: [], summary: {} };
  const live = createWorld(rec);
  const decoded = decodeReplayInput(encodeReplayToShareCode(rec));
  const replay = createReplayWorldInstance(decoded);
  assert.deepEqual(replay.heroMap, live.heroMap);
  assert.deepEqual(createWorld({ seed, playerSide: 'droplet' }).heroMap, live.heroMap);
  const heroes = HERO_SHIP_DEFS.map(({ id }, j) => {
    const ship = live.ships[live.heroMap[id]];
    assert.equal(ship.heroId, id);
    positions[j].add(ship.id);
    return ship;
  });
  layouts.add(JSON.stringify(live.heroMap));
  const [q, b] = heroes;
  assert.deepEqual(replay.fleetState.selectedSquadIds, [q.squadId]);
  assert.equal(q.squadId, b.squadId);
  assert.equal(q.row, b.row);
  const gap = Math.abs(q.col - b.col);
  assert.ok(gap >= 5 && gap <= 9);
  assert.equal(new Set(heroes.map(h => h.squadId)).size, 5);
  const box = live.droplet.activeBox;
  for (const h of heroes.slice(2)) {
    assert.ok(h.x < box.minX - 50 || h.x > box.maxX + 50 || h.y < box.minY - 72 || h.y > box.maxY + 72);
  }

  const previous = { ...rec, engineVer: 'V5.2' };
  assert.equal(isLegacyReplay(previous), false);
  assert.notEqual(recordingKey(rec), recordingKey(previous));
  assert.deepEqual(createReplayWorldInstance(previous).heroMap, live.heroMap);

  const old = { ...rec, engineVer: 'V5.1' };
  assert.equal(isLegacyReplay(old), false);
  assert.notEqual(recordingKey(rec), recordingKey(old));
  const original = createReplayWorldInstance(old);
  assert.deepEqual(original.heroMap, createReplayWorldInstance({ ...old, engineVer: 'V5.0' }).heroMap);
  assert.equal(original.heroMap.northern, 535);
  assert.equal(original.heroMap.kunpeng, 1050);
  const corner = original.ships[original.heroMap.quantum];
  assert.ok(Math.abs(q.row - corner.row) <= 2 && Math.abs(q.col - corner.col) <= 3);
  for (const h of heroes) assert.equal(h.fleet, original.ships[original.heroMap[h.heroId]].fleet);
  assert.deepEqual(live.droplet.activeBox, original.droplet.activeBox);
  for (const stream of ['logic', 'fx']) assert.equal(live.rng[stream].next.state(), original.rng[stream].next.state());
}
assert.ok(layouts.size > 28 && positions.every(slots => slots.size > 8));
console.log('PASS seeded flagship slots, fleet assignments, opening clearance and archive playback');

const w = createWorld({ seed: 'DF-2208', playerSide: 'fleet' });
const zh = createTranslator('zh');
for (const t of [zh, createTranslator('en')]) {
  const advice = (maxBoxes, clouds, covered, rank = 'A') =>
    fleetAdvice({ rank, fleetOrders: { maxBoxes, clouds, covered } }, t);
  assert.equal(advice(1, 0, 0), t.t('coachDiagFleetLow'));
  assert.equal(advice(2, 0, 0), t.t('coachDiagFleetSave'));
  assert.equal(advice(3, 2, 0), t.t('coachDiagFleetTiming', { n: 2 }));
  assert.equal(advice(2, 1, 1), t.t('coachDiagFleetRepeat'));
  assert.equal(advice(2, 0, 0, 'SSS'), t.t('coachDiagFleetPro'));
  assert.equal(fleetAdvice({ rank: 'B', escaped: 5 }, t), t.t('coachDiagFleetLow'));
  assert.equal(fleetAdvice({ rank: 'A', escaped: 15 }, t), t.t('coachDiagFleetPro'));
}
const m = {};
const record = { id: 'fleet-test', engineVer: ENGINE_VER, seed: 'DF-2208', playerSide: 'fleet', exactTicks: 5000, actions: [] };
function exit(id, tick, distance, overGDead = false) {
  const ship = w.ships[id];
  ship.overGDead = overGDead;
  ship.state = ShipState.ESCAPED;
  if (!overGDead) {
    w.stats.escaped++;
    if (ship.heroId) w.stats.heroEscaped++;
  }
  w.replay.escapeEvents.push({
    shipId: id, tick, x0: 2600, y0: 0, x1: 3200, y1: 0,
    nameZh: ship.nameZh, nameEn: ship.nameEn, isHero: !!ship.heroId, overGDead,
  });
  w.droplet.x = 3200 - distance;
  w.droplet.y = 0;
  collectMoments(m, w);
}
const clips = () => battleClips(m, computeMatchSummary(w), record.exactTicks);
exit(w.heroMap.ark, 300, 1, true);
assert.deepEqual(clips().map(c => c.kind), ['signal']);
assert.equal(fleetRoster(computeMatchSummary(w), 'zh').ships.length, 0);
w.events.push({ type: 'focus_pin_salvo', tick: 330 }, { type: 'cloud_cage_launch', tick: 510, count: 7 },
  { type: 'kamikaze_impact', tick: 540 }, { type: 'dragon_overheat', tick: 620 });
collectMoments(m, w);
w.events.length = 0;
assert.deepEqual(clips().map(c => c.kind), ['brake', 'cloud', 'signal']);
assert.equal(clips()[1].count, 7);
const signals = () => twinSignals(computeMatchSummary(w)).map(Boolean);
assert.deepEqual(signals(), [false, false]);
exit(w.heroMap.quantum, 800, 121);
assert.equal(m.close, undefined);
assert.deepEqual(signals(), [false, true]);
exit(w.heroMap.bronze, 980, 37);
const pair = computeMatchSummary(w);
assert.deepEqual(signals(), [true, true]);
const overGEvents = pair.replay.escapeEvents.map(e => ({ ...e, overGDead: e.shipId === w.heroMap.quantum }));
assert.deepEqual(twinSignals({ replay: { escapeEvents: overGEvents } }).map(Boolean), [true, false]);
assert.equal(reportRank(pair, zh).title, '两点微光');
const roster = fleetRoster(pair, 'zh');
assert.deepEqual(roster.ships.map(s => s.name), ['量子号', '青铜时代号']);
assert.equal(roster.fates.length, 6);
assert.equal(roster.fates.find(h => h.shipId === w.heroMap.ark).fate, 'lost');
assert.equal(fleetRoster(pair, 'en').ships[0].name, 'Quantum');
assert.equal(clips().find(c => c.kind === 'close').km, 37);
const ordinary = w.ships.filter(s => !s.heroId).slice(0, 7);
for (const [i, ship] of ordinary.entries()) exit(ship.id, 1100 + 100 * i, 900);
const summary = computeMatchSummary(w);
const all = fleetRoster(summary, 'zh');
assert.equal(all.ships.length, 9);
assert.equal(reportRank(summary, zh).title, '文明的火种');
assert.ok(all.ships.every(s => s.fleet === w.ships[s.shipId].fleet && Number.isFinite(s.x)));
assert.ok(clips().some(c => c.kind === 'formation' && c.count === 7));
assert.ok(clips().every(c => !['dragon', 'cut', 'chain', 'first'].includes(c.kind)));
assert.equal(clips().at(-1).shipId, ordinary.at(-1).id);
assert.equal(shipClip({tick:4999},5000).end, 5000);

// Simulate a pre-upgrade cache with no Worker support. Preserve personal
// context and reconstruct the roster without replaying a whole match.
delete summary.fleetIndex;
const careerResult = { earned: [], status: 'first' };
await updateBattleReports(record, { summary, careerResult, clips: [{kind:'chain'}], checkpoints: [] });
const restored = await loadBattleReport(record, () => assert.fail('unexpected loading screen'), new AbortController().signal);
assert.equal(restored.careerResult, careerResult);
assert.equal(await restored.upgrade, null);
assert.deepEqual(fleetRoster(restored.summary, 'zh').ships, all.ships);
assert.ok(!restored.clips.some(c => c.kind === 'chain'));
console.log('PASS Fleet report: crewed exits, flagship fates, highlights and legacy cache');

// Hunt reports also support an old cache where kills have names but no IDs.
const huntRec = { ...record, playerSide: 'droplet', id: 'hunt-test' };
const huntWorld = createWorld(huntRec);
const target = huntWorld.ships[huntWorld.heroMap.quantum];
const escaped = huntWorld.ships[huntWorld.heroMap.bronze];
huntWorld.replay.killEvents.push({ tick: 600, nameZh: target.nameZh, isHero: true, x: 1600, y: -800 });
huntWorld.replay.escapeEvents.push({ shipId: escaped.id, tick: 840, x1: 0, y1: 3200 });
const hunt = computeMatchSummary(huntWorld);
const scene = reportScene(hunt, 'en');
assert.equal(scene.fates.length, 6);
assert.deepEqual(scene.ships.map(b => [b.name, b.fate, b.x, b.y]), [
  ['Quantum', 'sunk', 98, -49], ['Bronze Age', 'escaped', 0, 196],
]);
delete hunt.fleetIndex;
await updateBattleReports(huntRec, { summary: hunt, checkpoints: [], clips: [{kind:'first'}, {kind:'escape'}] });
const cached = await loadBattleReport(huntRec, () => assert.fail('unexpected rebuild'), new AbortController().signal);
assert.deepEqual(reportScene(cached.summary, 'en'), scene);
assert.deepEqual(cached.clips, [{kind:'first'}]);
console.log('PASS Hunt report: flagship positions, outcomes and cached replay IDs');

const cn = zh => zh;
const b = { playerSide: 'droplet', rank: 'B', totalShips: 2000, escaped: 197 };
const a = { playerSide: 'fleet', rank: 'S', escaped: 43 };
const next = gradeGoal(b, cn);
assert.equal(next.title, '再拦截 132 艘，晋升 A 级');
assert.ok(Math.abs(next.progress - 23 / 155) < 1e-9);
assert.ok(Math.abs(gradeGoal(a, cn).progress - 13 / 90) < 1e-9);
assert.equal(gradeGoal({ ...a, escaped: 0, rank: 'C' }, cn).progress, 0);
const short = gradeGoal({ ...b, rank: 'S', escaped: 1, destroyed: 1879 }, cn);
assert.match(short.title, /1,880/);
assert.ok(short.progress < 1);
assert.equal(gradeGoal({ rank: 'SSS' }, cn).progress, 1);
assert.ok(isDemo({ featured: true }) && isDemo({ author: 'AI Coach' }) && !isDemo({}));
const comparison = demoComparison({ ...b, score: 13600 }, { rank: 'C', escaped: 270, score: 12600 }, cn);
assert.match(comparison.title, /少放跑 73 艘/);
assert.match(comparison.title, /\+1,000/);
assert.match(demoComparison({ ...a, score: 3000 }, { ...a, escaped: 42, score: 2900 }, cn).title, /多救出 1 艘/);
const events = ['evShipCollide', 'evFlareOn', 'evEscaped', 'evFleetCloudCage', 'evFlareOn', 'evEscaped', 'evEscaped']
  .map((key, tick) => ({ key, tick, vars: { ds: tick } }));
assert.deepEqual(keyEvents(events, 'droplet').map(e => e.tick), [2, 4, 6]);
assert.deepEqual(keyEvents(events, 'fleet').map(e => e.tick), [2, 3, 6]);
assert.equal(events.length, 7);
// Legacy replay detection & DDR1 engineVer round-trip.
assert.equal(isLegacyReplay({ id: 'old-1', seed: 'DF-2208' }), true);
assert.equal(isLegacyReplay({ id: 'old-2', engineVer: 'V4.8', seed: 'DF-2208' }), true);
assert.equal(isLegacyReplay({ engineVer: 'V5.0', seed: 'DF-2208' }), false);
assert.equal(isLegacyReplay({ id: 'cur-1', engineVer: ENGINE_VER, seed: 'DF-2208' }), false);
assert.equal(isLegacyReplay({ id: 'feat-1', featured: true, seed: 'AI-M03' }), false);
const v5Code = encodeReplayToShareCode({ engineVer: ENGINE_VER, seed: 'DF-2208', playerSide: 'droplet', summary: { score: 1 }, actions: [[0, 'S']] });
assert.equal(decodeReplayInput(v5Code).engineVer, ENGINE_VER);
const legacyCode = encodeReplayToShareCode({ seed: 'DF-2208', playerSide: 'droplet', summary: { score: 1 }, actions: [[0, 'S']] });
assert.equal(decodeReplayInput(legacyCode).engineVer, '');
assert.equal(isLegacyReplay(decodeReplayInput(legacyCode)), true);
await assert.rejects(() => loadBattleReport({ id: 'legacy-missing', engineVer: 'V4.8', seed: 'DF-2208', playerSide: 'droplet', exactTicks: 600, actions: [] }, () => {}, new AbortController().signal));

for (const { en } of HERO_SHIP_DEFS) {
  assert.ok(flagshipHistory[en]?.zh && flagshipHistory[en]?.en);
}
const ending = { playerSide: 'fleet', escaped: 2, survivorPair: true };
assert.match(reportEnding(ending, 'zh'), /两点微光/);
assert.match(reportEnding({ ...ending, escaped: 3 }, 'en'), /3 ships sail/);
assert.match(reportEnding({ ...ending, escaped: 0, rescuedCrew: 500 }, 'zh'), /救生艇/);
assert.match(reportEnding({ ...ending, playerSide: 'droplet' }, 'en'), /2 ships escaped/);

console.log('PASS Grade intervals, AI comparison, key event filters and legacy replay checks');
