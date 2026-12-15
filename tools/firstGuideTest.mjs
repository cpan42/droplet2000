import {
  LESSON_PAUSE_SECONDS, LESSON_RESULT_SECONDS, trainingStep, createTrainingBattle, issueTrainingOrder, advanceTraining,
  trainingBoxSelection, frameTrainingOverview, frameTrainingBattle, trainingGroupRect, trainingResult, snapTrainingDrag,
} from '../src/ui/training.js';
import assert from 'node:assert/strict';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { dispatchPlayerAction } from '../src/core/replay.js';
import { BATTLE_CFG, createWorld, stepWorld, ShipState, evaluateBreakoutBox, evaluateKillBox } from '../src/core/world.js';
import { fleetLockSeconds } from '../src/render/fleetOpening.js';
import { Camera2D } from '../src/render/camera.js';
import { FirstGuide, guideRect, skillFailure } from '../src/ui/firstGuide.js';

// The retinal clock and skill labels count down in real seconds during live play.
{
  const world = createWorld({ playerSide: 'fleet', seed: 'CLOCK' });
  const opening = { unlockedAt: null };
  assert.equal(fleetLockSeconds(world, null), 15);
  for (let tick = 0; tick < 900; tick++) {
    world.tick = tick;
    assert.equal(Math.ceil(fleetLockSeconds(world, opening)), 10 - Math.floor(tick / 90));
  }
  world.tick = 900;
  assert.equal(fleetLockSeconds(world, opening), 0);
  world.tick = 500;
  world.fleetState.phase = 1;
  assert.equal(fleetLockSeconds(world, opening), 0);
}

