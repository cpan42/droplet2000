// Droplet Macro AI (when player commands Human Fleet or during Title Backdrop)
// Plays using the EXACT SAME Kill-Box mechanic as a human Droplet player!

import {
  ShipState,
  setDropletKillBox,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
} from '../core/world.js';
import { detHypot } from '../core/detMath.js';

const DIFF = {
  easy: { evalTicks: 90, lockHold: 195, decoyIgnore: 0.0, chaseDist: 1650, useSnap: false, useFlare: false, dragonChance: 0.40, huntDeepSea: 0.15 },
  normal: { evalTicks: 38, lockHold: 96, decoyIgnore: 0.28, chaseDist: 2700, useSnap: true, useFlare: true, dragonChance: 0.90, huntDeepSea: 0.58 },
  hard: { evalTicks: 20, lockHold: 78, decoyIgnore: 0.78, chaseDist: 3500, useSnap: true, useFlare: true, dragonChance: 1.0, huntDeepSea: 0.95 },
};

// Coordinated waves still get a quicker response, but improved close-range
// interception lets the Normal AI commit longer to its current target.
const normalPursuit = { ...DIFF.normal, huntDeepSea: 0.52 };
const waveResponse = { evalTicks: 32, lockHold: 80, huntDeepSea: 0.68 };
const fastResponse = { evalTicks: 20, lockHold: 36, huntDeepSea: 0.96 };

function boxStillHasState(world, box, states) {
  if (!box || box.isAuto || !box.routeQueue) return false;
  for (let i = box.routeIdx; i < box.routeQueue.length; i++) {
    const s = world.ships[box.routeQueue[i]];
    if (s && states.includes(s.state)) return true;
  }
  return false;
}

