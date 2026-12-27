// Reactive 4-Phase Human Fleet AI (when player commands The Droplet or during Title Backdrop)
// Dynamically counters player Kill-Box habits: perpendicular scatter, far-corner Deep-Sea breakouts & railgun stalls!

import {
  ShipState,
  brakeTarget,
  commandFleetFocusPin,
  commandFleetOverpressure,
  commandFleetCloudCage,
  commandFleetScatter,
  commandFleetDeepSea,
  commandFleetAheadFour,
  commandFleetIntercept,
  commandFleetAbandonDecoy,
  triggerPanicOverGAheadFour,
  getActiveSyncSlotCount,
} from '../core/world.js';
import { detSin, detCos, detHypot } from '../core/detMath.js';

export function updateFleetAI(world) {
  if (world.tick % 24 !== 0) return;

  const { fleetState, droplet, squads, rng } = world;
  const L = rng.logic;
  const isHard = world.difficulty === 'hard';
  const isEasy = world.difficulty === 'easy';

  if (fleetState.phase === 0) return;

  const dropletDistCenter = detHypot(droplet.x, droplet.y);
  const dropletCampingCenter = dropletDistCenter < 900;
  const dx = detCos(droplet.angle);
  const dy = detSin(droplet.angle);
  const perpX = -dy;
  const perpY = dx;

  const alive = [];
  for (let i = 0; i < squads.length; i++) {
    if (squads[i].aliveCount > 0) {
      alive.push({ sq: squads[i], dist: detHypot(squads[i].cx - droplet.x, squads[i].cy - droplet.y) });
    }
  }
  if (alive.length === 0) return;
  alive.sort((a, b) => a.dist - b.dist);

  // 1. Scatter away from Droplet's active Kill Box & vector (and orbit tangentially when near outer rim!)
  const scatterR = fleetState.phase === 1 ? (isEasy ? 420 : 620) : (isEasy ? 950 : 1450);
  for (let i = 0; i < alive.length; i++) {
    const { sq, dist } = alive[i];
    const outLen = Math.max(1, detHypot(sq.cx, sq.cy));
    const rx = sq.cx / outLen;
    const ry = sq.cy / outLen;

    if (outLen > 2440) {
      // Already near the outer belt: orbit tangentially away from Droplet instead of slamming into the boundary!
      const t1x = -ry;
      const t1y = rx;
      const tSign = (t1x * (sq.cx - droplet.x) + t1y * (sq.cy - droplet.y)) >= 0 ? 1 : -1;
      const inward = outLen > 2740 ? 0.35 : 0.08;
      commandFleetScatter(world, [sq.id], t1x * tSign * 0.92 - rx * inward, t1y * tSign * 0.92 - ry * inward);
    } else if (dist < scatterR) {
      const ox = sq.cx - droplet.x;
      const oy = sq.cy - droplet.y;
      const side = (ox * dy - oy * dx) >= 0 ? -1 : 1;
      commandFleetScatter(world, [sq.id], perpX * side * 0.68 + rx * 0.32, perpY * side * 0.68 + ry * 0.32);
    } else if (fleetState.phase >= 2 && !sq.hasMoveOrder && !isEasy) {
      commandFleetScatter(world, [sq.id], rx, ry);
    }
  }

  const coordinated = world.coordinatedFleet && world.tick >= 60 * 60;
  const resolvedRatio = (world.stats.destroyed + world.stats.escaped) / Math.max(1, world.stats.totalShips);
  const desperateEndgame = resolvedRatio >= 0.72 || alive.length <= 14;
  if (coordinated && fleetState.phase >= 2) defendBreakouts(world, desperateEndgame);

  // 2. Railgun slow barrages from nearby squads (V2.10: meaningful 26% cadence that rewards Flare counterplay!)
  if (fleetState.phase >= 2 && !(coordinated && world.tick < fleetState.holdFireUntil)) {
    const baseChance = isHard ? 0.44 : isEasy ? 0.14 : 0.26;
    const chance = fleetState.aiPersonality === 'barrage' ? Math.min(0.48, baseChance * 1.25) : baseChance;
    for (let i = 0; i < Math.min(3, alive.length); i++) {
      const { sq, dist } = alive[i];
      if (dist < 1250 && sq.interceptCharges > 0 && sq.interceptCd <= 0 && L.chance(chance)) {
        commandFleetIntercept(world, [sq.id]);
        break;
      }
    }
  }

  // One scouting pair, after panic begins and before the normal waves. Use
  // the existing slot, prep, ignition and intercept rules. No extra RNG roll.
  if (fleetState.openingPairPending && world.tick >= 12 * 60) {
    fleetState.openingPairPending = false;
    if (world.tick < 34 * 60 && !desperateEndgame) {
      let pair;
      for (const candidate of alive) {
        const { sq, dist } = candidate;
        if (sq.aliveCount < 6 || sq.deepSeaSyncing || sq.readyCount || sq.prepCount) continue;
        if (!pair || Math.abs(dist - 1500) < Math.abs(pair.dist - 1500)) pair = candidate;
      }
      if (pair) commandFleetDeepSea(world, [pair.sq.id], 2, 'evScoutPair');
    }
  }

  // Regular waves stay separate from the opening pair. Only the endgame launches two at once.
  const minPrepSec = isHard ? 24 : isEasy ? 60 : 34;
  const lastStand = alive.length <= 5;
  const wantsPrep = lastStand || desperateEndgame || (world.tick > minPrepSec * 60 && (fleetState.phase >= 2 || (isHard && fleetState.phase >= 1)));
  const endgameRoll = world.staggeredBreakouts && world.engineVer === 'V5.6' ? 0.60 : 0.68;
  const prepRoll = desperateEndgame ? endgameRoll : (isHard ? 0.50 : isEasy ? 0.14 : 0.34);
  if (wantsPrep && L.chance(prepRoll)) {
    const thirdSlotAt = world.staggeredBreakouts && world.engineVer !== 'V5.6' ? 0.60 : 0.65;
    const earlyThird = coordinated && resolvedRatio >= thirdSlotAt && !desperateEndgame;
    const maxSlots = desperateEndgame || earlyThird
      ? (isEasy ? 2 : 3)
      : (isHard ? (fleetState.phase >= 2 ? 3 : 2) : isEasy ? 1 : (fleetState.phase >= 2 ? 2 : 1));
    const wingSize = desperateEndgame
      ? (isHard ? 8 : 5) // Tiny desperate splinter pods -> hard to get <=2 escapes, gentle on casual kill%!
      : (isHard ? 16 : isEasy ? 8 : 11);
    const launchCap = desperateEndgame ? 2 : 1; // Synchronized 2-flank pincer breakouts in final 28%!
    for (let launch = 0; launch < launchCap; launch++) {
      if (getActiveSyncSlotCount(world) >= maxSlots) break;
      const existingPrep = squads.find((q) => q.aliveCount > 0 && (q.deepSeaSyncing || q.prepCount > 0));
      let chosenSq = null;

      // Use one decision roll, as before. The farthest squad from the Droplet
      // alone can be right next to the squad we are already preparing.
      const cluster = existingPrep && !desperateEndgame && !isHard && L.chance(0.65);
      // Reuse the non-cluster roll once before full coordination. Aim for
      // a lateral split instead of sending the second wing to the opposite pole.
      const flank = world.staggeredBreakouts && !coordinated && world.tick >= 45 * 60 && !desperateEndgame &&
        existingPrep && !cluster && !fleetState.flanked;
      if (existingPrep && (flank || desperateEndgame || (coordinated && !cluster))) {
        // Prefer a separate approach that one box cannot cover.
        let bestDivScore = -Infinity;
        for (let i = alive.length - 1; i >= 0; i--) {
          const { sq, dist } = alive[i];
          const minDist = lastStand ? 260 : desperateEndgame ? 680 : 900;
          if (dist > minDist && !sq.deepSeaSyncing && sq.readyCount === 0 && sq.prepCount === 0) {
            const dDiv = detHypot(sq.cx - existingPrep.cx, sq.cy - existingPrep.cy);
            // Prefer a wing that can fill its launch, without enlarging
            // the five-ship endgame pods or delaying the first wave.
            const strength = coordinated && world.counterWaves && !desperateEndgame
              ? Math.min(wingSize, sq.aliveCount) * 80 : 0;
            const separation = flank ? -Math.abs(dDiv - 3400) : dDiv * 0.85;
            const sc = separation + dist * 0.45 + strength;
            if (sc > bestDivScore) {
              bestDivScore = sc;
              chosenSq = sq;
            }
          }
        }
      } else if (cluster) {
        // Midgame: 65% same-flank wave clustering (readable & strategic, less chaotic ping-pong!)
        let bestWaveDist = 1850;
        for (let i = alive.length - 1; i >= 0; i--) {
          const { sq, dist } = alive[i];
          const minDist = lastStand ? 320 : 880;
          if (dist > minDist && !sq.deepSeaSyncing && sq.readyCount === 0 && sq.prepCount === 0) {
            const dWave = detHypot(sq.cx - existingPrep.cx, sq.cy - existingPrep.cy);
            if (dWave < bestWaveDist) {
              bestWaveDist = dWave;
              chosenSq = sq;
            }
          }
        }
      }

      if (chosenSq) {
        if (commandFleetDeepSea(world, [chosenSq.id], wingSize) && flank) fleetState.flanked = true;
      } else {
        for (let i = alive.length - 1; i >= 0; i--) {
          const { sq, dist } = alive[i];
          const minDist = lastStand ? 260 : desperateEndgame ? 680 : (isHard ? 780 : 900);
          if (dist > minDist && !sq.deepSeaSyncing && sq.readyCount === 0 && sq.prepCount === 0) {
            commandFleetDeepSea(world, [sq.id], wingSize);
            break;
          }
        }
      }
    }
  }

  // 4. Decisive Ahead-Four Breakout Launch AFTER Stage-2 3.0s Yellow Ignition Countdown finishes!
  const ready = alive.filter((a) => {
    if (a.sq.readyCount <= 0) return false;
    for (let j = 0; j < a.sq.shipIds.length; j++) {
      const sh = world.ships[a.sq.shipIds[j]];
      if (sh && sh.state === ShipState.DEEP_SEA_READY && sh.readyCountdown <= 0) return true;
    }
    return false;
  });
  if (ready.length > 0) {
    const minSafeDist = desperateEndgame ? 380 : isHard ? 450 : isEasy ? 950 : 620;
    const toGo = ready.filter((a) => a.dist > minSafeDist || dropletCampingCenter || ready.length >= 2 || fleetState.phase === 3 || desperateEndgame);
    if (toGo.length > 0) {
      commandFleetAheadFour(world, toGo.map((a) => a.sq.id));
    }
  }

  // 5. Canon Doomed-Squad Lifeboat Evacuation (up to 2 trapped squads/match eject lifeboats & power down dark — ZERO fake Ahead Four!)
  if (fleetState.phase >= 2 && fleetState.aiDecoyCount < 2 && alive.length > 6 && L.chance(0.14)) {
    const doomed = alive.find(
      (a) =>
        a.dist < 420 &&
        a.sq.readyCount === 0 &&
        a.sq.prepCount === 0 &&
        a.sq.aliveCount >= 8 &&
        a.sq.aliveCount <= 30 &&
        !a.sq.abandoned
    );
    if (doomed) {
      commandFleetAbandonDecoy(world, [doomed.sq.id]);
      fleetState.aiDecoyCount++;
    }
  }

  // 6. Canon Panic Over-G Ahead Four (1-6 ships/match slam Ahead Four BEFORE finishing Deep-Sea -> crew killed by 120G!)
  if (fleetState.phase >= 2 && fleetState.aiOverGCount < fleetState.aiOverGCap && alive.length > 3 && L.chance(0.16)) {
    const remCap = fleetState.aiOverGCap - fleetState.aiOverGCount;
    const panicking =
      alive.find((a) => a.dist < 780 && a.sq.prepCount > 0 && a.sq.readyCount === 0 && !a.sq.abandoned) ||
      alive.find((a) => a.dist < 480 && a.sq.readyCount === 0 && a.sq.aliveCount >= 4 && !a.sq.abandoned);
    if (panicking) {
      const burst = Math.min(remCap, L.chance(0.45) ? 2 : 1);
      const count = triggerPanicOverGAheadFour(world, panicking.sq.id, burst);
      fleetState.aiOverGCount += count;
    }
  }
}

