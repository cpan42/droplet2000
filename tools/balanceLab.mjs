// V2.3 Multi-Persona Monte Carlo Balance Lab
// Evaluates Droplet & Human Fleet balance across 12 randomized 360° seeds × 3 AI difficulties × 6 realistic player personas!

import {
  createWorld,
  stepWorld,
  computeMatchSummary,
  setDropletKillBox,
  quickInterceptAt,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
  commandFleetScatter,
  commandFleetDeepSea,
  commandFleetAheadFour,
  commandFleetIntercept,
  commandFleetAbandonDecoy,
  getActiveSyncSlotCount,
  ShipState,
  MATCH_TICKS,
} from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';

const ALL_SEEDS = [
  'DF-2208', 'ALPHA-1', 'BETA-9', 'GAMMA-3',
  'DELTA-7', 'OMEGA-4', 'TRIS-88', 'ZERO-42',
  'MANTIS-6', 'QUANT-5', 'BRONZE-2', 'DARKF-11',
];

const FAST_MODE = process.argv.includes('--fast');
const SEEDS = FAST_MODE ? ALL_SEEDS.slice(0, 6) : ALL_SEEDS;

const DIFFS = ['easy', 'normal', 'hard'];

// Helper: measure local cloud & alive ship density near Droplet
function countShipsNear(world, x, y, r) {
  const ids = world.grid.queryRadius(x, y, r, []);
  let n = 0;
  for (let i = 0; i < ids.length; i++) {
    const s = world.ships[ids[i]];
    if (s && s.state !== ShipState.DESTROYED && s.state !== ShipState.ESCAPED) n++;
  }
  return n;
}

function countCloudsNear(world, x, y, r) {
  let n = 0;
  for (let i = 0; i < world.debrisClouds.length; i++) {
    const c = world.debrisClouds[i];
    if (Math.hypot(c.x - x, c.y - y) <= c.r + r) n++;
  }
  return n;
}

// =========================================================================
// 4 Human-Like Droplet Player Personas (with realistic reaction intervals!)
// =========================================================================

