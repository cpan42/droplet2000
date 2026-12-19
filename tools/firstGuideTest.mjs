import {
  LESSON_PAUSE_SECONDS, LESSON_RESULT_SECONDS, trainingStep, createTrainingBattle, issueTrainingOrder, advanceTraining,
  trainingBoxSelection, frameTrainingOverview, frameTrainingBattle, trainingGroupRect, trainingResult, snapTrainingDrag,
} from '../src/ui/training.js';
import { glossaryNotes } from '../src/ui/glossary.js';
import { pauseNotes } from '../src/ui/pauseNotes.js';
import { lessonCopy } from '../src/ui/tutorial.js';
import assert from 'node:assert/strict';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { dispatchPlayerAction } from '../src/core/replay.js';
import { BATTLE_CFG, computeMatchSummary, createWorld, stepWorld, ShipState, evaluateBreakoutBox, evaluateKillBox } from '../src/core/world.js';
import { advanceFleetOpening, fleetOpeningRate, fleetLockSeconds } from '../src/render/fleetOpening.js';
import { Camera2D } from '../src/render/camera.js';
import { FirstGuide, guideRect, skillFailure } from '../src/ui/firstGuide.js';
import { availableBreakoutSlots } from '../src/ui/breakoutSlots.js';

{
  const manual = { isAuto: false };
  const auto = { isAuto: true };
  assert.equal(availableBreakoutSlots([], 3), 3);
  assert.equal(availableBreakoutSlots([manual, auto, manual], 3), 1);
  assert.equal(availableBreakoutSlots([manual, manual, manual], 3), 0);
  assert.equal(availableBreakoutSlots([manual, manual, manual], 4), 1);
}

for (const side of ['droplet', 'fleet']) {
  for (const en of [false, true]) {
    const t = (zh, english) => en ? english : zh;
    if (side === 'fleet') {
      const ignition = glossaryNotes(t).find(n => n.data?.[0] === 'gold' && n.data[3] === 'gold');
      const boost = pauseNotes(side, t, false).find(n => n.data?.[0] === 'gold' && n.data[3] === 'gold');
      assert.equal(ignition.data[2], BATTLE_CFG.deepSeaIgniteTime + ' s');
      assert.equal(boost.data[2], ignition.data[2]);
    }
    for (const trackpad of [false, true]) {
      const notes = pauseNotes(side, t, false, trackpad);
      const order = notes.find(n => n.art === (side === 'fleet' ? 'breakout' : 'strip'));
      assert.match(order.body, trackpad ? /左键|Left-drag/ : /右键|Right-drag/);
      assert.match(notes.find(n => n.art === 'quick').body, trackpad ? /左键|left-click/i : /右键|right-click/i);
      assert.match(notes.find(n => n.art === 'pan').body, trackpad ? /右键|Right-drag/ : /左键|Left/);
      assert.doesNotMatch(JSON.stringify(notes), /[+]320/);
    }
  }
}

// The retinal clock and skill labels count down in real seconds in live play and full replays at 1×.
{
  const world = createWorld({ playerSide: 'fleet', seed: 'CLOCK' });
  const opening = { unlockedAt: null };
  const replay = { fleetOpening: opening };
  assert.equal(fleetOpeningRate(null), 1);
  assert.equal(fleetOpeningRate(opening), 1.5);
  assert.equal(fleetLockSeconds(world, null), 15);
  const clock = pauseNotes('fleet', zh => zh, false).find(n => n.art === 'keys' && n.title.includes('开场'));
  assert.deepEqual(clock.data.map(Number), [0, 0.5, 1].map(fraction =>
    fleetLockSeconds({ ...world, tick: world.fleetState.awakeTick * fraction }, opening)));
  for (let tick = 0; tick < 900; tick++) {
    world.tick = tick;
    assert.equal(fleetLockSeconds(world, opening), (900 - tick) / (60 * fleetOpeningRate(opening)));
    assert.equal(Math.ceil(fleetLockSeconds(world, opening)), 10 - Math.floor(tick / 90));
  }
  world.tick = 900;
  assert.equal(fleetLockSeconds(world, opening), 0);
  world.tick = 500;
  world.fleetState.phase = 1;
  assert.equal(fleetLockSeconds(world, opening), 0);
  assert.equal(advanceFleetOpening(replay, world), true);
  assert.equal(fleetOpeningRate(opening), 1);
  assert.equal(fleetLockSeconds(world, replay.fleetOpening), 0);
  world.tick += 164;
  assert.equal(advanceFleetOpening(replay, world), false);
  assert.equal(replay.fleetOpening.unlockedAt, 500);
  world.tick++;
  advanceFleetOpening(replay, world);
  assert.equal(replay.fleetOpening, null);
}

