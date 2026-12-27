// V2.0 Focused Single-Mode Deterministic 60Hz Engine
// Core Innovation: "Kill-Box Postman Auto-Stitching" (Droplet macro-strategy) vs "Box-Command Deep-Sea Breakout" (Fleet)

import { fleetIndex } from './fleetReport.js';
import { createSeededRNG, hashSeed, mulberry32 } from './rng.js';
import { SpatialHashGrid, distSqPointToSegment } from './spatial.js';
import { assignFleetShipNames, HERO_SHIP_DEFS } from './names.js';
import { detSin, detCos, detAtan2, detHypot } from './detMath.js';

export const ENGINE_VER = 'V5.8';
// The two local previews can still be replayed from saved battles.
export const COORDINATED_VERSIONS = [ENGINE_VER, 'V5.7', 'V5.6', 'V5.5', 'V5.5-lab2', 'V5.5-lab'];
export const PREP_RING_THRESHOLD = 0.15;
export const DT = 1 / 60;
export const MATCH_SECONDS = 900; // Natural finish when all 2,000 ships are purged or escaped (15m safety guard only)
export const MATCH_TICKS = MATCH_SECONDS * 60;

export const BATTLE_CFG = {
  matrixCols: 100,
  matrixRows: 20,
  fleetSize: 2000,
  squadCols: 10,
  squadRows: 4, // 40 squads of 50 ships
  squadCount: 40,
  shipSpacingX: 25,
  shipSpacingY: 36,
  shipHitRadius: 11,
  aoeRadius: 34,
  cloudMaxRadius: 95,
  escapeRadius: 3200,
  baseDropletSpeeds: [355, 615, 910],  // V5.0 3200km calm: ~3:30-4:15 balanced pace; late stays well below Q Snap (2450)
  autoBoxSpeedMult: 0.78,              // Smooth auto fallback without letting AFK farm high ranks
  snapDashSpeed: 2450,                 // Crisp cross-map Apex Snap pierce speed (always fastest non-crit motion)
  transitBoxMult: 2.10,                // Brisk inter-box cruising that still rewards short Postman paths
  dragonSpeedMult: 1.18,               // Modest speed boost during Silver Dragon (true power is cloud/core chain blast!)
  dragonDuration: 4.3,
  dragonCd: 7.4,
  dragonOverheatRadius: 64,            // Chain-detonation radius on fuel core hit during Silver Dragon
  flareDuration: 4.8,
  flareCd: 13.6,                       // Prevents permastun; forces intentional scan timing
  flareDeepSeaSetback: 0.20,           // Rewinds Deep-Sea prep by 20%
  flareDeepSeaStall: 2.6,              // Clear tactical window without freezing the whole map
  flareShipImmuneTime: 14.0,           // Per-ship immunity window so one squad cannot be permastunned forever
  energyMax: 100,
  energyStart: 55,
  energyRegenPerSec: 3.25,             // Rewards S-box (+14), Deep-Sea snipe (+3) & Spear-Cut (+20)!
  energyRewardSBox: 14,
  energyRewardABox: 6,
  energyRewardDeepSeaKill: 3,          // Bonus propulsion energy for sniping Deep-Sea ships inside Kill Boxes
  energyRewardSpearCut: 20,
  skillCostSnap: 30,                   // Net 10⚡ after +20⚡ Spear-Cut: rewards accurate intercepts, prevents mindless spam!
  skillCostDragon: 65,
  skillCostFlare: 25,
  skillGlobalCd: 0.48,
  aheadThreeSpeed: 30,                 // Canon slow dispersion scaled to 3,200 km arena
  aheadFourSpeed: 495,                 // Authentic 120G ramp matching 3,200 km rim crossing window
  aheadFourEscapeDuration: 5.8,
  deepSeaTime: 12.6,                   // Stage 1 (Blue): hydraulic fluid injection (~12.6s base, readable)
  deepSeaIgniteTime: 2.8,              // Stage 2 (Yellow): 2.8s pre-ignition launch countdown!
  deepSeaWingSize: 12,                 // Max ships per Deep-Sea hydraulic sync channel (3 channels × 12 = 36 max charging!)
  deepSeaSlots: 3,
};

export const ShipState = {
  ARRAY_IDLE: 0,
  MANEUVER: 1,
  DEEP_SEA_PREP: 2,
  DEEP_SEA_READY: 3,
  AHEAD_FOUR: 4,
  RED_HOT: 5,
  DESTROYED: 6,
  ESCAPED: 7,
  ABANDONED: 8, // Canon lifeboat evacuation: crew ejected, empty hull powered down & drifting dark
};

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiff(a, b) {
  return normalizeAngle(b - a);
}

// =========================================================================
// True Hybrid Postman / TSP Path Solver (Boustrophedon S-Sweep + 2-Opt Uncrossing TSP)
// =========================================================================

// Solves optimal non-repeating polyline inside a Kill Box in <0.3ms:
// 1) Aligned/grid-like clusters -> Boustrophedon "弓字形" S-sweep along the long axis (15° U-turns, ZERO spiral!)
// 2) Dispersed/chaotic clusters -> Nearest-Neighbor + iterative 2-Opt edge-swap TSP uncrossing!
export function buildPostmanRoute(world, targets, minX, maxX, minY, maxY) {
  const n = targets.length;
  if (n === 0) return [];
  if (n === 1) return [targets[0].id];

  const { droplet } = world;
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);

  // 4-Tier In-Box Priority: P0 Ahead-Four -> P1 Deep-Sea (Yellow Igniting -> Blue Prepping) -> P2 Active Normal -> P3 Abandoned Derelicts
  const urgent = [];
  const deepSea = [];
  const normal = [];
  const abandoned = [];
  for (let i = 0; i < n; i++) {
    const s = targets[i];
    if (s.state === ShipState.AHEAD_FOUR) urgent.push(s);
    else if (s.state === ShipState.DEEP_SEA_READY || s.state === ShipState.DEEP_SEA_PREP) deepSea.push(s);
    else if (s.state === ShipState.ABANDONED) abandoned.push(s);
    else normal.push(s);
  }
  urgent.sort((a, b) => {
    // Always prioritize LIVING Ahead-Four survivors ahead of Over-G dead ghost hulls inside the same box!
    if (Boolean(a.overGDead) !== Boolean(b.overGDead)) return a.overGDead ? 1 : -1;
    return detHypot(a.x - droplet.x, a.y - droplet.y) - detHypot(b.x - droplet.x, b.y - droplet.y);
  });
  deepSea.sort((a, b) => {
    const pa = a.state === ShipState.DEEP_SEA_READY ? 1.5 + (3.0 - (a.readyCountdown || 0)) * 0.1 : a.prepProgress;
    const pb = b.state === ShipState.DEEP_SEA_READY ? 1.5 + (3.0 - (b.readyCountdown || 0)) * 0.1 : b.prepProgress;
    if (Math.abs(pb - pa) > 0.08) return pb - pa;
    return detHypot(a.x - droplet.x, a.y - droplet.y) - detHypot(b.x - droplet.x, b.y - droplet.y);
  });

  const lastPriority = deepSea.length > 0 ? deepSea[deepSea.length - 1] : (urgent.length > 0 ? urgent[urgent.length - 1] : null);
  let startX = lastPriority ? lastPriority.x : droplet.x;
  let startY = lastPriority ? lastPriority.y : droplet.y;

  const orderedNormal = [];
  if (normal.length > 0) {
    // Check how grid-aligned the cluster is (still mostly idle/orderly OR elongated strip box)
    let idleCount = 0;
    for (let i = 0; i < normal.length; i++) {
      if (normal[i].state === ShipState.ARRAY_IDLE) idleCount++;
    }
    const aspect = Math.max(w / h, h / w);
    const useBoustrophedon = idleCount >= normal.length * 0.40 || aspect >= 2.1 || normal.length > 95;

    if (useBoustrophedon) {
      // Sweep along the dominant axis! (Horizontal rows for wide/square fleet matrix; vertical cols for tall strip)
      const horizontalSweep = w >= h * 0.72;
      const bandGap = (horizontalSweep ? world.cfg.shipSpacingY : world.cfg.shipSpacingX) * 0.58;

      // Adaptive gap-based row/column clustering (100% immune to grid phase offset or fleet drift!)
      const byPerp = normal.slice().sort((a, b) => (horizontalSweep ? a.y - b.y : a.x - b.x));
      const bands = [];
      let curBand = [byPerp[0]];
      let curSum = horizontalSweep ? byPerp[0].y : byPerp[0].x;
      for (let i = 1; i < byPerp.length; i++) {
        const v = horizontalSweep ? byPerp[i].y : byPerp[i].x;
        const mean = curSum / curBand.length;
        if (v - mean > bandGap) {
          bands.push({ mean, ships: curBand });
          curBand = [byPerp[i]];
          curSum = v;
        } else {
          curBand.push(byPerp[i]);
          curSum += v;
        }
      }
      bands.push({ mean: curSum / curBand.length, ships: curBand });

      // Start from the band closest to Droplet's entry point
      const entryCoord = horizontalSweep ? startY : startX;
      if (Math.abs(entryCoord - bands[bands.length - 1].mean) < Math.abs(entryCoord - bands[0].mean)) {
        bands.reverse();
      }

      // Initial sweep direction on first band from closest endpoint to Droplet
      const firstBand = bands[0].ships;
      firstBand.sort((a, b) => (horizontalSweep ? a.x - b.x : a.y - b.y));
      const dStart = detHypot(firstBand[0].x - startX, firstBand[0].y - startY);
      const dEnd = detHypot(firstBand[firstBand.length - 1].x - startX, firstBand[firstBand.length - 1].y - startY);
      let forward = dStart <= dEnd;

      for (let b = 0; b < bands.length; b++) {
        const band = bands[b].ships;
        band.sort((a, bShip) => (horizontalSweep ? a.x - bShip.x : a.y - bShip.y));
        if (!forward) band.reverse();
        for (let j = 0; j < band.length; j++) orderedNormal.push(band[j]);
        forward = !forward; // Strictly alternate direction every row -> true "弓字形" S-sweep with 15° U-turns!
      }
    } else {
      // Real 2-Opt Uncrossing TSP Solver for scattered/chaotic clusters (normal.length <= 95)
      const m = normal.length;
      const used = new Uint8Array(m);
      const route = new Array(m);
      let cx = startX;
      let cy = startY;

      // Step 1: Nearest-neighbor seed path
      for (let k = 0; k < m; k++) {
        let bestIdx = -1;
        let bestD2 = Infinity;
        for (let j = 0; j < m; j++) {
          if (used[j]) continue;
          const dx = normal[j].x - cx;
          const dy = normal[j].y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = j;
          }
        }
        used[bestIdx] = 1;
        route[k] = normal[bestIdx];
        cx = route[k].x;
        cy = route[k].y;
      }

      // Step 2: Real 2-Opt iterative edge-swap uncrossing (removes all crossing segments & shortens path!)
      const dist = (a, b) => detHypot(a.x - b.x, a.y - b.y);
      for (let pass = 0; pass < 4; pass++) {
        let improved = false;
        for (let i = 0; i < m - 2; i++) {
          for (let j = i + 2; j < m - 1; j++) {
            const dBefore = dist(route[i], route[i + 1]) + dist(route[j], route[j + 1]);
            const dAfter = dist(route[i], route[j]) + dist(route[i + 1], route[j + 1]);
            if (dAfter + 1e-3 < dBefore) {
              // Reverse sub-segment [i+1 .. j]
              let lo = i + 1;
              let hi = j;
              while (lo < hi) {
                const tmp = route[lo];
                route[lo] = route[hi];
                route[hi] = tmp;
                lo++;
                hi--;
              }
              improved = true;
            }
          }
        }
        if (!improved) break;
      }

      for (let i = 0; i < m; i++) orderedNormal.push(route[i]);
    }
  }

  // Sort powerless P3 Abandoned hulls by proximity after all live ships so they never delay live intercepts!
  if (abandoned.length > 1) {
    const ref = orderedNormal.length > 0 ? orderedNormal[orderedNormal.length - 1] : lastPriority;
    const rx = ref ? ref.x : droplet.x;
    const ry = ref ? ref.y : droplet.y;
    abandoned.sort((a, b) => detHypot(a.x - rx, a.y - ry) - detHypot(b.x - rx, b.y - ry));
  }

  const outIds = new Array(urgent.length + deepSea.length + orderedNormal.length + abandoned.length);
  let idx = 0;
  for (let i = 0; i < urgent.length; i++) outIds[idx++] = urgent[i].id;
  for (let i = 0; i < deepSea.length; i++) outIds[idx++] = deepSea[i].id;
  for (let i = 0; i < orderedNormal.length; i++) outIds[idx++] = orderedNormal[i].id;
  for (let i = 0; i < abandoned.length; i++) outIds[idx++] = abandoned[i].id;
  return outIds;
}

// Evaluate any rectangle (x0, y0, x1, y1): ship count, Density Grade (S/A/B/C), speed multiplier & REAL Postman route!
export function evaluateKillBox(world, x0, y0, x1, y1, previewLimit = 48) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = Math.max(40, maxX - minX);
  const h = Math.max(40, maxY - minY);
  const area = w * h;

  const candIds = world.grid.queryAABB(minX, minY, maxX, maxY, 16, []);
  const targets = [];
  let hasAheadFour = false;
  let hasDeepSea = false;

  for (let i = 0; i < candIds.length; i++) {
    const s = world.ships[candIds[i]];
    if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    if (s.x >= minX - 10 && s.x <= maxX + 10 && s.y >= minY - 10 && s.y <= maxY + 10) {
      targets.push(s);
      if (s.state === ShipState.AHEAD_FOUR) hasAheadFour = true;
      if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) hasDeepSea = true;
    }
  }

  const count = targets.length;
  const density = (count * 10000) / Math.max(12000, area);
  const aspect = Math.max(w / h, h / w);
  const isQueueStrip = aspect >= 3.0 && count >= 12 && Math.min(w, h) <= 230;
  const isSurgical = count > 0 && area <= 210000 && (hasAheadFour || hasDeepSea || density >= 1.1);

  let grade = 'C';
  let gradeKey = 'gradeC';
  let speedMult = 0.90;

  if (count === 0) {
    grade = '-';
    gradeKey = 'boxEmpty';
    speedMult = 1.0;
  } else if (isQueueStrip && density >= 2.0) {
    grade = 'S';
    gradeKey = 'gradeS_strip';
    speedMult = 1.30;
  } else if (isSurgical || (density >= 4.0 && area <= 420000)) {
    grade = 'S';
    gradeKey = 'gradeS_tight';
    speedMult = 1.24;
  } else if (density >= 2.0 && area <= 780000) {
    grade = 'A';
    gradeKey = 'gradeA';
    speedMult = 1.12;
  } else if (density >= 0.9 && area <= 1450000) {
    grade = 'B';
    gradeKey = 'gradeB';
    speedMult = 1.00;
  } else {
    grade = 'C';
    gradeKey = 'gradeC';
    speedMult = 0.90;
  }

  // Solve the EXACT same Postman/TSP route for both preview and execution!
  const routeIds = count > 0 ? buildPostmanRoute(world, targets, minX, maxX, minY, maxY) : [];
  const previewPath = [];
  if (routeIds.length > 0 && previewLimit > 0) {
    const stride = routeIds.length <= previewLimit ? 1 : Math.ceil(routeIds.length / previewLimit);
    for (let i = 0; i < routeIds.length; i += stride) {
      const s = world.ships[routeIds[i]];
      previewPath.push({ x: s.x, y: s.y, id: s.id });
    }
    const last = world.ships[routeIds[routeIds.length - 1]];
    if (previewPath[previewPath.length - 1]?.id !== last.id) {
      previewPath.push({ x: last.x, y: last.y, id: last.id });
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    w,
    h,
    count,
    grade,
    gradeKey,
    speedMult,
    hasAheadFour,
    hasDeepSea,
    routeIds,
    previewPath,
  };
}

// Commit a player-drawn (or auto-continuation) Kill Box for the Droplet!
export function setDropletKillBox(world, x0, y0, x1, y1, isAuto = false) {
  const evalRes = evaluateKillBox(world, x0, y0, x1, y1, 0);
  if (evalRes.count === 0 && !isAuto) {
    const exp = evaluateKillBox(world, x0 - 120, y0 - 120, x1 + 120, y1 + 120, 0);
    if (exp.count > 0) {
      return setDropletKillBox(world, x0 - 120, y0 - 120, x1 + 120, y1 + 120, isAuto);
    }
  }

  const { droplet } = world;
  // Cancel any stale Apex Snap dash & queued box if player draws an immediate manual override box
  if (!isAuto) {
    if (droplet.snapDash && droplet.snapDash.active) droplet.snapDash.active = false;
    droplet.queuedBox = null;
  }

  droplet.activeBox = {
    minX: evalRes.minX,
    maxX: evalRes.maxX,
    minY: evalRes.minY,
    maxY: evalRes.maxY,
    cx: evalRes.cx,
    cy: evalRes.cy,
    w: evalRes.w,
    h: evalRes.h,
    initialCount: Math.max(1, evalRes.count),
    remainingCount: evalRes.count,
    grade: evalRes.grade,
    gradeKey: evalRes.gradeKey,
    speedMult: isAuto ? world.cfg.autoBoxSpeedMult : evalRes.speedMult,
    isAuto,
    createdTick: world.tick,
    routeQueue: evalRes.routeIds,
    routeIdx: 0,
  };

  droplet.currentTargetId = -1;
  if (!isAuto && evalRes.grade === 'S') world.stats.sBoxesCreated++;

  const firstId = pickNextPostmanTargetInBox(world);
  if (firstId >= 0) {
    droplet.currentTargetId = firstId;
    const ts = world.ships[firstId];
    snapDropletDirection(world, detAtan2(ts.y - droplet.y, ts.x - droplet.x), false);
  } else {
    snapDropletDirection(world, detAtan2(evalRes.cy - droplet.y, evalRes.cx - droplet.x), false);
  }

  pushEvent(world, 'box_assigned', {
    box: droplet.activeBox,
    surged: false,
    isAuto,
  });
  return true;
}

// V2.8 Shift + drag: Queue 1 "Next Kill Box" without interrupting current active sweep!
export function queueDropletKillBox(world, x0, y0, x1, y1) {
  const { droplet } = world;
  if (!droplet.activeBox || droplet.activeBox.isAuto) {
    // If Droplet is only on auto-sweep or idle, activate immediately instead of waiting!
    return setDropletKillBox(world, x0, y0, x1, y1, false);
  }
  const evalRes = evaluateKillBox(world, x0, y0, x1, y1, 0);
  if (evalRes.count === 0) return false;
  droplet.queuedBox = {
    minX: evalRes.minX,
    maxX: evalRes.maxX,
    minY: evalRes.minY,
    maxY: evalRes.maxY,
    cx: evalRes.cx,
    cy: evalRes.cy,
    w: evalRes.w,
    h: evalRes.h,
    count: evalRes.count,
    grade: evalRes.grade,
    gradeKey: evalRes.gradeKey,
  };
  pushTelemetry(world, 'evBoxQueued', { n: evalRes.count, g: evalRes.grade }, 'good');
  pushEvent(world, 'box_assigned', { box: droplet.queuedBox, surged: false, isAuto: false, isQueued: true });
  return true;
}

// Quick single-click/tap surgical intercept box!
export function quickInterceptAt(world, wx, wy) {
  // Check if an Ahead-Four or Deep-Sea ship is close to tap point
  let best = null;
  let minD = 320;
  for (let i = 0; i < world.ships.length; i++) {
    const s = world.ships[i];
    if (s.state !== ShipState.AHEAD_FOUR && s.state !== ShipState.DEEP_SEA_PREP && s.state !== ShipState.DEEP_SEA_READY) continue;
    const d = detHypot(s.x - wx, s.y - wy);
    if (d < minD) {
      minD = d;
      best = s;
    }
  }
  const cx = best ? best.x + best.vx * 0.6 : wx;
  const cy = best ? best.y + best.vy * 0.6 : wy;
  const half = best && best.state === ShipState.AHEAD_FOUR ? 180 : 145;
  return setDropletKillBox(world, cx - half, cy - half, cx + half, cy + half, false);
}

// Automatically spawn an adjacent continuation Kill Box when current box is cleared!
function spawnAutoAdjacentBox(world) {
  const { droplet, ships } = world;
  let bestShip = null;
  let bestDist = Infinity;

  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    const d = detHypot(s.x - droplet.x, s.y - droplet.y);
    if (d < bestDist) {
      bestDist = d;
      bestShip = s;
    }
  }
  if (!bestShip) {
    droplet.activeBox = null;
    return;
  }
  // Intentionally simple/greedy 360x240 auto-sweep box around nearest survivor (leaves macro strategy to player!)
  const hw = 185;
  const hh = 135;
  setDropletKillBox(world, bestShip.x - hw, bestShip.y - hh, bestShip.x + hw, bestShip.y + hh, true);
}

