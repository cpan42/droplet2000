// V2.7 Dual-Faction AI Masterclass Coach
// Uses ONLY 100% legitimate player commands (via dispatchFn) with human-like pacing.
// Powers BOTH: (1) Built-in bit-exact featured replays, and (2) Live Same-Seed "Watch AI Play My Match" coaching!

import { ShipState, PREP_RING_THRESHOLD, evaluateBreakoutBox, getActiveBreakoutBoxes } from '../core/world.js';
import { detHypot } from '../core/detMath.js';

function coachCountShipsNear(world, x, y, r) {
  const r2 = r * r;
  let n = 0;
  for (let i = 0; i < world.ships.length; i++) {
    const s = world.ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    const dx = s.x - x;
    const dy = s.y - y;
    if (dx * dx + dy * dy <= r2) n++;
  }
  return n;
}

function coachCountCloudsNear(world, x, y, r) {
  let n = 0;
  for (let i = 0; i < world.debrisClouds.length; i++) {
    const c = world.debrisClouds[i];
    if (detHypot(c.x - x, c.y - y) <= c.r + r) n++;
  }
  return n;
}

function coachBoxHasState(world, box, states) {
  if (!box || box.isAuto || !box.routeQueue) return false;
  for (let i = box.routeIdx; i < box.routeQueue.length; i++) {
    const s = world.ships[box.routeQueue[i]];
    if (s && states.includes(s.state)) return true;
  }
  return false;
}

export function createCoachState() {
  return {
    lastBoxTick: -999,
    lastFlareTick: 0,
    lastDecoyTick: -999,
    decoyUsed: 0,
  };
}

