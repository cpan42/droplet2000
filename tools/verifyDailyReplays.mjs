// Deterministic 60Hz Daily Battle Replay Verifier
// Fetches pending submissions from /api/internal/pending, replays each DDR1 input log bit-exact
// against src/core/world.js (pure IEEE-754 detMath), rejects built-in masterCoach clones,
// and writes back verified/rejected verdicts to /api/internal/verify-results.
//
// Usage:
//   VERIFY_ADMIN_TOKEN=... node tools/verifyDailyReplays.mjs
//   node tools/verifyDailyReplays.mjs --origin http://127.0.0.1:8791 --token local-dev-token

import { pathToFileURL } from 'node:url';
import {
  ENGINE_VER,
  MATCH_TICKS,
  createWorld,
  stepWorld,
  computeMatchSummary,
} from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import {
  createCoachState,
  stepDropletMasterCoach,
  stepFleetMasterCoach,
} from '../src/ai/masterCoach.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  decodeReplayInput,
  applyReplayAction,
} from '../src/core/replay.js';

const MAX_REPLAY_TICKS = MATCH_TICKS + 600;
const coachFingerprintCache = new Map();

function createStandardWorld(seed, playerSide) {
  const world = createWorld({ seed, playerSide, difficulty: 'normal' });
  if (playerSide === 'fleet') {
    const qId = world.heroMap.quantum;
    const sqId = qId !== undefined ? world.ships[qId].squadId : 0;
    world.fleetState.selectedSquadIds = [sqId];
    world.fleetState.selectedShipCount = world.squads[sqId]?.aliveCount || 50;
  }
  return world;
}

export function getBuiltinCoachActions(seed, playerSide) {
  const key = `${seed}:${playerSide}`;
  if (coachFingerprintCache.has(key)) return coachFingerprintCache.get(key);

  const world = createStandardWorld(seed, playerSide);
  const recorder = createReplayRecorder({ seed, playerSide, difficulty: 'normal' });
  const coachState = createCoachState();
  const dispatch = (code, ...args) => dispatchPlayerAction(world, recorder, code, ...args);
  const stepCoach = playerSide === 'fleet' ? stepFleetMasterCoach : stepDropletMasterCoach;

  while (!world.finished && world.tick < MAX_REPLAY_TICKS) {
    stepCoach(world, coachState, dispatch);
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }

  const actions = recorder.actions || [];
  coachFingerprintCache.set(key, actions);
  return actions;
}

function actionCloseMatch(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a[1] !== b[1]) return false;
  if (Math.abs((a[0] || 0) - (b[0] || 0)) > 12) return false;
  if (a.length !== b.length) return false;
  for (let i = 2; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (typeof va === 'number' && typeof vb === 'number') {
      if (Math.abs(va - vb) > 25) return false;
    } else if (JSON.stringify(va) !== JSON.stringify(vb)) {
      return false;
    }
  }
  return true;
}

export function matchesBuiltinCoach(submittedActions, coachActions) {
  if (!Array.isArray(submittedActions) || !Array.isArray(coachActions)) return false;
  if (coachActions.length < 8 || submittedActions.length < 8) return false;
  if (JSON.stringify(submittedActions) === JSON.stringify(coachActions)) return true;

  // Ordered two-pointer similarity scan (catches clones with 1-2 extra/removed dummy clicks).
  let matched = 0;
  let j = 0;
  for (let i = 0; i < coachActions.length; i++) {
    const ca = coachActions[i];
    while (j < submittedActions.length && submittedActions[j][0] < ca[0] - 12) {
      j++;
    }
    for (let k = j; k < submittedActions.length && submittedActions[k][0] <= ca[0] + 12; k++) {
      if (actionCloseMatch(ca, submittedActions[k])) {
        matched++;
        break;
      }
    }
  }
  const denom = Math.max(1, Math.min(submittedActions.length, coachActions.length));
  return matched / denom >= 0.85;
}