// Advance strictly along the precomputed Boustrophedon / 2-Opt TSP routeQueue inside activeBox!
function pickNextPostmanTargetInBox(world) {
  const { droplet, ships } = world;
  const box = droplet.activeBox;
  if (!box) return -1;

  const pad = 75;
  const q = box.routeQueue || [];
  let chosenId = -1;

  // Pop next still-alive target along the planned optimal route (keep lock on fleeing Ahead-Four spears!)
  while (box.routeIdx < q.length) {
    const sid = q[box.routeIdx];
    const s = ships[sid];
    const isSpearTarget = s && s.state === ShipState.AHEAD_FOUR;
    if (
      s &&
      s.state !== ShipState.DESTROYED &&
      s.state !== ShipState.ESCAPED &&
      (isSpearTarget ||
        (s.x >= box.minX - pad &&
          s.x <= box.maxX + pad &&
          s.y >= box.minY - pad &&
          s.y <= box.maxY + pad))
    ) {
      chosenId = sid;
      break;
    }
    box.routeIdx++;
  }

  // Count accurate remaining alive targets in routeQueue
  let rem = 0;
  for (let i = box.routeIdx; i < q.length; i++) {
    const s = ships[q[i]];
    if (s && s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED) rem++;
  }
  box.remainingCount = rem;

  // If queue finished, do one quick scan in case new fleeing ships drifted into the box
  if (chosenId < 0) {
    const fresh = evaluateKillBox(world, box.minX, box.minY, box.maxX, box.maxY, 0);
    if (fresh.routeIds.length > 0) {
      box.routeQueue = fresh.routeIds;
      box.routeIdx = 0;
      box.remainingCount = fresh.routeIds.length;
      return fresh.routeIds[0];
    }
  }
  return chosenId;
}

export function snapDropletDirection(world, targetAngle, isMajorSurge = false) {
  const { droplet } = world;
  const diff = Math.abs(angleDiff(droplet.angle, targetAngle));
  droplet.angle = normalizeAngle(targetAngle);
  if (diff > 0.25) {
    droplet.snapCount++;
    droplet.trail.push({ x: droplet.x, y: droplet.y, snap: true, tick: world.tick });
    if (droplet.trail.length > 520) droplet.trail.shift();
    world.replay.dropletVertices.push({
      tick: world.tick,
      x: Math.round(droplet.x),
      y: Math.round(droplet.y),
      snap: true,
      tier: droplet.tier,
    });
    if (isMajorSurge || diff > 1.2) {
      pushEvent(world, 'snap', {
        x: droplet.x,
        y: droplet.y,
        angle: droplet.angle,
        isMajorSurge,
        turnDeg: Math.round((diff * 180) / Math.PI),
      });
    }
  }
}

// =========================================================================
// V2.2 Shared Propulsion Energy Bar (0~100) + 3 Canon-Faithful Macro Skills
// =========================================================================

function spendDropletEnergy(world, cost) {
  const { droplet, cfg } = world;
  if (droplet.skillGlobalCd > 0 || droplet.energy < cost) return false;
  droplet.energy = Math.max(0, droplet.energy - cost);
  droplet.skillGlobalCd = cfg.skillGlobalCd;
  return true;
}

// Skill 1: Apex Snap / 锐角穿刺 (Cost 35)
// Instant straight-line razor pierce to current distant Kill-Box entry (or nearest outer Ahead-Four / Deep-Sea threat).
// Stops boosting the instant Droplet arrives at the destination box!
export function commandDropletSnapSkill(world) {
  const { droplet, cfg, ships } = world;
  if (world.coordinatedFleet && world.fleetState.cloudCage) return false;
  if (droplet.snapDash && droplet.snapDash.active) return false;
  if (!spendDropletEnergy(world, cfg.skillCostSnap)) return false;

  const box = droplet.activeBox;
  const insideBox = box && droplet.x >= box.minX - 24 && droplet.x <= box.maxX + 24 && droplet.y >= box.minY - 24 && droplet.y <= box.maxY + 24;

  let targetX = null;
  let targetY = null;
  let targetShipId = -1;
  let destBox = box;

  if (box && !insideBox) {
    // Player already drew a distant Kill Box — snap straight into its first target (or center)!
    const ts = droplet.currentTargetId >= 0 ? ships[droplet.currentTargetId] : null;
    if (ts && ts.state !== ShipState.DESTROYED && ts.state !== ShipState.ESCAPED) {
      targetX = ts.x + ts.vx * 0.12;
      targetY = ts.y + ts.vy * 0.12;
      if (ts.state === ShipState.AHEAD_FOUR) targetShipId = ts.id;
    } else {
      targetX = box.cx;
      targetY = box.cy;
    }
  } else {
    // Already inside active box: automatically find highest-priority outer Ahead-Four or Deep-Sea threat!
    let urgentShip = null;
    let bestScore = -Infinity;
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state === ShipState.AHEAD_FOUR) {
        const d = detHypot(s.x - droplet.x, s.y - droplet.y);
        const sc = 2000 - d * 0.5 + s.aheadFourTimer * 120;
        if (sc > bestScore) { bestScore = sc; urgentShip = s; }
      } else if (s.state === ShipState.DEEP_SEA_READY || s.state === ShipState.DEEP_SEA_PREP) {
        const visible = droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress > 0.60;
        if (!visible) continue;
        const d = detHypot(s.x - droplet.x, s.y - droplet.y);
        if (d < 180) continue;
        const sc = 900 + s.prepProgress * 600 - d * 0.35;
        if (sc > bestScore) { bestScore = sc; urgentShip = s; }
      }
    }
    if (urgentShip) {
      const leadX = urgentShip.x + urgentShip.vx * 0.38;
      const leadY = urgentShip.y + urgentShip.vy * 0.38;
      const half = urgentShip.state === ShipState.AHEAD_FOUR ? 185 : 155;
      setDropletKillBox(world, leadX - half, leadY - half, leadX + half, leadY + half, false);
      destBox = droplet.activeBox;
      targetX = leadX;
      targetY = leadY;
      if (urgentShip.state === ShipState.AHEAD_FOUR) {
        targetShipId = urgentShip.id;
      }
    } else if (box && box.routeQueue && box.routeQueue.length > 0) {
      // Fallback: snap to the farthest alive ship in current box
      let farShip = null;
      let farD = -1;
      for (let i = box.routeIdx; i < box.routeQueue.length; i++) {
        const s = ships[box.routeQueue[i]];
        if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
        const d = detHypot(s.x - droplet.x, s.y - droplet.y);
        if (d > farD) { farD = d; farShip = s; }
      }
      if (farShip) {
        targetX = farShip.x;
        targetY = farShip.y;
      }
    }
  }

  if (targetX === null || targetY === null) {
    // Still nothing alive? Refund energy cleanly
    droplet.energy = Math.min(cfg.energyMax, droplet.energy + cfg.skillCostSnap);
    droplet.skillGlobalCd = 0;
    return false;
  }

  const startX = droplet.x;
  const startY = droplet.y;
  const dist = detHypot(targetX - startX, targetY - startY);
  const angle = detAtan2(targetY - startY, targetX - startX);
  snapDropletDirection(world, angle, true);

  droplet.snapDash = {
    active: true,
    startX,
    startY,
    targetX,
    targetY,
    targetShipId,
    destBox,
    timer: Math.min(2.2, Math.max(0.22, dist / cfg.snapDashSpeed + 0.25)),
  };
  droplet.slowFactor = 1.0;
  droplet.slowTimer = 0;

  pushTelemetry(world, 'evSnapOn', null, 'warn');
  pushEvent(world, 'snap_dash_start', { x0: startX, y0: startY, x1: targetX, y1: targetY, angle });
  return true;
}

// Skill 2: Silver Dragon / 银光巨龙 (Cost 65)
// Canon molten-cloud & fuel-core thermal chain detonation! Modest speed (+18%), NO 5x speed hack!
export function commandDropletDragonSkill(world) {
  const { droplet, cfg } = world;
  if (droplet.dragonTimer > 0 || droplet.dragonCd > 0) return false;
  if (!spendDropletEnergy(world, cfg.skillCostDragon)) return false;

  droplet.dragonTimer = cfg.dragonDuration;
  droplet.dragonCd = cfg.dragonCd;
  droplet.slowFactor = 1.0;
  droplet.slowTimer = 0;
  pushTelemetry(world, 'evDragonOn', null, 'warn');
  pushEvent(world, 'dragon_activate', { x: droplet.x, y: droplet.y });
  return true;
}

// Skill 3: Deep-Sea Flare / 强光扫深海 (Cost 25, CD 16s)
// Full-map optical pulse: reveals ALL Deep-Sea ships + rewinds/stalls Deep-Sea prep (with per-ship immunity) + cleanses slow!
export function commandDropletFlareSkill(world) {
  const { droplet, cfg, ships } = world;
  if (droplet.flareCd > 0) return false;
  if (!spendDropletEnergy(world, cfg.skillCostFlare)) return false;

  droplet.flareTimer = cfg.flareDuration;
  droplet.flareCd = cfg.flareCd;
  droplet.slowFactor = 1.0;
  droplet.slowTimer = 0;
  droplet.laserGlareTimer = 0;

  let disruptedDeepSea = 0;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;

    if (s.state === ShipState.DEEP_SEA_PREP) {
      if (s.flareImmuneTimer <= 0) {
        s.prepProgress = Math.max(0, s.prepProgress - cfg.flareDeepSeaSetback);
        s.deepSeaStallTimer = Math.max(s.deepSeaStallTimer, cfg.flareDeepSeaStall);
        s.flareImmuneTimer = cfg.flareShipImmuneTime;
        disruptedDeepSea++;
      }
    } else if (s.state === ShipState.DEEP_SEA_READY) {
      if (s.flareImmuneTimer <= 0) {
        s.state = ShipState.DEEP_SEA_PREP;
        s.prepProgress = 0.86;
        s.readyCountdown = 0;
        s.deepSeaStallTimer = Math.max(s.deepSeaStallTimer, cfg.flareDeepSeaStall * 0.75);
        s.flareImmuneTimer = cfg.flareShipImmuneTime;
        disruptedDeepSea++;
      }
    } else if (s.state === ShipState.MANEUVER) {
      const d = detHypot(s.x - droplet.x, s.y - droplet.y);
      if (d < 300) {
        s.panicTimer = Math.max(s.panicTimer, 1.4);
      }
    }
  }

  pushTelemetry(world, 'evFlareOn', { ds: disruptedDeepSea }, 'warn');
  pushEvent(world, 'flare_pulse', { x: droplet.x, y: droplet.y, disruptedDeepSea });
  return true;
}

// =========================================================================
// World Initialization
// =========================================================================

// Slots follow HERO_SHIP_DEFS order. Mirror the far corner with the incoming ray.
function flagshipSlots(world, csx, csy, engineVer, opening) {
  const { ships, cfg, rng } = world;
  const at = (col, row) => ships[row * cfg.matrixCols + col];
  const farCol = csx < 0 ? cfg.matrixCols - 1 : 0;
  const farRow = csy < 0 ? cfg.matrixRows - 1 : 0;
  const nearCol = csx < 0 ? 0 : cfg.matrixCols - 1;
  const corner = (x, y) => at(farCol + csx * x, farRow + csy * y);

  // V5.0/5.1 replays depend on exact ship IDs, including for skill targeting.
  if (engineVer === 'V5.0' || engineVer === 'V5.1') {
    return [corner(0, 0), corner(7, 0), at(35, 5), at(50, 10), at(nearCol, farRow), at(50, farRow)];
  }

  // A private stream keeps attack angles, ship traits and both AI streams intact.
  const random = mulberry32(hashSeed(rng.seedCode + ':flagships'));
  const pick = n => Math.floor(random() * n);
  // Same far squad, outer three rows, five to nine columns apart.
  const row = pick(3);
  const x = pick(4);
  const slots = [corner(x, row), corner(x + 5 + pick(5 - x), row)];

  // Leave two grid spacings around the first kill box while command is locked.
  const [x0, y0, x1, y1] = opening;
  const left = Math.min(x0, x1) - 2 * cfg.shipSpacingX;
  const right = Math.max(x0, x1) + 2 * cfg.shipSpacingX;
  const top = Math.min(y0, y1) - 2 * cfg.shipSpacingY;
  const bottom = Math.max(y0, y1) + 2 * cfg.shipSpacingY;
  const inOpening = s => s.x >= left && s.x <= right && s.y >= top && s.y <= bottom;

  // Preserve the fleet counts used by the bilingual roster. Einstein stays on
  // the opposite flank. Each remaining flagship leads a different squad.
  for (const fleet of [0, 2, at(nearCol, farRow).fleet, 2]) {
    const candidates = ships.filter(s => s.fleet === fleet && !inOpening(s) && !slots.some(h => h.squadId === s.squadId));
    slots.push(candidates[pick(candidates.length)]);
  }
  return slots;
}

export function createWorld({
  seed = 'DF-2208',
  engineVer = ENGINE_VER,
  playerSide = 'droplet',
  difficulty = 'normal',
} = {}) {
  const rng = createSeededRNG(seed);
  const L = rng.logic;
  const cfg = BATTLE_CFG;
  const grid = new SpatialHashGrid(95);

  // 360° Randomized Opening Attack Angle (deterministic per seed!)
  const entryAngle = L.range(0, Math.PI * 2);
  const entryCos = detCos(entryAngle);
  const entrySin = detSin(entryAngle);
  const csx = entryCos >= 0 ? 1 : -1;
  const csy = entrySin >= 0 ? 1 : -1;

  const halfW = ((cfg.matrixCols - 1) * cfg.shipSpacingX) * 0.5;
  const halfH = ((cfg.matrixRows - 1) * cfg.shipSpacingY) * 0.5;

  const ships = [];
  const squads = [];
  for (let s = 0; s < cfg.squadCount; s++) {
    squads.push({
      id: s,
      shipIds: [],
      aliveCount: 0,
      readyCount: 0,
      prepCount: 0,
      cx: 0,
      cy: 0,
      orderDirX: 0,
      orderDirY: 0,
      hasMoveOrder: false,
      interceptCharges: 3,
      interceptCd: 0,
      deepSeaSyncing: false,
      abandoned: false,
    });
  }

  let shipId = 0;
  const fleetTotals = [0, 0, 0]; // 0=Asian(800), 1=European(550), 2=North American(650)
  for (let r = 0; r < cfg.matrixRows; r++) {
    for (let c = 0; c < cfg.matrixCols; c++) {
      const x = -halfW + c * cfg.shipSpacingX + L.range(-1.2, 1.2);
      const y = -halfH + r * cfg.shipSpacingY + L.range(-1.2, 1.2);
      const sc = Math.min(cfg.squadCols - 1, Math.floor((c / cfg.matrixCols) * cfg.squadCols));
      const sr = Math.min(cfg.squadRows - 1, Math.floor((r / cfg.matrixRows) * cfg.squadRows));
      const sqId = sr * cfg.squadCols + sc;
      // Contiguous Three-Fleet Theater Deployment (non-uniform): Asian 800 | North American 650 | European 550
      const fleetId = sc <= 3 ? 0 : (sc <= 6 || (sc === 7 && sr === 0)) ? 2 : 1;
      fleetTotals[fleetId]++;

      ships.push({
        id: shipId,
        squadId: sqId,
        col: c,
        row: r,
        x,
        y,
        vx: 0,
        vy: 0,
        angle: 0,
        state: ShipState.ARRAY_IDLE,
        prepProgress: 0,
        readyCountdown: 0,
        microPodBoost: 1.0,
        breakoutAggro: 1.0,
        deepSeaStallTimer: 0,
        flareImmuneTimer: 0,
        panicTimer: 0,
        decoyExposed: false,
        aheadFourTimer: 0,
        aheadFourAngle: 0,
        overGDead: false,
        escapeCritTimer: 0,
        escapeCritChecked: false,
        sacrificeTimer: 0,
        kamikazeTimer: 0,
        kamikazeCrit: false,
        burnTimer: 0,
        hitFuelCore: false,
        nameZh: '',
        nameEn: '',
        fleet: fleetId,
        heroId: null,
        inCloudDensity: 0,
        fireworkGlow: 0,
        destroyedTick: -1,
        outerBandR: cfg.escapeRadius - 300 - ((shipId * 29 + r * 19 + c * 11) % 440),
        sepX: 0,
        sepY: 0,
        panicDelaySec: L.range(0.4, 3.6),
        chaosAngleOffset: L.range(-0.56, 0.56),
        chaosSpeedMult: L.range(0.74, 1.30),
        chaosPhase: L.range(0, Math.PI * 2),
        scatterStartTick: -1,
      });
      squads[sqId].shipIds.push(shipId);
      shipId++;
    }
  }

  // Randomized 360° Mantis origin & incoming attack ray into the fleet matrix
  const mantisX = entryCos * (halfW + 460);
  const mantisY = entrySin * (halfH + 400);
  const aimX = L.range(-halfW * 0.42, halfW * 0.42);
  const aimY = L.range(-halfH * 0.42, halfH * 0.42);
  const rayDx = aimX - mantisX;
  const rayDy = aimY - mantisY;
  const rayLen = Math.max(1, detHypot(rayDx, rayDy));
  const ux = rayDx / rayLen;
  const uy = rayDy / rayLen;
  const initAngle = detAtan2(uy, ux);

  // Slab ray-box intersection to locate exact perimeter entry point
  const tx0 = Math.abs(ux) > 1e-5 ? (-halfW - mantisX) / ux : -1e9;
  const tx1 = Math.abs(ux) > 1e-5 ? (halfW - mantisX) / ux : 1e9;
  const ty0 = Math.abs(uy) > 1e-5 ? (-halfH - mantisY) / uy : -1e9;
  const ty1 = Math.abs(uy) > 1e-5 ? (halfH - mantisY) / uy : 1e9;
  const tEnter = Math.max(0, Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1)));
  const entryX = Math.max(-halfW, Math.min(halfW, mantisX + ux * tEnter));
  const entryY = Math.max(-halfH, Math.min(halfH, mantisY + uy * tEnter));

  const droplet = {
    x: mantisX,
    y: mantisY,
    prevX: mantisX,
    prevY: mantisY,
    angle: initAngle,
    speed: cfg.baseDropletSpeeds[0],
    tier: 0,
    energy: cfg.energyStart,
    skillGlobalCd: 0,
    snapDash: null,
    dragonTimer: 0,
    dragonCd: 0,
    flareTimer: 0,
    flareCd: 0,
    slowFactor: 1.0,
    slowTimer: 0,
    laserGlareTimer: 0,
    impactFlashTimer: 0,
    deflectTimer: 0,
    deflectAngle: 0,
    inCloudDensity: 0,
    haloPulsePhase: 0,
    activeBox: null,
    currentTargetId: -1,
    chainCount: 0,
    chainTimer: 0,
    maxChainCount: 0,
    snapCount: 0,
    trail: [{ x: mantisX, y: mantisY, snap: true, tick: 0 }],
    lastReflectionColor: '#c0eeff',
    queuedBox: null,
    totalDistance: 0,
    critTimer: 0,
    critCd: 0,
    clutchCritCd: 0,
    critSpeedMult: 1.0,
    critType: null,
    lastCritPursuitId: -1,
  };

  const aiPersonalities = ['barrage', 'early_scatter', 'multi_deepsea', 'decoy_master'];

  // Select opponent tactics from the recording so old battles replay exactly.
  const coordinated = COORDINATED_VERSIONS.includes(engineVer);
  const precisePursuit = engineVer === 'V5.7' || engineVer === 'V5.8';
  const world = {
    engineVer,
    precisePursuit,
    staggeredBreakouts: (engineVer === 'V5.6' || precisePursuit) && playerSide === 'droplet' && difficulty === 'normal',
    coordinatedFleet: coordinated && playerSide === 'droplet',
    counterWaves: coordinated && engineVer !== 'V5.5-lab',
    precisionBrake: playerSide === 'fleet' && !['V5.0', 'V5.1', 'V5.2', 'V5.3'].includes(engineVer),
    // Reproduce pre-V5.3 recordings, including their staggered impact extensions.
    legacyCloud: ['V5.0', 'V5.1', 'V5.2'].includes(engineVer),
    cfg,
    rng,
    grid,
    playerSide,
    difficulty,
    tick: 0,
    finished: false,
    finishReason: null,
    hitstopTicks: 0,
    entryAngle,
    mantisX,
    mantisY,
    ships,
    squads,
    heroMap: {},
    droplet,
    debrisClouds: [],
    lifeboats: [],
    pendingChainNukes: [],
    scheduledEvents: [
      { type: 'zhao_li', triggerTick: Math.floor(L.range(58, 80) * 60), triggered: false },
    ],

    fleetState: {
      phase: 0,
      awakeTick: Math.floor((playerSide === 'fleet' ? 15 : 13) * 60),
      identifyTick: Math.floor(45 * 60),
      illuminatedTimer: 0,
      ghostX: mantisX,
      ghostY: mantisY,
      ghostAge: 999,
      selectedSquadIds: [],
      selectedShipCount: 0,
      tacticalScoreCount: 0,
      maxManualBoxes: 0,
      cloudCasts: 0,
      multiBoxClouds: 0,
      aiPersonality: L.pick(aiPersonalities),
      flanked: false,
      aiDecoyCount: 0,
      aiOverGCount: 0,
      aiOverGCap: Math.floor(L.range(1, 7)), // Canon 1-6 ships/match panic into Ahead Four without finishing Deep-Sea!
      openingPairPending: engineVer === 'V5.8' && playerSide === 'droplet' && difficulty === 'normal',
      deepSeaWarnedTick: -999,
      lastCollisionTick: -999,
      globalRadialCd: 0,
      globalSplitCd: 0,
      autoLaunchAheadFour: true,
      deepSeaWingMode: 12,
      // V4.0 Human Fleet "Sacrifice Pawns to Save the Ark":
      // Shared Command Power (0-100⚡) + Context-Sensitive Box (Breakout vs Sacrifice Pin) + 3 High-Drama Skills (Q/E/Space)!
      energy: 50,
      energyMax: 100,
      energyRegenPerSec: 2.85,
      breakoutBoxes: [],
      nextBreakoutBoxId: 1,
      sacrificeBox: null,
      sacrificeBoxCd: 0,
      feintBeacon: null,
      cloudCage: null,
      pinSkillCd: 0,
      overpressSkillCd: 0,
      feintSkillCd: 0,
      cageSkillCd: 0,
      evadeSkillCd: 0,
      evadeBoostTimer: 0,
      barrageSkillCd: 0,
      forceLaunchCd: 0,
      critCd: 0,
      clutchEscCritCd: 0,
      overGCooldown: 0,
      overGTargetTotal: playerSide === 'fleet' ? L.int(1, 6) : 4,
      lastPlayerOrderTick: -9999,
      forcedCrewLoss: 0,
      endgameClimaxTriggered: false,
      endgameClimaxBannerTimer: 0,
    },

    dropletAIMemory: {
      reEvalCooldown: 0,
      lockHoldTicks: 0,
      decoysFooled: 0,
    },

    stats: {
      totalShips: ships.length,
      destroyed: 0,
      fuelKills: 0,
      grazeKills: 0,
      escaped: 0,
      overGEscaped: 0,
      overGLaunched: 0,
      heroEscaped: 0,
      lifeboatRescuedShips: 0,
      spearCuts: 0,
      deepSeaKills: 0,
      critTriggers: 0,
      panicCollisions: 0,
      sBoxesCreated: 0,
      historyBannerIndex: 0,
      fleets: [
        { id: 0, total: fleetTotals[0], alive: fleetTotals[0], destroyed: 0, escaped: 0 },
        { id: 1, total: fleetTotals[1], alive: fleetTotals[1], destroyed: 0, escaped: 0 },
        { id: 2, total: fleetTotals[2], alive: fleetTotals[2], destroyed: 0, escaped: 0 },
      ],
    },

    events: [],
    telemetryLog: [],
    telemetryHistory: [],
    replay: {
      seedCode: rng.seedCode,
      variantId: 'V2',
      playerSide,
      dropletVertices: [{ tick: 0, x: Math.round(mantisX), y: Math.round(mantisY), snap: true, tier: 0 }],
      killEvents: [],
      escapeEvents: [],
      pivotalFirstEscape: null,
      pivotalMaxChain: null,
      maxChainSnapshotScore: 0,
    },
  };

  recomputeSquadCentroids(world);
  rebuildSpatialGrid(world);

  function openingBox(range) {
    const clampX = v => Math.max(-halfW - 25, Math.min(halfW + 25, v));
    const clampY = v => Math.max(-halfH - 25, Math.min(halfH + 25, v));
    if (Math.abs(ux) >= 0.80) {
      const spanX = range(880, 1480);
      const cy = Math.max(-halfH + 55, Math.min(halfH - 55, entryY));
      return [clampX(entryX - ux * 25), clampY(cy - 56), clampX(entryX + ux * spanX), clampY(cy + 56)];
    }
    if (Math.abs(uy) >= 0.62) {
      const cx = Math.max(-halfW + 85, Math.min(halfW - 85, entryX));
      return [clampX(cx - 82), -halfH - 25, clampX(cx + 82), halfH + 25];
    }
    const proj = range(420, 580);
    const endX = clampX(entryX + ux * proj);
    const endY = clampY(entryY + uy * proj);
    return [
      clampX(Math.min(entryX, endX) - 65), clampY(Math.min(entryY, endY) - 65),
      clampX(Math.max(entryX, endX) + 65), clampY(Math.max(entryY, endY) + 65),
    ];
  }

  // Fleet-only overload rolls change the actual box length. Reserve its maximum
  // extent on both sides so the same seed always yields the same flagship IDs.
  const flagships = flagshipSlots(world, csx, csy, engineVer, openingBox((min, max) => max));
  for (const [i, ship] of flagships.entries()) {
    const def = HERO_SHIP_DEFS[i];
    ship.heroId = def.id;
    ship.nameZh = `${def.zh}号`;
    ship.nameEn = def.en;
    world.heroMap[def.id] = ship.id;
  }
  assignFleetShipNames(ships);
  setDropletKillBox(world, ...openingBox(L.range), true);
  return world;
}