function getSquadFocusPoint(world, sq) {
  if (sq.aliveCount >= 14) return { x: sq.cx, y: sq.cy };
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < sq.shipIds.length; i++) {
    const s = world.ships[sq.shipIds[i]];
    if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
    const d = Math.hypot(s.x - world.droplet.x, s.y - world.droplet.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { x: best.x, y: best.y } : { x: sq.cx, y: sq.cy };
}

function makeDropletPersona(type) {
  return (world, telemetry) => {
    const { droplet, ships, squads, cfg, rng } = world;
    if (type === 'afk') return; // Zero player input: tests pure auto-adjacent fallback!

    // Reaction cadence (humans don't act every 16ms!)
    const cadence = type === 'skilled' ? 110 : type === 'casual' ? 390 : 320; // ~1.8s vs ~6.5s vs ~5.3s
    if (world.tick % 15 !== 0) return;

    // 1. Dragon Spammer: mindlessly pops Silver Dragon the instant energy >= 65 regardless of position!
    if (type === 'spammer') {
      if (droplet.dragonTimer <= 0 && droplet.energy >= cfg.skillCostDragon) {
        if (commandDropletDragonSkill(world)) telemetry.dragon++;
      }
      if (world.tick % cadence !== 0) return;
      // Draws medium boxes lazily around densest squad
      let best = null;
      let bestN = 0;
      for (let i = 0; i < squads.length; i++) {
        if (squads[i].aliveCount > bestN) { bestN = squads[i].aliveCount; best = squads[i]; }
      }
      if (best) {
        const pt = getSquadFocusPoint(world, best);
        // Somewhat oversized B-grade box (human casual/spammer box)
        setDropletKillBox(world, pt.x - 320, pt.y - 220, pt.x + 320, pt.y + 220, false);
      }
      return;
    }

    // 2. Casual Human Droplet: reacts slowly, draws decent medium boxes, occasionally uses skills
    if (type === 'casual') {
      if (world.tick % 90 === 0) {
        // Occasionally pops Dragon if energy is almost full (>80) and near ships
        if (droplet.dragonTimer <= 0 && droplet.energy >= 80 && countShipsNear(world, droplet.x, droplet.y, 160) >= 8) {
          if (commandDropletDragonSkill(world)) telemetry.dragon++;
        } else if (droplet.flareTimer <= 0 && droplet.energy >= 50 && droplet.slowTimer > 1.0) {
          if (commandDropletFlareSkill(world)) telemetry.flare++;
        }
      }
      if (world.tick % cadence !== 0) return;

      // 45% chance to notice an active Ahead-Four escapee and tap-intercept it
      let a4 = null;
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        if ((s.state === ShipState.AHEAD_FOUR || (s.state === ShipState.GHOST_DECOY && !s.decoyExposed)) && s.aheadFourTimer > 2.0 && s.aheadFourTimer < cfg.aheadFourEscapeDuration - 1.5) {
          a4 = s;
          break;
        }
      }
      if (a4 && rng.logic.chance(0.45)) {
        quickInterceptAt(world, a4.x, a4.y);
        if (Math.hypot(a4.x - droplet.x, a4.y - droplet.y) > 700 && droplet.energy >= cfg.skillCostSnap + 15) {
          if (commandDropletSnapSkill(world)) telemetry.snap++;
        }
        return;
      }

      // Otherwise draw a normal A/B box on a nearby populated squad
      let bestSq = null;
      let bestScore = -Infinity;
      for (let i = 0; i < squads.length; i++) {
        const sq = squads[i];
        if (sq.aliveCount === 0) continue;
        const d = Math.hypot(sq.cx - droplet.x, sq.cy - droplet.y);
        const sc = sq.aliveCount * 8 - d * 0.25;
        if (sc > bestScore) { bestScore = sc; bestSq = sq; }
      }
      if (bestSq) {
        const pt = getSquadFocusPoint(world, bestSq);
        setDropletKillBox(world, pt.x - 260, pt.y - 180, pt.x + 260, pt.y + 180, false);
      }
      return;
    }

    // 3. Skilled Strategic Human Droplet:
    // - Farms S-grade narrow strips / tight clusters for +12 energy
    // - Uses Deep-Sea Flare (25) to disrupt Deep-Sea preps (-30%) & expose decoys
    // - Combos Apex Snap (35) for distant Ahead-Four Spear-Cuts (+18 refund!)
    // - Saves Silver Dragon (65) specifically for dense + molten-cloud zones!
    if (type === 'skilled') {
      // Count visible & active threats
      let urgentA4 = null;
      let urgentDist = Infinity;
      let deepSeaPreps = 0;
      let visibleDeepSea = null;
      let maxPrep = 0;
      let unexposedDecoys = 0;

      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        if (s.state === ShipState.AHEAD_FOUR) {
          const d = Math.hypot(s.x - droplet.x, s.y - droplet.y);
          // Catchable with snap or fast transit
          const timeLeft = cfg.aheadFourEscapeDuration - s.aheadFourTimer;
          if (timeLeft > 1.2 && d < 3200 && d < urgentDist) {
            urgentDist = d;
            urgentA4 = s;
          }
        } else if (s.state === ShipState.GHOST_DECOY && !s.decoyExposed) {
          unexposedDecoys++;
          // Skilled human can occasionally be fooled for a beat if they haven't flared yet!
          const d = Math.hypot(s.x - droplet.x, s.y - droplet.y);
          if (d < urgentDist && s.aheadFourTimer > 0.6 && s.aheadFourTimer < 2.2) {
            urgentDist = d;
            urgentA4 = s;
          }
        } else if (s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY) {
          deepSeaPreps++;
          const vis = droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress > 0.60;
          if (vis && s.prepProgress > maxPrep) {
            maxPrep = s.prepProgress;
            visibleDeepSea = s;
          }
        }
      }

      // A) Deep-Sea Flare (25): fire when Deep-Sea waves are building, decoys appear, or slowed!
      if (
        droplet.flareTimer <= 0 &&
        droplet.energy >= cfg.skillCostFlare &&
        (deepSeaPreps >= 10 || unexposedDecoys >= 2 || (droplet.slowTimer > 1.2 && droplet.energy >= 45))
      ) {
        if (commandDropletFlareSkill(world)) telemetry.flare++;
      }

      // B) Silver Dragon (65): ONLY pop in dense + debris-rich core when no immediate rescue crisis!
      if (
        droplet.dragonTimer <= 0 &&
        droplet.energy >= cfg.skillCostDragon &&
        !urgentA4 &&
        countShipsNear(world, droplet.x, droplet.y, 200) >= 14 &&
        countCloudsNear(world, droplet.x, droplet.y, 120) >= 4
      ) {
        if (commandDropletDragonSkill(world)) telemetry.dragon++;
      }

      // C) Urgent Ahead-Four rescue intercept (reacts within ~0.9s of launch!)
      if (urgentA4 && (!droplet.activeBox || droplet.activeBox.isAuto || Math.hypot(droplet.activeBox.cx - urgentA4.x, droplet.activeBox.cy - urgentA4.y) > 260)) {
        if (urgentA4.aheadFourTimer >= 0.85) {
          const leadX = urgentA4.x + urgentA4.vx * 0.45;
          const leadY = urgentA4.y + urgentA4.vy * 0.45;
          setDropletKillBox(world, leadX - 165, leadY - 165, leadX + 165, leadY + 165, false);
          if (urgentDist > 520 && droplet.energy >= cfg.skillCostSnap) {
            if (commandDropletSnapSkill(world)) telemetry.snap++;
          }
          return;
        }
      }

      // D) Periodic strategic Kill-Box planning (every ~1.8s OR when current box is nearly done / auto)
      const needsNewBox = !droplet.activeBox || droplet.activeBox.isAuto || droplet.activeBox.remainingCount <= 2;
      if (!needsNewBox && world.tick % cadence !== 0) return;

      // Priority 1: Snipe high-progress visible Deep-Sea cluster before it launches Ahead-Four!
      if (visibleDeepSea && (visibleDeepSea.state === ShipState.DEEP_SEA_READY || maxPrep > 0.65)) {
        const d = Math.hypot(visibleDeepSea.x - droplet.x, visibleDeepSea.y - droplet.y);
        setDropletKillBox(world, visibleDeepSea.x - 170, visibleDeepSea.y - 135, visibleDeepSea.x + 170, visibleDeepSea.y + 135, false);
        if (d > 850 && droplet.energy >= cfg.skillCostSnap + 20) {
          if (commandDropletSnapSkill(world)) telemetry.snap++;
        }
        return;
      }

      // Priority 2: Draw efficient S-grade narrow horizontal strip or compact squad purge box!
      let bestSq = null;
      let bestScore = -Infinity;
      for (let i = 0; i < squads.length; i++) {
        const sq = squads[i];
        if (sq.aliveCount === 0) continue;
        const d = Math.hypot(sq.cx - droplet.x, sq.cy - droplet.y);
        const sc = sq.aliveCount * 15 - d * 0.16 + (sq.prepCount + sq.readyCount) * 28;
        if (sc > bestScore) { bestScore = sc; bestSq = sq; }
      }
      if (bestSq) {
        const pt = getSquadFocusPoint(world, bestSq);
        // Tight S-grade strip along the squad's rows (aspect >= 3.0 when dense, else tight surgical box)
        if (bestSq.aliveCount >= 22) {
          setDropletKillBox(world, pt.x - 320, pt.y - 68, pt.x + 320, pt.y + 68, false);
        } else {
          setDropletKillBox(world, pt.x - 185, pt.y - 135, pt.x + 185, pt.y + 135, false);
        }
      }
    }
  };
}