// =========================================================================
// 1. Grandmaster Droplet Coach (Target: single-digit escapes on Normal!)
// =========================================================================
export function stepDropletMasterCoach(world, state, dispatchFn) {
  if (world.tick % 21 !== 0) return null;

  const { droplet, ships, squads, cfg } = world;
  const readRings = world.engineVer === 'V5.8';
  const ticksSinceBox = world.tick - state.lastBoxTick;

  let urgentA4 = null;
  let urgentTimeLeft = Infinity;
  let bestDeepSea = null;
  let bestDsScore = -Infinity;
  let visibleDeepSeaCount = 0;

  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    if (s.state === ShipState.AHEAD_FOUR) {
      const timeLeft = cfg.aheadFourEscapeDuration - s.aheadFourTimer;
      const dist = detHypot(s.x - droplet.x, s.y - droplet.y);
      // Prioritize LIVING Ahead-Four ships first; still intercept Over-G dead hulls when no live spear is escaping!
      const effTimeLeft = s.overGDead ? timeLeft + 10.0 : timeLeft;
      if (timeLeft > 0.7 && dist < 3800 && effTimeLeft < urgentTimeLeft) {
        urgentTimeLeft = effTimeLeft;
        urgentA4 = s;
      }
    } else if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
      const visible = droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || (readRings ? s.prepProgress >= PREP_RING_THRESHOLD : s.prepProgress > 0.60);
      if (visible) {
        visibleDeepSeaCount++;
        const d = detHypot(s.x - droplet.x, s.y - droplet.y);
        const prog = s.state === ShipState.DEEP_SEA_READY ? 1.5 : s.prepProgress;
        const sc = prog * 1800 - d * 0.25;
        if (sc > bestDsScore) {
          bestDsScore = sc;
          bestDeepSea = s;
        }
      }
    }
  }

  let tipKey = null;

  // A) Proactive Deep-Sea Flare (E, 25⚡)
  if (
    droplet.flareCd <= 0 &&
    droplet.flareTimer <= 0 &&
    droplet.energy >= cfg.skillCostFlare &&
    world.fleetState.phase >= 2 &&
    (visibleDeepSeaCount >= 5 || world.tick - state.lastFlareTick >= 1020 || droplet.slowTimer > 0.9)
  ) {
    if (dispatchFn('F')) {
      state.lastFlareTick = world.tick;
      tipKey = 'coachTipFlare';
    }
  }

  const curBox = droplet.activeBox;
  const curBoxChasingA4 = coachBoxHasState(world, curBox, [ShipState.AHEAD_FOUR]);
  const curBoxHasReadyDS = coachBoxHasState(world, curBox, [ShipState.DEEP_SEA_READY]);
  const curBoxHasAnyDS = curBoxHasReadyDS || coachBoxHasState(world, curBox, [ShipState.DEEP_SEA_PREP]);

  // B) Urgent Ahead-Four Spear-Cut intercept (lead vector + Q Apex Snap!)
  if (urgentA4 && urgentA4.aheadFourTimer >= 0.45) {
    const alreadyTargeting =
      curBoxChasingA4 ||
      (curBox && !curBox.isAuto && detHypot(curBox.cx - urgentA4.x, curBox.cy - urgentA4.y) < 260);
    if (!alreadyTargeting && ticksSinceBox >= 30) {
      const leadT = Math.min(0.7, detHypot(urgentA4.x - droplet.x, urgentA4.y - droplet.y) / cfg.snapDashSpeed);
      const lx = urgentA4.x + urgentA4.vx * leadT;
      const ly = urgentA4.y + urgentA4.vy * leadT;
      dispatchFn('B', lx - 165, ly - 165, lx + 165, ly + 165);
      state.lastBoxTick = world.tick;
      tipKey = 'coachTipSpearBox';
    }
    const dist = detHypot(urgentA4.x - droplet.x, urgentA4.y - droplet.y);
    if (dist > 360 && droplet.energy >= cfg.skillCostSnap && !(droplet.snapDash && droplet.snapDash.active)) {
      if (dispatchFn('S')) tipKey = 'coachTipSnap';
    }
    return tipKey;
  }

  // C) Pre-emptive Deep-Sea Snipe before Ahead-Four ever ignites!

  if (bestDeepSea && (bestDeepSea.state === ShipState.DEEP_SEA_READY || bestDeepSea.prepProgress >= (readRings ? PREP_RING_THRESHOLD : 0.45))) {
    const inCurBox =
      curBox &&
      !curBox.isAuto &&
      bestDeepSea.x >= curBox.minX - 20 &&
      bestDeepSea.x <= curBox.maxX + 20 &&
      bestDeepSea.y >= curBox.minY - 20 &&
      bestDeepSea.y <= curBox.maxY + 20;
    // Anti-ping-pong commitment: if current manual box is ALREADY hunting a Deep-Sea target,
    // finish killing it instead of falling through to Section E or flip-flopping to an equal-priority wing!
    const shouldPreemptCurrentDS =
      !curBoxHasAnyDS ||
      (bestDeepSea.state === ShipState.DEEP_SEA_READY && !curBoxHasReadyDS);
    if (!inCurBox && shouldPreemptCurrentDS && ticksSinceBox >= 28) {
      dispatchFn('B', bestDeepSea.x - 190, bestDeepSea.y - 145, bestDeepSea.x + 190, bestDeepSea.y + 145);
      state.lastBoxTick = world.tick;
      tipKey = 'coachTipDeepSeaSnipe';
      const dist = detHypot(bestDeepSea.x - droplet.x, bestDeepSea.y - droplet.y);
      if (dist > 560 && droplet.energy >= cfg.skillCostSnap + 12 && !(droplet.snapDash && droplet.snapDash.active)) {
        if (dispatchFn('S')) tipKey = 'coachTipSnap';
      }
      return tipKey;
    }
    if (inCurBox || curBoxHasAnyDS) {
      // Keep flying to and purging the active Deep-Sea target — NEVER fall through to Section E!
      return tipKey;
    }
  }

  // D) Silver Dragon (Space, 65⚡) ONLY in dense molten-cloud core with comfortable energy reserve!
  if (
    droplet.dragonTimer <= 0 &&
    droplet.dragonCd <= 0 &&
    droplet.energy >= 82 &&
    !urgentA4 &&
    visibleDeepSeaCount < 6 &&
    coachCountShipsNear(world, droplet.x, droplet.y, 210) >= 16 &&
    coachCountCloudsNear(world, droplet.x, droplet.y, 130) >= 4
  ) {
    if (dispatchFn('D')) tipKey = 'coachTipDragon';
  }

  // E) Strategic S-Grade Narrow Strip / Compact Cluster Farming (never leave sluggish Auto-Sweep running!)
  const box = droplet.activeBox;
  // Never cancel an active manual box that is still chasing Ahead-Four / Deep-Sea targets!
  if (curBoxChasingA4 || curBoxHasAnyDS) return tipKey;
  const inTransitToFreshBox =
    box &&
    !box.isAuto &&
    box.remainingCount > 0 &&
    box.remainingCount === box.initialCount &&
    ticksSinceBox < 160;
  if (inTransitToFreshBox) return tipKey;
  const needsBox = !box || box.isAuto || box.remainingCount <= 1;
  if (!needsBox && ticksSinceBox < 140) return tipKey;
  if (ticksSinceBox < 42) return tipKey;

  let bestSq = null;
  let bestScore = -Infinity;
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
    const sc = sq.aliveCount * 16 - d * 0.22 + (sq.readyCount * 90 + sq.prepCount * 22);
    if (sc > bestScore) {
      bestScore = sc;
      bestSq = sq;
    }
  }
  if (!bestSq) return tipKey;

  let fx = bestSq.cx;
  let fy = bestSq.cy;
  if (bestSq.aliveCount < 16) {
    let bestD = Infinity;
    for (let i = 0; i < bestSq.shipIds.length; i++) {
      const s = ships[bestSq.shipIds[i]];
      if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      const d = detHypot(s.x - droplet.x, s.y - droplet.y);
      if (d < bestD) { bestD = d; fx = s.x; fy = s.y; }
    }
  }

  if (bestSq.aliveCount >= 22 && world.fleetState.phase <= 2) {
    dispatchFn('B', fx - 340, fy - 66, fx + 340, fy + 66);
    tipKey = tipKey || 'coachTipSStrip';
  } else {
    dispatchFn('B', fx - 185, fy - 135, fx + 185, fy + 135);
    tipKey = tipKey || 'coachTipMopUp';
  }
  state.lastBoxTick = world.tick;
  return tipKey;
}