export function rebuildSpatialGrid(world) {
  world.grid.clear();
  const ships = world.ships;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED) {
      world.grid.insert(i, s.x, s.y);
    }
  }
}

export function recomputeSquadCentroids(world) {
  const { squads, ships, stats } = world;
  const fl = stats.fleets;
  if (fl) {
    for (let f = 0; f < 3; f++) {
      fl[f].alive = 0;
      fl[f].destroyed = 0;
      fl[f].escaped = 0;
      fl[f].overGEscaped = 0;
    }
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      const bucket = fl[s.fleet];
      if (!bucket) continue;
      if (s.state === ShipState.ESCAPED) {
        if (s.overGDead) bucket.overGEscaped++;
        else bucket.escaped++;
      } else if (s.state === ShipState.DESTROYED) bucket.destroyed++;
      else bucket.alive++;
    }
  }
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    let sx = 0, sy = 0, alive = 0, ready = 0, prep = 0;
    for (let j = 0; j < sq.shipIds.length; j++) {
      const s = ships[sq.shipIds[j]];
      if (s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED && s.state !== ShipState.ABANDONED) {
        sx += s.x;
        sy += s.y;
        alive++;
        if (s.state === ShipState.DEEP_SEA_READY) ready++;
        else if (s.state === ShipState.DEEP_SEA_PREP) prep++;
      }
    }
    sq.aliveCount = alive;
    sq.readyCount = ready;
    sq.prepCount = prep;
    if (alive > 0) {
      sq.cx = sx / alive;
      sq.cy = sy / alive;
    }
    if (prep === 0) sq.deepSeaSyncing = false;
  }
}

export function getActiveSyncSlotCount(world) {
  let c = 0;
  for (let i = 0; i < world.squads.length; i++) {
    if (world.squads[i].deepSeaSyncing && world.squads[i].prepCount > 0) c++;
  }
  return c;
}

export function pushEvent(world, type, payload = {}) {
  world.events.push({ tick: world.tick, type, ...payload });
}

export function pushTelemetry(world, key, vars = null, tone = 'info') {
  const entry = { tick: world.tick, key, vars, tone };
  world.telemetryLog.unshift(entry);
  if (world.telemetryLog.length > 30) world.telemetryLog.length = 30;
  if (world.telemetryHistory) world.telemetryHistory.push(entry);
}

// =========================================================================
// Fleet Commands (Mirrored Box Selection + 4 Crisp Macro Orders)
// =========================================================================

export function selectFleetByBox(world, x0, y0, x1, y1) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const picked = [];
  let shipSum = 0;
  for (let i = 0; i < world.squads.length; i++) {
    const sq = world.squads[i];
    if (sq.aliveCount > 0 && sq.cx >= minX - 60 && sq.cx <= maxX + 60 && sq.cy >= minY - 60 && sq.cy <= maxY + 60) {
      picked.push(sq.id);
      shipSum += sq.aliveCount;
    }
  }
  if (picked.length > 0) {
    world.fleetState.selectedSquadIds = picked;
    world.fleetState.selectedShipCount = shipSum;
  }
  return picked;
}

export function commandFleetScatter(world, squadIds, dirX, dirY) {
  const len = detHypot(dirX, dirY);
  if (len < 1e-4) return false;
  const nx = dirX / len;
  const ny = dirY / len;
  for (let i = 0; i < squadIds.length; i++) {
    const sq = world.squads[squadIds[i]];
    if (!sq || sq.aliveCount === 0) continue;
    sq.orderDirX = nx;
    sq.orderDirY = ny;
    sq.hasMoveOrder = true;
    for (let j = 0; j < sq.shipIds.length; j++) {
      const s = world.ships[sq.shipIds[j]];
      if (s.state === ShipState.ARRAY_IDLE) {
        s.state = ShipState.MANEUVER;
        s.scatterStartTick = world.tick;
        // Canon panicked scatter: staggered initial heading dispersion instead of robotic parade unison!
        s.angle = normalizeAngle(detAtan2(ny, nx) + s.chaosAngleOffset * 0.85);
      }
    }
  }
  return true;
}

export function commandFleetDeepSea(world, squadIds, maxShipsPerSquad = world.cfg.deepSeaWingSize, alertKey = 'evDeepSeaAlert') {
  let started = false;
  for (let i = 0; i < squadIds.length; i++) {
    const sq = world.squads[squadIds[i]];
    if (!sq || sq.aliveCount === 0 || sq.deepSeaSyncing) continue;
    if (getActiveSyncSlotCount(world) >= world.cfg.deepSeaSlots) break;

    let count = 0;
    for (let j = 0; j < sq.shipIds.length; j++) {
      if (count >= maxShipsPerSquad) break;
      const s = world.ships[sq.shipIds[j]];
      if (world.coordinatedFleet && s.kamikazeTimer > 0) continue;
      if (s.state === ShipState.ARRAY_IDLE || s.state === ShipState.MANEUVER) {
        s.state = ShipState.DEEP_SEA_PREP;
        s.microPodBoost = maxShipsPerSquad <= 6 ? 1.25 : 1.0;
        count++;
      }
    }
    if (count > 0) {
      sq.deepSeaSyncing = true;
      sq.prepCount += count; // Immediately update slot counter (fixes 3-tick stale bypass exploit!)
      started = true;
    }
  }
  if (started) {
    pushEvent(world, 'deep_sea_start', {});
    if (world.playerSide === 'droplet' && world.tick - world.fleetState.deepSeaWarnedTick > 600) {
      world.fleetState.deepSeaWarnedTick = world.tick;
      pushTelemetry(world, alertKey, null, 'warn');
    }
  }
  return started;
}

export function commandFleetAheadFour(world, squadIds) {
  const { droplet, fleetState } = world;
  let launched = 0;
  let sampleShip = null;
  const launchedShipIds = world.playerSide === 'fleet' ? new Set() : null;
  for (let i = 0; i < squadIds.length; i++) {
    const sq = world.squads[squadIds[i]];
    if (!sq) continue;
    for (let j = 0; j < sq.shipIds.length; j++) {
      const s = world.ships[sq.shipIds[j]];
      if (s.state === ShipState.DEEP_SEA_READY) {
        const awayD = detAtan2(s.y - droplet.y, s.x - droplet.x);
        const awayC = detAtan2(s.y, s.x);
        const ang = detAtan2(detSin(awayD) * 0.6 + detSin(awayC) * 0.4, detCos(awayD) * 0.6 + detCos(awayC) * 0.4);
        s.state = ShipState.AHEAD_FOUR;
        s.aheadFourAngle = ang;
        s.angle = ang;
        s.aheadFourTimer = 0;
        launched++;
        if (launchedShipIds) launchedShipIds.add(s.id);
        if (!sampleShip || s.heroId) sampleShip = s;
      }
    }
  }
  if (launched > 0) {
    // V4.8: Reward manual Breakout Box launches with +6⚡ Command Power (mirrors Droplet S/A Kill Box energy refund!)
    if (launchedShipIds && fleetState && fleetState.breakoutBoxes) {
      for (let bIdx = 0; bIdx < fleetState.breakoutBoxes.length; bIdx++) {
        const b = fleetState.breakoutBoxes[bIdx];
        if (!b || b.isAuto || b.launchRewarded) continue;
        let hit = false;
        for (let k = 0; k < b.shipIds.length; k++) {
          if (launchedShipIds.has(b.shipIds[k])) {
            hit = true;
            break;
          }
        }
        if (hit) {
          b.launchRewarded = true;
          fleetState.energy = Math.min(fleetState.energyMax, fleetState.energy + 6);
          pushEvent(world, 'energy_gain', { x: b.cx, y: b.cy, amount: 6 });
        }
      }
    }
    pushEvent(world, 'ahead_four_launch', { count: launched });
    if (sampleShip) {
      pushTelemetry(world, 'evAheadFourAlert', { name: sampleShip.nameZh, nameEn: sampleShip.nameEn }, 'danger');
    }
  }
  return launched;
}

// =========================================================================
// V3.0 Human Fleet Anti-TSP Macro Orders (Zero-Micro Strategic Command!)
// =========================================================================

// Mode 0: Global Radial Scatter (all 2,000 ships explode radially away from Droplet -> destroys S-box density!)
// Mode 1: Perpendicular Split ("Moses parting the sea" — squads near Droplet split 90° left/right off its vector!)
export function commandFleetGlobalScatter(world, mode = 0) {
  const { fleetState, droplet, squads } = world;
  if (mode === 0 && fleetState.globalRadialCd > 0) return false;
  if (mode === 1 && fleetState.globalSplitCd > 0) return false;

  const dCos = detCos(droplet.angle);
  const dSin = detSin(droplet.angle);
  const perpX = -dSin;
  const perpY = dCos;

  let affected = 0;
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const ox = sq.cx - droplet.x;
    const oy = sq.cy - droplet.y;
    const dist = detHypot(ox, oy);
    if (mode === 1 && dist > 2200) continue;

    let vx = 0;
    let vy = 0;
    if (mode === 0) {
      const invD = 1 / Math.max(1, dist);
      const outR = Math.max(1, detHypot(sq.cx, sq.cy));
      vx = (ox * invD) * 0.72 + (sq.cx / outR) * 0.28;
      vy = (oy * invD) * 0.72 + (sq.cy / outR) * 0.28;
    } else {
      const side = (ox * dSin - oy * dCos) >= 0 ? -1 : 1;
      const outR = Math.max(1, detHypot(sq.cx, sq.cy));
      vx = perpX * side * 0.78 + (sq.cx / outR) * 0.22;
      vy = perpY * side * 0.78 + (sq.cy / outR) * 0.22;
    }
    if (commandFleetScatter(world, [sq.id], vx, vy)) affected++;
  }

  if (affected > 0) {
    if (mode === 0) fleetState.globalRadialCd = 4.5;
    else fleetState.globalSplitCd = 5.0;
    fleetState.tacticalScoreCount++;
    pushEvent(world, 'fleet_global_order', {
      kind: mode === 0 ? 'radial' : 'split',
      x: droplet.x,
      y: droplet.y,
      angle: droplet.angle,
      affected,
    });
    pushTelemetry(world, mode === 0 ? 'evFleetRadial' : 'evFleetSplit', { n: affected }, 'good');
  }
  return affected > 0;
}

// 1-Key Auto-Nearest Railgun Barrage (no squad selection needed: fires up to 2 nearest charged squads within 1680u!)
export function commandFleetAutoRailgun(world) {
  const { droplet, squads } = world;
  const cands = [];
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0 || sq.interceptCharges <= 0 || sq.interceptCd > 0) continue;
    const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
    if (d <= 1680) cands.push({ id: sq.id, d });
  }
  if (cands.length === 0) return false;
  cands.sort((a, b) => a.d - b.d);
  const picked = cands.slice(0, 2).map((c) => c.id);
  const fired = commandFleetIntercept(world, picked);
  if (fired && droplet.snapDash && droplet.snapDash.active) {
    // Reward clutch timing: railgun barrage hits Droplet hard even as it exits Apex Snap!
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.50);
    droplet.slowTimer = Math.max(droplet.slowTimer, 3.2);
  }
  return fired;
}

// 1-Click Deep-Sea / Launch on nearest squad at (wx, wy) — zero box-then-hotkey friction!
export function commandFleetQuickDeepSeaAt(world, wx, wy) {
  const { squads, fleetState } = world;
  let best = null;
  let bestD = 540;
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const d = detHypot(sq.cx - wx, sq.cy - wy);
    if (d < bestD) {
      bestD = d;
      best = sq;
    }
  }
  if (!best) return false;
  fleetState.selectedSquadIds = [best.id];
  fleetState.selectedShipCount = best.aliveCount;

  // Clicking an already-ready squad immediately launches Ahead Four!
  if (best.readyCount > 0) {
    return commandFleetAheadFour(world, [best.id]) > 0;
  }
  if (best.deepSeaSyncing || best.prepCount > 0) return true;
  return commandFleetDeepSea(world, [best.id], fleetState.deepSeaWingMode || world.cfg.deepSeaWingSize);
}

// 1-Step Regional Push Gesture: dragging anywhere pushes all squads within 780u in the drag direction!
export function commandFleetRegionPush(world, wx, wy, dx, dy) {
  if (detHypot(dx, dy) < 18) return false;
  const { squads, fleetState } = world;
  const ids = [];
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    if (detHypot(sq.cx - wx, sq.cy - wy) <= 780) ids.push(sq.id);
  }
  if (ids.length === 0 && fleetState.selectedSquadIds.length > 0) {
    return commandFleetScatter(world, fleetState.selectedSquadIds, dx, dy);
  }
  if (ids.length === 0) return false;
  return commandFleetScatter(world, ids, dx, dy);
}

export function commandFleetToggleMode(world, autoLaunch, wingSize) {
  const { fleetState } = world;
  if (typeof autoLaunch === 'boolean') fleetState.autoLaunchAheadFour = autoLaunch;
  if (wingSize === 5 || wingSize === 12) fleetState.deepSeaWingMode = wingSize;
  return true;
}

// =========================================================================
// V3.1 Simplified Mirror Human Fleet Command:
// 1 Mouse Action (Drag = Deep-Sea Breakout Box S/A/B/C, max 3) + 3 Plain Skills (Q / E / Space)
// + Autonomous Full-Disc Evasion & Canon AFK Baseline (~1-3 escapes if AFK!)
// =========================================================================

// UI and coach queries must never change the AI's simulation snapshot.
export function getActiveBreakoutBoxes(world) {
  return scanBreakoutBoxes(world, false);
}

function refreshBreakoutBoxes(world) {
  return scanBreakoutBoxes(world, true);
}

function scanBreakoutBoxes(world, commit) {
  const boxes = world.fleetState.breakoutBoxes || [];
  const ships = world.ships;
  const active = [];
  for (let i = 0; i < boxes.length; i++) {
    const b = commit ? boxes[i] : { ...boxes[i] };
    let alive = 0;
    let sumX = 0;
    let sumY = 0;
    let maxPrep = 0;
    let readyCnt = 0;
    for (let j = 0; j < b.shipIds.length; j++) {
      const s = ships[b.shipIds[j]];
      if (!s) continue;
      if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
        alive++;
        sumX += s.x;
        sumY += s.y;
        if (s.state === ShipState.DEEP_SEA_READY) {
          readyCnt++;
          maxPrep = 1.0;
        } else if (s.prepProgress > maxPrep) {
          maxPrep = s.prepProgress;
        }
      }
    }
    if (alive > 0) {
      b.aliveCount = alive;
      b.cx = sumX / alive;
      b.cy = sumY / alive;
      b.maxPrep = maxPrep;
      b.readyCount = readyCnt;
      active.push(b);
    }
  }
  if (commit) world.fleetState.breakoutBoxes = active;
  return active;
}

