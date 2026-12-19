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
  stepFleetMasterCoach,
} from '../src/ai/masterCoach.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  applyReplayAction,
  finalizeReplayRecord,
} from '../src/core/replay.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function playAndRecord(seed, side) {
  const world = createReplayWorldInstance({ seed, playerSide: side, difficulty: 'normal' });
  const recorder = createReplayRecorder({ seed, playerSide: side, difficulty: 'normal' });
  const coachState = createCoachState();

  const dispatch = (code, ...args) => dispatchPlayerAction(world, recorder, code, ...args);

  while (!world.finished) {
    if (side === 'droplet') stepDropletMasterCoach(world, coachState, dispatch);
    else stepFleetMasterCoach(world, coachState, dispatch);
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }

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
    note: side === 'droplet'
      ? '用窄条框沿列清扫，强光压制注液，再用锐角穿刺截击前进四。'
      : '分散突围框，掩护量子号和青铜时代号同局突围。',
    noteEn: side === 'droplet'
      ? 'Sweep narrow strips, stall Deep Sea with a flare and intercept Ahead Four ships with Snap.'
      : 'Spread breakout boxes across the fleet to cover the escape of Quantum and Bronze Age.',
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
    assert.equal(s.destroyed, 2000, 'Choose a clean sweep for the Droplet demonstration');
    assert.equal(s.escaped, 0);
  } else {
    assert.ok(s.survivorPair && s.escaped >= 200, 'Choose a 200+ ship breakout including both Twin Lights ships');
  }
  console.log(record.seed, w.tick, record.summary, s.savedFlagships, actions.length, 'actions');
}

// Pin the selected openings. If the tactics stop working, choose new seeds
// and verify both examples before replacing either recording.
const droplet = playAndRecord('AI-M002', 'droplet');
const fleet = playAndRecord('AI-F1106', 'fleet');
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