export function updateDropletAI(world) {
  const { droplet, ships, squads, dropletAIMemory: mem, rng, cfg, fleetState } = world;
  const normalPursuitEnabled = (world.engineVer === 'V5.7' || world.engineVer === 'V5.8') && world.difficulty === 'normal';
  const diffCfg = normalPursuitEnabled ? normalPursuit : DIFF[world.difficulty] || DIFF.normal;

  if (mem.lockHoldTicks > 0) mem.lockHoldTicks--;
  if (mem.reEvalCooldown > 0) {
    mem.reEvalCooldown--;
    return;
  }
  // React to a coordinated wave, not two staggered orders. The usual
  // visibility check below still applies to every stealth group.
  const surge = world.counterWaves && world.playerSide === 'fleet' &&
    fleetState.breakoutBoxes.some((b, i, boxes) => !b.isAuto && b.aliveCount >= 6 &&
      boxes.some((other, j) => j < i && !other.isAuto && other.aliveCount >= 6 &&
        b.createdTick - other.createdTick <= 3 * 60));
  const response = normalPursuitEnabled ? waveResponse : fastResponse;
  mem.reEvalCooldown = surge ? response.evalTicks : diffCfg.evalTicks;

  // V4.4: Molten Cloud Sensor Blackout (Space 舍身铸云) shatters Droplet's external lock & forces blind zig-zag wander inside the cloud!
  if (world.playerSide === 'fleet' && fleetState.cloudCage) {
    if (surge) mem.reEvalCooldown = 0;
    droplet.activeBox = null;
    droplet.currentTargetId = -1;
    return;
  }

  // Use V2.3 Shared Propulsion Energy strategically — FULL Droplet player toolkit (Flare + Silver Dragon + Apex Snap)!
  // 1. Trigger Deep-Sea Flare (E) proactively when Deep-Sea ships/boxes build up OR when slowed by Human Barrage!
  const flareReserve = world.difficulty === 'hard' ? (droplet.slowTimer > 1.0 ? 0 : cfg.skillCostSnap) : 12;
  if (diffCfg.useFlare && droplet.flareCd <= 0 && droplet.energy >= cfg.skillCostFlare + flareReserve) {
    let deepSeaCount = 0;
    for (let i = 0; i < squads.length; i++) {
      deepSeaCount += squads[i].prepCount + squads[i].readyCount;
    }
    const activeBoxesCount = (world.fleetState.breakoutBoxes || []).length;
    if (deepSeaCount >= 11 || activeBoxesCount >= 3 || droplet.slowTimer > 0.9) {
      commandDropletFlareSkill(world);
    }
  }

  // 2. Trigger Silver Dragon (Space) in dense clusters or molten debris clouds — ignites firestorm across Human screen!
  if (
    droplet.dragonTimer <= 0 &&
    droplet.dragonCd <= 0 &&
    droplet.energy >= cfg.skillCostDragon + 6 &&
    world.tick > 35 * 60 &&
    droplet.activeBox &&
    (droplet.activeBox.remainingCount >= 10 || droplet.inCloudDensity >= 0.22) &&
    rng.logic.chance(diffCfg.dragonChance)
  ) {
    commandDropletDragonSkill(world);
  }

  // Anti-ping-pong commitment: finish purging active Ahead-Four / Deep-Sea targets before switching!
  const chasingA4 = boxStillHasState(world, droplet.activeBox, [ShipState.AHEAD_FOUR]);
  const chasingDS = boxStillHasState(world, droplet.activeBox, [ShipState.DEEP_SEA_PREP, ShipState.DEEP_SEA_READY]);

  // 3. High-priority Shepherd Intercept: box any catchable Ahead-Four breakout (+ Q Apex Snap!)
  const canSnipeA4 = !chasingA4 && (mem.lockHoldTicks <= 0 || world.difficulty === 'hard' || (world.playerSide === 'fleet' && mem.lockHoldTicks <= 42));
  if (canSnipeA4) {
    let bestTarget = null;
    let bestScoreA4 = -Infinity;
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state !== ShipState.AHEAD_FOUR) continue;
      const d = detHypot(s.x - droplet.x, s.y - droplet.y);
      if (d < (surge ? 3500 : diffCfg.chaseDist) && s.aheadFourTimer < cfg.aheadFourEscapeDuration - 1.0) {
        // Prioritize living spears ahead of Over-G dead ghost hulls (though still occasionally distracted by close Over-G!)
        const sc = (s.overGDead ? (surge ? -5000 : -550) : 0) - d;
        if (sc > bestScoreA4) {
          bestScoreA4 = sc;
          bestTarget = s;
        }
      }
    }
    if (bestTarget) {
      const bestDist = detHypot(bestTarget.x - droplet.x, bestTarget.y - droplet.y);
      const cx = bestTarget.x + bestTarget.vx * 0.42;
      const cy = bestTarget.y + bestTarget.vy * 0.42;
      setDropletKillBox(world, cx - 180, cy - 180, cx + 180, cy + 180, false);
      if (diffCfg.useSnap && bestDist > (world.difficulty === 'hard' ? 280 : 340) && droplet.energy >= cfg.skillCostSnap + (world.difficulty === 'normal' ? 6 : 0)) {
        commandDropletSnapSkill(world);
      }
      mem.lockHoldTicks = surge ? response.lockHold : diffCfg.lockHold;
      return;
    }

    // 3b. Breakout Box Size & Timing Aware Deep-Sea Hunt!
    //     - Huge C/B boxes (aggro 1.9-3.2) glow like beacons at 16-34% prep & MAGNET Droplet to wipe them out!
    //     - Stealth S boxes (aggro 0.45) stay hidden until 74% prep (unless Droplet pops E Deep-Sea Flare!)
    //     - Tiny T boxes (aggro 0.25) are ignored early & don't even draw aggro as bait!
    if (mem.lockHoldTicks <= 0 && !chasingDS) {
      let bestDs = null;
      let bestScore = -Infinity;
      let bestAggro = 1.0;
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        if (s.state !== ShipState.DEEP_SEA_PREP && s.state !== ShipState.DEEP_SEA_READY) continue;
        const aggro = s.breakoutAggro !== undefined ? s.breakoutAggro : 1.0;
        const detThresh = aggro >= 2.5 ? 0.16 : aggro >= 1.6 ? 0.34 : aggro <= 0.5 ? 0.74 : 0.54;
        const vis = droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress >= detThresh;
        if (!vis) continue;
        const d = detHypot(s.x - droplet.x, s.y - droplet.y);
        const prog = s.state === ShipState.DEEP_SEA_READY ? 1.35 : s.prepProgress;
        const aggroWeight = aggro <= 0.3 ? -520 : (aggro - 1.0) * 680;
        const sc = prog * 1450 + aggroWeight - d * 0.24;
        if (sc > bestScore) {
          bestScore = sc;
          bestDs = s;
          bestAggro = aggro;
        }
      }
      const huntProb = bestAggro >= 1.8 ? Math.min(0.96, diffCfg.huntDeepSea + 0.32) : bestAggro <= 0.3 ? diffCfg.huntDeepSea * 0.35 : diffCfg.huntDeepSea;
      if (bestDs && rng.logic.chance(surge ? response.huntDeepSea : huntProb)) {
        const d = detHypot(bestDs.x - droplet.x, bestDs.y - droplet.y);
        setDropletKillBox(world, bestDs.x - 175, bestDs.y - 145, bestDs.x + 175, bestDs.y + 145, false);
        if (diffCfg.useSnap && d > 520 && droplet.energy >= cfg.skillCostSnap + (surge || bestAggro >= 1.8 ? 4 : 14)) {
          commandDropletSnapSkill(world);
        }
        mem.lockHoldTicks = surge ? response.lockHold : diffCfg.lockHold;
        return;
      }
    }
  }

  // 4. If current box is almost empty or missing (and NOT actively chasing an Ahead-Four / Deep-Sea target!), box the densest surviving squad!
  if (!chasingA4 && !chasingDS && (!droplet.activeBox || droplet.activeBox.remainingCount <= 3)) {
    let bestSq = null;
    let bestScore = -1;
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (sq.aliveCount === 0) continue;
      const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
      const score = sq.aliveCount * 14 - d * 0.12 + (sq.prepCount > 0 ? 120 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestSq = sq;
      }
    }
    if (bestSq) {
      setDropletKillBox(world, bestSq.cx - 190, bestSq.cy - 140, bestSq.cx + 190, bestSq.cy + 140, false);
    }
  }
}