export function evaluateBreakoutBox(world, x0, y0, x1, y1) {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const w = Math.max(40, maxX - minX);
  const h = Math.max(40, maxY - minY);
  const area = w * h;
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const candIds = world.grid.queryAABB(minX, minY, maxX, maxY, 16, []);
  const targets = [];
  for (let i = 0; i < candIds.length; i++) {
    const s = world.ships[candIds[i]];
    if (!s) continue;
    if (s.state !== ShipState.ARRAY_IDLE && s.state !== ShipState.MANEUVER) continue;
    if (s.x >= minX - 10 && s.x <= maxX + 10 && s.y >= minY - 10 && s.y <= maxY + 10) {
      targets.push(s);
    }
  }
  const rawCount = targets.length;
  // Cap per breakout channel at 24 ships (sort closest to box center so box feels tight & surgical)
  if (targets.length > 24) {
    targets.sort((a, b) => detHypot(a.x - cx, a.y - cy) - detHypot(b.x - cx, b.y - cy));
    targets.length = 24;
  }
  const count = targets.length;

  // V4.1/V4.3 Pure Deep-Sea Breakout Box Size & Timing Grading (Box itself IS organic 声东击西!):
  // In V4.3 Last-Stand Endgame (<28% ships remaining), remove Tiny penalty so 1-8 lone survivors get S-grade Lone-Ark Speed (1.34x, stealth 0.35)!
  const inLastStand = world.playerSide === 'fleet' && Boolean(world.fleetState && world.fleetState.endgameClimaxTriggered);
  let grade = 'C';
  let speedMult = 0.70;
  let aggro = 3.2;
  if (count === 0) {
    grade = '-';
    speedMult = 1.0;
    aggro = 0;
  } else if (inLastStand && count <= 8 && area <= 360000) {
    grade = 'S';
    speedMult = 1.34;
    aggro = 0.35;
  } else if (!inLastStand && count <= 3) {
    grade = 'T';
    speedMult = 0.88;
    aggro = 0.25;
  } else if (count <= 12 && area <= 290000) {
    grade = 'S';
    speedMult = inLastStand ? 1.32 : 1.24;
    aggro = inLastStand ? 0.38 : 0.45;
  } else if (count <= 17 && area <= 580000) {
    grade = 'A';
    speedMult = inLastStand ? 1.14 : 1.04;
    aggro = 1.0;
  } else if (rawCount <= 26 && area <= 1020000) {
    grade = 'B';
    speedMult = 0.86;
    aggro = 1.9;
  }

  return {
    kind: 'breakout',
    minX,
    maxX,
    minY,
    maxY,
    cx,
    cy,
    w,
    h,
    count,
    rawCount,
    grade,
    speedMult,
    aggro,
    shipIds: targets.map((s) => s.id),
  };
}

export function setFleetBreakoutBox(world, x0, y0, x1, y1, isAuto = false) {
  const { fleetState, droplet, cfg } = world;
  if (fleetState.phase === 0 && !isAuto) return false; // Locked during Canon 15s Hubris opening!

  const active = getActiveBreakoutBoxes(world);
  const maxPlayerSlots = world.playerSide === 'fleet' && fleetState.endgameClimaxTriggered ? cfg.deepSeaSlots + 1 : cfg.deepSeaSlots;
  // If player draws a box when an AFK auto-box exists, cleanly replace the auto-box first!
  if (!isAuto && active.length >= maxPlayerSlots) {
    const autoIdx = active.findIndex((b) => b.isAuto);
    if (autoIdx >= 0) {
      active.splice(autoIdx, 1);
    } else {
      return false; // All player Breakout Boxes busy!
    }
  } else if (isAuto && active.length >= 2) {
    return false;
  }

  const ev = evaluateBreakoutBox(world, x0, y0, x1, y1);
  if (ev.count === 0) return false;

  const mult = isAuto ? 0.78 : ev.speedMult;
  const maxAutoCap = isAuto ? 4 : 24;
  // Timing matters: drawing a Breakout Box right under Droplet's nose (<950u) immediately spikes its heat signature!
  const dToDroplet = detHypot(ev.cx - droplet.x, ev.cy - droplet.y);
  const effAggro = isAuto ? 0.44 : (dToDroplet < 950 ? Math.max(ev.aggro, 2.5) : ev.aggro);

  const shipIds = [];
  for (let i = 0; i < ev.shipIds.length && shipIds.length < maxAutoCap; i++) {
    const s = world.ships[ev.shipIds[i]];
    if (!s || (s.state !== ShipState.ARRAY_IDLE && s.state !== ShipState.MANEUVER)) continue;
    s.state = ShipState.DEEP_SEA_PREP;
    s.prepProgress = 0;
    s.readyCountdown = 0;
    s.microPodBoost = mult;
    s.breakoutAggro = effAggro;
    shipIds.push(s.id);
    const sq = world.squads[s.squadId];
    if (sq) {
      sq.deepSeaSyncing = true;
      sq.prepCount++;
    }
  }
  if (shipIds.length === 0) return false;

  const boxObj = {
    id: fleetState.nextBreakoutBoxId++,
    minX: ev.minX,
    maxX: ev.maxX,
    minY: ev.minY,
    maxY: ev.maxY,
    cx: ev.cx,
    cy: ev.cy,
    w: ev.w,
    h: ev.h,
    grade: isAuto ? 'AUTO' : ev.grade,
    speedMult: mult,
    aggro: effAggro,
    shipIds,
    aliveCount: shipIds.length,
    maxPrep: 0,
    readyCount: 0,
    isAuto,
    launchRewarded: false,
    createdTick: world.tick,
  };
  // Commit only successful orders. Rejected commands are absent from the replay.
  fleetState.breakoutBoxes = active;
  active.push(boxObj);
  if (!isAuto) {
    fleetState.maxManualBoxes = Math.max(fleetState.maxManualBoxes, active.filter(b => !b.isAuto).length);
    fleetState.lastPlayerOrderTick = world.tick;
    fleetState.tacticalScoreCount++;
  }
  pushEvent(world, 'deep_sea_start', { x: ev.cx, y: ev.cy, grade: boxObj.grade, count: shipIds.length, isAuto });
  return true;
}

// =========================================================================
// V4.1 Human Fleet Zero-Overlap 3-Skill Triangle (Shared Command Power 0-100⚡!)
//   Q: 电磁急停 (30⚡) -> Target: Enemy Droplet (short sharp emergency brake!)
//   E: 超压注液 (35⚡) -> Target: Friendly Breakout Boxes (cleanse Flare stall + +28% surge!)
//   Space: 舍身铸云 (65⚡) -> Target: Global Vision (brief 3.8s sensor blackout cloud around Droplet!)
// =========================================================================

export const FLEET_COOLDOWN_RATE = 1.38;
export const OVERPRESS_COOLDOWN = 8.6;
export const BRAKE_COOLDOWN = 7;
export const BRAKE_COST = 30;
const BRAKE_RANGE = 2200;
export const BRAKE_WINDOW_SECONDS = 0.7;

// Estimate intercept along the remaining dash. A locked Ahead Four ship
// changes the dash heading every tick, so use radial closing speed for it.
function incomingSnap(world) {
  const d = world.droplet, dash = d.snapDash;
  if (!dash?.active) return null;
  const speed = world.cfg.snapDashSpeed;
  const dx = dash.targetX - d.x, dy = dash.targetY - d.y;
  const length = detHypot(dx, dy);
  if (!length) return null;
  let first = null;
  for (const s of world.ships) {
    if (s.state !== ShipState.AHEAD_FOUR || s.overGDead || s.kamikazeTimer > 0) continue;
    const x = s.x - d.x, y = s.y - d.y;
    const r = detHypot(x, y);
    if (r > BRAKE_RANGE || r < 1) continue;
    const vx = speed * dx / length - s.vx, vy = speed * dy / length - s.vy;
    const locked = dash.targetShipId === s.id;
    const eta = locked ? r / (speed - (x * s.vx + y * s.vy) / r)
      : (x * vx + y * vy) / (vx * vx + vy * vy);
    if (!(eta > 0 && eta <= BRAKE_WINDOW_SECONDS && eta <= dash.timer) || (first && eta >= first.eta)) continue;
    if (!locked && (speed * eta > length + 32 || detHypot(x - vx * eta, y - vy * eta) > 32)) continue;
    first = { ship: s, eta };
  }
  return first;
}

export function brakeTarget(world) {
  const f = world.fleetState;
  return (world.precisionBrake || world.coordinatedFleet) && f.phase && f.pinSkillCd <= 0 && f.energy >= BRAKE_COST ? incomingSnap(world) : null;
}

// Skill Q (30⚡, CD 7s): 电磁急停 — 16 converging beams brake Droplet to 32% for 2.6s (Crit: 20% for 3.4s + shatters Apex Snap!)
export function commandFleetFocusPin(world) {
  const { fleetState, droplet, ships } = world;
  if (fleetState.phase === 0 || fleetState.pinSkillCd > 0 || fleetState.energy < BRAKE_COST) return false;

  const shooters = [];
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED || s.state === ShipState.ABANDONED) continue;
    const d = detHypot(s.x - droplet.x, s.y - droplet.y);
    if (d <= BRAKE_RANGE) shooters.push({ x: s.x, y: s.y, d });
  }
  if (shooters.length === 0) return false;
  shooters.sort((a, b) => a.d - b.d);
  const picked = shooters.slice(0, 16);
  const risk = brakeTarget(world);

  fleetState.energy = Math.max(0, fleetState.energy - BRAKE_COST);
  fleetState.pinSkillCd = BRAKE_COOLDOWN;
  fleetState.lastPlayerOrderTick = world.tick;
  fleetState.tacticalScoreCount++;

  let isCrit = false;
  if (fleetState.critCd <= 0 && world.rng.logic.chance(0.26)) {
    isCrit = true;
    fleetState.critCd = 18.0;
    if (!world.coordinatedFleet) world.stats.critTriggers++;
  }

  fleetState.illuminatedTimer = Math.max(fleetState.illuminatedTimer, isCrit ? 6.5 : 5.0);
  droplet.deflectTimer = Math.max(droplet.deflectTimer, isCrit ? 3.4 : 2.4);
  droplet.deflectAngle = detAtan2(picked[0].y - droplet.y, picked[0].x - droplet.x);
  droplet.laserGlareTimer = Math.max(droplet.laserGlareTimer, isCrit ? 2.4 : 1.6);

  if (isCrit) {
    if (droplet.snapDash && droplet.snapDash.active) droplet.snapDash.active = false;
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.20);
    droplet.slowTimer = Math.max(droplet.slowTimer, 3.4);
  } else if (droplet.dragonTimer <= 0 && droplet.flareTimer <= 0) {
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.32);
    droplet.slowTimer = Math.max(droplet.slowTimer, 2.6);
  } else {
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.76);
    droplet.slowTimer = Math.max(droplet.slowTimer, 1.4);
  }

  if (risk) {
    droplet.snapDash.active = false;
    const ship = risk.ship;
    // In Last Stand the next Q may be ready before this ship escapes.
    const hits = fleetState.brakes ??= {};
    hits[ship.id] = fleetState.lastBrake = { shipId: ship.id, tick: world.tick };
    pushTelemetry(world, 'evFleetInterrupt', { name: ship.nameZh, nameEn: ship.nameEn }, 'good');
  }
  pushEvent(world, 'focus_pin_salvo', {
    tx: droplet.x,
    ty: droplet.y,
    isCrit,
    beams: picked.map((p) => [Math.round(p.x), Math.round(p.y)]),
  });
  if (isCrit) {
    pushEvent(world, 'fleet_crit', { kind: 'barrage', x: droplet.x, y: droplet.y, n: picked.length });
    pushTelemetry(world, 'evFleetCritBarrage', { n: picked.length }, 'good');
  } else if (!risk) {
    pushTelemetry(world, 'evFleetFocusPin', { n: picked.length }, 'good');
  }
  return true;
}

// Skill E (35⚡, CD 8.6s): 超压注液 — cleanses ALL Flare stalls & surges ALL active Breakout Boxes by +28% (Crit: +44%!)
export function commandFleetOverpressure(world) {
  const { fleetState, ships, cfg } = world;
  if (fleetState.phase === 0 || fleetState.overpressSkillCd > 0 || fleetState.energy < 35) return false;

  let affected = 0;
  let cleansed = 0;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
      affected++;
    }
  }
  if (affected === 0) return false;
  const activeBoxes = refreshBreakoutBoxes(world);

  fleetState.energy = Math.max(0, fleetState.energy - 35);
  fleetState.overpressSkillCd = OVERPRESS_COOLDOWN;
  fleetState.lastPlayerOrderTick = world.tick;
  fleetState.tacticalScoreCount++;

  let isCrit = false;
  if (fleetState.critCd <= 0 && world.rng.logic.chance(0.26)) {
    isCrit = true;
    fleetState.critCd = 18.0;
    if (!world.coordinatedFleet) world.stats.critTriggers++;
  }

  const boostAmt = isCrit ? 0.44 : 0.28;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DEEP_SEA_PREP) {
      if (s.deepSeaStallTimer > 0) {
        s.deepSeaStallTimer = 0;
        cleansed++;
      }
      s.prepProgress = Math.min(1.0, s.prepProgress + boostAmt);
      if (s.prepProgress >= 1.0) {
        s.state = ShipState.DEEP_SEA_READY;
        s.readyCountdown = isCrit ? Math.min(1.2, cfg.deepSeaIgniteTime * 0.4) : cfg.deepSeaIgniteTime * 0.72;
      }
    } else if (s.state === ShipState.DEEP_SEA_READY) {
      if (s.deepSeaStallTimer > 0) {
        s.deepSeaStallTimer = 0;
        cleansed++;
      }
      s.readyCountdown = Math.max(0.15, s.readyCountdown - (isCrit ? 2.2 : 1.3));
    }
  }

  const targets = world.coordinatedFleet ? world.squads.filter(s => s.prepCount || s.readyCount) : activeBoxes;
  const boxPoints = targets.map((b) => [Math.round(b.cx), Math.round(b.cy)]);
  pushEvent(world, 'overpressure_cast', { count: affected, cleansed, isCrit, boostPct: Math.round(boostAmt * 100), points: boxPoints });
  if (isCrit) {
    const pt = boxPoints[0] || [0, 0];
    pushEvent(world, 'fleet_crit', { kind: 'overpressure', x: pt[0], y: pt[1], count: affected });
    pushTelemetry(world, 'evFleetCritOverpress', { count: affected }, 'good');
  } else {
    pushTelemetry(world, 'evFleetOverpress', { count: affected, pct: Math.round(boostAmt * 100) }, 'good');
  }
  return true;
}

// Legacy alias kept for replay compatibility
export function commandFleetFeintBeacon(world) {
  return commandFleetOverpressure(world);
}

export const CLOUD_COOLDOWN = 12.2;
// The first impact starts the blackout. Later ships still detonate and break lock.
export function cloudDuration(world, critical = false) {
  return (critical ? 5 : 4) + (world.legacyCloud ? 0.5 : 0);
}

export function commandFleetCloudCage(world) {
  const { fleetState, droplet, ships } = world;
  if (fleetState.phase === 0 || fleetState.cageSkillCd > 0 || fleetState.energy < 50) return false;

  // Prefer non-Deep-Sea ships first so we NEVER steal ships from player's charging Breakout Boxes unless needed!
  // V4.4: Prefer dramatic mid-range ships (450-1450u) so players visibly watch 8 Ahead-Four comets streak across space into Droplet!
  const freeCands = [];
  const dsCands = [];
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.heroId || s.kamikazeTimer > 0) continue;
    const d = detHypot(s.x - droplet.x, s.y - droplet.y);
    const prefScore = d < 420 ? (420 - d) * 2.2 + 650 : Math.abs(d - 820);
    if (s.state === ShipState.ARRAY_IDLE || s.state === ShipState.MANEUVER) {
      freeCands.push({ s, d, prefScore });
    } else if (s.state === ShipState.DEEP_SEA_PREP) {
      dsCands.push({ s, d, prefScore });
    }
  }
  freeCands.sort((a, b) => a.prefScore - b.prefScore);
  dsCands.sort((a, b) => a.prefScore - b.prefScore);
  const pool = (world.coordinatedFleet || freeCands.length >= 8) ? freeCands : freeCands.concat(dsCands);
  if (pool.length < 2) return false;
  // V4.3 Smart Last-Stand Conservation: when few ships remain (<24), sacrifice 2-5 heroes instead of burning your last 8 survivors!
  const desiredCount = pool.length < 24 ? Math.min(5, Math.max(2, Math.floor(pool.length * 0.35))) : 8;
  const martyrs = pool.slice(0, Math.min(desiredCount, pool.length));

  fleetState.energy = Math.max(0, fleetState.energy - 50);
  fleetState.cageSkillCd = CLOUD_COOLDOWN;
  // Count actual launches, before assigning the interceptors. Never prune
  // or update boxes from diagnostics, since that would affect the simulation.
  fleetState.cloudCasts++;
  const charging = fleetState.breakoutBoxes.filter(b => !b.isAuto && b.shipIds.some(id =>
    ships[id].state === ShipState.DEEP_SEA_PREP || ships[id].state === ShipState.DEEP_SEA_READY));
  if (charging.length >= 2) fleetState.multiBoxClouds++;
  fleetState.lastPlayerOrderTick = world.tick;
  fleetState.tacticalScoreCount++;

  let isCrit = false;
  if (fleetState.critCd <= 0 && world.rng.logic.chance(0.25)) {
    isCrit = true;
    fleetState.critCd = 18.0;
    if (!world.coordinatedFleet) world.stats.critTriggers++;
    fleetState.energy = Math.min(fleetState.energyMax, fleetState.energy + 20);
  }

  const duration = cloudDuration(world, isCrit);
  const origins = [];
  for (let i = 0; i < martyrs.length; i++) {
    const s = martyrs[i].s;
    s.state = ShipState.MANEUVER;
    s.prepProgress = 0;
    s.readyCountdown = 0;
    s.kamikazeTimer = world.coordinatedFleet ? 1.65 : 3.0;
    s.kamikazeWarmup = world.coordinatedFleet ? 0.8 : 0.18;
    s.kamikazeCrit = isCrit;
    s.angle = detAtan2(droplet.y - s.y, droplet.x - s.x);
    origins.push([Math.round(s.x), Math.round(s.y)]);
  }

  // Only the human Fleet gets launch-time disruption. The opponent must hit.
  if (world.coordinatedFleet) {
    fleetState.chargeEnd = world.tick + 99;
  } else {
    droplet.flareTimer = 0;
    if (droplet.snapDash && droplet.snapDash.active) droplet.snapDash.active = false;
  }

  pushEvent(world, 'cloud_cage_launch', {
    x: droplet.x,
    y: droplet.y,
    count: martyrs.length,
    isCrit,
    origins,
  });
  if (world.coordinatedFleet) {
    pushTelemetry(world, 'evIncomingCloud', null, 'warn');
  } else if (isCrit) {
    pushEvent(world, 'fleet_crit', { kind: 'cage', x: droplet.x, y: droplet.y, r: 680, duration });
    pushEvent(world, 'energy_gain', { x: droplet.x, y: droplet.y, amount: 20 });
    pushTelemetry(world, 'evFleetCritCage', { count: martyrs.length }, 'good');
  } else {
    pushTelemetry(world, 'evFleetCloudCage', { count: martyrs.length }, 'warn');
  }
  return true;
}

// Skill 1 (Q): 紧急疏散 — nearby squads burst away & sideways across the full disc with 2.4s emergency thruster boost!
export function commandFleetEvadeSkill(world) {
  const { fleetState, droplet, squads } = world;
  if (fleetState.phase === 0 || fleetState.evadeSkillCd > 0) return false;

  const dCos = detCos(droplet.angle);
  const dSin = detSin(droplet.angle);
  const perpX = -dSin;
  const perpY = dCos;
  let affected = 0;

  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const ox = sq.cx - droplet.x;
    const oy = sq.cy - droplet.y;
    const dist = detHypot(ox, oy);
    if (dist > 2500) continue;

    // Smart full-disc scatter: split perpendicular off Droplet's nose + steer toward open disc space (never pile into outer rim!)
    const side = (ox * dSin - oy * dCos) >= 0 ? -1 : 1;
    const curR = detHypot(sq.cx, sq.cy);
    const homeR = 1100 + ((sq.id * 373) % 1850); // Full-disc staggered radii [1100..2950]!
    const invR = 1 / Math.max(1, curR);
    const radBias = curR > homeR ? -0.35 : 0.25;
    const invD = 1 / Math.max(1, dist);
    const vx = perpX * side * 0.65 + (ox * invD) * 0.35 + (sq.cx * invR) * radBias;
    const vy = perpY * side * 0.65 + (oy * invD) * 0.35 + (sq.cy * invR) * radBias;
    if (commandFleetScatter(world, [sq.id], vx, vy)) affected++;
  }

  if (affected > 0) {
    fleetState.evadeSkillCd = 8.0;
    fleetState.evadeBoostTimer = 2.4;
    fleetState.lastPlayerOrderTick = world.tick;
    fleetState.tacticalScoreCount++;
    pushEvent(world, 'fleet_global_order', { kind: 'evade', x: droplet.x, y: droplet.y, affected });
    pushTelemetry(world, 'evFleetEvade', { n: affected }, 'good');
  }
  return affected > 0;
}

