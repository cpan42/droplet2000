// Run the same attack twice, with and without a manual counter-order.
import assert from 'node:assert/strict';
import {
  createWorld, stepWorld, ENGINE_VER, commandDropletSnapSkill,
  getActiveBreakoutBoxes, setFleetBreakoutBox, commandFleetOverpressure, ShipState,
  queueDropletKillBox, setDropletKillBox, computeMatchSummary,
} from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { createCoachState, stepDropletMasterCoach, stepFleetMasterCoach } from '../src/ai/masterCoach.js';
import { createReplayRecorder, dispatchPlayerAction, finalizeReplayRecord,
  encodeReplayToShareCode, decodeReplayInput, isLegacyReplay } from '../src/core/replay.js';
import { recordingKey } from '../src/core/reportStore.js';
import { rebuildBattleReport } from '../src/core/battleReport.js';
import { ClipCheckpoints, restoreClipPoint } from '../src/core/clipCheckpoints.js';

const setup = { seed: 'AUD-001', playerSide: 'droplet', difficulty: 'normal' };
assert.equal(createWorld({ ...setup, engineVer: 'V5.4' }).coordinatedFleet, false);
assert.equal(createWorld({ ...setup, playerSide: 'fleet' }).coordinatedFleet, false);
function advance(w, tick) {
  while (w.tick < tick && !w.finished) {
    stepWorld(w, null, updateFleetAI);
    w.events.length = 0;
  }
  assert.equal(w.tick, tick);
}

// The opening pair must respect phase zero, consume one slot and never repeat.
for (const [options, expected] of [
  [{}, 2], [{ engineVer: 'V5.7' }, 0], [{ difficulty: 'easy' }, 0],
  [{ difficulty: 'hard' }, 0], [{ playerSide: 'fleet' }, 0],
]) {
  const battle = createWorld({ ...setup, ...options });
  const prep = () => battle.ships.filter(s => s.state === ShipState.DEEP_SEA_PREP);
  battle.tick = 696;
  battle.fleetState.phase = 1;
  updateFleetAI(battle);
  assert.equal(prep().length, 0);
  battle.tick = 720;
  battle.fleetState.phase = 0;
  updateFleetAI(battle);
  assert.equal(prep().length, 0);
  battle.tick = 744;
  battle.fleetState.phase = 1;
  updateFleetAI(battle);
  battle.tick += 24;
  updateFleetAI(battle);
  assert.equal(prep().length, expected);
  assert.equal(new Set(prep().map(s => s.squadId)).size, expected ? 1 : 0);
  assert.equal(battle.telemetryHistory.filter(e => e.key === 'evScoutPair').length, expected ? 1 : 0);
}

// A HUD refresh between simulation updates used to change the AI's target.
const fleet = createWorld({ ...setup, playerSide: 'fleet' });
fleet.fleetState.phase = 1;
fleet.fleetState.energy = 100;
fleet.fleetState.breakoutBoxes = [{ shipIds: [0, 1, 2, 3, 4, 5], aliveCount: 6 }];
const snapshot = structuredClone(fleet.fleetState.breakoutBoxes);
for (const ship of fleet.ships.slice(0, 4)) ship.state = ShipState.DEEP_SEA_PREP;
for (let i = 0; i < 8; i++) assert.equal(getActiveBreakoutBoxes(fleet)[0].aliveCount, 4);
assert.equal(setFleetBreakoutBox(fleet, 99999, 99999, 100000, 100000), false);
assert.deepEqual(fleet.fleetState.breakoutBoxes, snapshot);
for (const ship of fleet.ships.slice(0, 4)) ship.state = ShipState.MANEUVER;
assert.equal(commandFleetOverpressure(fleet), false);
assert.deepEqual(getActiveBreakoutBoxes(fleet), []);
assert.deepEqual(fleet.fleetState.breakoutBoxes, snapshot);