const sizes = [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 760], [1440, 900], [1920, 1080]];
// At the widest zoom the escape ring must clear both HUD bands, even on a short landscape phone.
for (const [width, height] of [...sizes, [680, 320]]) {
  const camera = new Camera2D();
  camera.resize(width, height);
  const original = camera.hudBottomPad;
  for (const playerSide of ['fleet', 'droplet']) {
    camera.resetForWorld({ playerSide });
    assert.equal(camera.hudBottomPad, original);
    const radius = camera.escapeRadius * camera.minZoom;
    assert.ok(camera.centerY - radius >= camera.hudTopPad, `Top HUD overlaps at ${width}×${height}`);
    assert.ok(camera.centerY + radius <= height - camera.hudBottomPad, `Bottom HUD overlaps at ${width}×${height}`);
  }
}

for (const playerSide of ['droplet', 'fleet']) {
  const fleet = playerSide === 'fleet';
  for (const seed of ['GUIDE0', 'GUIDE1', 'GUIDE2']) {
    const world = createWorld({ playerSide, seed });
    if (fleet) {
      while (!world.fleetState.phase && world.tick < 910) stepWorld(world, updateDropletAI, updateFleetAI);
      assert.ok(world.fleetState.phase);
    }
    for (const [width, height] of sizes) {
      const camera = new Camera2D();
      camera.resize(width, height);
      camera.resetForWorld(world);
      const rect = guideRect(world, camera);
      assert.ok(rect, [playerSide, seed, width]);
      const [x, y, w, h] = [rect.left, rect.top, rect.width, rect.height].map(Math.round);
      assert.ok(Math.hypot(w, h) >= 18);
      const a = camera.screenToWorld(x, y);
      const b = camera.screenToWorld(x + w, y + h);
      const evaluate = fleet ? evaluateBreakoutBox : evaluateKillBox;
      const result = evaluate(world, ...[a.x, a.y, b.x, b.y].map(Math.round));
      assert.ok(result.count > 0 && (!fleet || result.count <= 12), [playerSide, seed, width, result.count]);
    }
  }
}

const guide = new FirstGuide('droplet', true);
const world = createWorld({ seed: 'GUIDE', playerSide: 'droplet' });
assert.equal(guide.message(world).key, 'guideDragTouch');
guide.onBox(0);
assert.equal(guide.message(world), null);
for (const [state, key] of [
  [ShipState.DEEP_SEA_PREP, 'guideBlue'],
  [ShipState.DEEP_SEA_READY, 'guideYellow'],
  [ShipState.AHEAD_FOUR, 'guideRed'],
]) {
  Object.assign(world.ships[0], { state, prepProgress: 0.5 });
  world.tick += 250;
  assert.equal(guide.message(world).key, key);
  world.tick += 250;
  assert.equal(guide.message(world), null);
}
assert.equal(dispatchPlayerAction(world, null, 'D'), false);
assert.equal(skillFailure(world, 'D').key, 'guideEnergy');
assert.equal(dispatchPlayerAction(world, null, 'F'), true);
assert.equal(dispatchPlayerAction(world, null, 'F'), false);
assert.equal(skillFailure(world, 'F').key, 'guideCooldown');