// Skill 2 (E): 火力阻击 — auto-triggers nearby warships within 1850u to barrage Droplet: illuminates 6.5s & slows to 45% for 3.2s!
export function commandFleetBarrageSkill(world) {
  const { fleetState, droplet, squads } = world;
  if (fleetState.phase === 0 || fleetState.barrageSkillCd > 0) return false;

  const cands = [];
  for (let i = 0; i < squads.length; i++) {
    const sq = squads[i];
    if (sq.aliveCount === 0) continue;
    const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
    if (d <= 1950) cands.push({ sq, d });
  }
  if (cands.length === 0) return false;
  cands.sort((a, b) => a.d - b.d);
  const shooters = cands.slice(0, 3);

  // V3.2 Human Fleet Crit ①: Barrage Electromagnetic Overload Crit (30% chance, 18s CD -> severe 22% speed stall for 4.5s + disrupts Snap!)
  let barrageCrit = false;
  if (fleetState.critCd <= 0 && world.rng.logic.chance(0.30)) {
    barrageCrit = true;
    fleetState.critCd = 18.0;
    world.stats.critTriggers++;
  }

  fleetState.barrageSkillCd = 9.0;
  fleetState.lastPlayerOrderTick = world.tick;
  fleetState.illuminatedTimer = Math.max(fleetState.illuminatedTimer, barrageCrit ? 8.5 : 6.5);
  fleetState.ghostX = droplet.x;
  fleetState.ghostY = droplet.y;
  fleetState.ghostAge = 0;
  droplet.deflectTimer = Math.max(droplet.deflectTimer, barrageCrit ? 3.8 : 2.6);
  droplet.deflectAngle = detAtan2(shooters[0].sq.cy - droplet.y, shooters[0].sq.cx - droplet.x);
  droplet.laserGlareTimer = Math.max(droplet.laserGlareTimer, barrageCrit ? 2.6 : 1.8);
  if (barrageCrit) {
    // Severe overload crit breaks through even Apex Snap momentum and heavily drags Droplet to 22% speed!
    if (droplet.snapDash && droplet.snapDash.active) droplet.snapDash.active = false;
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.22);
    droplet.slowTimer = Math.max(droplet.slowTimer, 4.5);
  } else if (droplet.dragonTimer <= 0 && droplet.flareTimer <= 0) {
    droplet.slowFactor = Math.min(droplet.slowFactor, 0.45);
    droplet.slowTimer = Math.max(droplet.slowTimer, 3.2);
  }
  fleetState.tacticalScoreCount++;
  for (let i = 0; i < shooters.length; i++) {
    pushEvent(world, 'railgun_salvo', { x: shooters[i].sq.cx, y: shooters[i].sq.cy, tx: droplet.x, ty: droplet.y });
  }
  if (barrageCrit) {
    pushEvent(world, 'fleet_crit', { kind: 'barrage', x: droplet.x, y: droplet.y, n: shooters.length });
    pushTelemetry(world, 'evFleetCritBarrage', { n: shooters.length }, 'good');
  } else {
    pushTelemetry(world, 'evFleetBarrage', { n: shooters.length }, 'good');
  }
  return true;
}

// Skill 3 (Space): 强行前进四 — immediately launches ALL Ready OR >=60% Deep-Sea ships! (Early launch trades partial crew for clutch escape!)
export function commandFleetForceAheadFour(world) {
  const { fleetState, droplet, ships } = world;
  if (fleetState.phase === 0 || fleetState.forceLaunchCd > 0) return false;

  let launched = 0;
  let forcedEarly = 0;
  let crewLost = 0;
  let sampleShip = null;

  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DEEP_SEA_READY || (s.state === ShipState.DEEP_SEA_PREP && s.prepProgress >= 0.60)) {
      const wasEarly = s.state === ShipState.DEEP_SEA_PREP;
      const awayD = detAtan2(s.y - droplet.y, s.x - droplet.x);
      const awayC = detAtan2(s.y, s.x);
      const ang = detAtan2(detSin(awayD) * 0.6 + detSin(awayC) * 0.4, detCos(awayD) * 0.6 + detCos(awayC) * 0.4);
      if (wasEarly) {
        forcedEarly++;
        const lossFrac = Math.min(0.70, (1 - s.prepProgress) * 1.45);
        crewLost += Math.round(500 * lossFrac);
      }
      s.state = ShipState.AHEAD_FOUR;
      s.overGDead = false;
      s.aheadFourAngle = ang;
      s.angle = ang;
      s.aheadFourTimer = 0;
      s.prepProgress = 1.0;
      s.readyCountdown = 0;
      launched++;
      if (!sampleShip || s.heroId) sampleShip = s;
    }
  }

  if (launched > 0) {
    fleetState.forceLaunchCd = 10.0;
    fleetState.lastPlayerOrderTick = world.tick;
    fleetState.forcedCrewLoss += crewLost;
    fleetState.tacticalScoreCount++;
    pushEvent(world, 'ahead_four_launch', { count: launched, forcedEarly });
    if (forcedEarly > 0) {
      pushTelemetry(world, 'evFleetForceLaunch', { count: launched, loss: crewLost.toLocaleString() }, 'warn');
    } else if (sampleShip) {
      pushTelemetry(world, 'evAheadFourAlert', { name: sampleShip.nameZh, nameEn: sampleShip.nameEn }, 'good');
    }
  }
  return launched > 0;
}

// Autonomous Full-Disc Evasion + Canon AFK Deep-Sea Baseline (~1-3 escapes if player is AFK!)
function stepFleetAutonomousBaseline(world) {
  const { fleetState, droplet, squads, ships, rng } = world;
  if (world.playerSide !== 'fleet' || fleetState.phase === 0) return;

  // 1) Brisk 360° Full-Rim Expansion (matches Droplet mode's fleetAI.js: spreads cleanly all the way out to r=2720..3300 so late-game spans the huge perimeter!)
  if (world.tick % 36 === 0) {
    const dCos = detCos(droplet.angle);
    const dSin = detSin(droplet.angle);
    const perpX = -dSin;
    const perpY = dCos;

    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (sq.aliveCount === 0) continue;
      const ox = sq.cx - droplet.x;
      const oy = sq.cy - droplet.y;
      const dist = detHypot(ox, oy);
      const curR = detHypot(sq.cx, sq.cy);

      const invR = 1 / Math.max(1, curR);
      const rx = curR > 25 ? sq.cx * invR : detCos((sq.id / squads.length) * Math.PI * 2);
      const ry = curR > 25 ? sq.cy * invR : detSin((sq.id / squads.length) * Math.PI * 2);
      // 360° azimuth fan-out so squads never collapse into two opposite moon arcs!
      const fanAng = ((sq.id * 137.508) * Math.PI) / 180;
      const fx = detCos(fanAng);
      const fy = detSin(fanAng);

      if (curR > 2440) {
        // Reached outer rim belt [2440..2920]: glide tangentially around the 360° perimeter away from Droplet!
        const t1x = -ry;
        const t1y = rx;
        const tSign = (t1x * ox + t1y * oy) >= 0 ? 1 : -1;
        const inward = curR > 2760 ? 0.35 : 0.06;
        commandFleetScatter(world, [sq.id], t1x * tSign * 0.92 - rx * inward, t1y * tSign * 0.92 - ry * inward);
      } else if (dist < 1450) {
        // Dodge perpendicularly off Droplet's nose while expanding outward toward the outer rim!
        const side = (ox * dSin - oy * dCos) >= 0 ? -1 : 1;
        commandFleetScatter(world, [sq.id], perpX * side * 0.62 + rx * 0.38, perpY * side * 0.62 + ry * 0.38);
      } else if (!sq.hasMoveOrder || world.tick % 144 === 0) {
        // Steady 360° outward expansion toward the outer perimeter (blended radial + golden-angle fan)
        commandFleetScatter(world, [sq.id], rx * 0.72 + fx * 0.28, ry * 0.72 + fy * 0.28);
      }
    }
  }

  // 2) Canon AFK Baseline: if player hasn't issued an order for >=10s (and >=28s elapsed),
  // clumsy autonomous captains (favoring Quantum / Bronze Age) open up to 2 opposite-side slow breakouts (~1-3 canon survivors on AFK!)
  if (world.tick % 90 === 0 && world.tick >= 28 * 60) {
    const activeBoxes = refreshBreakoutBoxes(world);
    const playerIdle = world.tick - fleetState.lastPlayerOrderTick >= 10 * 60;
    if (playerIdle && activeBoxes.length < 2) {
      let bestSq = null;
      let bestSc = -Infinity;
      for (let i = 0; i < squads.length; i++) {
        const sq = squads[i];
        if (sq.aliveCount < 4 || sq.deepSeaSyncing || sq.prepCount > 0 || sq.readyCount > 0) continue;
        const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
        if (d < 900) continue;
        let minSep = 4000;
        for (let k = 0; k < activeBoxes.length; k++) {
          const sep = detHypot(sq.cx - activeBoxes[k].cx, sq.cy - activeBoxes[k].cy);
          if (sep < minSep) minSep = sep;
        }
        let hasHero = false;
        for (let j = 0; j < sq.shipIds.length; j++) {
          const sh = ships[sq.shipIds[j]];
          if (sh && (sh.heroId === 'quantum' || sh.heroId === 'bronze') && sh.state !== ShipState.DESTROYED && sh.state !== ShipState.ESCAPED) {
            hasHero = true;
            break;
          }
        }
        const sc = d * 0.65 + (activeBoxes.length > 0 ? minSep * 0.85 : 0) + (hasHero ? 1600 : 0) + rng.logic.range(-220, 220);
        if (sc > bestSc) {
          bestSc = sc;
          bestSq = sq;
        }
      }
      if (bestSq) {
        setFleetBreakoutBox(world, bestSq.cx - 115, bestSq.cy - 95, bestSq.cx + 115, bestSq.cy + 95, true);
      }
    }
  }

  // 3) Canon Uncontrolled Over-G Panic Ahead Four (1-6 doomed ships/match disobey orders & slam 120G without Deep-Sea!)
  if (
    world.tick % 90 === 0 &&
    fleetState.phase >= 2 &&
    fleetState.overGCooldown <= 0 &&
    world.stats.overGLaunched < (fleetState.overGTargetTotal || 4)
  ) {
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (sq.aliveCount < 3 || sq.abandoned) continue;
      const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
      const terrified = (sq.prepCount > 0 && d < 760) || d < 460;
      if (terrified && rng.logic.chance(0.18)) {
        const cnt = triggerPanicOverGAheadFour(world, sq.id, 1);
        if (cnt > 0) {
          fleetState.overGCooldown = 26.0;
          break;
        }
      }
    }
  }
}

export function commandFleetIntercept(world, squadIds) {
  const { droplet, fleetState } = world;
  let fired = false;
  for (let i = 0; i < squadIds.length; i++) {
    const sq = world.squads[squadIds[i]];
    if (!sq || sq.aliveCount === 0 || sq.interceptCharges <= 0 || sq.interceptCd > 0) continue;
    sq.interceptCharges--;
    sq.interceptCd = 9.0;
    fired = true;
    const d = detHypot(sq.cx - droplet.x, sq.cy - droplet.y);
    if (d < 1550) {
      fleetState.illuminatedTimer = Math.max(fleetState.illuminatedTimer, 6.0);
      fleetState.ghostX = droplet.x;
      fleetState.ghostY = droplet.y;
      fleetState.ghostAge = 0;
      droplet.deflectTimer = Math.max(droplet.deflectTimer, 2.2);
      droplet.deflectAngle = detAtan2(sq.cy - droplet.y, sq.cx - droplet.x);
      droplet.laserGlareTimer = Math.max(droplet.laserGlareTimer, 1.35);
      if (droplet.dragonTimer <= 0 && droplet.flareTimer <= 0) {
        droplet.slowFactor = Math.min(droplet.slowFactor, 0.62);
        droplet.slowTimer = Math.max(droplet.slowTimer, 2.2);
        fleetState.tacticalScoreCount++;
        if (world.playerSide === 'droplet') pushTelemetry(world, 'evRailgunHit', null, 'warn');
      }
    }
    pushEvent(world, 'railgun_salvo', { x: sq.cx, y: sq.cy, tx: droplet.x, ty: droplet.y });
  }
  return fired;
}

// Canon Abandon Ship Protocol: eject escape lifeboats (ignored by Droplet); empty hulls power down & drift dark!
export function commandFleetAbandonDecoy(world, squadIds) {
  const { droplet } = world;
  let count = 0;
  let sampleShip = null;
  for (let i = 0; i < squadIds.length; i++) {
    const sq = world.squads[squadIds[i]];
    if (!sq || sq.aliveCount === 0 || sq.abandoned) continue;
    for (let j = 0; j < sq.shipIds.length; j++) {
      const s = world.ships[sq.shipIds[j]];
      if (world.coordinatedFleet && s.kamikazeTimer > 0) continue;
      if (s.state === ShipState.ARRAY_IDLE || s.state === ShipState.MANEUVER || s.state === ShipState.DEEP_SEA_PREP) {
        const away = detAtan2(s.y - droplet.y, s.x - droplet.x) + world.rng.logic.range(-0.4, 0.4);
        world.lifeboats.push({ x: s.x, y: s.y, vx: detCos(away) * 80, vy: detSin(away) * 80, alive: true, value: 0.35 });
        s.state = ShipState.ABANDONED;
        s.prepProgress = 0;
        s.readyCountdown = 0;
        s.vx *= 0.35;
        s.vy *= 0.35;
        if (!sampleShip || s.heroId) sampleShip = s;
        count++;
      }
    }
    sq.abandoned = true;
    sq.deepSeaSyncing = false;
  }
  if (count > 0 && sampleShip) {
    pushTelemetry(
      world,
      'evDecoyLaunched',
      { name: sampleShip.nameZh, nameEn: sampleShip.nameEn, count },
      'good'
    );
    pushEvent(world, 'abandon_decoy', { count });
  }
  return count > 0;
}

// Canon Panic Over-G Ahead Four: doomed ship slams Ahead Four BEFORE finishing Deep-Sea — 120G kills entire crew instantly,
// leaving a spectral unmanned warship racing toward deep space! Player may choose to intercept it or ignore it for live threats.
export function triggerPanicOverGAheadFour(world, squadId, maxShips = 2) {
  const { droplet } = world;
  const sq = world.squads[squadId];
  if (!sq || sq.aliveCount === 0 || sq.abandoned) return 0;

  let launched = 0;
  let leadShip = null;
  for (let j = 0; j < sq.shipIds.length && launched < maxShips; j++) {
    const s = world.ships[sq.shipIds[j]];
    if (world.coordinatedFleet && s.kamikazeTimer > 0) continue;
    if (!s || s.heroId) continue;
    if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.MANEUVER) {
      const awayD = detAtan2(s.y - droplet.y, s.x - droplet.x);
      const awayC = detAtan2(s.y, s.x);
      const ang = detAtan2(detSin(awayD) * 0.65 + detSin(awayC) * 0.35, detCos(awayD) * 0.65 + detCos(awayC) * 0.35);
      s.state = ShipState.AHEAD_FOUR;
      s.overGDead = true;
      s.prepProgress = 0;
      s.readyCountdown = 0;
      s.aheadFourAngle = ang;
      s.angle = ang;
      s.aheadFourTimer = 0;
      if (!leadShip) leadShip = s;
      launched++;
    }
  }
  if (launched > 0 && leadShip) {
    world.stats.overGLaunched += launched;
    pushTelemetry(
      world,
      'evOverGAheadFour',
      { name: leadShip.nameZh, nameEn: leadShip.nameEn, count: launched, crew: launched * 500 },
      'danger'
    );
    pushEvent(world, 'ahead_four_launch', { count: launched, overG: true });
  }
  return launched;
}

// =========================================================================
// Destruction, Debris Cloud & Main 60Hz Step
// =========================================================================

function getCloudDensityAt(world, x, y) {
  let d = 0;
  const clouds = world.debrisClouds;
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < c.r * c.r) {
      d += c.alpha * (1 - Math.sqrt(dx * dx + dy * dy) / c.r);
      if (d >= 1.2) return 1.2;
    }
  }
  return d;
}

function captureSnapshot(world, labelKey) {
  const sampleShips = [];
  const step = Math.max(1, Math.floor(world.ships.length / 260));
  for (let i = 0; i < world.ships.length; i += step) {
    const s = world.ships[i];
    sampleShips.push([Math.round(s.x), Math.round(s.y), s.state]);
  }
  return {
    tick: world.tick,
    labelKey,
    dropletX: Math.round(world.droplet.x),
    dropletY: Math.round(world.droplet.y),
    dropletAngle: world.droplet.angle,
    destroyed: world.stats.destroyed,
    escaped: world.stats.escaped,
    ships: sampleShips,
  };
}

function destroyShip(world, ship, isFuelCore, isChain = false, isSpearCut = false) {
  if (ship.state === ShipState.DESTROYED || ship.state === ShipState.ESCAPED) return;
  const wasDeepSea = ship.state === ShipState.DEEP_SEA_PREP || ship.state === ShipState.DEEP_SEA_READY;
  ship.state = ShipState.DESTROYED;
  ship.destroyedTick = world.tick;
  ship.hitFuelCore = isFuelCore;

  world.stats.destroyed++;
  if (isFuelCore) world.stats.fuelKills++;
  else world.stats.grazeKills++;

  if (isFuelCore) {
    const isMartyr = world.playerSide === 'fleet' && ship.sacrificeTimer > 0;
    if (isMartyr) {
      ship.sacrificeTimer = 0;
      const sb = world.fleetState.sacrificeBox;
      if (sb && sb.energyEarned < 18) {
        sb.energyEarned += 2;
        world.fleetState.energy = Math.min(world.fleetState.energyMax, world.fleetState.energy + 2);
      }
      // Martyr detonation drags Droplet down slightly & spawns thick blinding cloud!
      if (world.droplet.dragonTimer <= 0) {
        world.droplet.slowFactor = Math.min(world.droplet.slowFactor, 0.58);
        world.droplet.slowTimer = Math.max(world.droplet.slowTimer, 1.4);
      }
    }
    if (world.debrisClouds.length < 160) {
      world.debrisClouds.push({
        x: ship.x,
        y: ship.y,
        r: world.cfg.cloudMaxRadius * (isMartyr ? 0.52 : 0.28),
        maxR: world.cfg.cloudMaxRadius * (isMartyr ? 1.35 : 1.0),
        age: 0,
        alpha: isMartyr ? 0.96 : 0.85,
        ignitedTimer: isMartyr ? 0.75 : 0,
        igniteCd: 0,
      });
    } else {
      const c = world.debrisClouds[world.stats.destroyed % world.debrisClouds.length];
      c.x = (c.x + ship.x) * 0.5;
      c.y = (c.y + ship.y) * 0.5;
      c.alpha = Math.min(1.0, c.alpha + 0.14);
      c.age = Math.min(c.age, 12);
    }

    if (!isChain) {
      const isDragon = world.droplet.dragonTimer > 0;
      const blastR = isDragon ? world.cfg.dragonOverheatRadius : world.cfg.aoeRadius;
      const neighbors = world.grid.queryRadius(ship.x, ship.y, blastR, []);
      let dragonChains = 0;
      for (let i = 0; i < neighbors.length; i++) {
        const ns = world.ships[neighbors[i]];
        if (ns.id === ship.id || ns.state === ShipState.DESTROYED || ns.state === ShipState.ESCAPED) continue;
        const d = detHypot(ns.x - ship.x, ns.y - ship.y);
        if (isDragon) {
          if (d <= blastR && dragonChains < 3) {
            world.pendingChainNukes.push({ shipId: ns.id, tick: world.tick + 5 + dragonChains * 2 });
            dragonChains++;
          }
        } else if (d <= world.cfg.aoeRadius && world.rng.logic.chance(0.26)) {
          world.pendingChainNukes.push({ shipId: ns.id, tick: world.tick + 18 });
        }
      }
      if (isDragon && dragonChains > 0) {
        pushEvent(world, 'dragon_overheat', { x: ship.x, y: ship.y, r: blastR });
      }
    }
  }

  world.replay.killEvents.push({
    tick: world.tick,
    x: Math.round(ship.x),
    y: Math.round(ship.y),
    isFusion: isFuelCore,
    isSpearCut,
    isHero: Boolean(ship.heroId),
    nameZh: ship.nameZh,
    nameEn: ship.nameEn,
  });

  if (isSpearCut) {
    world.stats.spearCuts++;
    world.droplet.energy = Math.min(world.cfg.energyMax, world.droplet.energy + world.cfg.energyRewardSpearCut);
    world.hitstopTicks = Math.max(world.hitstopTicks, 3);
    pushTelemetry(
      world,
      ship.overGDead ? 'evOverGSpearCut' : 'evSpearCut',
      { name: ship.nameZh, nameEn: ship.nameEn },
      'warn'
    );
  } else if (wasDeepSea && !isChain) {
    world.stats.deepSeaKills++;
    world.droplet.energy = Math.min(world.cfg.energyMax, world.droplet.energy + world.cfg.energyRewardDeepSeaKill);
  }

  world.droplet.lastReflectionColor = isSpearCut ? '#80f4ff' : wasDeepSea ? '#40f4ff' : '#ff6b3d';
  if (!isChain) {
    world.droplet.impactFlashTimer = Math.max(world.droplet.impactFlashTimer, isSpearCut ? 0.45 : 0.24);
  }

  pushEvent(world, isFuelCore ? 'nuke_kill' : 'graze_kill', {
    x: ship.x,
    y: ship.y,
    shipId: ship.id,
    combo: world.droplet.chainCount,
    isChain,
    isSpearCut,
    isDeepSeaKill: wasDeepSea && !isChain,
  });
}