const spectator = createWorld({ ...setup, playerSide: 'spectator' });
assert.equal(spectator.coordinatedFleet, false);
// Preserve the exact cloud ambush used by the V5.7 recording.
const ambush = { ...setup, engineVer: 'V5.7' };
const hit = createWorld(ambush);
assert.equal(hit.engineVer, 'V5.7');
assert.ok(hit.coordinatedFleet && hit.counterWaves);
const cp = new ClipCheckpoints();
advance(hit, 4140);
cp.observe(hit, {}, 0);
advance(hit, 4296);
assert.equal(hit.fleetState.cloudCasts, 1);
assert.equal(hit.fleetState.cloudCage, null);
assert.equal(hit.fleetState.energy, 50);
const attackers = hit.ships.filter(s => s.kamikazeTimer > 0);
assert.equal(attackers.length, 8);
assert.ok(attackers.every(s => !s.heroId));
advance(hit, 4344);
assert.equal(hit.fleetState.cloudCage, null, 'Early collision during warning');
advance(hit, 4402);
assert.ok(hit.fleetState.cloudCage);
assert.equal(hit.fleetState.cloudCage.maxTimer, 2);
assert.ok(!hit.telemetryHistory.some(e => e.key === 'evFleetCloudHit'));
const energy = hit.droplet.energy;
assert.equal(commandDropletSnapSkill(hit), false);
assert.equal(hit.droplet.energy, energy);
setDropletKillBox(hit, -400, -2200, 400, 200);
queueDropletKillBox(hit, -1300, -1800, -900, -1400);
const { activeBox, queuedBox } = hit.droplet;
assert.ok(activeBox && queuedBox);
advance(hit, 4410);
assert.equal(hit.droplet.activeBox, activeBox);
assert.equal(hit.droplet.queuedBox, queuedBox);
advance(hit, 4520);
assert.equal(hit.telemetryHistory.filter(e => e.key === 'evEnemyCloudHit').length, 1);
assert.equal(hit.fleetState.cloudCage, null);
assert.ok(hit.droplet.activeBox, 'Auto-navigation should resume after contact');

const dodge = createWorld(ambush);
restoreClipPoint(dodge, cp.recent, 4140);
advance(dodge, 4326);
setDropletKillBox(dodge, -150, 1950, 150, 2250);
assert.ok(commandDropletSnapSkill(dodge));
advance(dodge, 4402);
assert.equal(dodge.fleetState.cloudCage, null, 'Expired interceptors must not blind a distant target');

// Replay the actual input stream, including enemy decisions and defensive casts.
const opts = { ...setup, seed: 'AUD-012' };
const w = createWorld(opts);
const coach = createCoachState();
const rec = createReplayRecorder(opts);
const dispatch = (...args) => dispatchPlayerAction(w, rec, ...args);
const casts = new Set();
while (!w.finished) {
  stepDropletMasterCoach(w, coach, dispatch);
  stepWorld(w, null, updateFleetAI);
  for (const e of w.events) {
    if (['cloud_cage_launch', 'focus_pin_salvo', 'overpressure_cast'].includes(e.type)) {
      assert.ok(w.tick >= 3600);
      casts.add(e.type);
    }
    if (e.type === 'railgun_salvo') assert.ok(!(w.tick < w.fleetState.holdFireUntil));
  }
  w.events.length = 0;
}
assert.equal(casts.size, 3);
const summary = computeMatchSummary(w);
const record = finalizeReplayRecord(rec, summary, { engineVer: ENGINE_VER, exactTicks: w.tick });
const replay = await rebuildBattleReport(record, () => {});
assert.equal(replay.summary.score, summary.score);
// Only coordinated, still-populated manual orders accelerate the response.
function decisionDelay(gap, aliveCount = 6, isAuto = false, engineVer = ENGINE_VER) {
  const battle = createWorld({ ...setup, playerSide: 'fleet', engineVer });
  battle.tick = 3000;
  battle.fleetState.breakoutBoxes = [
    { createdTick: battle.tick - gap, aliveCount: 6, isAuto: false },
    { createdTick: battle.tick, aliveCount, isAuto },
  ];
  updateDropletAI(battle);
  return battle.dropletAIMemory.reEvalCooldown;
}
assert.equal(decisionDelay(180), 32);
assert.equal(decisionDelay(180, 6, false, 'V5.6'), 20);
assert.equal(decisionDelay(180, 6, false, 'V5.5-lab2'), 20);
assert.equal(decisionDelay(181), 38);
assert.equal(decisionDelay(90, 5), 38);
assert.equal(decisionDelay(90, 6, true), 38);
assert.equal(decisionDelay(90, 6, false, 'V5.5-lab'), 38);
assert.equal(decisionDelay(90, 6, false, 'V5.4'), 38);