const fleet = createWorld({ seed: 'GUIDE', playerSide: 'fleet' });
const fleetGuide = new FirstGuide('fleet', false);
assert.equal(fleetGuide.message(fleet).key, 'guideWatch');
assert.equal(skillFailure(fleet, 'R').key, 'guideLocked');
fleet.fleetState.phase = 1;
assert.equal(fleetGuide.message(fleet).key, 'guideFleet');
assert.equal(dispatchPlayerAction(fleet, null, 'R'), false);
assert.equal(skillFailure(fleet, 'R').key, 'guideNoBox');
fleetGuide.onBox(0);
assert.equal(fleetGuide.message(fleet).key, 'guideLaunch');
fleet.tick += 241;
assert.equal(fleetGuide.message(fleet).key, 'guideBoost');
console.log('PASS optional guidance: 42 projected selections, per-side tips, skill feedback');

// Each route uses one real 60 Hz world from the first drag to the result.
// Compare the uninterrupted demonstrations and stress the trigger windows
// with a few extra simulation ticks in the gesture cases.
function walkPrelude(battle) {
  const w = battle.world;
  const side = w.playerSide;
  const first = trainingStep(side, 0).firstAction;
  assert.equal(w.tick, 0);
  if (side === 'fleet') {
    const arrival = trainingStep(side, 1);
    assert.equal(arrival.id, 'arrival');
    assert.equal(arrival.pace, 2);
    assert.equal(w.fleetState.phase, 0);
    assert.ok(!issueTrainingOrder(battle, trainingStep(side, first)));
    assert.ok(!dispatchPlayerAction(w, null, 'H'));
    assert.ok(!dispatchPlayerAction(w, null, 'O', -200, -150, 200, 150));
    for (let frames = 0; frames < 1200; frames++) {
      if (advanceTraining(battle, arrival)) break;
      assert.equal(w.fleetState.phase, 0);
      assert.equal(w.fleetState.illuminatedTimer, 0);
      assert.equal(battle.targets.length, 0);
      w.events.length = 0;
    }
    assert.equal(w.tick, w.fleetState.awakeTick);
    assert.equal(w.tick, 900);
    assert.equal(w.fleetState.phase, 1);
    assert.ok(w.stats.destroyed > 0 && w.droplet.trail.length > 1);
    assert.equal(battle.targets.length, 20);
  }
  const before = [w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y];
  const lessonIds = [];
  for (let i = side === 'fleet' ? 2 : 1; i < first; i++) {
    const step = trainingStep(side, i);
    assert.ok(step.tour);
    lessonIds.push(step.id);
    assert.ok(!issueTrainingOrder(battle, step));
    assert.ok(!advanceTraining(battle, step));
  }
  assert.deepEqual(lessonIds, ['status', 'skills', 'optics', 'map', 'zoom', 'pan']);
  assert.deepEqual([w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y], before);
  return first;
}

