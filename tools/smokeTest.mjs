// V2.2 Headless Deterministic Smoke, Skill Energy & Randomized Opening Test
import {
  createWorld,
  stepWorld,
  evaluateKillBox,
  setDropletKillBox,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
  commandFleetAbandonDecoy,
  ShipState,
  MATCH_TICKS,
} from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';

// 1. Verify Randomized 360° Opening Vectors & Matched Initial Kill-Boxes across 8 seeds
const seeds = ['DF-2208', 'ALPHA-1', 'BETA-9', 'GAMMA-3', 'DELTA-7', 'OMEGA-4', 'TRIS-88', 'ZERO-42'];
const angles = new Set();
for (const sd of seeds) {
  const w = createWorld({ seed: sd, playerSide: 'droplet', difficulty: 'normal' });
  if (!w.droplet.activeBox || w.droplet.activeBox.initialCount < 10) {
    throw new Error(`Seed ${sd} produced weak initial Kill-Box: count=${w.droplet.activeBox?.initialCount}`);
  }
  angles.add(Math.round((w.entryAngle * 180) / Math.PI / 30));
}
if (angles.size < 4) {
  throw new Error(`Expected diverse randomized opening angles across 8 seeds, got only ${angles.size} buckets`);
}

// 2. Verify V2.3 Shared Propulsion Energy, Cooldowns, Deep-Sea 3-Slot Cap & 3 Skills (25 / 35 / 65 out of 100)
{
  const w = createWorld({ seed: 'SKILL-TEST', playerSide: 'droplet', difficulty: 'normal' });
  if (w.droplet.energy !== 55) throw new Error(`Expected start energy 55, got ${w.droplet.energy}`);
  // Make a Deep-Sea prep ship to verify Flare disrupts (-20% + stall), plus verify Canon Abandon Ship lifeboats!
  w.ships[0].state = ShipState.DEEP_SEA_PREP;
  w.ships[0].prepProgress = 0.75;
  // Cost 65 Dragon must fail at 55 energy
  if (commandDropletDragonSkill(w)) throw new Error('Dragon(65) should NOT fire at 55 energy!');
  // Flare(25) succeeds -> 30 energy, disrupts Deep-Sea (-20% + stall)
  if (!commandDropletFlareSkill(w)) throw new Error('Flare(25) should succeed at 55 energy!');
  if (Math.abs(w.droplet.energy - 30) > 0.01) throw new Error(`Expected 30 energy after Flare, got ${w.droplet.energy}`);
  if (w.ships[0].prepProgress > 0.58 || w.ships[0].deepSeaStallTimer < 1.8) throw new Error('Flare failed to setback/stall Deep-Sea!');
  // Canon Abandon Ship ejects lifeboats and powers down hulls into ShipState.ABANDONED (NOT fake 140G Ahead Four!)
  if (!commandFleetAbandonDecoy(w, [3])) throw new Error('Abandon Ship lifeboat launch should succeed!');
  if (w.lifeboats.length < 10) throw new Error('Expected lifeboats ejected on Abandon Ship!');
  const abShip = w.ships[w.squads[3].shipIds[0]];
  if (abShip.state !== ShipState.ABANDONED) throw new Error(`Expected ABANDONED derelict hull, got state=${abShip.state}`);
  // Flare must respect 16s cooldown (cannot be spammed infinitely!)
  w.droplet.energy = 80;
  w.droplet.skillGlobalCd = 0;
  if (commandDropletFlareSkill(w)) throw new Error('Flare should be blocked by 16s cooldown!');
  // Advance past 0.55s global CD, then fire Apex Snap(35)
  for (let k = 0; k < 40; k++) stepWorld(w, null, null);
  setDropletKillBox(w, 600, -100, 900, 100, false);
  if (!commandDropletSnapSkill(w) || !w.droplet.snapDash?.active) throw new Error('Apex Snap(35) should activate dash!');
  // Refill to 100 & verify Silver Dragon(65)
  w.droplet.energy = 100;
  w.droplet.skillGlobalCd = 0;
  if (!commandDropletDragonSkill(w) || w.droplet.dragonTimer <= 0) throw new Error('Silver Dragon(65) should activate at 100 energy!');
  if (Math.abs(w.droplet.energy - 35) > 0.01) throw new Error(`Expected 35 energy after Dragon, got ${w.droplet.energy}`);

  // Verify V2.4 In-Box Deep-Sea Priority Targeting (DEEP_SEA_READY / PREP placed at front of routeQueue!)
  const w2 = createWorld({ seed: 'DS-PRIO', playerSide: 'droplet', difficulty: 'normal' });
  const dsShip = w2.ships[505];
  dsShip.state = ShipState.DEEP_SEA_READY;
  const evBox = evaluateKillBox(w2, dsShip.x - 150, dsShip.y - 120, dsShip.x + 150, dsShip.y + 120, 20);
  if (evBox.routeIds[0] !== dsShip.id) {
    throw new Error(`Expected DEEP_SEA_READY ship ${dsShip.id} first in Kill-Box route, got ${evBox.routeIds[0]}`);
  }
}

