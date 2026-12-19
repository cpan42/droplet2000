// Same inputs, same ship and same attack as the live fleet drill comparison.
import assert from 'node:assert/strict';
import { createReplayWorldInstance } from '../src/core/battleReport.js';
import { brakeTarget, ShipState, stepWorld } from '../src/core/world.js';
import { applyReplayAction, sanitizeActionArgs, isLegacyReplay } from '../src/core/replay.js';
import { collectMoments, battleClips } from '../src/core/highlights.js';
import { createCoachState, stepFleetMasterCoach } from '../src/ai/masterCoach.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';

function exercise(engineVer, press, expected) {
  const record = { seed: 'AUD-025', playerSide: 'fleet', engineVer };
  assert.equal(isLegacyReplay(record), false);
  const w = createReplayWorldInstance(record);
  const coach = createCoachState();
  const target = w.ships[117];
  const moments = {};
  const dispatch = (code, ...args) =>
    code !== 'H' && applyReplayAction(w, [w.tick, code, ...sanitizeActionArgs(code, args)]);
  while (w.tick < 6700) {
    stepFleetMasterCoach(w, coach, dispatch);
    if (w.tick === 6502) assert.equal(brakeTarget(w), null);
    if (w.tick === 6503 && engineVer === 'V5.4') {
      assert.equal(brakeTarget(w).ship, target);
      const f = w.fleetState;
      const energy = f.energy;
      f.energy = 29;
      assert.equal(brakeTarget(w), null);
      f.energy = energy;
      target.overGDead = true;
      assert.notEqual(brakeTarget(w)?.ship, target);
      target.overGDead = false;
    }
    if (w.tick === press) {
      const energy = w.fleetState.energy;
      assert.ok(w.droplet.snapDash.active);
      assert.ok(applyReplayAction(w, [w.tick, 'H']));
      assert.equal(w.fleetState.pinSkillCd, 7);
      assert.equal(w.fleetState.energy, energy - 30);
      assert.equal(brakeTarget(w), null);
      assert.equal(w.droplet.snapDash.active, engineVer === 'V5.3');
      assert.equal(w.fleetState.lastBrake?.savedTick, undefined);
    }
    stepWorld(w, updateDropletAI, updateFleetAI);
    collectMoments(moments, w);
    w.events.length = 0;
  }
  assert.equal(target.state, expected);
  const clips = battleClips(moments, w, w.tick);
  const rescue = clips.find((c) => c.kind === 'rescue');
  if (expected === ShipState.ESCAPED) {
    assert.equal(rescue.shipId, target.id);
    assert.equal(rescue.brakeTick, press);
    assert.ok(rescue.start < press && rescue.tick > press);
  } else assert.equal(rescue, undefined);
}
exercise('V5.3', 6533, ShipState.DESTROYED);
exercise('V5.4', 6503, ShipState.ESCAPED);
exercise('V5.4', 6533, ShipState.ESCAPED);
exercise('V5.4', 6540, ShipState.DESTROYED);
console.log('PASS precision brake: early warning, legacy replay, confirmed rescue and failed pursuit');