// =========================================================================
// 2 Human-Like Fleet Commander Personas (Casual & Skilled)
// =========================================================================

function makeFleetPersona(type) {
  return (world, telemetry) => {
    const { droplet, squads, fleetState, cfg } = world;
    const cadence = type === 'skilled' ? 45 : 150; // ~0.75s vs ~2.5s
    if (world.tick % cadence !== 0) return;

    const alive = [];
    for (let i = 0; i < squads.length; i++) {
      if (squads[i].aliveCount > 0) {
        alive.push({ sq: squads[i], dist: Math.hypot(squads[i].cx - droplet.x, squads[i].cy - droplet.y) });
      }
    }
    if (alive.length === 0) return;
    alive.sort((a, b) => a.dist - b.dist);

    // 1. Scatter away from Droplet (Skilled fans perpendicular + outward cleanly; Casual pushes outward)
    const dx = Math.cos(droplet.angle);
    const dy = Math.sin(droplet.angle);
    const scatterLimit = type === 'skilled' ? alive.length : Math.min(6, alive.length);
    for (let i = 0; i < scatterLimit; i++) {
      const { sq, dist } = alive[i];
      if (dist < (type === 'skilled' ? 1600 : 950) || !sq.hasMoveOrder) {
        const outLen = Math.max(1, Math.hypot(sq.cx, sq.cy));
        if (type === 'skilled' && dist < 1100) {
          const ox = sq.cx - droplet.x;
          const oy = sq.cy - droplet.y;
          const side = (ox * dy - oy * dx) >= 0 ? -1 : 1;
          commandFleetScatter(world, [sq.id], -dy * side * 0.65 + (sq.cx / outLen) * 0.35, dx * side * 0.65 + (sq.cy / outLen) * 0.35);
        } else {
          commandFleetScatter(world, [sq.id], sq.cx / outLen, sq.cy / outLen);
        }
      }
    }

    // 2. Keep Deep-Sea sync slots rolling on farthest squads!
    const maxSlots = type === 'skilled' ? cfg.deepSeaSlots : 2;
    if (getActiveSyncSlotCount(world) < maxSlots) {
      for (let i = alive.length - 1; i >= 0; i--) {
        const { sq, dist } = alive[i];
        if (dist > (type === 'skilled' ? 800 : 1000) && !sq.deepSeaSyncing && sq.readyCount === 0 && sq.prepCount === 0) {
          if (commandFleetDeepSea(world, [sq.id])) {
            telemetry.deepSea++;
            if (getActiveSyncSlotCount(world) >= maxSlots) break;
          }
        }
      }
    }

    // 3. Launch Ahead-Four as soon as squads are ready & safe
    const ready = alive.filter((a) => a.sq.readyCount > 0);
    if (ready.length > 0) {
      const safeToGo = type === 'skilled'
        ? ready.filter((a) => a.dist > 850 || alive.length <= 6)
        : ready;
      if (safeToGo.length > 0) {
        const n = commandFleetAheadFour(world, safeToGo.map((a) => a.sq.id));
        if (n > 0) telemetry.ahead4 += n;
      }
    }

    // 4. Skilled Fleet fires railguns to slow Droplet & pops Ghost Decoy baits!
    const railRange = type === 'skilled' ? 1400 : 900;
    for (let i = 0; i < Math.min(4, alive.length); i++) {
      const { sq, dist } = alive[i];
      if (dist < railRange && sq.interceptCharges > 0 && sq.interceptCd <= 0) {
        if (type === 'skilled' || world.tick % 300 === 0) {
          if (commandFleetIntercept(world, [sq.id])) { telemetry.railgun++; break; }
        }
      }
    }

    if (type === 'skilled' && ready.length > 0 && telemetry.decoy < 4) {
      const bait = alive.find((a) => a.dist < 900 && a.sq.readyCount === 0 && !a.sq.abandoned && a.sq.aliveCount >= 12);
      if (bait && commandFleetAbandonDecoy(world, [bait.sq.id])) {
        telemetry.decoy++;
      }
    }
  };
}