const originalConfig = JSON.stringify(BATTLE_CFG);
const demoSeconds = { droplet: [], fleet: [] };
for (const side of ['droplet', 'fleet']) {
  const fleet = side === 'fleet';
  const quick = trainingStep(side, 0, true);
  const full = trainingStep(side, 0);
  const ids = Array.from({ length: quick.total }, (_, i) => trainingStep(side, i, true).id);
  assert.equal(quick.total, full.total - 6);
  assert.deepEqual(ids, fleet
    ? ['intro', 'arrival', 'diversion', 'breakout', 'boost', 'brake', 'cloud', 'rescue', 'finish']
    : ['intro', 'row', 'dragon', 'flare', 'chase', 'dash', 'return', 'finish']);
  const spawn = createWorld({ playerSide: side, seed: 'TUT-01' });
  for (const [i, size] of [...sizes, null].entries()) {
    const battle = createTrainingBattle(side);
    const { world: w } = battle;
    assert.equal(w.ships.length, spawn.ships.length);
    assert.equal(w.fleetState.energy, 50);
    assert.equal(w.droplet.energy, spawn.droplet.energy);
    assert.equal(w.cfg.energyRegenPerSec, spawn.cfg.energyRegenPerSec);
    for (const ship of w.ships) {
      const original = spawn.ships[ship.id];
      assert.ok(ship.x === original.x && ship.y === original.y, 'Training moved ship ' + ship.id);
    }
    const events = new Set();
    const camera = new Camera2D();
    const [width, height] = size || sizes[0];
    camera.resize(width, height);
    frameTrainingBattle(camera, w);
    const top = height < 480 ? 170 : 220;
    const bottom = height < 480 ? height : height - 100;
    frameTrainingOverview(camera, top, bottom);
    camera.update(w, 2, w.rng.fx);
    const center = camera.worldToScreen(0, 0);
    const radius = w.cfg.escapeRadius * camera.zoom;
    assert.ok(center.y - radius >= top && center.y + radius <= bottom && 2 * radius <= width);
    frameTrainingBattle(camera, w);
    const inView = r => {
      assert.ok(r.left > 0 && r.left + r.width < width, [side, width]);
      assert.ok(r.top > 110 && r.top + r.height < height - 80, [side, height]);
    };
    assert.notEqual(w.cfg, BATTLE_CFG);
    let targets;
    const first = walkPrelude(battle);
    for (let index = first; index < full.total - 1; index++) {
      const step = trainingStep(side, index);
      let coords;
      if (step.box) frameTrainingBattle(camera, w);
      if (step.box && size) {
        const r = step.id !== 'row' ? trainingGroupRect(battle.targets, camera, true) : guideRect(w, camera, null, true);
        inView(r);
        assert.ok(Math.hypot(r.width, r.height) >= 18);
        assert.equal(trainingBoxSelection(battle, step, [1900, 1900, 2000, 2000]).error, 'guideEmpty');
        const wrong = fleet ? [-200, -150, 200, 150] : [-1000, -710, 1000, -570];
        assert.ok(trainingBoxSelection(battle, step, wrong).error);
        const a = camera.screenToWorld(Math.round(r.left), Math.round(r.top));
        const b = camera.screenToWorld(Math.round(r.left + r.width), Math.round(r.top + r.height));
        const drag = i % 2 ? [b.x, b.y, a.x, a.y] : [a.x, a.y, b.x, b.y];
        const rounded = drag.map(Math.round);
        if (step.id === 'row') {
          const opening = evaluateKillBox(w, ...rounded);
          assert.ok(opening.minX < 0 && opening.maxX > 0 && opening.minY < 0 && opening.maxY > 0);
          assert.ok(Math.max(r.width, r.height) >= 76 && Math.min(r.width, r.height) >= 18);
          assert.equal(opening.gradeKey, 'gradeS_strip');
          assert.equal(trainingBoxSelection(battle, step, [-12, -18, 12, 18]).error, 'trainStrip');
          assert.equal(trainingBoxSelection(battle, step, [630, -285, 1070, -235]).error, 'trainAim');
        }
        if (step.id === 'chase' || step.id === 'return') {
          assert.equal(trainingBoxSelection(battle, step, [-2000, -1000, 2000, 1000]).error, 'trainTight');
        }
        if (step.id === 'breakout') {
          const [a, , , b] = battle.targets;
          assert.deepEqual(trainingBoxSelection(battle, step, [a.x, a.y, b.x, b.y]),
            { error: 'trainMiss', vars: { n: 1 } });
        }
        const selection = trainingBoxSelection(battle, step, step.id !== 'row' ? snapTrainingDrag(battle.targets, camera.zoom, rounded) : rounded);
        assert.ok(selection.coords, [side, width, selection.error]);
        coords = selection.coords;
        if (fleet) {
          const near = camera.screenToWorld(r.left - 6, r.top - 5);
          const cropped = snapTrainingDrag(battle.targets, camera.zoom, [b.x, b.y, near.x, near.y]);
          assert.deepEqual(cropped, selection.coords);
          assert.deepEqual(snapTrainingDrag(battle.targets, camera.zoom, wrong), wrong);
        }
      }
      if (step.id === 'diversion' && i === 1) {
        const [a, b] = [w.ships[0], w.ships[302]];
        coords = trainingBoxSelection(battle, step, [a.x, a.y, b.x, b.y].map(Math.round)).coords;
        assert.ok(coords);
        assert.equal(evaluateBreakoutBox(w, ...coords).count, 12);
      }
      if (step.button && size) {
        for (let k = 0; k < [0, 6, 12][i % 3]; k++) stepWorld(w);
      }
      const decoys = step.id === 'boost'
        ? w.ships.filter(s => s.state === ShipState.DEEP_SEA_PREP && !battle.targets.includes(s)) : [];
      const decoyPrep = decoys.map(s => s.prepProgress);
      const prep = battle.targets.map(s => s.prepProgress);
      if (step.id === 'flare') assert.equal(battle.targets[0].state, ShipState.DEEP_SEA_READY);
      if (step.id === 'dash') assert.equal(battle.targets[0].state, ShipState.AHEAD_FOUR);
      const { tick, stats, droplet } = w;
      const before = [tick, stats.destroyed, droplet.x, droplet.y];
      // No coordinates exercises the same automatic demonstration as "Show me".
      assert.equal(issueTrainingOrder(battle, step, coords), true, [side, step.id, width]);
      assert.deepEqual([w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y], before);
      if (step.id === 'flare') {
        assert.equal(battle.targets[0].prepProgress, 0.86);
        assert.ok(targets.filter(s => s.state !== ShipState.DESTROYED).every(s =>
          s.state === ShipState.DEEP_SEA_PREP && s.deepSeaStallTimer > 0));
      }
      if (step.id === 'boost') {
        const cast = w.events.find(e => e.type === 'overpressure_cast');
        assert.ok(decoys.length && cast && cast.count === 5 + decoys.length && cast.cleansed === 0);
        assert.ok(decoys.every((s, j) => s.prepProgress > decoyPrep[j]));
        const boost = cast.isCrit ? 0.44 : 0.28;
        assert.ok(targets.every((s, j) => Math.abs(s.prepProgress - prep[j] - boost) < 1e-6));
      }
      if (step.id === 'rescue') {
        assert.equal(droplet.snapDash.active, false);
        assert.ok(battle.targets.some(s => s.id === w.fleetState.lastBrake.shipId));
      }
      if (step.id === 'brake') {
        assert.ok(w.fleetState.energy < 5 && !battle.supplied);
        assert.equal(w.fleetState.energyRegenPerSec, spawn.fleetState.energyRegenPerSec);
        const salvo = w.events.find(e => e.type === 'focus_pin_salvo');
        assert.equal(salvo.beams.length, 16);
        assert.ok(droplet.slowTimer > 0 && droplet.slowFactor < 1);
      }
      let advanced = false;
      let frames = 0;
      let seconds = 0;
      let inFlight = false;
      for (; frames < 600 && !advanced; frames++) {
        seconds += 1 / (60 * step.pace);
        advanced = advanceTraining(battle, step);
        if (step.id === 'cloud') {
          const escaped = targets.filter(s => s.state === ShipState.ESCAPED && !s.overGDead).length;
          assert.equal(trainingResult(battle).count, escaped);
          assert.equal(escaped, 0);
          if (!escaped && targets.every(s => s.state === ShipState.AHEAD_FOUR)) inFlight = true;
        }
        if (step.id === 'rescue') assert.equal(advanced, trainingResult(battle).count === 5);
        for (const event of w.events) events.add(event.type);
        w.events.length = 0;
      }
      assert.ok(advanced && !battle.interrupted, [side, step.id, width, 'stuck']);
      if (!size) demoSeconds[side].push(seconds + (step.lastAction ? LESSON_RESULT_SECONDS : LESSON_PAUSE_SECONDS));
      if (step.id === 'cloud') {
        assert.ok(inFlight);
        const cast = w.telemetryHistory.find(e => ['evFleetCloudCage', 'evFleetCritCage'].includes(e.key));
        const impacts = w.telemetryHistory.filter(e => e.key === 'evFleetCloudHit');
        assert.equal(impacts.length, 1);
        assert.ok(cast && impacts[0].tick > cast.tick);
        assert.equal(impacts[0].vars.dur, cast.key === 'evFleetCritCage' ? 5 : 4);
        assert.deepEqual(computeMatchSummary(w).fleetOrders, { maxBoxes: 2, clouds: 1, covered: 1 });
        assert.ok(battle.signalTick && w.tick > battle.signalTick);
        assert.ok(droplet.snapDash.active);
      }
      if (step.id === 'rescue') {
        assert.ok(w.fleetState.lastBrake.savedTick <= w.tick);
        assert.ok(!droplet.snapDash?.active);
      }
      assert.equal(battle.world, w);
      assert.ok(w.tick > tick && stats.destroyed >= before[1]);
      if (step.id === 'row') {
        assert.ok(w.tick - tick >= 270 && stats.destroyed > 0);
        assert.equal(battle.targets.length, 0);
        assert.ok(!events.has('fleet_global_order'));
      }
      if (step.id === 'dragon') {
        assert.ok(events.has('fleet_global_order'));
        const moving = w.ships.filter(s => s.state === ShipState.MANEUVER);
        // Ships on both flanks should have dispersed by the first blue-ring prompt.
        assert.ok(moving.some(s => s.x < spawn.ships[s.id].x - 10));
        assert.ok(moving.some(s => s.x > spawn.ships[s.id].x + 10));
        targets = battle.objective;
        assert.equal(targets.length, 5);
        assert.ok(targets.some(s => s.state === ShipState.DESTROYED));
        assert.ok(targets.some(s => s.state === ShipState.DEEP_SEA_PREP && s.x < 0));
        assert.ok(battle.targets[0].x > 0 && battle.targets[0].state === ShipState.DEEP_SEA_READY);
      }
      if (step.id === 'diversion') {
        const [decoy] = w.fleetState.breakoutBoxes;
        assert.equal(decoy.shipIds.length, i === 1 ? 12 : 20);
        assert.equal(battle.targets.length, 5);
        assert.ok(droplet.y < before[3] && droplet.x < 0);
        assert.ok(battle.targets.every(s => s.x > 0 && !decoy.shipIds.includes(s.id)));
      }
      if (step.id === 'breakout') {
        targets = battle.targets;
        assert.equal(targets.length, 5);
        const { matrixRows, matrixCols } = w.cfg;
        const { col, row } = targets[0];
        assert.ok(col === 0 || col === matrixCols - 1);
        assert.ok(row === 0 || row === matrixRows - targets.length);
        assert.ok(targets.every((s, index) => s === w.ships[s.id] && s.col === col && s.row === row + index));
        assert.deepEqual(new Set(w.fleetState.breakoutBoxes.at(-1).shipIds), new Set(targets.map(s => s.id)));
        assert.equal(w.fleetState.breakoutBoxes.length, 2);
        assert.ok(w.fleetState.breakoutBoxes[0].aliveCount > 0);
        inView(trainingGroupRect(targets, camera));
        assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_PREP && !s.deepSeaStallTimer &&
          s.prepProgress >= 0.06 && s.prepProgress < 0.5));
      }
      if (step.id === 'flare') {
        // Switch only when the nearby pass is complete and one real countdown is urgent.
        const runner = targets.at(-1);
        assert.ok(runner.state === ShipState.DEEP_SEA_READY && runner.readyCountdown > 0 && runner.readyCountdown <= 0.7);
        assert.equal(trainingResult(battle).count, 2);
        assert.ok(targets.slice(0, 2).every(s => s.state === ShipState.DEEP_SEA_PREP && s.deepSeaStallTimer === 0));
      }
      if (step.id === 'chase') {
        assert.equal(targets.at(-1).readyCountdown, 0);
        assert.equal(targets.at(-1).state, ShipState.AHEAD_FOUR);
        assert.equal(droplet.currentTargetId, targets.at(-1).id);
      }
      if (step.id === 'dash') {
        assert.equal(targets.at(-1).state, ShipState.DESTROYED);
        assert.equal(battle.targets.length, 2);
        assert.ok(battle.targets.every(s => s.x < 0));
      }
      if (step.id === 'boost' || step.id === 'brake') {
        const distance = Math.min(...targets.map(s => Math.hypot(s.x - droplet.x, s.y - droplet.y)));
        if (step.id === 'boost') {
          assert.ok(distance > 600 && distance <= 650, 'Q should follow a visible approach');
        } else {
          assert.ok(battle.supplied && w.fleetState.energy >= 50 && w.fleetState.energy < 60);
          if (!size) assert.ok(Math.abs(w.fleetState.energy - 56.755) < 0.001);
          assert.ok(distance > 350 && distance <= 400, 'Space should be prompted near the group');
          assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_READY && s.readyCountdown > 1));
        }
      }
    }
    assert.equal(trainingStep(side, full.total - 1).id, 'finish');
    assert.equal(battle.objective || battle.targets, targets);
    assert.deepEqual(trainingResult(battle), { count: 5, total: 5 });
    assert.ok(events.has(fleet ? 'kamikaze_impact' : 'dragon_overheat'));
  }
}
assert.ok(LESSON_PAUSE_SECONDS >= 0.5);
for (const side of ['fleet', 'droplet']) {
  for (let i = 0; i < trainingStep(side, 0).total; i++) {
    const step = trainingStep(side, i);
    for (const lang of ['zh', 'en']) {
      for (const input of ['mouse', 'trackpad', 'touch']) {
        const { task, action } = lessonCopy(step, side, lang, input);
        if (action) assert.ok(task?.includes(action), [step.id, lang, input, action]);
        else assert.ok(!step.code, step.id);
      }
    }
  }
  const first = trainingStep(side, trainingStep(side, 0).firstAction);
  assert.match(lessonCopy(first, side, 'zh', 'trackpad').task, /左键/);
  assert.match(lessonCopy(first, side, 'en', 'mouse').task, /right mouse button/);
  const touch = lessonCopy(first, side, 'zh', 'touch');
  assert.match(touch.task, /单指/);
  assert.doesNotMatch([touch.q, touch.e, touch.space].join(''), /Q|E|Space/);
}
// Both drills hold for decisions. The pulse lets the near pass finish,
// while the last fleet action must allow for the whole trip to the rim.
for (const side of ['droplet', 'fleet']) {
  const bounds = side === 'fleet'
    ? [[1.5, 2.2], [2.4, 3], [3.5, 5], [3.5, 5], [5, 8], [3, 5]]
    : [[4, 5.5], [5, 7], [3.5, 5], [2, 2.5], [2.5, 3.5], [5, 8]];
  for (const [i, [min, max]] of bounds.entries()) {
    const seconds = demoSeconds[side][i];
    assert.ok(seconds >= min && seconds <= max, [side, i, seconds]);
  }
}

