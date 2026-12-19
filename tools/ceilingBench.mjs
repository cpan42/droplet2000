import { pathToFileURL } from 'node:url';
// One-True-Standard Escalating Ceiling Benchmark (V2.10)
// Measures 8 personas across 10 diverse 360° seeds:
//   Droplet: AFK, Casual (~10 APM), Skilled (~25 APM), MasterCoach (~60 APM)
//   Fleet:   AFK, Casual, Skilled, MasterCoach

import {
  createWorld,
  stepWorld,
  computeMatchSummary,
  ShipState,
  setDropletKillBox,
  quickInterceptAt,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
  getActiveBreakoutBoxes,
  setFleetBreakoutBox,
  commandFleetFocusPin,
  commandFleetOverpressure,
  commandFleetCloudCage,
} from '../src/core/world.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { createCoachState, stepDropletMasterCoach, stepFleetMasterCoach } from '../src/ai/masterCoach.js';
import { applyReplayAction, sanitizeActionArgs } from '../src/core/replay.js';

const SEEDS = ['CEIL01', 'CEIL02', 'CEIL03', 'CEIL04', 'CEIL05', 'CEIL06', 'CEIL07', 'CEIL08', 'AI-M03', 'DF-2208'];

function getSqFocus(world, sq) {
  if (sq.aliveCount >= 14) return { x: sq.cx, y: sq.cy };
  let best = null, bestD = Infinity;
  for (let i = 0; i < sq.shipIds.length; i++) {
    const s = world.ships[sq.shipIds[i]];
    if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    const d = Math.hypot(s.x - world.droplet.x, s.y - world.droplet.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { x: best.x, y: best.y } : { x: sq.cx, y: sq.cy };
}

function runDropletCasual(world) {
  if (world.tick % 360 !== 0) return; // ~10 APM relaxed human!
  const { droplet, ships, squads, cfg, rng } = world;
  if (droplet.flareCd <= 0 && droplet.energy >= 45 && droplet.slowTimer > 1.0) commandDropletFlareSkill(world);
  // 45% chance to react to an active Ahead-Four
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.AHEAD_FOUR && s.aheadFourTimer > 1.8 && s.aheadFourTimer < cfg.aheadFourEscapeDuration - 1.4) {
      if (rng.logic.chance(0.45)) {
        quickInterceptAt(world, s.x, s.y);
        if (Math.hypot(s.x - droplet.x, s.y - droplet.y) > 700 && droplet.energy >= cfg.skillCostSnap + 10) commandDropletSnapSkill(world);
        return;
      }
      break;
    }
  }
  // Draw medium/wide A/B box on densest nearby squad
  let bestSq = null, bestSc = -Infinity;
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const sc = sq.aliveCount * 10 - Math.hypot(sq.cx - droplet.x, sq.cy - droplet.y) * 0.22;
    if (sc > bestSc) { bestSc = sc; bestSq = sq; }
  }
  if (bestSq) {
    const pt = getSqFocus(world, bestSq);
    setDropletKillBox(world, pt.x - 270, pt.y - 190, pt.x + 270, pt.y + 190, false);
  }
}