// =========================================================================
// Run Batch Experiment Matrix
// =========================================================================

function runScenario(playerSide, personaName, difficulty, seedList = SEEDS) {
  const personaFn = playerSide === 'droplet' ? makeDropletPersona(personaName) : makeFleetPersona(personaName);
  let sumKills = 0, sumEsc = 0, sumSec = 0, sumScore = 0, sumSpear = 0, sumSBox = 0;
  let sumSnap = 0, sumDragon = 0, sumFlare = 0;
  let minEsc = Infinity, maxEsc = 0, minSec = Infinity, maxSec = 0;
  const ranks = { SSS: 0, S: 0, A: 0, B: 0, C: 0, D: 0 };

  for (const seed of seedList) {
    const world = createWorld({ seed, playerSide, difficulty });
    const tele = { snap: 0, dragon: 0, flare: 0, deepSea: 0, ahead4: 0, railgun: 0, decoy: 0 };

    while (!world.finished && world.tick < MATCH_TICKS + 10) {
      if (playerSide === 'droplet') {
        personaFn(world, tele);
        stepWorld(world, null, updateFleetAI);
      } else {
        personaFn(world, tele);
        stepWorld(world, updateDropletAI, null);
      }
      world.events.length = 0;
    }

    const s = computeMatchSummary(world);
    sumKills += s.destroyed;
    sumEsc += s.escaped;
    sumSec += s.elapsedSec;
    sumScore += s.score;
    sumSpear += s.spearCuts;
    sumSBox += s.sBoxes;
    sumSnap += tele.snap;
    sumDragon += tele.dragon;
    sumFlare += tele.flare;
    minEsc = Math.min(minEsc, s.escaped);
    maxEsc = Math.max(maxEsc, s.escaped);
    minSec = Math.min(minSec, s.elapsedSec);
    maxSec = Math.max(maxSec, s.elapsedSec);
    ranks[s.rank] = (ranks[s.rank] || 0) + 1;
  }

  const N = seedList.length;
  const rankStr = Object.entries(ranks).filter(([, c]) => c > 0).map(([r, c]) => `${r}:${c}`).join(' ');
  return {
    playerSide,
    personaName,
    difficulty,
    avgKills: Math.round(sumKills / N),
    killPct: ((sumKills / N) / 20).toFixed(1) + '%',
    avgEsc: Math.round(sumEsc / N),
    escRange: `${minEsc}-${maxEsc}`,
    avgSec: Math.round(sumSec / N),
    secRange: `${minSec}-${maxSec}s`,
    avgScore: Math.round(sumScore / N),
    avgSpear: (sumSpear / N).toFixed(1),
    avgSBox: (sumSBox / N).toFixed(1),
    skills: `${(sumSnap / N).toFixed(1)}/${(sumDragon / N).toFixed(1)}/${(sumFlare / N).toFixed(1)}`,
    rankStr,
  };
}

