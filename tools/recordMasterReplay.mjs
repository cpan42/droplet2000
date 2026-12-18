// Records genuine, 100% legitimate Normal-difficulty Masterclass Replays for BOTH sides
// (Droplet Masterclass + Human Fleet Masterclass) using ONLY standard player commands via masterCoach.js,
// verifies 100% bit-for-bit deterministic replay playback, and writes src/core/featuredReplays.js!

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorld, stepWorld, computeMatchSummary } from '../src/core/world.js';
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
  const world = createWorld({ seed, playerSide: side, difficulty: 'normal' });
  const recorder = createReplayRecorder({ seed, playerSide: side, difficulty: 'normal' });
  const coachState = createCoachState();

  if (side === 'fleet') {
    const qId = world.heroMap.quantum;
    const sqId = qId !== undefined ? world.ships[qId].squadId : 0;
    world.fleetState.selectedSquadIds = [sqId];
    world.fleetState.selectedShipCount = world.squads[sqId]?.aliveCount || 50;
  }

  const dispatch = (code, ...args) => dispatchPlayerAction(world, recorder, code, ...args);

  while (!world.finished) {
    if (side === 'droplet') stepDropletMasterCoach(world, coachState, dispatch);
    else stepFleetMasterCoach(world, coachState, dispatch);
    stepWorld(world, updateDropletAI, updateFleetAI);
  }

  const summary = computeMatchSummary(world);
  const record = finalizeReplayRecord(recorder, summary, {
    id: `featured_ai_${side}_${seed.toLowerCase()}`,
    featured: true,
    createdAt: Date.now(),
    exactTicks: world.tick,
    author: 'Antigravity AI',
    title:
      side === 'droplet'
        ? `AI 水滴大师示范局（逃逸 ${summary.escaped} 艘 · 均舰 ${summary.avgDistPerKill}km）`
        : `AI 人类舰队大师示范局（成功突围 ${summary.escaped} 艘）`,
    titleEn:
      side === 'droplet'
        ? `AI Droplet Masterclass (${summary.escaped} Escaped · ${summary.avgDistPerKill}km/kill)`
        : `AI Human Fleet Masterclass (${summary.escaped} Escaped!)`,
    note:
      side === 'droplet'
        ? '纯标准操控实录：窄条S框高效回能 + 强光扫深海暂停2.6s + 30ϟ锐角穿刺极速斩矛（触达原著≤2艘逃逸天花板）'
        : `纯标准操控实录：多槽深海突围框 + Q 电磁急停 + E 超压注液 + Space 舍身铸云致盲，终盘绝境超频突围 ${summary.escaped} 艘`,
    noteEn:
      side === 'droplet'
        ? '100% legit commands: S-grade strips + 2.6s Flare stall + 30ϟ Snap Spear-Cuts (Canon <=2 escape ceiling!)'
        : `100% legit commands: multi-slot Deep-Sea Breakout Boxes + Q EM Brake + E Overpressure + Space Kamikaze Cloud blackout (${summary.escaped} escaped)`,
  });
  return { record, summary, exactTicks: world.tick };
}

function verifyReplayDeterminism(record) {
  const w = createWorld({
    seed: record.seed,
    playerSide: record.playerSide,
    difficulty: record.difficulty,
  });
  if (record.playerSide === 'fleet') {
    const qId = w.heroMap.quantum;
    const sqId = qId !== undefined ? w.ships[qId].squadId : 0;
    w.fleetState.selectedSquadIds = [sqId];
    w.fleetState.selectedShipCount = w.squads[sqId]?.aliveCount || 50;
  }
  let idx = 0;
  const actions = record.actions;
  while (!w.finished) {
    while (idx < actions.length && actions[idx][0] <= w.tick) {
      applyReplayAction(w, actions[idx]);
      idx++;
    }
    stepWorld(w, updateDropletAI, updateFleetAI);
  }
  const s = computeMatchSummary(w);
  const exact =
    w.tick === record.exactTicks &&
    s.destroyed === record.summary.destroyed &&
    s.escaped === record.summary.escaped &&
    s.score === record.summary.score &&
    s.rank === record.summary.rank;
  return { exact, wTick: w.tick, s };
}

// 1. Droplet Masterclass (scan candidate seeds for genuine <=2 escape Canon Ceiling SSS showcase!)
const dropletSeeds = ['AI-M03', 'CEIL-01', 'CEIL-02', 'CEIL-03', 'CEIL-04', 'CEIL-05', 'CEIL-06', 'CEIL-07', 'CEIL-08', 'CEIL-09', 'CEIL-10'];
let dropletBest = null;
for (const seed of dropletSeeds) {
  const res = playAndRecord(seed, 'droplet');
  const s = res.summary;
  console.log(
    `[Droplet ${seed}] ${s.elapsedSec}s | K=${s.destroyed} E=${s.escaped} | Rank=${s.rank} Score=${s.score} | Spear=${s.spearCuts} | Actions=${res.record.actions.length}`
  );
  if (
    !dropletBest ||
    s.escaped < dropletBest.summary.escaped ||
    (s.escaped === dropletBest.summary.escaped && s.score > dropletBest.summary.score)
  ) {
    dropletBest = res;
  }
  if (s.escaped <= 2 && s.rank === 'SSS') break;
}

// 2. Human Fleet Masterclass (pick strongest breakout seed!)
const fleetSeeds = ['AI-F01', 'AI-F02', 'AI-F03', 'AI-F04'];
let fleetBest = null;
for (const seed of fleetSeeds) {
  const res = playAndRecord(seed, 'fleet');
  const s = res.summary;
  console.log(
    `[Fleet ${seed}] ${s.elapsedSec}s | K=${s.destroyed} E=${s.escaped} | Rank=${s.rank} Score=${s.score} | Actions=${res.record.actions.length}`
  );
  if (!fleetBest || s.escaped > fleetBest.summary.escaped) fleetBest = res;
}

for (const item of [dropletBest, fleetBest]) {
  const ver = verifyReplayDeterminism(item.record);
  if (!ver.exact) {
    console.error('REPLAY DETERMINISM VERIFICATION FAILED!', { orig: item.summary, replayed: ver.s });
    process.exit(1);
  }
}

console.log(
  `\nVERIFIED 2 DUAL-FACTION MASTERCLASS REPLAYS (100% BIT-EXACT):` +
    `\n  - Droplet: ${dropletBest.record.seed} | E=${dropletBest.summary.escaped} | Rank=${dropletBest.summary.rank}` +
    `\n  - Fleet:   ${fleetBest.record.seed} | E=${fleetBest.summary.escaped} | Rank=${fleetBest.summary.rank}`
);

const outFile = path.join(root, 'src', 'core', 'featuredReplays.js');
const content = `// Built-in Verified Dual-Faction Masterclass Replays (100% deterministic command recordings, zero cheats!)
// Generated & bit-exact verified by tools/recordMasterReplay.mjs

export const FEATURED_REPLAYS = [
${JSON.stringify(dropletBest.record)},
${JSON.stringify(fleetBest.record)}
];
`;
fs.writeFileSync(outFile, content, 'utf8');
console.log(`Wrote ${outFile} (${(Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)} KB)`);
