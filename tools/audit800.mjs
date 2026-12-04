// Full-Scale 800-Match (8 Profiles × 100 Independent 360° Seeds) Multi-Core Statistical Audit
// Uses node:worker_threads across all CPU cores to audit balance, pacing, distributions, conservation & edge cases!

import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import {
  createWorld,
  stepWorld,
  computeMatchSummary,
  ShipState,
  setDropletKillBox,
  quickInterceptAt,
  commandDropletSnapSkill,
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
  if (world.tick % 360 !== 0) return;
  const { droplet, ships, squads, cfg, rng } = world;
  if (droplet.flareCd <= 0 && droplet.energy >= 45 && droplet.slowTimer > 1.0) commandDropletFlareSkill(world);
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
  if (world.tick % 120 !== 0) return;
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
  if (world.tick % 240 !== 0) return;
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
  if (world.tick % 90 !== 0) return;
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
    let bestSq = null, bestSc = -Infinity;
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

function runOneMatch(seed, mode) {
  const side = mode.startsWith('fleet') ? 'fleet' : 'droplet';
  const w = createWorld({ seed, playerSide: side, difficulty: 'normal' });
  const coachState = createCoachState();
  const dispatch = (code, ...args) => applyReplayAction(w, [w.tick, code, ...sanitizeActionArgs(code, args)]);

  let climaxTriggered = false;
  let escAtClimax = 0;
  let skillQ = 0, skillE = 0, skillSpace = 0;

  while (!w.finished) {
    w.events.length = 0;
    if (mode === 'droplet:casual') runDropletCasual(w);
    else if (mode === 'droplet:skilled') runDropletSkilled(w);
    else if (mode === 'droplet:master') stepDropletMasterCoach(w, coachState, dispatch);
    else if (mode === 'fleet:casual') runFleetCasual(w);
    else if (mode === 'fleet:skilled') runFleetSkilled(w);
    else if (mode === 'fleet:master') stepFleetMasterCoach(w, coachState, dispatch);
    stepWorld(w, updateDropletAI, updateFleetAI);

    for (let i = 0; i < w.events.length; i++) {
      const ev = w.events[i];
      if (side === 'fleet') {
        if (ev.type === 'focus_pin_salvo') skillQ++;
        else if (ev.type === 'overpressure_cast') skillE++;
        else if (ev.type === 'cloud_cage_launch') skillSpace++;
      } else {
        if (ev.type === 'snap_dash_start') skillQ++;
        else if (ev.type === 'flare_pulse') skillE++;
        else if (ev.type === 'dragon_activate') skillSpace++;
      }
    }
    if (side === 'fleet' && !climaxTriggered && w.fleetState.endgameClimaxTriggered) {
      climaxTriggered = true;
      escAtClimax = w.stats.escaped;
    }
  }
  const s = computeMatchSummary(w);
  const conserved = s.destroyed + s.escaped + (s.overGEscaped || 0) === 2000;
  return {
    seed,
    mode,
    sec: s.elapsedSec,
    destroyed: s.destroyed,
    escaped: s.escaped,
    overG: s.overGEscaped || 0,
    conserved,
    timeout: s.elapsedSec >= 895,
    rank: s.rank,
    score: s.score,
    avgKm: s.avgDistPerKill,
    spearCuts: s.spearCuts,
    dsKills: s.deepSeaKills,
    crits: w.stats.critTriggers || 0,
    collisions: w.stats.panicCollisions || 0,
    heroEsc: w.stats.heroEscaped || 0,
    climaxEsc: climaxTriggered ? Math.max(0, s.escaped - escAtClimax) : 0,
    skillQ,
    skillE,
    skillSpace,
  };
}

if (!isMainThread) {
  const { jobs } = workerData;
  const results = jobs.map((j) => runOneMatch(j.seed, j.mode));
  parentPort.postMessage(results);
} else {
  const N = Number(process.argv[2]) || 100;
  const MODES = [
    'droplet:afk', 'droplet:casual', 'droplet:skilled', 'droplet:master',
    'fleet:afk', 'fleet:casual', 'fleet:skilled', 'fleet:master',
  ];
  const seeds = [];
  for (let i = 1; i <= N; i++) {
    seeds.push(`AUD-${String(i).padStart(3, '0')}`);
  }
  const allJobs = [];
  for (const mode of MODES) {
    for (const seed of seeds) allJobs.push({ mode, seed });
  }

  const numWorkers = Math.max(2, Math.min(os.cpus().length, 10));
  const buckets = Array.from({ length: numWorkers }, () => []);
  allJobs.forEach((j, idx) => buckets[idx % numWorkers].push(j));

  const t0 = Date.now();
  const thisFile = fileURLToPath(import.meta.url);
  const workerPromises = buckets.map(
    (jobs) =>
      new Promise((resolve, reject) => {
        const w = new Worker(thisFile, { workerData: { jobs } });
        w.on('message', resolve);
        w.on('error', reject);
      })
  );
  const parts = await Promise.all(workerPromises);
  const rows = parts.flat();
  const elapsedWall = ((Date.now() - t0) / 1000).toFixed(1);

  const pct = (arr, p) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))];
  };
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);

  console.log(`\n=== FULL 800-MATCH AUDIT (${MODES.length} modes × ${N} seeds = ${rows.length} matches in ${elapsedWall}s on ${numWorkers} cores) ===`);
  const badConserve = rows.filter((r) => !r.conserved);
  const timeouts = rows.filter((r) => r.timeout);
  console.log(`INVARIANT CHECK: Conserved (K+E+OverG===2000): ${rows.length - badConserve.length}/${rows.length} | Timeouts (>=895s): ${timeouts.length}/${rows.length}\n`);

  console.log('Mode             | Time(avg/p90/max) | Esc(avg/med/p10-p90/min-max)      | <=2%  | Km  | Score | Crits | Skills(Q/E/Sp) | Ranks');
  console.log('-'.repeat(142));

  const summaryJson = {};
  for (const mode of MODES) {
    const list = rows.filter((r) => r.mode === mode);
    const secs = list.map((r) => r.sec);
    const escs = list.map((r) => r.escaped);
    const kms = list.map((r) => r.avgKm);
    const scs = list.map((r) => r.score);
    const crits = list.map((r) => r.crits);
    const qA = mean(list.map((r) => r.skillQ)).toFixed(1);
    const eA = mean(list.map((r) => r.skillE)).toFixed(1);
    const sA = mean(list.map((r) => r.skillSpace)).toFixed(1);
    const le2Pct = Math.round((escs.filter((e) => e <= 2).length / list.length) * 100);
    const ranks = {};
    for (const r of list) ranks[r.rank] = (ranks[r.rank] || 0) + 1;
    const rankOrder = ['SSS', 'S', 'A', 'B', 'C', 'D'];
    const rankStr = rankOrder.filter((k) => ranks[k]).map((k) => `${k}:${ranks[k]}`).join(' ');

    console.log(
      `${mode.padEnd(16)} | ${Math.round(mean(secs)).toString().padStart(3)}/${Math.round(pct(secs, 0.9)).toString().padStart(3)}/${Math.round(Math.max(...secs)).toString().padStart(3)}s      | ` +
      `${mean(escs).toFixed(1).padStart(5)} / ${String(pct(escs, 0.5)).padStart(3)} / ${String(pct(escs, 0.1)).padStart(3)}-${String(pct(escs, 0.9)).padEnd(3)} (${String(Math.min(...escs)).padStart(2)}-${String(Math.max(...escs)).padEnd(3)}) | ` +
      `${String(le2Pct).padStart(3)}%  | ${Math.round(mean(kms)).toString().padStart(3)} | ${Math.round(mean(scs)).toString().padStart(5)} | ` +
      `${mean(crits).toFixed(1).padStart(5)} | ${qA.padStart(4)}/${eA.padStart(4)}/${sA.padStart(4)} | ${rankStr}`
    );

    const sortedEsc = [...list].sort((a, b) => a.escaped - b.escaped);
    summaryJson[mode] = {
      timeAvg: +mean(secs).toFixed(1),
      timeP90: Math.round(pct(secs, 0.9)),
      timeMax: Math.round(Math.max(...secs)),
      escAvg: +mean(escs).toFixed(1),
      escMed: pct(escs, 0.5),
      escP10: pct(escs, 0.1),
      escP90: pct(escs, 0.9),
      escMin: sortedEsc[0].escaped,
      escMax: sortedEsc[sortedEsc.length - 1].escaped,
      worstSeed: `${sortedEsc[0].seed}(E=${sortedEsc[0].escaped},${sortedEsc[0].sec}s)`,
      bestSeed: `${sortedEsc[sortedEsc.length - 1].seed}(E=${sortedEsc[sortedEsc.length - 1].escaped},${sortedEsc[sortedEsc.length - 1].sec}s)`,
      overGAvg: +mean(list.map((r) => r.overG)).toFixed(2),
      collAvg: +mean(list.map((r) => r.collisions)).toFixed(1),
      climaxEscAvg: +mean(list.map((r) => r.climaxEsc)).toFixed(1),
      heroEscAvg: +mean(list.map((r) => r.heroEsc)).toFixed(2),
      ranks,
    };
  }

  console.log('\n--- MECHANIC & OUTLIER SUMMARY ---');
  for (const mode of MODES) {
    const m = summaryJson[mode];
    console.log(
      `${mode.padEnd(16)} | Coll=${m.collAvg} OverG=${m.overGAvg} HeroEsc=${m.heroEscAvg} ClimaxEsc=${m.climaxEscAvg} | Low=${m.worstSeed} | High=${m.bestSeed}`
    );
  }
}
