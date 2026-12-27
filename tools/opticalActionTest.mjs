import assert from 'node:assert/strict';
import { BattleRenderer } from '../src/render/renderer.js';
import { readFileSync } from 'node:fs';
import { captureClipPoint, restoreClipPoint } from '../src/core/clipCheckpoints.js';
import { createReplayWorldInstance } from '../src/core/battleReport.js';
import { OpticalAction } from '../src/render/opticalAction.js';
import { Camera2D } from '../src/render/camera.js';
import { createWorld, stepWorld, ShipState } from '../src/core/world.js';
import { applyReplayAction, sanitizeActionArgs } from '../src/core/replay.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { guideRect } from '../src/ui/firstGuide.js';
import { battleClips, collectMoments } from '../src/core/highlights.js';

const dt = 1 / 60;
for (const [width, height] of [[1440, 900], [390, 844]]) {
  const world = createWorld({ seed: 'AUD-001', difficulty: 'normal', playerSide: 'droplet' });
  const camera = new Camera2D();
  camera.resize(width, height);
  camera.resetForWorld(world);
  const fx = new OpticalAction();
  function advance() {
    stepWorld(world, updateDropletAI, updateFleetAI);
    fx.observe(world);
    fx.update(dt);
  }
  while (world.tick < 180) {
    advance();
    assert.ok(!fx.firstImpact);
    world.events.length = 0;
  }
  const r = guideRect(world, camera);
  const [x, y, w, h] = [r.left, r.top, r.width, r.height].map(Math.round);
  const a = camera.screenToWorld(x, y), b = camera.screenToWorld(x + w, y + h);
  applyReplayAction(world, [world.tick, 'B', ...sanitizeActionArgs('B', [a.x, a.y, b.x, b.y])]);
  const box = world.droplet.activeBox;
  const targets = new Set(box.routeQueue);
  fx.commit(box);
  let others = 0, confirmed = 0, accents = 0;
  for (let i = 0; i < 95; i++) {
    advance();
    for (const e of world.events) {
      if (e.type !== 'nuke_kill' || e.isChain) continue;
      if (targets.has(e.shipId)) {
        if (!confirmed++) assert.equal(fx.firstImpact, e);
      } else if (!confirmed) others++;
    }
    if (fx.firstImpact) accents++;
    assert.ok(fx.cuts.length <= 24);
    world.events.length = 0;
  }
  assert.ok(others > 0 && confirmed >= 5);
  assert.equal(accents, 1);
  if (width === 1440) assert.equal(others, 8);
}

const box = { initialCount: 2, routeQueue: [0, 1] };
const d = { prevX: 3, prevY: 0, x: 3, y: 5, activeBox: box };
const impact = { type: 'nuke_kill', tick: 50, x: 3, y: 5, shipId: 0 };
const world = { droplet: d, ships: [{ angle: 0 }, { angle: 1 }], events: [], fleetState: {} };
const fx = new OpticalAction();
fx.commit({ isAuto: true, ...box });
fx.commit({ initialCount: 0 });
assert.equal(fx.used, false);
fx.commit(box);
world.events = [{ ...impact, isChain: true }];
fx.observe(world);
assert.equal(fx.cuts.length, 0);
world.events = [impact, impact];
fx.observe(world);
assert.equal(fx.order.hits, 1);
d.activeBox = { ...box };
fx.commit(d.activeBox);
world.events = [{ type: 'box_assigned', box: d.activeBox }, { ...impact, shipId: 1, isSpearCut: true }];
fx.observe(world);
assert.equal(fx.order, null);
assert.equal(fx.firstImpact, null);
assert.equal(fx.cuts.at(-1).selected, false);
const moments = {};
collectMoments(moments, world);
const [clip] = battleClips(moments, { playerSide: 'droplet', replay: {} }, 700);
assert.deepEqual([clip.tick, clip.x, clip.y], [50, 3, 5]);
fx.update(1);
assert.equal(fx.cuts.length, 0);