export function stepWorld(world, dropletAIUpdate = null, fleetAIUpdate = null) {
  if (world.finished) return;
  if (world.hitstopTicks > 0) {
    world.hitstopTicks--;
    return;
  }

  const { cfg, droplet, fleetState, ships, squads } = world;
  world.tick++;
  const sec = world.tick / 60;

  // Historical Ghost Banners
  const histTimes = [13, 27, 52, 130, 200];
  const histKeys = ['evHistory1', 'evHistory2', 'evHistory3', 'evHistory4', 'evHistory5'];
  if (world.stats.historyBannerIndex < histTimes.length && sec >= histTimes[world.stats.historyBannerIndex]) {
    pushTelemetry(world, histKeys[world.stats.historyBannerIndex], null, 'history');
    world.stats.historyBannerIndex++;
  }

  // Seeded Events
  for (let i = 0; i < world.scheduledEvents.length; i++) {
    const ev = world.scheduledEvents[i];
    if (!ev.triggered && world.tick >= ev.triggerTick) {
      ev.triggered = true;
      if (ev.type === 'zhao_li') {
        fleetState.phase = Math.max(fleetState.phase, 2);
        fleetState.illuminatedTimer = Math.max(fleetState.illuminatedTimer, 7.0);
        pushTelemetry(world, 'evZhaoLi', null, 'good');
      } else if (ev.type === 'collision') {
        let victims = 0;
        for (let k = 0; k < ships.length && victims < 2; k++) {
          if (ships[k].state === ShipState.MANEUVER) {
            destroyShip(world, ships[k], true, true, false);
            victims++;
          }
        }
        pushTelemetry(world, 'evCollision', null, 'danger');
      }
    }
  }

  // Shared Propulsion Energy Regen & Skill Timers
  if (droplet.energy < cfg.energyMax) {
    droplet.energy = Math.min(cfg.energyMax, droplet.energy + cfg.energyRegenPerSec * DT);
  }
  if (droplet.skillGlobalCd > 0) droplet.skillGlobalCd = Math.max(0, droplet.skillGlobalCd - DT);
  if (droplet.dragonTimer > 0) droplet.dragonTimer = Math.max(0, droplet.dragonTimer - DT);
  if (droplet.dragonCd > 0) droplet.dragonCd = Math.max(0, droplet.dragonCd - DT);
  if (droplet.flareTimer > 0) droplet.flareTimer = Math.max(0, droplet.flareTimer - DT);
  if (droplet.flareCd > 0) droplet.flareCd = Math.max(0, droplet.flareCd - DT);
  if (droplet.critCd > 0) droplet.critCd = Math.max(0, droplet.critCd - DT);
  if (droplet.clutchCritCd > 0) droplet.clutchCritCd = Math.max(0, droplet.clutchCritCd - DT);
  if (droplet.critTimer > 0) {
    droplet.critTimer = Math.max(0, droplet.critTimer - DT);
    if (droplet.critTimer <= 0) {
      droplet.critSpeedMult = 1.0;
      droplet.critType = null;
    }
  }
  if (droplet.slowTimer > 0) {
    droplet.slowTimer -= DT;
    if (droplet.slowTimer <= 0) droplet.slowFactor = 1.0;
  }
  if (droplet.laserGlareTimer > 0) droplet.laserGlareTimer = Math.max(0, droplet.laserGlareTimer - DT);
  if (droplet.impactFlashTimer > 0) droplet.impactFlashTimer = Math.max(0, droplet.impactFlashTimer - DT);
  if (droplet.deflectTimer > 0) droplet.deflectTimer = Math.max(0, droplet.deflectTimer - DT);
  if (world.tick % 4 === 0) droplet.inCloudDensity = getCloudDensityAt(world, droplet.x, droplet.y);
  if (droplet.chainTimer > 0) {
    droplet.chainTimer -= DT;
    if (droplet.chainTimer <= 0) droplet.chainCount = 0;
  }

  fleetState.ghostAge += DT;
  if (fleetState.globalRadialCd > 0) fleetState.globalRadialCd = Math.max(0, fleetState.globalRadialCd - DT);
  // The fourth slot opens at 22% remaining. Faster cooldowns and regen start below 18%.
  const fleetResolvedRatio =
    (world.stats.destroyed + world.stats.escaped + world.stats.overGEscaped) / Math.max(1, world.stats.totalShips);
  const fleetEndgameFrac =
    world.playerSide === 'fleet' && fleetResolvedRatio >= 0.82
      ? Math.min(1, (fleetResolvedRatio - 0.82) / 0.18)
      : 0;
  if (world.playerSide === 'fleet' && fleetState.phase >= 1 && fleetResolvedRatio >= 0.78 && !fleetState.endgameClimaxTriggered) {
    fleetState.endgameClimaxTriggered = true;
    fleetState.endgameClimaxBannerTimer = 6.5;
    pushEvent(world, 'fleet_endgame_climax', { x: droplet.x, y: droplet.y });
    pushTelemetry(world, 'evFleetEndgameClimax', null, 'warn');
  }
  if (fleetState.endgameClimaxBannerTimer > 0) {
    fleetState.endgameClimaxBannerTimer = Math.max(0, fleetState.endgameClimaxBannerTimer - DT);
  }
  const fleetSkillCdDt = fleetEndgameFrac > 0 ? DT * FLEET_COOLDOWN_RATE : DT;

  if (fleetState.globalSplitCd > 0) fleetState.globalSplitCd = Math.max(0, fleetState.globalSplitCd - DT);
  if (fleetState.evadeSkillCd > 0) fleetState.evadeSkillCd = Math.max(0, fleetState.evadeSkillCd - DT);
  if (fleetState.evadeBoostTimer > 0) fleetState.evadeBoostTimer = Math.max(0, fleetState.evadeBoostTimer - DT);
  if (fleetState.barrageSkillCd > 0) fleetState.barrageSkillCd = Math.max(0, fleetState.barrageSkillCd - DT);
  if (fleetState.forceLaunchCd > 0) fleetState.forceLaunchCd = Math.max(0, fleetState.forceLaunchCd - DT);
  if (fleetState.pinSkillCd > 0) fleetState.pinSkillCd = Math.max(0, fleetState.pinSkillCd - fleetSkillCdDt);
  if (fleetState.overpressSkillCd > 0) fleetState.overpressSkillCd = Math.max(0, fleetState.overpressSkillCd - fleetSkillCdDt);
  if (fleetState.feintSkillCd > 0) fleetState.feintSkillCd = Math.max(0, fleetState.feintSkillCd - DT);
  if (fleetState.cageSkillCd > 0) fleetState.cageSkillCd = Math.max(0, fleetState.cageSkillCd - fleetSkillCdDt);
  if (fleetState.sacrificeBoxCd > 0) fleetState.sacrificeBoxCd = Math.max(0, fleetState.sacrificeBoxCd - DT);
  if (fleetState.critCd > 0) fleetState.critCd = Math.max(0, fleetState.critCd - DT);
  if (fleetState.clutchEscCritCd > 0) fleetState.clutchEscCritCd = Math.max(0, fleetState.clutchEscCritCd - DT);
  if (fleetState.overGCooldown > 0) fleetState.overGCooldown = Math.max(0, fleetState.overGCooldown - DT);

  // V4.0/V4.3 Fleet Shared Command Power regen (ramps 2.3 -> 3.8⚡/s in Last-Stand Climax!) & active tactical field timers
  if ((world.playerSide === 'fleet' || world.coordinatedFleet) && fleetState.phase >= 1) {
    if (fleetState.energy < fleetState.energyMax) {
      const effRegen = fleetState.energyRegenPerSec + fleetEndgameFrac * 1.5;
      fleetState.energy = Math.min(fleetState.energyMax, fleetState.energy + effRegen * DT);
    }
    if (fleetState.feintBeacon) {
      const fb = fleetState.feintBeacon;
      fb.timer -= DT;
      const fsq = squads[fb.squadId];
      if (fsq && fsq.aliveCount > 0) {
        fb.x = fsq.cx;
        fb.y = fsq.cy;
      }
      // Reward player with +10⚡ Command Power the instant Droplet takes the bait!
      if (!fb.luredRewarded && detHypot(droplet.x - fb.x, droplet.y - fb.y) <= 680) {
        fb.luredRewarded = true;
        fleetState.energy = Math.min(fleetState.energyMax, fleetState.energy + 10);
        pushEvent(world, 'energy_gain', { x: fb.x, y: fb.y, amount: 10 });
        pushEvent(world, 'feint_lured', { x: fb.x, y: fb.y });
        pushTelemetry(world, 'evFleetFeintLured', null, 'good');
      }
      if (fb.timer <= 0 || !fsq || fsq.aliveCount === 0) {
        fleetState.feintBeacon = null;
      }
    }
    if (fleetState.cloudCage) {
      fleetState.cloudCage.timer -= DT;
      if (fleetState.cloudCage.timer <= 0) fleetState.cloudCage = null;
    }
    if (fleetState.sacrificeBox) {
      fleetState.sacrificeBox.timer -= DT;
      fleetState.sacrificeBox.cx = droplet.x;
      fleetState.sacrificeBox.cy = droplet.y;
      if (fleetState.sacrificeBox.timer <= 0) fleetState.sacrificeBox = null;
    }
  }
  if (fleetState.illuminatedTimer > 0) {
    fleetState.illuminatedTimer = Math.max(0, fleetState.illuminatedTimer - DT);
    fleetState.ghostX = droplet.x;
    fleetState.ghostY = droplet.y;
    fleetState.ghostAge = 0;
  }

  // Cognitive phases (on Human Fleet, Canon 15s Hubris lock before Supreme Command unlocks!)
  const lossRatio = world.stats.destroyed / Math.max(1, world.stats.totalShips);
  const prevPhase = fleetState.phase;
  if (fleetState.phase === 0 && (world.tick >= fleetState.awakeTick || lossRatio > (world.playerSide === 'fleet' ? 0.18 : 0.05))) {
    fleetState.phase = 1;
    if (prevPhase === 0 && world.playerSide === 'fleet') {
      pushEvent(world, 'fleet_awake', { x: droplet.x, y: droplet.y });
      pushTelemetry(world, 'evFleetAwake', null, 'danger');
    }
  }
  if (fleetState.phase === 1 && (world.tick >= fleetState.identifyTick || lossRatio > 0.16)) fleetState.phase = 2;
  if (fleetState.phase < 3 && (sec >= 178 || lossRatio > 0.62)) fleetState.phase = 3;

  for (let i = 0; i < squads.length; i++) {
    if (squads[i].interceptCd > 0) squads[i].interceptCd = Math.max(0, squads[i].interceptCd - DT);
  }

  // Run non-player AI (plus V3.1 autonomous full-disc evasion & AFK baseline on Human Fleet!)
  if (dropletAIUpdate && world.playerSide !== 'droplet') dropletAIUpdate(world);
  if (fleetAIUpdate && world.playerSide !== 'fleet') fleetAIUpdate(world);
  if (world.playerSide === 'fleet') {
    stepFleetAutonomousBaseline(world);
    if (world.tick % 12 === 0) refreshBreakoutBoxes(world);
  }

  // =========================================================================
  // Droplet Auto-Postman Navigation & Apex Snap Straight-Line Pierce!
  // =========================================================================
  const isBlindedInCloud = Boolean(fleetState.cloudCage);
  let box = isBlindedInCloud ? null : droplet.activeBox;
  let targetShip = !isBlindedInCloud && droplet.currentTargetId >= 0 ? ships[droplet.currentTargetId] : null;
  const isSnapping = !isBlindedInCloud && Boolean(droplet.snapDash && droplet.snapDash.active);

  if (isBlindedInCloud) {
    // V4.4 True Sensor Blackout: Droplet's lock is shattered — it violently zig-zags blindly inside the 600u Molten Cloud!
    const cage = fleetState.cloudCage;
    // A human can retarget while blind. Resume their route and queue on release.
    if (!world.coordinatedFleet) droplet.activeBox = null;
    droplet.currentTargetId = -1;
    if (droplet.snapDash) droplet.snapDash.active = false;
    cage.wanderTimer = (cage.wanderTimer || 0) - DT;
    const dFromCage = detHypot(droplet.x - cage.x, droplet.y - cage.y);
    if (cage.wanderTimer <= 0 || dFromCage >= cage.r * 0.72) {
      const randA = world.rng.logic.next() * Math.PI * 2;
      const randR = cage.r * (0.15 + world.rng.logic.next() * 0.48);
      const tx = cage.x + detCos(randA) * randR;
      const ty = cage.y + detSin(randA) * randR;
      snapDropletDirection(world, detAtan2(ty - droplet.y, tx - droplet.x), false);
      cage.wanderTimer = 0.34 + world.rng.logic.next() * 0.24;
    }
  } else if (!isSnapping) {
    const targetIsSpear = targetShip && targetShip.state === ShipState.AHEAD_FOUR;
    if (
      !targetShip ||
      targetShip.state === ShipState.DESTROYED ||
      targetShip.state === ShipState.ESCAPED ||
      (!targetIsSpear && box && (targetShip.x < box.minX - 65 || targetShip.x > box.maxX + 65 || targetShip.y < box.minY - 65 || targetShip.y > box.maxY + 65))
    ) {
      const nextId = pickNextPostmanTargetInBox(world);
      if (nextId >= 0) {
        droplet.currentTargetId = nextId;
        targetShip = ships[nextId];
        snapDropletDirection(world, detAtan2(targetShip.y - droplet.y, targetShip.x - droplet.x), false);
      } else {
        // Current Kill Box is completely cleared! Reward Propulsion Energy for high-grade player boxes!
        if (box && !box.isAuto && box.initialCount >= 8) {
          if (box.grade === 'S' || box.grade === 'A') {
            const amount = box.grade === 'S' ? cfg.energyRewardSBox : cfg.energyRewardABox;
            const before = droplet.energy;
            droplet.energy = Math.min(cfg.energyMax, before + amount);
            pushEvent(world, 'energy_gain', { x: droplet.x, y: droplet.y, amount,
              clearedBox: box, restored: droplet.energy - before });
          }
          // V2.12 Crit Surge ①: Sweep Resonance Overdrive (+50% speed for 3.0s on manual box clear!)
          if (world.playerSide === 'droplet' && droplet.critCd <= 0) {
            const sweepChance = box.grade === 'S' ? 0.32 : box.grade === 'A' ? 0.22 : 0.12;
            if (world.rng.logic.chance(sweepChance)) {
              droplet.critSpeedMult = 1.50;
              droplet.critTimer = 3.0;
              droplet.critCd = 18.0;
              droplet.critType = 'sweep';
              world.stats.critTriggers++;
              pushEvent(world, 'crit_surge', { kind: 'sweep', x: droplet.x, y: droplet.y, mult: 1.5, duration: 3.0 });
              pushTelemetry(world, 'evCritSweep', { grade: box.grade }, 'warn');
            }
          }
        }
        // V2.8 Seamless Handoff: if player queued a Next Kill Box (Shift + drag), promote it immediately!
        let promoted = false;
        if (droplet.queuedBox) {
          const qb = droplet.queuedBox;
          droplet.queuedBox = null;
          promoted = setDropletKillBox(world, qb.minX, qb.minY, qb.maxX, qb.maxY, false);
        }
        if (!promoted) {
          spawnAutoAdjacentBox(world);
        }
        box = droplet.activeBox;
        targetShip = droplet.currentTargetId >= 0 ? ships[droplet.currentTargetId] : null;
      }
    }

    if (targetShip?.state === ShipState.AHEAD_FOUR) {
      // V2.12 Crit Surge ②: Clutch Ahead-Four Pursuit (+100% DOUBLE SPEED for 2.2s to pull off impossible intercepts!)
      if (
        world.playerSide === 'droplet' &&
        droplet.clutchCritCd <= 0 &&
        !targetShip.overGDead &&
        targetShip.aheadFourTimer >= 0.45 &&
        droplet.lastCritPursuitId !== targetShip.id
      ) {
        const dPursue = detHypot(targetShip.x - droplet.x, targetShip.y - droplet.y);
        if (dPursue >= 200 && dPursue <= 2200) {
          droplet.lastCritPursuitId = targetShip.id;
          if (world.rng.logic.chance(0.30)) {
            droplet.critSpeedMult = 2.00;
            droplet.critTimer = 2.2;
            droplet.clutchCritCd = 18.0;
            droplet.critType = 'clutch';
            world.stats.critTriggers++;
            world.hitstopTicks = Math.max(world.hitstopTicks, 2);
            pushEvent(world, 'crit_surge', {
              kind: 'clutch',
              x: droplet.x,
              y: droplet.y,
              tx: targetShip.x,
              ty: targetShip.y,
              mult: 2.0,
              duration: 2.2,
            });
            pushTelemetry(world, 'evCritClutch', { name: targetShip.nameZh, nameEn: targetShip.nameEn }, 'warn');
          }
        }
      }
    }
  }

  // Compute effective Droplet speed (V5.0 experimental <4m pace: authentic mid-game dispersion + brisk empty-gap hops + clean endgame mop-up)
  const tier = sec >= 115 || lossRatio >= 0.62 ? 2 : sec >= 45 || lossRatio >= 0.28 ? 1 : 0;
  droplet.tier = tier;
  let effSpeed = 0;

  droplet.prevX = droplet.x;
  droplet.prevY = droplet.y;

  if (isSnapping) {
    const dash = droplet.snapDash;
    dash.timer -= DT;
    // Dynamically track moving Ahead-Four target during Apex Snap so player Spear-Cuts slice cleanly through moving spears!
    if (dash.targetShipId >= 0) {
      const ts = ships[dash.targetShipId];
      if (ts && ts.state === ShipState.AHEAD_FOUR) {
        const dNow = detHypot(ts.x - droplet.x, ts.y - droplet.y);
        const leadT = Math.min(0.22, dNow / cfg.snapDashSpeed);
        dash.targetX = ts.x + ts.vx * leadT;
        dash.targetY = ts.y + ts.vy * leadT;
      } else {
        dash.targetShipId = -1;
      }
    }
    const dx = dash.targetX - droplet.x;
    const dy = dash.targetY - droplet.y;
    const dist = detHypot(dx, dy);
    const stepDist = cfg.snapDashSpeed * DT;
    effSpeed = cfg.snapDashSpeed;
    droplet.speed = cfg.snapDashSpeed;

    if (dist <= stepDist + 24 || dash.timer <= 0) {
      droplet.x = dash.targetX;
      droplet.y = dash.targetY;
      dash.active = false;
      pushEvent(world, 'snap', { x: droplet.x, y: droplet.y, angle: droplet.angle, isMajorSurge: true, turnDeg: 180 });
      // Immediately align onto the first target inside the destination box
      if (droplet.activeBox) {
        const nextId = pickNextPostmanTargetInBox(world);
        if (nextId >= 0) {
          droplet.currentTargetId = nextId;
          const ts = ships[nextId];
          snapDropletDirection(world, detAtan2(ts.y - droplet.y, ts.x - droplet.x), false);
        }
      }
    } else {
      droplet.angle = detAtan2(dy, dx);
      droplet.x += (dx / dist) * stepDist;
      droplet.y += (dy / dist) * stepDist;
      // Terminate dash immediately upon entering destination box (unless actively homing onto a moving Ahead-Four spear!)
      const db = dash.destBox;
      if (dash.targetShipId < 0 && db && droplet.x >= db.minX && droplet.x <= db.maxX && droplet.y >= db.minY && droplet.y <= db.maxY) {
        dash.active = false;
        pushEvent(world, 'snap', { x: droplet.x, y: droplet.y, angle: droplet.angle, isMajorSurge: false, turnDeg: 90 });
      }
    }
  } else {
    const insideBox = box && droplet.x >= box.minX - 30 && droplet.x <= box.maxX + 30 && droplet.y >= box.minY - 30 && droplet.y <= box.maxY + 30;
    // Endgame mop-up acceleration (Canon Stage IV Metal Cloud): starts at >72% resolved.
    // On Human Fleet side (V4.3), keep enemy Droplet blistering fast (2450 cap) yet readable so the final 18% is a white-knuckle Last-Stand climax!
    const resolvedRatio = (world.stats.destroyed + world.stats.escaped) / Math.max(1, world.stats.totalShips);
    const endgameFrac = resolvedRatio > 0.62 ? (resolvedRatio - 0.62) / 0.38 : 0;
    const endgameBoxBoost = 1 + endgameFrac * (world.playerSide === 'fleet' ? 0.85 : 0.72);
    const endgameTransitBoost = 1 + endgameFrac * (world.playerSide === 'fleet' ? 1.20 : 1.30);
    // In-box long-hop assist: when ships inside a mid/late dispersed box are far apart (>160u),
    // cruise briskly across empty void while preserving S/A/B/C speed grades on tight kills.
    let effBoxMult = box ? box.speedMult : 1.0;
    if (insideBox && box && droplet.currentTargetId >= 0) {
      const ts = ships[droplet.currentTargetId];
      if (ts && ts.state !== ShipState.DESTROYED && ts.state !== ShipState.ESCAPED) {
        const hopDist = detHypot(ts.x - droplet.x, ts.y - droplet.y);
        if (hopDist > 160) {
          const hopBlend = Math.min(1, (hopDist - 160) / 280);
          effBoxMult = effBoxMult + (Math.max(effBoxMult, 1.42) - effBoxMult) * hopBlend;
        }
      }
    }
    const boxMult = insideBox && box ? effBoxMult * endgameBoxBoost : cfg.transitBoxMult * endgameTransitBoost;
    const dragonMult = droplet.dragonTimer > 0 ? cfg.dragonSpeedMult : 1.0;
    const critMult = droplet.critTimer > 0 ? droplet.critSpeedMult : 1.0;
    const speedCap =
      world.playerSide === 'fleet'
        ? 2400
        : droplet.critTimer > 0 && droplet.critSpeedMult >= 1.9
          ? 3300
          : droplet.critTimer > 0
            ? 2850
            : 2150;
    const aiMult = world.playerSide === 'fleet'
      ? (world.difficulty === 'easy' ? 0.86 : world.difficulty === 'hard' ? 1.68 : 1.00)
      : 1.0;
    droplet.speed = Math.min(speedCap, cfg.baseDropletSpeeds[tier] * boxMult * dragonMult * critMult * aiMult);
    effSpeed = droplet.speed * (droplet.dragonTimer > 0 || droplet.critTimer > 0 ? 1.0 : droplet.slowFactor);
    // V4.4 True Sensor Blackout: inside Molten Cloud, Droplet slashes blindly back & forth at controlled fierce speed!
    if (isBlindedInCloud) {
      effSpeed = Math.min(1120, cfg.baseDropletSpeeds[tier] * 1.18);
    }
    // Ships move after the swept hit test. Inside one step, aim at
    // the current hull. Outside it, bound lead by the time left to close.
    if (targetShip && (targetShip.state === ShipState.AHEAD_FOUR || world.tick % 4 === 0)) {
      let lead = 0.08;
      if (world.precisePursuit && targetShip.state === ShipState.AHEAD_FOUR) {
        const range = detHypot(targetShip.x - droplet.x, targetShip.y - droplet.y);
        const closing = effSpeed + detHypot(targetShip.vx, targetShip.vy);
        lead = Math.min(lead, Math.max(0, range - effSpeed * DT) / Math.max(1, closing));
      }
      const leadX = targetShip.x + targetShip.vx * lead;
      const leadY = targetShip.y + targetShip.vy * lead;
      const desired = detAtan2(leadY - droplet.y, leadX - droplet.x);
      if (Math.abs(angleDiff(droplet.angle, desired)) > 0.08) droplet.angle = desired;
    }
    droplet.x += detCos(droplet.angle) * effSpeed * DT;
    droplet.y += detSin(droplet.angle) * effSpeed * DT;
    if (isBlindedInCloud && fleetState.cloudCage) {
      const cage = fleetState.cloudCage;
      const dxC = droplet.x - cage.x;
      const dyC = droplet.y - cage.y;
      const distC = detHypot(dxC, dyC);
      if (distC > cage.r * 0.88) {
        droplet.x = cage.x + (dxC / distC) * cage.r * 0.88;
        droplet.y = cage.y + (dyC / distC) * cage.r * 0.88;
        cage.wanderTimer = 0;
      }
    }
  }

  // V2.9 Accumulate exact Droplet path length (for Postman Problem Efficiency Score!)
  droplet.totalDistance += detHypot(droplet.x - droplet.prevX, droplet.y - droplet.prevY);

  if (world.tick % 4 === 0) {
    droplet.trail.push({ x: droplet.x, y: droplet.y, snap: false, tick: world.tick });
    if (droplet.trail.length > 460) droplet.trail.shift();
  }

  // Propulsion ring beat (2.5Hz -> 4.0Hz)
  const pulseHz = droplet.dragonTimer > 0 || isSnapping ? 4.2 : tier === 2 ? 3.6 : tier === 1 ? 3.0 : 2.5;
  droplet.haloPulsePhase += pulseHz * DT;
  if (droplet.haloPulsePhase >= 1) {
    droplet.haloPulsePhase -= 1;
    pushEvent(world, 'halo_pulse', { x: droplet.x, y: droplet.y, angle: droplet.angle, tier });
  }

  if (world.tick % 3 === 0) {
    rebuildSpatialGrid(world);
    recomputeSquadCentroids(world);
  }

  // Segment piercing collision check
  const minX = Math.min(droplet.prevX, droplet.x);
  const maxX = Math.max(droplet.prevX, droplet.x);
  const minY = Math.min(droplet.prevY, droplet.y);
  const maxY = Math.max(droplet.prevY, droplet.y);
  const hitR = cfg.shipHitRadius * (droplet.dragonTimer > 0 ? 1.38 : isSnapping ? 1.45 : 1.15);
  const hitR2 = hitR * hitR;
  const nearbyIds = world.grid.queryAABB(minX, minY, maxX, maxY, hitR + 10, []);

  for (let i = 0; i < nearbyIds.length; i++) {
    const s = ships[nearbyIds[i]];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    if (s.kamikazeTimer > 0) continue; // V4.2 Kamikaze martyr detonates cleanly on impact below!
    const res = distSqPointToSegment(s.x, s.y, droplet.prevX, droplet.prevY, droplet.x, droplet.y);
    if (res.distSq <= hitR2) {
      const isSpear = s.state === ShipState.AHEAD_FOUR;
      // 92% canon fusion fuel-core hit rate
      const isFuel = isSpear || droplet.dragonTimer > 0 || isSnapping || world.rng.logic.chance(0.92);
      if (isFuel) {
        droplet.chainCount++;
        droplet.chainTimer = 2.2;
        if (droplet.chainCount > droplet.maxChainCount) {
          droplet.maxChainCount = droplet.chainCount;
          if (droplet.chainCount >= 20 && droplet.chainCount > world.replay.maxChainSnapshotScore) {
            world.replay.maxChainSnapshotScore = droplet.chainCount;
            world.replay.pivotalMaxChain = captureSnapshot(world, 'pivotalMaxChain');
          }
        }
        destroyShip(world, s, true, false, isSpear);
        // V2.12 Crit Surge ③: Chain Fusion Overheat Crit (every 35-chain inside player box -> 18% chance 4-ship chain blast +50% speed +8⚡!)
        if (
          world.playerSide === 'droplet' &&
          box &&
          !box.isAuto &&
          droplet.critCd <= 0 &&
          droplet.chainCount >= 35 &&
          droplet.chainCount % 35 === 0 &&
          world.rng.logic.chance(0.18)
        ) {
          droplet.critSpeedMult = 1.50;
          droplet.critTimer = 2.2;
          droplet.critCd = 18.0;
          droplet.critType = 'fusion';
          droplet.energy = Math.min(cfg.energyMax, droplet.energy + 8);
          world.stats.critTriggers++;
          const blastNeighbors = world.grid.queryRadius(s.x, s.y, 72, []);
          let blasted = 0;
          for (let k = 0; k < blastNeighbors.length && blasted < 4; k++) {
            const ns = ships[blastNeighbors[k]];
            if (!ns || ns.id === s.id || ns.state === ShipState.DESTROYED || ns.state === ShipState.ESCAPED) continue;
            if (detHypot(ns.x - s.x, ns.y - s.y) <= 72) {
              world.pendingChainNukes.push({ shipId: ns.id, tick: world.tick + 4 + blasted * 2 });
              blasted++;
            }
          }
          pushEvent(world, 'crit_surge', { kind: 'fusion', x: s.x, y: s.y, chain: droplet.chainCount, mult: 1.5, duration: 2.2 });
          pushTelemetry(world, 'evCritFusion', { chain: droplet.chainCount }, 'warn');
        }
        if (fleetState.phase >= 1) {
          fleetState.ghostX = droplet.x;
          fleetState.ghostY = droplet.y;
          fleetState.ghostAge = 0;
        }
      } else {
        s.state = ShipState.RED_HOT;
        s.burnTimer = 3.2;
        pushEvent(world, 'graze_hit', { x: s.x, y: s.y });
      }
    }
  }

  // Silver Dragon Signature: Ignite molten metallic debris clouds on contact ("搅动滚烫星云")!
  if (droplet.dragonTimer > 0 && world.tick % 2 === 0) {
    const clouds = world.debrisClouds;
    for (let ci = 0; ci < clouds.length; ci++) {
      const c = clouds[ci];
      if (c.igniteCd > 0) continue;
      const d = detHypot(droplet.x - c.x, droplet.y - c.y);
      if (d <= c.r + 32) {
        c.ignitedTimer = 1.45;
        c.igniteCd = 3.2;
        const blastR = Math.max(80, c.r * 1.10);
        const splash = world.grid.queryRadius(c.x, c.y, blastR, []);
        let hits = 0;
        for (let i = 0; i < splash.length && hits < 10; i++) {
          const s = ships[splash[i]];
          if (s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED) {
            if (detHypot(s.x - c.x, s.y - c.y) <= blastR) {
              world.pendingChainNukes.push({ shipId: s.id, tick: world.tick + 2 + (hits % 6) });
              hits++;
            }
          }
        }
        pushEvent(world, 'cloud_ignited', { x: c.x, y: c.y, r: blastR, angle: droplet.angle });
      }
    }
  }

  // Delayed chain nukes
  for (let i = world.pendingChainNukes.length - 1; i >= 0; i--) {
    const p = world.pendingChainNukes[i];
    if (world.tick >= p.tick) {
      world.pendingChainNukes.splice(i, 1);
      const s = ships[p.shipId];
      if (s && s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED) {
        destroyShip(world, s, true, true, false);
      }
    }
  }

  // Update debris clouds
  for (let i = world.debrisClouds.length - 1; i >= 0; i--) {
    const c = world.debrisClouds[i];
    c.age += DT;
    if (c.ignitedTimer > 0) c.ignitedTimer = Math.max(0, c.ignitedTimer - DT);
    if (c.igniteCd > 0) c.igniteCd = Math.max(0, c.igniteCd - DT);
    if (c.r < c.maxR) c.r = Math.min(c.maxR, c.r + c.maxR * 0.045 * DT);
    if (c.age > 85) {
      c.alpha = Math.max(0, c.alpha - 0.04 * DT);
      if (c.alpha <= 0.02) world.debrisClouds.splice(i, 1);
    }
  }

  // Update all 2,000 ships
  let activeCount = 0;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    activeCount++;

    if ((world.tick + i) % 8 === 0) {
      s.inCloudDensity = getCloudDensityAt(world, s.x, s.y);
    }

    if (s.state === ShipState.RED_HOT) {
      s.x += s.vx * DT;
      s.y += s.vy * DT;
      s.burnTimer -= DT;
      if (s.burnTimer <= 0) destroyShip(world, s, false, true, false);
      continue;
    }

    if (s.state === ShipState.ABANDONED) {
      // Powered-down empty hull after lifeboat evacuation: gently coasts to a silent drift until purged by Droplet
      s.vx *= 0.985;
      s.vy *= 0.985;
      s.x += s.vx * DT;
      s.y += s.vy * DT;
      const softCap = cfg.escapeRadius - 120;
      const r = detHypot(s.x, s.y);
      if (r > softCap) {
        s.x = (s.x / r) * softCap;
        s.y = (s.y / r) * softCap;
        s.vx = 0;
        s.vy = 0;
      }
      continue;
    }

    if (s.state === ShipState.AHEAD_FOUR) {
      s.aheadFourTimer += DT;
      // V3.2 Human Fleet Crit ②: Clutch Ahead-Four Escape Turbo (+85% speed for 1.8s when Droplet lunges within 520u!)
      if (world.playerSide === 'fleet' && !s.overGDead) {
        if (s.escapeCritTimer > 0) s.escapeCritTimer = Math.max(0, s.escapeCritTimer - DT);
        if (!s.escapeCritChecked && s.aheadFourTimer >= 0.45 && fleetState.clutchEscCritCd <= 0) {
          const dToDrop = detHypot(s.x - droplet.x, s.y - droplet.y);
          const critRange = fleetEndgameFrac > 0 ? 620 : 520;
          const critChance = fleetEndgameFrac > 0 ? 0.46 : 0.32;
          if (dToDrop <= critRange) {
            s.escapeCritChecked = true;
            if (world.rng.logic.chance(critChance)) {
              s.escapeCritTimer = 1.8;
              fleetState.clutchEscCritCd = fleetEndgameFrac > 0 ? 10.0 : 16.0;
              world.stats.critTriggers++;
              pushEvent(world, 'fleet_crit', { kind: 'escape', x: s.x, y: s.y, angle: s.aheadFourAngle });
              pushTelemetry(world, 'evFleetCritEscape', { name: s.nameZh, nameEn: s.nameEn }, 'good');
            }
          }
        }
      }
      const mult = (s.heroId === 'bronze' ? 1.22 : 1.0) * (s.escapeCritTimer > 0 ? 1.85 : 1.0);
      const accel = Math.min(1, 0.12 + 0.88 * (s.aheadFourTimer / 3.48));
      let spd = cfg.aheadFourSpeed * mult * accel;
      if (s.inCloudDensity > 0.55) {
        spd *= 0.62;
        s.fireworkGlow = 1.0;
      }
      s.vx = detCos(s.aheadFourAngle) * spd;
      s.vy = detSin(s.aheadFourAngle) * spd;
      s.x += s.vx * DT;
      s.y += s.vy * DT;

      const distC = detHypot(s.x, s.y);
      if (s.aheadFourTimer >= cfg.aheadFourEscapeDuration || distC >= cfg.escapeRadius) {
        s.state = ShipState.ESCAPED;
        if (s.overGDead) {
          world.stats.overGEscaped++;
          world.replay.escapeEvents.push({
            shipId: s.id,
            tick: world.tick,
            x0: Math.round(s.x - detCos(s.aheadFourAngle) * 700),
            y0: Math.round(s.y - detSin(s.aheadFourAngle) * 700),
            x1: Math.round(s.x),
            y1: Math.round(s.y),
            isHero: false,
            overGDead: true,
            nameZh: s.nameZh,
            nameEn: s.nameEn,
          });
          pushTelemetry(world, 'evOverGEscaped', { name: s.nameZh, nameEn: s.nameEn }, 'warn');
        } else {
          world.stats.escaped++;
          if (s.heroId) world.stats.heroEscaped++;
          if (world.playerSide === 'fleet') {
            fleetState.energy = Math.min(fleetState.energyMax, fleetState.energy + 2);
            pushEvent(world, 'energy_gain', { x: s.x, y: s.y, amount: 2 });
          }
          world.replay.escapeEvents.push({
            shipId: s.id,
            tick: world.tick,
            x0: Math.round(s.x - detCos(s.aheadFourAngle) * 700),
            y0: Math.round(s.y - detSin(s.aheadFourAngle) * 700),
            x1: Math.round(s.x),
            y1: Math.round(s.y),
            isHero: Boolean(s.heroId),
            overGDead: false,
            nameZh: s.nameZh,
            nameEn: s.nameEn,
          });
          const brake = fleetState.brakes?.[s.id];
          if (brake) {
            brake.savedTick = world.tick;
            world.replay.escapeEvents.at(-1).brakeTick = brake.tick;
            pushTelemetry(world, 'evFleetRescue', { name: s.nameZh, nameEn: s.nameEn }, 'good');
          }
          if (!world.replay.pivotalFirstEscape) {
            world.replay.pivotalFirstEscape = captureSnapshot(world, 'pivotalFirstEscape');
          }
          if (s.heroId || world.stats.escaped <= 4 || world.stats.escaped % 25 === 0) {
            pushTelemetry(world, 'evEscaped', { name: s.nameZh, nameEn: s.nameEn }, 'good');
          }
        }
        pushEvent(world, 'ship_escaped', {
          x: s.x,
          y: s.y,
          angle: s.aheadFourAngle,
          overGDead: Boolean(s.overGDead),
          isHero: Boolean(s.heroId),
        });
      }
      continue;
    }

    if (s.flareImmuneTimer > 0) s.flareImmuneTimer = Math.max(0, s.flareImmuneTimer - DT);

    if (s.state === ShipState.DEEP_SEA_PREP) {
      if (s.deepSeaStallTimer > 0) {
        s.deepSeaStallTimer = Math.max(0, s.deepSeaStallTimer - DT);
      } else {
        // Canon survivor instinct: Quantum & Bronze Age (and desperate final <28% survivors) prep faster!
        const resRatioNow = (world.stats.destroyed + world.stats.escaped) / Math.max(1, world.stats.totalShips);
        const heroBoost = (s.heroId === 'quantum' || s.heroId === 'bronze') ? 1.18 : 1.0;
        const desperateBoost = resRatioNow >= 0.72 ? 1.44 : 1.0;
        const podBoost = s.microPodBoost || 1.0;
        // V4.0 Human Fleet brisk pacing (~11s for S-grade boxes so active rhythm matches Droplet!)
        const fleetPaceBoost = world.playerSide === 'fleet' ? 1.05 : 1.0;
        s.prepProgress += (DT / cfg.deepSeaTime) * heroBoost * desperateBoost * podBoost * fleetPaceBoost;
        if (s.prepProgress >= 1.0) {
          s.prepProgress = 1.0;
          s.state = ShipState.DEEP_SEA_READY;
          // Stage 2 (Yellow): 3.0s pre-ignition countdown (compresses to 1.75s in V4.3 Fleet Last-Stand Climax!)
          s.readyCountdown =
            world.playerSide === 'fleet' && fleetEndgameFrac > 0
              ? cfg.deepSeaIgniteTime * (1 - fleetEndgameFrac * 0.42)
              : cfg.deepSeaIgniteTime;
        }
      }
    } else if (s.state === ShipState.DEEP_SEA_READY) {
      if (s.deepSeaStallTimer > 0) {
        s.deepSeaStallTimer = Math.max(0, s.deepSeaStallTimer - DT);
      } else if (s.readyCountdown > 0) {
        s.readyCountdown = Math.max(0, s.readyCountdown - DT);
      } else if (world.playerSide === 'fleet' && fleetState.autoLaunchAheadFour) {
        // V3.0 Fleet Auto-Launch: zero babysitting — automatically ignites Ahead Four after 3s yellow countdown!
        commandFleetAheadFour(world, [s.squadId]);
      }
    }

    if (s.state === ShipState.MANEUVER || s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
      // V4.2/V4.4 Epic Ahead-Four Kamikaze Charge (Space 舍身铸云): 0.18s lock-on flare -> 8 ships blast 120G straight into Droplet & shatter its lock!
      if ((world.coordinatedFleet || world.playerSide === 'fleet') && s.kamikazeTimer > 0) {
        s.kamikazeTimer -= DT;
        const dxK = droplet.x - s.x;
        const dyK = droplet.y - s.y;
        const distK = detHypot(dxK, dyK);
        // Enemy interceptors commit to a heading for the last 0.32 s.
        const committed = world.coordinatedFleet && s.kamikazeTimer < 0.32;
        if (distK > 1 && !committed) {
          s.angle = detAtan2(dyK, dxK);
        }
        if (s.kamikazeWarmup > 0) {
          s.kamikazeWarmup = Math.max(0, s.kamikazeWarmup - DT);
          s.vx *= 0.90;
          s.vy *= 0.90;
          s.x += s.vx * DT;
          s.y += s.vy * DT;
          continue;
        }
        const kSpd = 1550; // Blazing 120G Ahead-Four kamikaze intercept speed!
        if (distK > 1 && !committed) {
          s.vx = (dxK / distK) * kSpd;
          s.vy = (dyK / distK) * kSpd;
          s.x += s.vx * DT;
          s.y += s.vy * DT;
        }
        if (distK <= 125 || s.kamikazeTimer <= 0) {
          const isCritK = Boolean(s.kamikazeCrit);
          const cageR = isCritK ? 680 : 600;
          // A miss never breaks lock. Only the first hit can disrupt this volley.
          if (world.coordinatedFleet && (distK > 125 || fleetState.cloudCage)) {
            s.kamikazeTimer = 0;
            destroyShip(world, s, true, true, false);
            continue;
          }
          const cageDur = world.coordinatedFleet ? 2 : cloudDuration(world, isCritK);
          const bx = distK <= 200 ? droplet.x : s.x;
          const by = distK <= 200 ? droplet.y : s.y;
          s.kamikazeTimer = 0;
          destroyShip(world, s, true, true, false);
          if (world.debrisClouds.length >= 160) world.debrisClouds.shift();
          world.debrisClouds.push({
            x: bx + (world.rng.logic.next() - 0.5) * 160,
            y: by + (world.rng.logic.next() - 0.5) * 160,
            r: cageR * 0.52,
            maxR: cageR * 0.78,
            age: 0,
            alpha: 1.0,
            ignitedTimer: 1.8,
            igniteCd: 3.5,
          });
          // Disrupt the current lock. Keep manual orders for the player to resume.
          droplet.flareTimer = 0;
          if (!world.coordinatedFleet) droplet.activeBox = null;
          droplet.currentTargetId = -1;
          if (droplet.snapDash && droplet.snapDash.active) droplet.snapDash.active = false;
          if (fleetState.cloudCage) {
            fleetState.cloudCage.r = Math.max(fleetState.cloudCage.r, cageR);
            if (world.legacyCloud) {
              fleetState.cloudCage.timer = Math.min(isCritK ? 5.8 : 4.8, Math.max(fleetState.cloudCage.timer + 0.30, cageDur * 0.80));
            }
          } else {
            if (world.coordinatedFleet) pushTelemetry(world, 'evEnemyCloudHit', null, 'warn');
            else pushTelemetry(world, 'evFleetCloudHit', { dur: cageDur }, 'good');
            fleetState.cloudCage = {
              x: droplet.x,
              y: droplet.y,
              r: cageR,
              timer: cageDur,
              maxTimer: cageDur,
              wanderTimer: 0,
              isCrit: isCritK,
            };
          }
          pushEvent(world, 'kamikaze_impact', { x: bx, y: by, r: cageR, isCrit: isCritK });
        }
        continue;
      }

      const sq = squads[s.squadId];
      // Canon "Panicked Fireflies": staggered reaction delay & chaotic wobble during early scatter (first ~95s)!
      const sinceScatter = s.scatterStartTick >= 0 ? (world.tick - s.scatterStartTick) * DT : 99;
      if (s.state === ShipState.MANEUVER && sinceScatter < s.panicDelaySec) {
        // Brief stunned confusion before thrusters ignite!
        s.x += s.vx * 0.25 * DT;
        s.y += s.vy * 0.25 * DT;
        continue;
      }
      const baseChaos = Math.max(0, 1 - sec / 95);
      const latePanic =
        fleetState.phase >= 3
          ? (s.inCloudDensity > 0.20 ? 0.72 : 0.34)
          : fleetState.phase === 2
            ? (s.inCloudDensity > 0.20 ? 0.50 : 0.18)
            : 0;
      const chaosFade = Math.max(baseChaos, latePanic);
      let spd = cfg.aheadThreeSpeed * (1 + (s.chaosSpeedMult - 1) * (0.35 + 0.65 * chaosFade));
      if (world.playerSide === 'fleet' && s.state === ShipState.MANEUVER && detHypot(s.x, s.y) < 2650) {
        spd *= 1.42; // V4.1 Brisk 360° outward expansion toward the 3,300km outer rim!
      }
      if (world.playerSide === 'fleet' && fleetState.evadeBoostTimer > 0 && s.state === ShipState.MANEUVER) {
        spd *= 1.85; // Crisp visible thruster burst during Q Emergency Evade!
      }
      if (s.state === ShipState.DEEP_SEA_PREP) spd *= 0.28;
      if (s.panicTimer > 0) {
        s.panicTimer = Math.max(0, s.panicTimer - DT);
        spd *= 0.12;
      }
      if (s.inCloudDensity > 0.25) {
        spd *= 0.55;
        s.fireworkGlow = 1.0;
      } else if (s.fireworkGlow > 0) {
        s.fireworkGlow = Math.max(0, s.fireworkGlow - 2 * DT);
      }

      let desX = sq && sq.hasMoveOrder ? sq.orderDirX : detCos(s.angle);
      let desY = sq && sq.hasMoveOrder ? sq.orderDirY : detSin(s.angle);
      // V4.0 🔴 Sacrifice Pin Martyrs: converge heroically INWARD toward Droplet at 1.5x speed to pin & forge clouds!
      if (world.playerSide === 'fleet' && s.sacrificeTimer > 0 && s.state === ShipState.MANEUVER) {
        s.sacrificeTimer = Math.max(0, s.sacrificeTimer - DT);
        const toDx = droplet.x - s.x;
        const toDy = droplet.y - s.y;
        const toDLen = Math.max(1, detHypot(toDx, toDy));
        desX = toDx / toDLen;
        desY = toDy / toDLen;
        spd *= 1.55;
      } else if (chaosFade > 0.04 && s.state === ShipState.MANEUVER) {
        const baseA = detAtan2(desY, desX);
        const jitter = (s.chaosAngleOffset + detSin(sec * 1.4 + s.chaosPhase) * 0.34) * chaosFade;
        desX = detCos(baseA + jitter);
        desY = detSin(baseA + jitter);
      }

      // Smooth outer-ring tangential orbital evasion (eliminates invisible "pancake wall" arc stacking!)
      const curR = detHypot(s.x, s.y);
      const bandStart = s.outerBandR - 180;
      if (curR > bandStart) {
        const rx = s.x / curR;
        const ry = s.y / curR;
        const press = Math.min(1, (curR - bandStart) / 220);
        // Pick tangent direction around the outer belt that glides AWAY from the Droplet
        const t1x = -ry;
        const t1y = rx;
        const awayDx = s.x - droplet.x;
        const awayDy = s.y - droplet.y;
        const tSign = (t1x * awayDx + t1y * awayDy) >= 0 ? 1 : -1;
        const tx = t1x * tSign;
        const ty = t1y * tSign;
        // Blend into tangent orbit + smooth inward restoration past ship's personal outerBandR
        const inward = curR > s.outerBandR ? Math.min(0.85, (curR - s.outerBandR) / 150) : 0;
        desX = desX * (1 - press * 0.85) + tx * (press * 0.92) - rx * inward;
        desY = desY * (1 - press * 0.85) + ty * (press * 0.92) - ry * inward;
      }

      // Lightweight outer-belt anti-bunching separation (prevents ships collapsing into a solid blob/line)
      if (curR > 1650 && (world.tick + i) % 6 === 0) {
        let sx = 0;
        let sy = 0;
        const near = world.grid.queryRadius(s.x, s.y, 24, []);
        let checked = 0;
        for (let k = 0; k < near.length && checked < 5; k++) {
          const nid = near[k];
          if (nid === i) continue;
          const ns = ships[nid];
          if (ns.state === ShipState.DESTROYED || ns.state === ShipState.ESCAPED || ns.state === ShipState.AHEAD_FOUR) continue;
          const ndx = s.x - ns.x;
          const ndy = s.y - ns.y;
          const d2 = ndx * ndx + ndy * ndy;
          if (d2 > 0.01 && d2 < 484) { // 22u natural spacing
            const d = Math.sqrt(d2);
            const push = (22 - d) / 22;
            sx += (ndx / d) * push;
            sy += (ndy / d) * push;
            checked++;
          }
        }
        s.sepX = sx;
        s.sepY = sy;
      } else if (curR <= 1650) {
        s.sepX = 0;
        s.sepY = 0;
      }

      if ((sq && sq.hasMoveOrder) || curR > bandStart) {
        const targetAng = detAtan2(desY, desX);
        const diff = angleDiff(s.angle, targetAng);
        s.angle = normalizeAngle(s.angle + Math.max(-2.1 * DT, Math.min(2.1 * DT, diff)));
        s.vx = detCos(s.angle) * spd + s.sepX * 14;
        s.vy = detSin(s.angle) * spd + s.sepY * 14;
      }
      s.x += s.vx * DT;
      s.y += s.vy * DT;

      // Soft outer emergency guardrail (well outside personal outerBandR so ships never pancake!)
      const softCap = cfg.escapeRadius - 120;
      const r = detHypot(s.x, s.y);
      if (r > softCap) {
        s.x = (s.x / r) * softCap;
        s.y = (s.y / r) * softCap;
      }
      // Escalating Full-Match Panic Ship-to-Ship Collisions (rare early -> more frequent in Phase 2-3 dense crowds & blinding clouds!)
      if (
        s.state === ShipState.MANEUVER &&
        fleetState.phase >= 1 &&
        world.stats.panicCollisions < 28 &&
        (world.tick + i) % 14 === 0 &&
        sinceScatter > s.panicDelaySec + 0.6
      ) {
        const phaseCd = fleetState.phase >= 3 ? 175 : fleetState.phase === 2 ? 290 : 540;
        const phaseCap = fleetState.phase >= 3 ? 28 : fleetState.phase === 2 ? 18 : 5;
        if (world.stats.panicCollisions < phaseCap && world.tick - fleetState.lastCollisionTick >= phaseCd) {
          const queryR = fleetState.phase >= 3 ? 18 : fleetState.phase === 2 ? 16 : 13;
          const cands = world.grid.queryRadius(s.x, s.y, queryR, []);
          const denseCrowd = cands.length >= 4;
          const inCloud = s.inCloudDensity > 0.22;
          const hitD =
            fleetState.phase >= 3
              ? (denseCrowd || inCloud ? 17.0 : 15.2)
              : fleetState.phase === 2
                ? (denseCrowd ? 15.5 : 13.8)
                : 12.2;
          const minAng =
            fleetState.phase >= 3
              ? (inCloud ? 0.20 : denseCrowd ? 0.26 : 0.34)
              : fleetState.phase === 2
                ? (denseCrowd ? 0.32 : 0.44)
                : 0.56;
          for (let k = 0; k < cands.length; k++) {
            const nid = cands[k];
            if (nid <= i) continue;
            const ns = ships[nid];
            if (ns.state !== ShipState.MANEUVER) continue;
            const d = detHypot(s.x - ns.x, s.y - ns.y);
            if (d < hitD && Math.abs(angleDiff(s.angle, ns.angle)) > minAng) {
              fleetState.lastCollisionTick = world.tick;
              world.stats.panicCollisions++;
              pushTelemetry(
                world,
                inCloud ? 'evShipCollideCloud' : 'evShipCollide',
                { a: s.nameZh, b: ns.nameZh, aEn: s.nameEn, bEn: ns.nameEn },
                'danger'
              );
              destroyShip(world, s, true, true, false);
              destroyShip(world, ns, true, true, false);
              break;
            }
          }
        }
      }
    }
  }

  // Update lifeboats
  if (world.playerSide === 'fleet' && world.tick % 60 === 0 && fleetState.phase >= 2) {
    // Passive canon lifeboat rescue for doomed cornered squads (frees human player from tedious manual X pressing!)
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      if (!sq.autoEvacuated && !sq.abandoned && sq.aliveCount > 0 && sq.aliveCount <= 10 && sq.readyCount === 0 && sq.prepCount === 0) {
        if (detHypot(sq.cx - droplet.x, sq.cy - droplet.y) < 340) {
          sq.autoEvacuated = true;
          const away = detAtan2(sq.cy - droplet.y, sq.cx - droplet.x);
          for (let k = 0; k < 3; k++) {
            const a = away + (k - 1) * 0.25;
            world.lifeboats.push({ x: sq.cx, y: sq.cy, vx: detCos(a) * 85, vy: detSin(a) * 85, alive: true, value: 0.5 });
          }
        }
      }
    }
  }
  for (let i = world.lifeboats.length - 1; i >= 0; i--) {
    const b = world.lifeboats[i];
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (getCloudDensityAt(world, b.x, b.y) > 0.65 && world.rng.logic.chance(0.03)) {
      world.lifeboats.splice(i, 1);
      continue;
    }
    if (detHypot(b.x, b.y) > cfg.escapeRadius - 120) {
      world.stats.lifeboatRescuedShips += b.value;
      world.lifeboats.splice(i, 1);
    }
  }

  // Archived fleet replays recovered from pre-fix builds can carry their
  // original refresh cadence. Live matches never use the presentation clock.
  if (world.legacyHud4 && world.tick % 4 === 0) refreshBreakoutBoxes(world);

  if (activeCount === 0 || world.tick >= MATCH_TICKS) {
    recomputeSquadCentroids(world);
    world.finished = true;
    world.finishReason = activeCount === 0 ? 'all_resolved' : 'time_up';
    world.replay.dropletVertices.push({
      tick: world.tick,
      x: Math.round(droplet.x),
      y: Math.round(droplet.y),
      snap: false,
      tier: droplet.tier,
    });
    pushEvent(world, 'match_end', { reason: world.finishReason });
  }
}