function runDropletSkilled(world) {
  if (world.tick % 120 !== 0) return; // ~25-30 APM strong human!
  const { droplet, ships, squads, cfg } = world;
  let urgentA4 = null, urgentD = Infinity, visDS = null, maxP = 0, dsCount = 0;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.AHEAD_FOUR) {
      const tl = cfg.aheadFourEscapeDuration - s.aheadFourTimer;
      const d = Math.hypot(s.x - droplet.x, s.y - droplet.y);
      if (tl > 1.0 && d < urgentD) { urgentD = d; urgentA4 = s; }
    } else if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
      if (droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress > 0.55) {
        dsCount++;
        const p = s.state === ShipState.DEEP_SEA_READY ? 1.5 : s.prepProgress;
        if (p > maxP) { maxP = p; visDS = s; }
      }
    }
  }
  if (droplet.flareCd <= 0 && droplet.energy >= cfg.skillCostFlare && (dsCount >= 6 || droplet.slowTimer > 1.0)) {
    commandDropletFlareSkill(world);
  }
  if (urgentA4 && urgentA4.aheadFourTimer >= 0.9) {
    setDropletKillBox(world, urgentA4.x - 170, urgentA4.y - 170, urgentA4.x + 170, urgentA4.y + 170, false);
    if (urgentD > 500 && droplet.energy >= cfg.skillCostSnap) commandDropletSnapSkill(world);
    return;
  }
  if (visDS && (visDS.state === ShipState.DEEP_SEA_READY || maxP > 0.62)) {
    setDropletKillBox(world, visDS.x - 180, visDS.y - 140, visDS.x + 180, visDS.y + 140, false);
    if (Math.hypot(visDS.x - droplet.x, visDS.y - droplet.y) > 800 && droplet.energy >= cfg.skillCostSnap + 15) commandDropletSnapSkill(world);
    return;
  }
  if (!droplet.activeBox || droplet.activeBox.isAuto || droplet.activeBox.remainingCount <= 2 || world.tick % 240 === 0) {
    let bestSq = null, bestSc = -Infinity;
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (sq.aliveCount === 0) continue;
      const sc = sq.aliveCount * 15 - Math.hypot(sq.cx - droplet.x, sq.cy - droplet.y) * 0.18 + (sq.prepCount + sq.readyCount) * 28;
      if (sc > bestSc) { bestSc = sc; bestSq = sq; }
    }
    if (bestSq) {
      const pt = getSqFocus(world, bestSq);
      if (bestSq.aliveCount >= 22) setDropletKillBox(world, pt.x - 320, pt.y - 68, pt.x + 320, pt.y + 68, false);
      else setDropletKillBox(world, pt.x - 185, pt.y - 135, pt.x + 185, pt.y + 135, false);
    }
  }
}

function runFleetCasual(world) {
  if (world.tick % 240 !== 0) return; // ~15 APM relaxed human (draws medium boxes, occasionally uses Q/E)
  const { droplet, squads, fleetState, rng } = world;
  if (fleetState.phase === 0) return;
  const active = getActiveBreakoutBoxes(world);
  if (fleetState.pinSkillCd <= 0 && fleetState.energy >= 30 && active.length > 0 && rng.logic.chance(0.45)) commandFleetFocusPin(world);
  if (fleetState.overpressSkillCd <= 0 && fleetState.energy >= 35 && active.length > 0 && rng.logic.chance(0.45)) commandFleetOverpressure(world);
  if (active.filter((b) => !b.isAuto).length < 2) {
    const cands = squads.filter((q) => q.aliveCount >= 5 && q.prepCount === 0 && q.readyCount === 0);
    if (cands.length > 0) {
      cands.sort((a, b) => Math.hypot(b.cx - droplet.x, b.cy - droplet.y) - Math.hypot(a.cx - droplet.x, a.cy - droplet.y));
      const pick = cands[Math.min(cands.length - 1, Math.floor(rng.logic.next() * Math.min(5, cands.length)))];
      setFleetBreakoutBox(world, pick.cx - 210, pick.cy - 170, pick.cx + 210, pick.cy + 170, false);
    }
  }
}