// One command per decision. Reserve 50 for a rescue and leave space
// between the local railgun, precision salvo and collision warning.
function defendBreakouts(world, desperateEndgame) {
  const { tick, fleetState: f, droplet: d } = world;
  if (f.cloudCage || tick < f.chargeEnd || tick < f.nextOrder || f.energy < 30) return;
  const threat = d.slowTimer <= 0 && tick >= (f.nextBrake ?? 0) && brakeTarget(world);
  if (threat && threat.eta >= 0.18 && commandFleetFocusPin(world)) {
    f.nextBrake = tick + 48 * 60;
    f.holdFireUntil = tick + 270;
    f.nextOrder = tick + 240;
    return;
  }
  let groups = 0, urgent = false, stalled = false, advanced = 0;
  for (const sq of world.squads) {
    if (!sq.prepCount && !sq.readyCount) continue;
    let active = false;
    for (const id of sq.shipIds) {
      const s = world.ships[id];
      if (s.state !== ShipState.DEEP_SEA_PREP && s.state !== ShipState.DEEP_SEA_READY) continue;
      active = true;
      if (s.deepSeaStallTimer > 0) stalled = true;
      if (s.prepProgress < 0.68) continue;
      advanced++;
      if (detHypot(s.x - d.x, s.y - d.y) < 1450) urgent = true;
    }
    if (active) groups++;
  }
  if (groups >= 2 && urgent && d.slowTimer <= 0 && tick >= (f.nextCloud ?? 0)
      && commandFleetCloudCage(world)) {
    f.holdFireUntil = tick + 300;
    f.nextOrder = tick + 300;
    f.nextCloud = tick + 56 * 60;
  } else if (groups >= 2 && stalled && advanced >= 2 &&
      !desperateEndgame &&
      f.energy >= 85 && tick >= (f.nextBoost ?? 0) && commandFleetOverpressure(world)) {
    f.nextOrder = tick + 180;
    f.nextBoost = tick + 54 * 60;
  }
}
