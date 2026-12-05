// Reactive 4-Phase Human Fleet AI (when player commands The Droplet or during Title Backdrop)
// Dynamically counters player Kill-Box habits: perpendicular scatter, far-corner Deep-Sea breakouts & railgun stalls!

import {
  ShipState,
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
  const diffMult = isHard ? 1.45 : isEasy ? 0.55 : 1.0;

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

    if (outLen > 2720) {
      // Already near the outer belt: orbit tangentially away from Droplet instead of slamming into the boundary!
      const t1x = -ry;
      const t1y = rx;
      const tSign = (t1x * (sq.cx - droplet.x) + t1y * (sq.cy - droplet.y)) >= 0 ? 1 : -1;
      const inward = outLen > 3050 ? 0.35 : 0.08;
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

  // 2. Railgun slow barrages from nearby squads (V2.10: meaningful 26% cadence that rewards Flare counterplay!)
  if (fleetState.phase >= 2) {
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

  // 3. Escalating-Ceiling Deep-Sea Breakout Protocol:
  //    - Midgame (<78% resolved): coherent 1-2 slot waves (mostly same flank) -> casual players smoothly kill 92-95%!
  //    - Desperate Endgame (>=78% resolved): unlocks 3rd micro-splinter slot (4-6 ships) on DIVERGING flanks!
  //      Missing a micro-pod only leaks a few ships (won't ruin a casual run), BUT hitting >=99% or Canon <=2 escapes
  //      becomes a true masterclass test of anticipation, energy discipline & surgical Q-Snaps!
  const resolvedRatio = (world.stats.destroyed + world.stats.escaped) / Math.max(1, world.stats.totalShips);
  const desperateEndgame = resolvedRatio >= 0.72 || alive.length <= 14;
  const minPrepSec = isHard ? 24 : isEasy ? 60 : 34;
  const lastStand = alive.length <= 5;
  const wantsPrep = lastStand || desperateEndgame || (world.tick > minPrepSec * 60 && (fleetState.phase >= 2 || (isHard && fleetState.phase >= 1)));
  const prepRoll = desperateEndgame ? 0.68 : (isHard ? 0.50 : isEasy ? 0.14 : 0.34);
  if (wantsPrep && L.chance(prepRoll)) {
    const maxSlots = desperateEndgame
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

      if (existingPrep && desperateEndgame) {
        // Desperate Endgame: intentionally pick the FARTHEST divergent flank so 1 box cannot catch both pods!
        let bestDivScore = -Infinity;
        for (let i = alive.length - 1; i >= 0; i--) {
          const { sq, dist } = alive[i];
          const minDist = lastStand ? 260 : 680;
          if (dist > minDist && !sq.deepSeaSyncing && sq.readyCount === 0 && sq.prepCount === 0) {
            const dDiv = detHypot(sq.cx - existingPrep.cx, sq.cy - existingPrep.cy);
            const sc = dDiv * 0.85 + dist * 0.45;
            if (sc > bestDivScore) {
              bestDivScore = sc;
              chosenSq = sq;
            }
          }
        }
      } else if (existingPrep && !isHard && L.chance(0.65)) {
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
        commandFleetDeepSea(world, [chosenSq.id], wingSize);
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