export function verifySingleDailyItem(item, { rejectBuiltinCoach = true } = {}) {
  const id = String(item?.id || '');
  const claimed = item?.claimed || {};

  const rec = decodeReplayInput(item?.replayDdr1);
  if (!rec) {
    return { id, status: 'rejected', error: 'Invalid DDR1 replay payload' };
  }
  if (rec.engineVer !== ENGINE_VER) {
    return { id, status: 'rejected', error: 'Engine version mismatch' };
  }
  if (rec.seed !== item.seed) {
    return { id, status: 'rejected', error: `Seed mismatch: replay=${rec.seed} db=${item.seed}` };
  }
  if (rec.playerSide !== item.playerSide) {
    return { id, status: 'rejected', error: `Side mismatch: replay=${rec.playerSide} db=${item.playerSide}` };
  }
  if ((rec.difficulty || 'normal') !== 'normal') {
    return { id, status: 'rejected', error: `Difficulty mismatch: ${rec.difficulty}` };
  }
  if (!Array.isArray(rec.actions) || rec.actions.length === 0) {
    return { id, status: 'rejected', error: 'Empty replay action log' };
  }

  if (rejectBuiltinCoach) {
    const coachActions = getBuiltinCoachActions(rec.seed, rec.playerSide);
    if (matchesBuiltinCoach(rec.actions, coachActions)) {
      return { id, status: 'rejected', error: 'Matches built-in AI Coach replay' };
    }
  }

  const world = createStandardWorld(rec.seed, rec.playerSide);

  let idx = 0;
  const actions = rec.actions;
  while (!world.finished && world.tick < MAX_REPLAY_TICKS) {
    while (idx < actions.length && actions[idx][0] <= world.tick) {
      applyReplayAction(world, actions[idx]);
      idx++;
    }
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }

  if (!world.finished) {
    return { id, status: 'rejected', error: `Replay did not finish within ${MAX_REPLAY_TICKS} ticks` };
  }

  const s = computeMatchSummary(world);
  const actualOverG = s.overGEscaped || 0;
  if (s.destroyed + s.escaped + actualOverG !== s.totalShips) {
    return { id, status: 'rejected', error: 'Ship conservation violated during replay' };
  }

  const checks = [
    ['rank', claimed.rank, s.rank],
    ['score', claimed.score, s.score],
    ['destroyed', claimed.destroyed, s.destroyed],
    ['escaped', claimed.escaped, s.escaped],
    ['overGEscaped', claimed.overGEscaped ?? 0, actualOverG],
    ['avgDistKm', claimed.avgDistKm ?? 0, s.avgDistPerKill || 0],
    ['elapsedSec', claimed.elapsedSec, s.elapsedSec],
    ['exactTicks', claimed.exactTicks, world.tick],
  ];

  for (const [field, expected, actual] of checks) {
    if (expected !== actual) {
      return {
        id,
        status: 'rejected',
        error: `Mismatch on ${field}: claimed=${expected} actual=${actual}`,
      };
    }
  }

  return { id, status: 'verified', error: '' };
}

function parseCliArgs(argv) {
  const opts = {
    origin: (process.env.SITE_ORIGIN || 'https://droplet2000.com').replace(/\/+$/, ''),
    token: process.env.VERIFY_ADMIN_TOKEN || '',
    limit: 25,
    maxBatches: 4,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--origin' && argv[i + 1]) opts.origin = argv[++i].replace(/\/+$/, '');
    else if (arg === '--token' && argv[i + 1]) opts.token = argv[++i];
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Math.max(1, Math.min(50, Number(argv[++i]) || 25));
    else if (arg === '--max-batches' && argv[i + 1]) opts.maxBatches = Math.max(1, Math.min(20, Number(argv[++i]) || 4));
  }
  return opts;
}

export async function runVerifierBatchLoop({ origin, token, limit = 25, maxBatches = 4 }) {
  if (!token) {
    throw new Error('VERIFY_ADMIN_TOKEN is required');
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  let totalProcessed = 0;
  let totalVerified = 0;
  let totalRejected = 0;
  const startedAt = Date.now();

  for (let batch = 0; batch < maxBatches; batch++) {
    const res = await fetch(`${origin}/api/internal/pending?limit=${limit}`, { headers });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !Array.isArray(data.items)) {
      throw new Error(`Failed to fetch pending items (HTTP ${res.status}): ${data?.error || 'unknown'}`);
    }

    if (data.items.length === 0) {
      if (batch === 0) console.log('No pending Daily Battle replays to verify.');
      break;
    }

    console.log(`Batch ${batch + 1}: verifying ${data.items.length} pending replay(s) from ${origin}...`);
    const results = [];
    for (const item of data.items) {
      const t0 = Date.now();
      const verdict = verifySingleDailyItem(item);
      const ms = Date.now() - t0;
      results.push({ ...verdict, replayHash: item.replayHash, queuedAt: item.queuedAt });
      totalProcessed++;
      if (verdict.status === 'verified') {
        totalVerified++;
        console.log(`  [VERIFIED] ${item.id} (${item.dailyKey} ${item.playerSide} ${item.claimed?.rank} score=${item.claimed?.score}) in ${ms}ms`);
      } else {
        totalRejected++;
        console.log(`  [REJECTED] ${item.id} (${item.dailyKey} ${item.playerSide}): ${verdict.error} (${ms}ms)`);
      }
    }

    const postRes = await fetch(`${origin}/api/internal/verify-results`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ results }),
    });
    const postData = await postRes.json().catch(() => null);
    if (!postRes.ok || !postData?.ok) {
      throw new Error(`Failed to post verification results (HTTP ${postRes.status}): ${postData?.error || 'unknown'}`);
    }
    console.log(`  Updated ${postData.updated} row(s) on server.`);

    if (data.items.length < limit) break;
  }

  const elapsedMs = Date.now() - startedAt;
  console.log(`Verification complete: processed=${totalProcessed}, verified=${totalVerified}, rejected=${totalRejected} (${elapsedMs}ms)`);
  return { totalProcessed, totalVerified, totalRejected, elapsedMs };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  runVerifierBatchLoop(opts).catch((err) => {
    console.error('DAILY REPLAY VERIFIER ERROR:', err?.message || err);
    process.exit(1);
  });
}