// A valid wide strip may not pay its clear bonus before Dragon. The original
// pause would freeze this run at 25.85 energy, short of the 30 needed to Snap.
const wide = createTrainingBattle('droplet');
for (let i = 1; i <= 6; i++) {
  const step = trainingStep('droplet', i, true);
  const coords = i === 1 ? trainingBoxSelection(wide, step, [-775, -211, 15, -1]).coords : undefined;
  if (i === 1) assert.ok(coords);
  if (step.id === 'dash') assert.ok(wide.world.droplet.energy >= wide.world.cfg.skillCostSnap);
  assert.ok(issueTrainingOrder(wide, step, coords));
  while (!advanceTraining(wide, step)) wide.world.events.length = 0;
  assert.ok(!wide.interrupted);
}
assert.equal(trainingResult(wide).count, 5);

// An unexpected loss of the group cannot hang automatic playback.
const lost = createTrainingBattle('fleet');
const firstBox = trainingStep('fleet', walkPrelude(lost));
assert.ok(issueTrainingOrder(lost, firstBox));
while (!advanceTraining(lost, firstBox)) lost.world.events.length = 0;
const breakout = trainingStep('fleet', firstBox.index + 1);
assert.ok(issueTrainingOrder(lost, breakout));
lost.targets[0].state = ShipState.DESTROYED;
for (let i = 0; i < 600 && !advanceTraining(lost, breakout); i++) lost.world.events.length = 0;
assert.ok(lost.interrupted);
assert.equal(JSON.stringify(BATTLE_CFG), originalConfig);
console.log('PASS continuous training: both sides, 7 layouts and automatic demonstrations');