// Replay the pursuit leading into the fleet cloud highlight. Use the actual
// command stream so we catch changes to guidance, sampling or hitstop.
const v56 = JSON.parse(readFileSync(new URL('./fixtures/masters-v56.json', import.meta.url), 'utf8'));
const rec = v56.find(r => r.playerSide === 'fleet');
const replay = createReplayWorldInstance(rec);
const optics = new OpticalAction();
const renderer = new BattleRenderer();
const camera = new Camera2D();
camera.resize(1440, 900);
const rect = renderer.getPipRect(camera);
assert.equal(rect.w, rect.h);
let fork;
let next = 0, rawTurns = 0, turns = 0, last, prev, held = 0;
while (replay.tick < 2933) {
  while (rec.actions[next]?.[0] <= replay.tick) applyReplayAction(replay, rec.actions[next++]);
  stepWorld(replay, updateDropletAI, updateFleetAI);
  optics.observe(replay);
  replay.events.length = 0;
  if (replay.tick === 2784 && !fork) fork = captureClipPoint(replay, next);
  const raw = replay.droplet;
  const shown = optics.view(replay).droplet;
  if (replay.tick >= 2784 && replay.tick <= 2932) {
    if (Math.cos(raw.angle - last) < 0) rawTurns++;
    if (Math.cos(shown.angle - prev) < 0) turns++;
    last = raw.angle;
    prev = shown.angle;
    assert.deepEqual(renderer.getPipRect(camera), rect);
    if (replay.tick >= 2791) {
      const target = replay.ships[raw.currentTargetId];
      assert.equal(shown.angle, target.aheadFourAngle);
      assert.ok(Math.hypot(shown.x - raw.x, shown.y - raw.y) <= 1 + Math.hypot(raw.x - raw.prevX, raw.y - raw.prevY));
      if (replay.tick % 4 === 0) {
        assert.equal(shown.trail.at(-1).x, shown.x);
        assert.equal(shown.trail.at(-1).y, shown.y);
        assert.notEqual(shown.trail.at(-1), raw.trail.at(-1));
      }
      held++;
    }
  }
}
assert.ok(held >= 142 && rawTurns > 100);
assert.equal(turns, 1); // the actual turn back onto the escape vector
assert.ok(replay.fleetState.cloudCage);
assert.equal(optics.pose, null);
assert.equal(optics.view(replay).droplet.angle, replay.droplet.angle);
console.log('PASS fixed scope, first manual hits, interruption, highlight anchors and pursuit', rawTurns, '→', turns);

// Fork at the actual lock before either algorithm has steered toward it.
// Use the current pursuit rule in isolation, keeping V5.6 opponent decisions.
const fixed = createReplayWorldInstance(rec);
let cursor = restoreClipPoint(fixed, [fork], 2784);
fixed.precisePursuit = createWorld({ seed: rec.seed, playerSide: 'fleet', difficulty: 'normal' }).precisePursuit;
const lens = new OpticalAction();
const ship = fixed.ships[fixed.droplet.currentTargetId];
assert.equal(ship.state, ShipState.AHEAD_FOUR);
let heading = fixed.droplet.angle;
while (ship.state === ShipState.AHEAD_FOUR && fixed.tick < 2792) {
  while (rec.actions[cursor]?.[0] <= fixed.tick) applyReplayAction(fixed, rec.actions[cursor++]);
  stepWorld(fixed, updateDropletAI, updateFleetAI);
  lens.observe(fixed);
  assert.equal(lens.view(fixed), fixed);
  assert.equal(fixed.droplet.currentTargetId, ship.id);
  assert.ok(Math.cos(fixed.droplet.angle - heading) > 0);
  heading = fixed.droplet.angle;
  fixed.events.length = 0;
}
assert.equal(ship.state, ShipState.DESTROYED);
assert.equal(fixed.tick, 2791);