// Each escape count owns a disjoint integer interval. Even perfect tactics
// cannot outrank one more interception. Weight the last 440, 20 and 3 ships.
function containmentPoints(escaped, total) {
  return 2 * (total - escaped) + 30 * Math.max(0, 440 - escaped) +
    90 * Math.max(0, 20 - escaped) + 500 * Math.max(0, 3 - escaped);
}

function dropletScore(escaped, total, quality) {
  const base = containmentPoints(escaped, total);
  const width = containmentPoints(escaped - 1, total) - base;
  return base + Math.min(width - 1, Math.floor(width * quality / 10000));
}

export function computeMatchSummary(world, scoreVersion = 2) {
  const { stats, droplet, fleetState, playerSide } = world;
  const N = Math.max(1, stats.totalShips);
  const K = stats.destroyed;
  const E = stats.escaped;
  const elapsedSec = world.tick / 60;
  const speedBonusSec = Math.max(0, 260 - elapsedSec);
  const killRatio = K / N;

  let score = 0;
  let rank = 'D';
  const totalDistance = Math.round(droplet.totalDistance || 0);
  const avgDistPerKill = K > 0 ? Math.round(totalDistance / K) : 0;
  let distanceBonus = 0;

  if (playerSide === 'droplet') {
    // V2.9 Postman Efficiency Bonus: for the same kills, shorter total travel distance = higher score!
    // Optimal <=95 km/kill -> +1,800 bonus; panicked >=260 km/kill -> 0 bonus (scaled by killRatio).
    const effRatio = K >= 50 ? Math.max(0, Math.min(1, (260 - avgDistPerKill) / (260 - 95))) : 0;
    distanceBonus = Math.round(1800 * effRatio * killRatio);
    const containedRatio = (N - E) / N; // Abandoned Ghost Decoy hulls are NOT human survivors!
    const chain = 1200 * Math.min(1, droplet.maxChainCount / 120);
    const boxes = 120 * Math.min(10, stats.sBoxesCreated);
    if (scoreVersion === 1) {
      // Only used when rebuilding a pre-V5.1 local recording.
      const raw = 6500 * killRatio + chain + 320 * stats.spearCuts +
        120 * Math.min(25, stats.deepSeaKills) + boxes + distanceBonus +
        (E <= 2 && containedRatio >= 0.995 ? 1600 + (2 - E) * 400 + 15 * speedBonusSec : 0) -
        180 * Math.min(25, E);
      score = Math.max(0, Math.round(raw));
    } else {
      // Reward intercepting during preparation just as much as after ignition.
      const quality = 2000 * killRatio + chain + boxes + distanceBonus +
        120 * Math.min(25, stats.deepSeaKills + stats.spearCuts) +
        (E <= 2 ? Math.min(800, 10 * speedBonusSec) : 0);
      score = dropletScore(E, N, quality);
    }
    // V4.8 Canon Ceiling Rank Curve: Easy to kill 89%+, hard to break 99%, godlike to reach/beat Canon <=2 escapes!
    if (E <= 2 && K >= 1880) rank = 'SSS';
    else if (E <= 20 && containedRatio >= 0.99) rank = 'S';
    else if (E <= 65 && containedRatio >= 0.96) rank = 'A';
    else if (E <= 220 && containedRatio >= 0.89) rank = 'B';
    else if (containedRatio >= 0.78) rank = 'C';
    else rank = 'D';
  } else {
    const raw =
      7000 * (E / 75) +
      600 * stats.heroEscaped +
      1000 * (stats.lifeboatRescuedShips / N) +
      80 * Math.min(18, fleetState.tacticalScoreCount);
    score = Math.max(0, Math.round(raw));
    // V4.8 Balanced Human Fleet Rank Curve (aligned SSS prestige with Droplet ~67-75% Master SSS rate):
    // AFK ~1 (C) -> Casual ~16 (A/B) -> Skilled ~30 (S/A, max 94 -> 0% accidental SSS) -> Master 120+ (SSS)!
    if (E >= 120) rank = 'SSS';
    else if (E >= 30) rank = 'S';
    else if (E >= 10) rank = 'A';
    else if (E >= 4) rank = 'B';
    else if (E >= 1 || stats.lifeboatRescuedShips > 0) rank = 'C';
    else rank = 'D';
  }

  // Empty hulls also reach ESCAPED. Match the crews by stable ship ID.
  const savedFlagships = playerSide === 'fleet' ? HERO_SHIP_DEFS.filter(({ id }) => {
    const ship = world.ships[world.heroMap[id]];
    return ship?.heroId === id && ship.state === ShipState.ESCAPED && !ship.overGDead;
  }).map(h => h.id) : [];
  const crewPerShip = 500;
  const rescuedCrew = Math.max(0, Math.round((E + stats.lifeboatRescuedShips) * crewPerShip - (fleetState.forcedCrewLoss || 0)));
  return {
    seedCode: world.rng.seedCode,
    variantId: 'V2',
    playerSide,
    difficulty: world.difficulty,
    scoreVersion: playerSide === 'droplet' ? scoreVersion : 1,
    score,
    rank,
    totalShips: N,
    destroyed: K,
    escaped: E,
    overGEscaped: stats.overGEscaped || 0,
    overGLaunched: stats.overGLaunched || 0,
    maxChain: droplet.maxChainCount,
    sBoxes: stats.sBoxesCreated,
    spearCuts: stats.spearCuts,
    deepSeaKills: stats.deepSeaKills,
    panicCollisions: stats.panicCollisions,
    totalDistance,
    avgDistPerKill,
    distanceBonus,
    vaporizedCrew: (K + (stats.overGEscaped || 0)) * crewPerShip,
    rescuedCrew,
    heroEscaped: stats.heroEscaped,
    fleetOrders: playerSide === 'fleet' ? {
      maxBoxes: fleetState.maxManualBoxes, clouds: fleetState.cloudCasts, covered: fleetState.multiBoxClouds,
    } : null,
    savedFlagships,
    survivorPair: savedFlagships.includes('bronze') && savedFlagships.includes('quantum'),
    elapsedSec: Math.round(world.tick / 60),
    fleetIndex: fleetIndex(world),
    fleetBreakdown: stats.fleets ? stats.fleets.map((f) => ({ ...f })) : null,
    eventLog: world.telemetryHistory ? world.telemetryHistory.slice() : [],
    replay: world.replay,
  };
}
