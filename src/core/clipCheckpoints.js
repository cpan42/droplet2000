import { createSeededRNG } from './rng.js';
import { battleClips } from './highlights.js';

// Only mutable ship fields travel with a checkpoint. Names, formation and
// random traits are already present on the fresh, same-seed replay world.
const shipNumbers = [
  'x', 'y', 'vx', 'vy', 'angle', 'state', 'prepProgress', 'readyCountdown',
  'microPodBoost', 'breakoutAggro', 'deepSeaStallTimer', 'flareImmuneTimer',
  'panicTimer', 'aheadFourTimer', 'aheadFourAngle', 'escapeCritTimer',
  'sacrificeTimer', 'kamikazeTimer', 'burnTimer', 'inCloudDensity', 'fireworkGlow',
  'destroyedTick', 'sepX', 'sepY', 'scatterStartTick', 'kamikazeWarmup',
];
const shipFlags = ['decoyExposed', 'overGDead', 'escapeCritChecked', 'kamikazeCrit', 'hitFuelCore'];
const checkpointStride = 180;

export function captureClipPoint(world, actionIdx) {
  const { cfg, heroMap, ships, grid, rng, events, telemetryHistory, replay, ...state } = world;
  const values = new Float64Array(ships.length * (shipNumbers.length + 1));
  let i = 0;
  for (const ship of ships) {
    for (const key of shipNumbers) values[i++] = ship[key];
    let flags = 0;
    for (let j = 0; j < shipFlags.length; j++) if (ship[shipFlags[j]]) flags |= 1 << j;
    values[i++] = flags;
  }
  // Grid buckets deliberately lag motion between rebuilds. Preserve their order
  // and contents rather than re-indexing the ships at their current positions.
  return {
    tick: world.tick, actionIdx, values, rng: { logic: rng.logic.next.state(), fx: rng.fx.next.state() },
    data: structuredClone({ state, cells: grid.cells }),
  };
}

// Keep the lead-in to candidate highlights, not a timeline of all 2,000 ships.
// A near-end event can shift the start back to a full clip before the finish.
export class ClipCheckpoints {
  recent = [];
  selected = [];
  // Bound the cost of jumping to arbitrary roster entries. At most eight
  // extra points per match, independent of the number of escapes.
  roster = [];

  observe(world, moments, actionIdx) {
    if (!world.tick || world.tick % checkpointStride || this.recent[0]?.tick === world.tick ||
        typeof structuredClone !== 'function') return;
    this.recent.unshift(captureClipPoint(world, actionIdx));
    if (world.playerSide === 'droplet') {
      // Only the six flagships are selectable on the hunt chart. Keep
      // the nearest lead-in once per event, reusing the existing samples.
      const pin = e => {
        if (e.tick <= world.tick - checkpointStride) return;
        const point = this.recent.find(p => p.tick <= e.tick - 420);
        if (point && !this.roster.includes(point)) this.roster.push(point);
      };
      for (const e of world.replay.killEvents) if (e.isHero) pin(e);
      for (const e of world.replay.escapeEvents) if (world.ships[e.shipId].heroId) pin(e);
    } else if (world.tick % 1800 === 0) {
      this.roster.push(this.recent[0]);
      if (this.roster.length > 8) this.roster = this.roster.filter((_, i) => i % 2 === 0);
    }
    if (this.recent.length > 5) this.recent.pop();
    this.selected = this.forClips(battleClips(moments, { playerSide: world.playerSide, replay: world.replay, maxChain: world.droplet.maxChainCount }, Infinity), false);
  }

  forClips(clips, includeRoster = true) {
    const points = [...new Set([...this.recent, ...this.selected])].sort((a, b) => b.tick - a.tick);
    const selected = points.filter(p => clips.some(clip => points.find(q => q.tick <= clip.start) === p));
    if (!includeRoster || !this.roster.length) return selected;
    return [...new Set([...selected, ...this.roster])].sort((a, b) => b.tick - a.tick);
  }
}

export function restoreClipPoint(world, points, start) {
  const point = points?.find(p => p.tick <= start);
  if (!point || typeof structuredClone !== 'function' ||
      point.values.length !== world.ships.length * (shipNumbers.length + 1)) return 0;
  const { state, cells } = structuredClone(point.data);
  Object.assign(world, state);
  world.rng = createSeededRNG(world.rng.seedCode, point.rng);
  world.grid.cells = cells;
  let i = 0;
  for (const ship of world.ships) {
    for (const key of shipNumbers) {
      const value = point.values[i++];
      if (!Number.isNaN(value)) ship[key] = value;
    }
    const flags = point.values[i++];
    for (let j = 0; j < shipFlags.length; j++) ship[shipFlags[j]] = Boolean(flags & (1 << j));
  }
  return point.actionIdx;
}