function runFleetSkilled(world) {
  if (world.tick % 90 !== 0) return; // ~25 APM engaged human (3 tight S/A boxes + Q EM Brake + E Overpressure + Space Blackout)
  const { droplet, squads, fleetState, cfg } = world;
  if (fleetState.phase === 0) return;
  const active = getActiveBreakoutBoxes(world);
  if (fleetState.cageSkillCd <= 0 && fleetState.energy >= 50 && !fleetState.cloudCage && active.length >= 2) {
    commandFleetCloudCage(world);
  } else if (fleetState.overpressSkillCd <= 0 && fleetState.energy >= 35 && active.length >= 2) {
    commandFleetOverpressure(world);
  } else if (fleetState.pinSkillCd <= 0 && fleetState.energy >= 30 && droplet.slowTimer <= 0.4 && active.length > 0) {
    commandFleetFocusPin(world);
  }
  const maxSlots = fleetState.endgameClimaxTriggered ? cfg.deepSeaSlots + 1 : cfg.deepSeaSlots;
  const minAlive = fleetState.endgameClimaxTriggered ? 1 : 4;
  if (active.filter((b) => !b.isAuto).length < maxSlots) {
    let bestSq = null;
    let bestSc = -Infinity;
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (sq.aliveCount < minAlive || sq.prepCount > 0 || sq.readyCount > 0) continue;
      const d = Math.hypot(sq.cx - droplet.x, sq.cy - droplet.y);
      if (d < 980) continue;
      let minSep = 4000;
      for (let k = 0; k < active.length; k++) {
        const sep = Math.hypot(sq.cx - active[k].cx, sq.cy - active[k].cy);
        if (sep < minSep) minSep = sep;
      }
      const sc = d * 0.7 + (active.length > 0 ? minSep * 0.85 : 0);
      if (sc > bestSc) { bestSc = sc; bestSq = sq; }
    }
    if (bestSq) {
      setFleetBreakoutBox(world, bestSq.cx - 135, bestSq.cy - 110, bestSq.cx + 135, bestSq.cy + 110, false);
    }
  }
}

export function runOne(seed, mode, { engineVer, observe } = {}) {
  const side = mode.startsWith('fleet') ? 'fleet' : 'droplet';
  const w = createWorld({ seed, engineVer, playerSide: side, difficulty: 'normal' });
  const coachState = createCoachState();
  const dispatch = (code, ...args) => applyReplayAction(w, [w.tick, code, ...sanitizeActionArgs(code, args)]);

  while (!w.finished) {
    if (mode === 'droplet:casual') runDropletCasual(w);
    else if (mode === 'droplet:skilled') runDropletSkilled(w);
    else if (mode === 'droplet:master') stepDropletMasterCoach(w, coachState, dispatch);
    else if (mode === 'fleet:casual') runFleetCasual(w);
    else if (mode === 'fleet:skilled') runFleetSkilled(w);
    else if (mode === 'fleet:master') stepFleetMasterCoach(w, coachState, dispatch);
    stepWorld(w, updateDropletAI, updateFleetAI);
    observe?.(w);
    w.events.length = 0;
  }
  return computeMatchSummary(w);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

function main() {
  const fleetOnly = process.argv.includes('--fleet');
  const modes = fleetOnly
    ? ['fleet:afk', 'fleet:casual', 'fleet:skilled', 'fleet:master']
    : ['droplet:afk', 'droplet:casual', 'droplet:skilled', 'droplet:master', 'fleet:afk', 'fleet:casual', 'fleet:skilled', 'fleet:master'];
  console.log('Mode              | Time  | Kills(%)       | Esc avg (min-max) | <=2 | AvgKm | Score | Ranks');
  for (const mode of modes) {
    const list = SEEDS.map((s) => runOne(s, mode));
    const avg = (fn) => list.reduce((a, b) => a + fn(b), 0) / list.length;
    const escs = list.map((r) => r.escaped);
    const le2 = escs.filter((e) => e <= 2).length;
    const ranks = {};
    for (const r of list) ranks[r.rank] = (ranks[r.rank] || 0) + 1;
    const rankStr = Object.entries(ranks).map(([k, v]) => `${k}:${v}`).join(' ');
    console.log(
      `${mode.padEnd(17)} | ${Math.round(avg((r) => r.elapsedSec)).toString().padStart(3)}s  | ${Math.round(avg((r) => r.destroyed)).toString().padStart(4)}(${(avg((r) => r.destroyed) / 20).toFixed(1).padStart(4)}%) | ${avg((r) => r.escaped).toFixed(1).padStart(5)} (${String(Math.min(...escs)).padStart(2)}-${String(Math.max(...escs)).padEnd(3)})   | ${String(le2).padStart(2)}/10 | ${Math.round(avg((r) => r.avgDistPerKill)).toString().padStart(3)}km | ${Math.round(avg((r) => r.score)).toString().padStart(5)} | ${rankStr}`
    );
  }
}