const sizes = [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 760], [1440, 900], [1920, 1080]];
// At the widest zoom the escape ring must clear both HUD bands, even on a short landscape phone.
for (const [width, height] of [...sizes, [680, 320]]) {
  const camera = new Camera2D();
  camera.resize(width, height);
  const radius = camera.escapeRadius * camera.minZoom;
  assert.ok(camera.centerY - radius >= camera.hudTopPad, `Top HUD overlaps at ${width}×${height}`);
  assert.ok(camera.centerY + radius <= height - camera.hudBottomPad, `Bottom HUD overlaps at ${width}×${height}`);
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
    assert.equal(battle.targets.length, 5);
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
  const spawn = createWorld({ playerSide: side, seed: 'TUT-01' });
  for (const [i, size] of [...sizes, null].entries()) {
    const battle = createTrainingBattle(side);
    const { world: w } = battle;
    assert.equal(w.ships.length, spawn.ships.length);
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
    for (let index = first; index < first + 4; index++) {
      const step = trainingStep(side, index);
      let coords;
      if (step.box && size) {
        const r = fleet ? trainingGroupRect(battle.targets, camera, true) : guideRect(w, camera, null, true);
        inView(r);
        assert.ok(Math.hypot(r.width, r.height) >= 18);
        assert.equal(trainingBoxSelection(battle, step, [1900, 1900, 2000, 2000]).error, 'guideEmpty');
        const wrong = fleet ? [-200, -150, 200, 150] : [-1000, -710, 1000, -570];
        assert.ok(trainingBoxSelection(battle, step, wrong).error);
        const a = camera.screenToWorld(Math.round(r.left), Math.round(r.top));
        const b = camera.screenToWorld(Math.round(r.left + r.width), Math.round(r.top + r.height));
        const drag = i % 2 ? [b.x, b.y, a.x, a.y] : [a.x, a.y, b.x, b.y];
        const selection = trainingBoxSelection(battle, step, drag.map(Math.round));
        assert.ok(selection.coords, [side, width, selection.error]);
        coords = selection.coords;
        if (fleet) {
          const near = camera.screenToWorld(r.left - 6, r.top - 5);
          const cropped = snapTrainingDrag(battle.targets, camera.zoom, [b.x, b.y, near.x, near.y]);
          assert.deepEqual(cropped, selection.coords);
          assert.deepEqual(snapTrainingDrag(battle.targets, camera.zoom, wrong), wrong);
        }
      }
      if (step.button && size) {
        for (let k = 0; k < [0, 6, 12][i % 3]; k++) stepWorld(w);
      }
      const prep = battle.targets.map(s => s.prepProgress);
      const { tick, stats, droplet } = w;
      const before = [tick, stats.destroyed, droplet.x, droplet.y];
      // No coordinates exercises the same automatic demonstration as "Show me".
      assert.equal(issueTrainingOrder(battle, step, coords), true, [side, step.id, width]);
      assert.deepEqual([w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y], before);
      if (step.id === 'flare') assert.ok(targets.every((s, j) => s.deepSeaStallTimer > 0 &&
        Math.abs(s.prepProgress - prep[j] + w.cfg.flareDeepSeaSetback) < 1e-6));
      if (step.id === 'boost') {
        const cast = w.events.find(e => e.type === 'overpressure_cast');
        assert.ok(cast && cast.count === 5 && cast.cleansed === 0);
        const boost = cast.isCrit ? 0.44 : 0.28;
        assert.ok(targets.every((s, j) => Math.abs(s.prepProgress - prep[j] - boost) < 1e-6));
      }
      if (step.id === 'brake') {
        const salvo = w.events.find(e => e.type === 'focus_pin_salvo');
        assert.equal(salvo.beams.length, 16);
        assert.ok(droplet.slowTimer > 0 && droplet.slowFactor < 1);
      }
      let advanced = false;
      let frames = 0;
      for (; frames < 600 && !advanced; frames++) {
        advanced = advanceTraining(battle, step);
        for (const event of w.events) events.add(event.type);
        w.events.length = 0;
      }
      assert.ok(advanced && !battle.interrupted, [side, step.id, width, 'stuck']);
      if (!size) demoSeconds[side].push(frames / (60 * step.pace) + (step.lastAction ? LESSON_RESULT_SECONDS : LESSON_PAUSE_SECONDS));
      if (step.lastAction) {
        assert.ok(battle.signalTick && w.tick > battle.signalTick);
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
      }
      if (step.id === 'dragon' || step.id === 'breakout') {
        targets = battle.targets;
        assert.equal(targets.length, 5);
        const { matrixRows, matrixCols } = w.cfg;
        const { col, row } = targets[0];
        assert.ok(col === 0 || col === matrixCols - 1);
        assert.ok(row === 0 || row === matrixRows - targets.length);
        assert.ok(targets.every((s, index) => s === w.ships[s.id] && s.col === col && s.row === row + index));
        assert.deepEqual(new Set(w.fleetState.breakoutBoxes[0].shipIds), new Set(targets.map(s => s.id)));
        assert.equal(w.ships.filter(s => s.state === ShipState.DEEP_SEA_PREP).length, 5);
        inView(trainingGroupRect(targets, camera));
        assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_PREP && !s.deepSeaStallTimer &&
          s.prepProgress >= (fleet ? 0.32 : 0.4) && s.prepProgress < 0.5));
      }
      if (step.id === 'flare') {
        // Scattering ships can cross the box, but the preparing group must be first.
        assert.deepEqual(new Set(droplet.activeBox.routeQueue.slice(0, targets.length)), new Set(targets.map(s => s.id)));
      }
      if (step.id === 'boost' || step.id === 'brake') {
        const distance = Math.min(...targets.map(s => Math.hypot(s.x - droplet.x, s.y - droplet.y)));
        if (step.id === 'boost') {
          assert.ok(distance > 600 && distance <= 650, 'Q should follow a visible approach');
        } else {
          assert.ok(distance > 350 && distance <= 400, 'Space should be prompted near the group');
          assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_READY && s.readyCountdown > 1));
        }
      }
    }
    assert.equal(trainingStep(side, first + 4).id, 'finish');
    assert.equal(battle.targets, targets);
    assert.deepEqual(trainingResult(battle), { count: 5, total: 5 });
    assert.ok(events.has(fleet ? 'kamikaze_impact' : 'dragon_overheat'));
  }
}
assert.ok(LESSON_PAUSE_SECONDS >= 0.5);
for (const [i, seconds] of demoSeconds.droplet.entries()) {
  assert.ok(i === 3 ? seconds >= 6 && seconds <= 7 : seconds >= 3.5 && seconds <= 5.5);
  assert.ok(Math.abs(seconds - demoSeconds.fleet[i]) < 0.5, 'Training cadence differs at action ' + (i + 1));
}
// An unexpected loss of the group cannot hang automatic playback.
const lost = createTrainingBattle('fleet');
const breakout = trainingStep('fleet', walkPrelude(lost));
assert.ok(issueTrainingOrder(lost, breakout));
lost.targets[0].state = ShipState.DESTROYED;
for (let i = 0; i < 600 && !advanceTraining(lost, breakout); i++) lost.world.events.length = 0;
assert.ok(lost.interrupted);
assert.equal(JSON.stringify(BATTLE_CFG), originalConfig);
console.log('PASS continuous training: both sides, 7 layouts and automatic demonstrations');