function runSim(seed, difficulty) {
  const world = createWorld({ seed, playerSide: 'spectator', difficulty });
  // Verify Kill-Box grading distinguishes tight queue strip (S) vs giant full-map box (C)
  const strip = evaluateKillBox(world, -1250, -390, 1250, -310, 20);
  const giant = evaluateKillBox(world, -3200, -2400, 3200, 2400, 20);
  if (strip.grade !== 'S' || giant.grade !== 'C') {
    throw new Error(`Expected strip=S & giant=C, got strip=${strip.grade} giant=${giant.grade}`);
  }

  // Verify neat 12x4 grid box uses true Boustrophedon "弓字形" S-sweep (monotonic rows, NOT inward spiral!)
  const neatBox = evaluateKillBox(world, -1250, -360, -950, -210, 48);
  let rowTransitions = 0;
  let prevRow = world.ships[neatBox.routeIds[0]].row;
  for (let i = 1; i < neatBox.routeIds.length; i++) {
    const r = world.ships[neatBox.routeIds[i]].row;
    if (r !== prevRow) {
      rowTransitions++;
      prevRow = r;
    }
  }
  // A 4-row Boustrophedon sweep changes row EXACTLY 3-4 times (a spiral changes row 8+ times!)
  if (rowTransitions > 5) {
    throw new Error(`Expected Boustrophedon S-sweep (<=5 row transitions), got ${rowTransitions}`);
  }

  const t0 = performance.now();
  while (!world.finished && world.tick < MATCH_TICKS + 10) {
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }
  const ms = performance.now() - t0;

  if (!Number.isFinite(world.droplet.x) || !Number.isFinite(world.droplet.y)) {
    throw new Error('NaN Droplet coordinates!');
  }
  if (world.finishReason !== 'all_resolved') {
    throw new Error(`Expected natural all_resolved finish, got reason=${world.finishReason} K=${world.stats.destroyed} E=${world.stats.escaped}`);
  }
  if (world.stats.destroyed + world.stats.escaped + (world.stats.overGEscaped || 0) !== world.stats.totalShips) {
    throw new Error(
      `Expected exact 2000 sum, got K=${world.stats.destroyed} + E=${world.stats.escaped} + overG=${world.stats.overGEscaped} !== ${world.stats.totalShips}`
    );
  }
  return {
    difficulty,
    ticks: world.tick,
    kills: world.stats.destroyed,
    escaped: world.stats.escaped,
    total: world.stats.totalShips,
    maxChain: world.droplet.maxChainCount,
    spearCuts: world.stats.spearCuts,
    collisions: world.stats.panicCollisions,
    dsKills: world.stats.deepSeaKills,
    dx: world.droplet.x,
    dy: world.droplet.y,
    ms: Number(ms.toFixed(1)),
    msPerTick: Number((ms / Math.max(1, world.tick)).toFixed(4)),
  };
}

for (const diff of ['easy', 'normal', 'hard']) {
  const r1 = runSim('DF-2208', diff);
  const r2 = runSim('DF-2208', diff);
  const det = r1.kills === r2.kills && r1.escaped === r2.escaped && r1.dx === r2.dx && r1.dy === r2.dy;
  console.log(
    `[V2.4 ${diff.padEnd(6)}] ${(r1.ticks / 60).toFixed(0)}s (${r1.msPerTick}ms/tick) | kills=${r1.kills}/${r1.total} esc=${r1.escaped} spear=${r1.spearCuts} dsKills=${r1.dsKills} collide=${r1.collisions} | det=${det ? 'PASS' : 'FAIL'}`
  );
  if (!det) process.exit(1);
}
console.log('V2.4 NATURAL FINISH, DEEP-SEA PRIORITY & DETERMINISM TESTS PASSED!');
