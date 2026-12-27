// Record both master coaches through the same commands used in a live match.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReplayWorldInstance } from '../src/core/battleReport.js';
import { stepWorld, computeMatchSummary } from '../src/core/world.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import {
  createCoachState,
  stepDropletMasterCoach,
} from '../src/ai/masterCoach.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  applyReplayAction,
  finalizeReplayRecord,
} from '../src/core/replay.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// The curated Twin Lights rescue still works under the unchanged Fleet-side
// rules. Reissue its original player inputs and verify the entire new recording.
const twinLights = JSON.parse(fs.readFileSync(new URL('./fixtures/masters-v57.json', import.meta.url)))
  .find(rec => rec.playerSide === 'fleet');

function playAndRecord(seed, side, inputs = []) {
  let next = 0;
  const world = createReplayWorldInstance({ seed, playerSide: side, difficulty: 'normal' });
  const recorder = createReplayRecorder({ seed, playerSide: side, difficulty: 'normal' });
  const coachState = createCoachState();

  const dispatch = (code, ...args) => dispatchPlayerAction(world, recorder, code, ...args);

  while (!world.finished) {
    if (side === 'droplet') stepDropletMasterCoach(world, coachState, dispatch);
    while (inputs[next]?.[0] === world.tick) dispatch(...inputs[next++].slice(1));
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }

  assert.equal(next, inputs.length);
  const summary = computeMatchSummary(world);
  return finalizeReplayRecord(recorder, summary, {
    id: `featured_ai_${side}_${seed.toLowerCase()}`,
    featured: true,
    createdAt: Date.now(),
    exactTicks: world.tick,
    author: 'AI Coach',
    title:
      side === 'droplet'
        ? `AI 水滴大师示范局（歼灭 ${summary.destroyed} 艘 · 零逃逸）`
        : `AI 人类舰队大师示范局（突围 ${summary.escaped} 艘 · 两点微光）`,
    titleEn:
      side === 'droplet'
        ? `AI Droplet Masterclass (${summary.destroyed} destroyed · no escapes)`
        : `AI Fleet Masterclass (${summary.escaped} escaped · Twin Lights)`,
  });
}

function verifyReplayDeterminism(record) {
  const w = createReplayWorldInstance(record);
  let idx = 0;
  const actions = record.actions;
  while (!w.finished) {
    while (idx < actions.length && actions[idx][0] <= w.tick) {
      applyReplayAction(w, actions[idx]);
      idx++;
    }
    stepWorld(w, updateDropletAI, updateFleetAI);
    w.events.length = 0;
  }
  const s = computeMatchSummary(w);
  assert.equal(idx, actions.length);
  assert.equal(w.tick, record.exactTicks);
  for (const key of Object.keys(record.summary)) {
    assert.equal(s[key], record.summary[key], record.seed + ' ' + key);
  }
  assert.equal(s.rank, 'SSS');
  if (record.playerSide === 'droplet') {
    assert.ok(w.fleetState.flanked, 'Show the opening flank in the Droplet demonstration');
    assert.equal(s.destroyed, 2000, 'Choose a clean sweep for the Droplet demonstration');
    assert.equal(s.escaped, 0);
  } else {
    assert.ok(s.survivorPair && s.escaped >= 200, 'Choose a 200+ ship breakout including both Twin Lights ships');
  }
  console.log(record.seed, w.tick, record.summary, s.savedFlagships, actions.length, 'actions');
}

// Pin the selected openings. If the tactics stop working, choose new seeds
// and verify both examples before replacing either recording.
const droplet = playAndRecord('AUD-015', 'droplet');
const fleet = playAndRecord(twinLights.seed, 'fleet', twinLights.actions);
for (const record of [droplet, fleet]) verifyReplayDeterminism(record);

const outFile = path.join(root, 'src', 'core', 'featuredReplays.js');
const content = `// Built-in Verified Dual-Faction Masterclass Replays (100% deterministic command recordings, zero cheats!)
// Generated & bit-exact verified by tools/recordMasterReplay.mjs

export const FEATURED_REPLAYS = [
${JSON.stringify(droplet)},
${JSON.stringify(fleet)}
];
`;
fs.writeFileSync(outFile, content, 'utf8');
console.log(`Wrote ${outFile} (${(Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)} KB)`);