// =========================================================================
// 2. Grandmaster Human Fleet Coach (V4.1 Zero-Overlap Tactical Triangle!)
//    Pure Breakout Box + Q EM Brake (30⚡) + E Overpressure (35⚡) + Space Cloud Blackout (50⚡)!
// =========================================================================
function coachBreakoutBounds(world, fx, fy, near) {
  const x = Math.round(fx);
  const y = Math.round(fy);
  if (world.engineVer !== 'V5.8') {
    const w = near > 12 ? 125 : 175;
    const h = near > 12 ? 105 : 145;
    return [x - w, y - h, x + w, y + h];
  }
  // Count adjacent squadrons too. Keep the square below the S area cap (536²).
  let lo = 20, hi = 268;
  while (lo < hi) {
    const half = (lo + hi + 1) >> 1;
    const box = evaluateBreakoutBox(world, x - half, y - half, x + half, y + half);
    if (box.count <= 12) lo = half;
    else hi = half - 1;
  }
  return [x - lo, y - lo, x + lo, y + lo];
}

export function stepFleetMasterCoach(world, state, dispatchFn) {
  // Give the first squadrons 4.5 seconds to separate after the opening lock.
  if (world.tick % 45 !== 0 || (world.engineVer === 'V5.8' && world.tick < 19.5 * 60)) return null;
  const { droplet, squads, ships, fleetState, cfg } = world;
  if (fleetState.phase === 0) return null; // Respects Canon 15s Hubris opening!

  const alive = [];
  for (let i = 0; i < squads.length; i++) {
    if (squads[i].aliveCount > 0) {
      alive.push({ sq: squads[i], dist: detHypot(squads[i].cx - droplet.x, squads[i].cy - droplet.y) });
    }
  }
  if (alive.length === 0) return null;
  alive.sort((a, b) => a.dist - b.dist);

  let tipKey = null;
  const activeBoxes = getActiveBreakoutBoxes(world);

  // 1) Pure Breakout Box: Place up to 3 (4 in V4.3 Last-Stand Climax!) compact stealth S-grade Breakout Boxes at max separation!
  const nonAutoBoxes = activeBoxes.filter((b) => !b.isAuto);
  const maxSlots = fleetState.endgameClimaxTriggered ? cfg.deepSeaSlots + 1 : cfg.deepSeaSlots;
  const minSquadAlive = fleetState.endgameClimaxTriggered ? 1 : 4;
  const freeSlots = maxSlots - nonAutoBoxes.length;
  if (freeSlots > 0) {
    let bestSq = null;
    let bestTriScore = -Infinity;
    for (let i = alive.length - 1; i >= 0; i--) {
      const { sq, dist } = alive[i];
      if (sq.aliveCount < minSquadAlive) continue;
      if (sq.prepCount > 0 || sq.readyCount > 0) continue;
      if (dist < 1050 && alive.length > 6) continue;
      let minSep = 4200;
      for (let k = 0; k < activeBoxes.length; k++) {
        const sep = detHypot(sq.cx - activeBoxes[k].cx, sq.cy - activeBoxes[k].cy);
        if (sep < minSep) minSep = sep;
      }
      const sc = dist * 0.72 + (activeBoxes.length > 0 ? minSep * 0.98 : 0);
      if (sc > bestTriScore) {
        bestTriScore = sc;
        bestSq = sq;
      }
    }
    if (bestSq) {
      let fx = bestSq.cx;
      let fy = bestSq.cy;
      let bestNear = -1;
      for (let i = 0; i < bestSq.shipIds.length; i += 2) {
        const s = ships[bestSq.shipIds[i]];
        if (!s || (s.state !== ShipState.ARRAY_IDLE && s.state !== ShipState.MANEUVER)) continue;
        let near = 0;
        for (let j = 0; j < bestSq.shipIds.length; j++) {
          const o = ships[bestSq.shipIds[j]];
          if (!o || (o.state !== ShipState.ARRAY_IDLE && o.state !== ShipState.MANEUVER)) continue;
          if (Math.abs(o.x - s.x) <= 175 && Math.abs(o.y - s.y) <= 145) near++;
        }
        if (near > bestNear) {
          bestNear = near;
          fx = s.x;
          fy = s.y;
        }
      }
      if (dispatchFn('O', ...coachBreakoutBounds(world, fx, fy, bestNear))) {
        tipKey = 'coachTipFleetDeepSea';
      }
    }
  }

  // 2) Skill Space (舍身铸云 50⚡ · 12.2s CD): When >=2 boxes are charging & energy >= 50, launch 8 Ahead-Four kamikaze ships to trap Droplet in a blind wander!
  if (
    fleetState.cageSkillCd <= 0 &&
    fleetState.energy >= 50 &&
    !fleetState.cloudCage &&
    activeBoxes.length >= 2 &&
    (droplet.flareTimer > 0.3 || activeBoxes.some((b) => b.maxPrep >= 0.32))
  ) {
    if (dispatchFn('Z')) {
      tipKey = 'coachTipFleetAheadFour';
      return tipKey;
    }
  }

  // 3) Skill E (超压注液 35⚡): Counter enemy Flare stalls immediately OR surge when >=2 Breakout Boxes are charging!
  const anyStalled = ships.some((s) => (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) && s.deepSeaStallTimer > 0.3);
  const saveForCage = fleetState.cageSkillCd <= 3.0 && !fleetState.cloudCage && fleetState.energy >= 32 && activeBoxes.length >= 2 && !anyStalled;
  if (
    !saveForCage &&
    fleetState.overpressSkillCd <= 0 &&
    fleetState.energy >= 35 &&
    activeBoxes.length >= 1 &&
    (anyStalled || activeBoxes.length >= 2)
  ) {
    if (dispatchFn('R')) {
      tipKey = 'coachTipFleetFeint';
      return tipKey;
    }
  }

  // 4) Skill Q (电磁急停 30⚡): Emergency brake Droplet when it lunges at a charging box or chases Ahead-Four!
  const threatenedBox = activeBoxes.some((b) => detHypot(b.cx - droplet.x, b.cy - droplet.y) < 1200);
  const anyAheadFour = ships.some((s) => s.state === ShipState.AHEAD_FOUR && !s.overGDead);
  const snapEmergency = Boolean(droplet.snapDash && droplet.snapDash.active);
  if (
    (!saveForCage || snapEmergency) &&
    fleetState.pinSkillCd <= 0 &&
    fleetState.energy >= 30 &&
    droplet.slowTimer <= 0.35 &&
    (snapEmergency || threatenedBox || anyAheadFour)
  ) {
    if (dispatchFn('H')) {
      tipKey = 'coachTipFleetRailgun';
    }
  }

  return tipKey;
}