function printTable(title, rows) {
  console.log(`\n==================== ${title} ====================`);
  console.log(
    'Persona'.padEnd(16),
    'Diff'.padEnd(7),
    'Time'.padEnd(10),
    'Kills'.padEnd(13),
    'Escaped'.padEnd(13),
    'Spear'.padEnd(6),
    'S/D/F'.padEnd(13),
    'Score'.padEnd(7),
    'Ranks'
  );
  for (const r of rows) {
    console.log(
      `${r.playerSide}:${r.personaName}`.padEnd(16),
      r.difficulty.padEnd(7),
      `${r.avgSec}s`.padEnd(10),
      `${r.avgKills}(${r.killPct})`.padEnd(13),
      `${r.avgEsc}(${r.escRange})`.padEnd(13),
      String(r.avgSpear).padEnd(6),
      r.skills.padEnd(13),
      String(r.avgScore).padEnd(7),
      r.rankStr
    );
  }
}

// Check Golden Balance Criteria automatically
function auditBalance(dRows, fRows) {
  const find = (rows, p, d) => rows.find((r) => r.personaName === p && r.difficulty === d);
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });

  const dAfkN = find(dRows, 'afk', 'normal');
  const dCasN = find(dRows, 'casual', 'normal');
  const dSpamN = find(dRows, 'spammer', 'normal');
  const dSklE = find(dRows, 'skilled', 'easy');
  const dSklN = find(dRows, 'skilled', 'normal');
  const dSklH = find(dRows, 'skilled', 'hard');

  const fCasN = find(fRows, 'casual', 'normal');
  const fSklE = find(fRows, 'skilled', 'easy');
  const fSklN = find(fRows, 'skilled', 'normal');
  const fSklH = find(fRows, 'skilled', 'hard');

  add('AFK cannot free-win (Normal esc >= 150)', dAfkN.avgEsc >= 150, `esc=${dAfkN.avgEsc}`);
  add('Casual Droplet fun & tense (Normal kills 75-92%, time >= 150s)', dCasN.avgKills >= 1500 && dCasN.avgKills <= 1850 && dCasN.avgSec >= 150, `kills=${dCasN.avgKills} time=${dCasN.avgSec}s`);
  add('Skilled beats Spammer on Normal (score & esc)', dSklN.avgEsc < dSpamN.avgEsc && dSklN.avgScore > dSpamN.avgScore, `sklEsc=${dSklN.avgEsc} vs spamEsc=${dSpamN.avgEsc}`);
  add('Skilled Droplet Easy dominant (esc <= 15)', dSklE.avgEsc <= 15, `esc=${dSklE.avgEsc}`);
  add('Skilled Droplet Normal golden (time 165-285s, esc 4-45, spear >= 3)', dSklN.avgSec >= 165 && dSklN.avgSec <= 285 && dSklN.avgEsc >= 4 && dSklN.avgEsc <= 45 && Number(dSklN.avgSpear) >= 3, `time=${dSklN.avgSec}s esc=${dSklN.avgEsc} spear=${dSklN.avgSpear}`);
  add('Skilled Droplet Hard challenging (esc 30-160)', dSklH.avgEsc >= 30 && dSklH.avgEsc <= 160, `esc=${dSklH.avgEsc}`);
  add('Droplet difficulty monotonic (Easy < Normal < Hard esc)', dSklE.avgEsc < dSklN.avgEsc && dSklN.avgEsc < dSklH.avgEsc, `${dSklE.avgEsc} < ${dSklN.avgEsc} < ${dSklH.avgEsc}`);
  add('Casual Fleet viable (Normal esc 8-60)', fCasN.avgEsc >= 8 && fCasN.avgEsc <= 60, `esc=${fCasN.avgEsc}`);
  add('Skilled Fleet beats Casual on Normal', fSklN.avgEsc > fCasN.avgEsc + 15, `skl=${fSklN.avgEsc} vs cas=${fCasN.avgEsc}`);
  add('Skilled Fleet Normal heroic (esc 45-160)', fSklN.avgEsc >= 45 && fSklN.avgEsc <= 160, `esc=${fSklN.avgEsc}`);
  add('Skilled Fleet Hard desperate yet winnable (esc 10-55)', fSklH.avgEsc >= 10 && fSklH.avgEsc <= 55, `esc=${fSklH.avgEsc}`);
  add('Fleet difficulty monotonic (Easy > Normal > Hard esc)', fSklE.avgEsc > fSklN.avgEsc && fSklN.avgEsc > fSklH.avgEsc, `${fSklE.avgEsc} > ${fSklN.avgEsc} > ${fSklH.avgEsc}`);

  console.log('\n==================== GOLDEN BALANCE AUDIT ====================');
  let passed = 0;
  for (const c of checks) {
    if (c.ok) passed++;
    console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.name.padEnd(64)} | ${c.detail}`);
  }
  console.log(`SCORE: ${passed}/${checks.length} checks passed.`);
}

const t0 = performance.now();
const dropletRows = [];
for (const persona of ['afk', 'casual', 'spammer', 'skilled']) {
  for (const diff of DIFFS) {
    dropletRows.push(runScenario('droplet', persona, diff));
  }
}
printTable(`DROPLET SIDE (${SEEDS.length} seeds each = ${SEEDS.length * 12} matches)`, dropletRows);

const fleetRows = [];
for (const persona of ['casual', 'skilled']) {
  for (const diff of DIFFS) {
    fleetRows.push(runScenario('fleet', persona, diff));
  }
}
printTable(`HUMAN FLEET SIDE (${SEEDS.length} seeds each = ${SEEDS.length * 6} matches)`, fleetRows);
auditBalance(dropletRows, fleetRows);
console.log(`\nTotal ${SEEDS.length * 18} full 2,000-ship matches simulated in ${((performance.now() - t0) / 1000).toFixed(2)}s`);