// At the endgame threshold, a successful roll still opens both groups.
function endgameStarts(engineVer, roll) {
  const w = createWorld({ ...setup, engineVer });
  w.tick = 120 * 60;
  w.fleetState.phase = 3;
  w.stats.destroyed = 1440;
  w.rng.logic.chance = probability => roll < probability;
  updateFleetAI(w);
  return w.events.filter(e => e.type === 'deep_sea_start').length;
}
assert.equal(endgameStarts(ENGINE_VER, 0.59), 2);
assert.equal(endgameStarts(ENGINE_VER, 0.67), 2);
assert.equal(endgameStarts(ENGINE_VER, 0.68), 0);
assert.equal(endgameStarts('V5.6', 0.60), 0);
assert.equal(endgameStarts('V5.5', 0.60), 2);
assert.equal(endgameStarts('V5.5', 0.68), 0);

for (const playerSide of ['droplet', 'fleet']) {
  const options = { ...setup, playerSide };
  assert.equal(createWorld({ ...options, engineVer: 'V5.5' }).staggeredBreakouts, false);
  const game = createWorld(options);
  const recorder = createReplayRecorder(options);
  const state = createCoachState();
  const play = playerSide === 'fleet' ? stepFleetMasterCoach : stepDropletMasterCoach;
  const send = (...args) => dispatchPlayerAction(game, recorder, ...args);
  let firstFlank, firstPrep;
  while (!game.finished) {
    play(game, state, send);
    stepWorld(game, updateDropletAI, updateFleetAI);
    if (firstPrep === undefined && game.events.some(e => e.type === 'deep_sea_start')) {
      firstPrep = game.tick;
      if (playerSide === 'droplet') {
        assert.equal(game.ships.filter(s => s.state === ShipState.DEEP_SEA_PREP).length, 2);
      } else {
        assert.equal(getActiveBreakoutBoxes(game)[0].grade, 'S');
      }
    }
    if (game.fleetState.flanked && firstFlank === undefined) {
      firstFlank = game.tick;
      assert.ok(game.events.some(e => e.type === 'deep_sea_start'));
    }
    game.events.length = 0;
  }
  assert.equal(firstPrep, playerSide === 'droplet' ? 720 : 1171);
  if (playerSide === 'droplet') assert.ok(firstFlank >= 45 * 60 && firstFlank < 60 * 60);
  else assert.equal(firstFlank, undefined);
  const result = computeMatchSummary(game);
  assert.equal(result.destroyed + result.escaped + result.overGEscaped, 2000);
  const saved = finalizeReplayRecord(recorder, result, { engineVer: game.engineVer, exactTicks: game.tick });
  const imported = decodeReplayInput(encodeReplayToShareCode(saved));
  assert.equal(imported.engineVer, ENGINE_VER);
  assert.equal(isLegacyReplay(imported), false);
  assert.notEqual(recordingKey(imported), recordingKey({ ...imported, engineVer: 'V5.4' }));
  const rebuilt = await rebuildBattleReport(imported, () => {});
  for (const key of ['score', 'destroyed', 'escaped', 'overGEscaped', 'elapsedSec']) {
    assert.equal(rebuilt.summary[key], result[key]);
  }
}
console.log('PASS coordinated fleet tactics, evasion, retargeting and input replay');
