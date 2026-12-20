import { createWorld, stepWorld, computeMatchSummary } from './world.js';
import { applyReplayAction } from './replay.js';
import { updateDropletAI } from '../ai/dropletAI.js';
import { updateFleetAI } from '../ai/fleetAI.js';
import { ClipCheckpoints } from './clipCheckpoints.js';
import { collectMoments, battleClips } from './highlights.js';

export function createReplayWorldInstance(rec) {
  const w = createWorld({
    seed: rec.seed,
    engineVer: rec.engineVer,
    playerSide: rec.playerSide,
    difficulty: rec.difficulty,
  });
  if (rec.playerSide === 'fleet') {
    if (rec.legacyHud4 && rec.engineVer === 'V5.6') w.legacyHud4 = true;
    const qId = w.heroMap.quantum;
    const sqId = qId !== undefined ? w.ships[qId].squadId : 0;
    w.fleetState.selectedSquadIds = [sqId];
    w.fleetState.selectedShipCount = w.squads[sqId]?.aliveCount || 50;
  }
  return w;
}

// Old saves and imports only carry inputs. Re-simulate privately, yielding to
// the UI between batches. Never enter the live game's finish or scoring flow.
export async function rebuildBattleReport(rec, onProgress, signal) {
  const w = createReplayWorldInstance(rec);
  const moments = {};
  const checkpoints = new ClipCheckpoints();
  let index = 0;
  while (!w.finished) {
    if (signal?.aborted) return null;
    const deadline = performance.now() + 12;
    do {
      while (index < rec.actions.length && rec.actions[index][0] <= w.tick) {
        applyReplayAction(w, rec.actions[index++]);
      }
      stepWorld(w, updateDropletAI, updateFleetAI);
      collectMoments(moments, w);
      w.events.length = 0;
      checkpoints.observe(w, moments, index);
    } while (!w.finished && performance.now() < deadline);
    if (!w.finished) {
      onProgress(Math.min(99, Math.floor(100 * w.tick / (rec.exactTicks || rec.totalTicks || 18000))));
      if (signal) await new Promise(resolve => setTimeout(resolve, 0)); // Only yield on the UI thread.
    }
  }
  const summary = computeMatchSummary(w, rec.summary?.scoreVersion ?? 1);
  for (const key of ['score', 'rank', 'destroyed', 'escaped', 'overGEscaped', 'totalDistance']) {
    if (rec.summary?.[key] != null && rec.summary[key] !== summary[key]) {
      throw new Error('Replay result differs from saved battle');
    }
  }
  const clips = battleClips(moments, summary, w.tick);
  return { summary, clips, checkpoints: checkpoints.forClips(clips) };
}
