// A training run owns one disposable world. The director only issues orders
// after setup, so ships, movement, damage, cooldowns and trails carry through.
import {
  ShipState, createWorld, stepWorld,
  setDropletKillBox, setFleetBreakoutBox, evaluateBreakoutBox, evaluateKillBox,
  commandFleetGlobalScatter,
} from '../core/world.js';
import { dispatchPlayerAction } from '../core/replay.js';

const tour = ['status', 'skills', 'optics', 'map', 'zoom', 'pan'];
const lessonOrder = {
  droplet: ['intro', ...tour, 'row', 'dragon', 'flare', 'dash', 'finish'],
  fleet: ['intro', 'arrival', ...tour, 'breakout', 'boost', 'brake', 'cloud', 'finish'],
};

// At 60 Hz the two sides need different numbers of ticks to reach the same
// teaching beat. Scale playback only, leaving longer for the final action.
const lessonActions = {
  row: ['B'], dragon: ['D', 'act-dragon', 0.85], flare: ['F', 'act-flare', 0.2], dash: ['S', 'act-snap', 0.4],
  breakout: ['O', null, 0.7], boost: ['R', 'act-fleet-overpress', 0.75], brake: ['H', 'act-fleet-pin', 0.55],
  cloud: ['Z', 'act-fleet-cage', 0.6],
};

export const LESSON_PAUSE_SECONDS = 0.65;
// Let the last impact, floating text and launch trails play out before offering the recap.
export const LESSON_RESULT_SECONDS = 2;

export function trainingStep(side, index) {
  const order = lessonOrder[side];
  const id = order[index];
  const [code, button, pace = 1] = lessonActions[id] || [];
  return {
    id, index, total: order.length, code, button, pace: id === 'arrival' ? 2 : pace,
    tour: tour.includes(id), firstAction: order.findIndex(name => lessonActions[name]),
    box: code === 'B' || code === 'O', lastAction: order[index + 1] === 'finish',
  };
}

// Start on the far side of the formation. If the opening run clipped that
// corner, try another intact column without moving or replacing any ships.
function cornerGroup(world) {
  const { matrixCols, matrixRows } = world.cfg;
  const last = matrixCols - 1;
  const columns = world.droplet.x < 0 ? [last, 0] : [0, last];
  for (const col of columns) {
    for (const row of [0, matrixRows - 5]) {
      const group = Array.from({ length: 5 }, (_, i) => world.ships[(row + i) * matrixCols + col]);
      if (group.every(s => s.state === ShipState.ARRAY_IDLE || s.state === ShipState.MANEUVER)) return group;
    }
  }
  return null;
}

function groupBounds(ships) {
  const xs = ships.map(s => s.x);
  const ys = ships.map(s => s.y);
  // With 10 units of hit tolerance, pad outwards to start just one column
  // preparing. Other ships can cross these bounds once the fleet scatters.
  const left = ships[0].col === 0;
  return [Math.min(...xs) - (left ? 32 : 9), Math.min(...ys) - 17,
    Math.max(...xs) + (left ? 9 : 32), Math.max(...ys) + 17].map(Math.round);
}

export function createTrainingBattle(side) {
  const world = createWorld({ playerSide: side, seed: 'TUT-01' });
  const { droplet, fleetState } = world;
  const fleet = side === 'fleet';
  // Faster refills and preparation are local to the drill. Never mutate BATTLE_CFG.
  // Leave the fleet time to watch the approach and fire before ignition.
  world.cfg = { ...world.cfg, energyRegenPerSec: 10, deepSeaTime: fleet ? 11 : 7.6, transitBoxMult: fleet ? 1.5 : world.cfg.transitBoxMult };
  droplet.energy = world.cfg.energyMax;
  fleetState.energy = fleetState.energyMax;
  fleetState.energyRegenPerSec = 12;
  // Keep the real entry point, blindness, damage and unlock conditions. The
  // initial route draws the Droplet away from the squad we'll select at unlock.
  if (fleet) setDropletKillBox(world, -1130, -170, -590, 260, true);
  else fleetState.awakeTick = 3 * 60;
  world.events.length = 0;
  return { world, targets: [], orderTick: world.tick, signalTick: null, interrupted: false };
}

// The overview fits the real escape line between the explanation and controls.
// Keep the same camera so wheel, pinch and pan continue to work during the tour.
export function frameTrainingOverview(camera, top, bottom) {
  const diameter = Math.max(70, Math.min(camera.width - 42, bottom - top - 26));
  camera.minZoom = camera.targetZoom = diameter / (2 * camera.escapeRadius);
  const offset = (camera.centerY - (top + bottom) / 2) / camera.targetZoom;
  if (camera.portraitRotated) camera.panToWorld(offset, 0);
  else camera.panToWorld(0, offset);
}

// After exploring the battlefield, restore the wide shot before the first order.
export function frameTrainingBattle(camera, world) {
  camera.resetForWorld(world);
  const { width, height, centerY, portraitRotated } = camera;
  if (portraitRotated) {
    const zoom = Math.max(0.10, Math.min((width - 40) / 1350, (height - 310) / 2550, 0.4));
    camera.zoom = camera.targetZoom = zoom;
    camera.panToWorld(-1240 + (centerY - 195) / zoom, 0, true);
  } else {
    const top = height < 480 ? 143 : 182;
    // Include the full formation and the Droplet's entry above the action dock.
    const zoom = Math.min(0.46, width / 3190, Math.max(0.11, (height - top - 92) / 1000));
    camera.zoom = camera.targetZoom = zoom;
    camera.panToWorld(0, Math.min(50, (centerY - top) / zoom - 350), true);
  }
}

export function trainingBoxSelection(battle, step, coords) {
  const { world, targets } = battle;
  if (step.id === 'row') {
    return evaluateKillBox(world, ...coords, 0).count ? { coords } : { error: 'guideEmpty' };
  }
  const box = evaluateBreakoutBox(world, ...coords);
  if (!box.count) return { error: 'guideEmpty' };
  if (box.count !== targets.length || !targets.every(s => box.shipIds.includes(s.id))) return { error: 'trainSmall' };
  return { coords: groupBounds(targets) };
}

// A skipped action is demonstrated in the same world, including skill costs.
export function issueTrainingOrder(battle, step, coords) {
  const { world, targets } = battle;
  if (!step.code || (step.id === 'breakout' && !targets.length)) return false;
  if (!coords) coords = step.id === 'row' ? [-320, -95, 320, -50]
    : step.id === 'breakout' ? groupBounds(targets) : [];
  if (!dispatchPlayerAction(world, null, step.code, ...coords)) return false;
  // The shock of Silver Dragon sends the surviving squads into the same
  // staggered radial evasion used in battle. The opening remains stationary.
  if (step.id === 'dragon') commandFleetGlobalScatter(world);
  battle.orderTick = world.tick;
  battle.signalTick = null;
  return true;
}

function rangeToGroup(battle) {
  const d = battle.world.droplet;
  return Math.min(...battle.targets.map(s => Math.hypot(s.x - d.x, s.y - d.y)));
}

// Advance until the next tactical decision. Hit-stop frames do not count as
// elapsed time. The caller consumes the same FX/audio events as a normal match.
export function advanceTraining(battle, step) {
  const { world } = battle;
  const { droplet, tick } = world;
  if (!step.code && step.id !== 'arrival') return false;
  stepWorld(world);
  if (step.id === 'arrival') {
    if (!world.fleetState.phase && !world.finished) return false;
    battle.targets = cornerGroup(world) || [];
    battle.interrupted = world.finished || !battle.targets.length;
    return true;
  }
  const elapsed = world.tick - battle.orderTick;
  // Only time automatic playback. Reading a prompt never spends this budget.
  // If a required state becomes unreachable, offer a retry instead of waiting forever.
  if (world.finished || elapsed >= 8 * 60) {
    battle.interrupted = true;
    return true;
  }
  if (world.tick === tick) return false;
  switch (step.id) {
    case 'row': {
      if (elapsed < 270) return false;
      const nearby = world.grid.queryRadius(droplet.x, droplet.y, 140, []);
      return nearby.length >= 12 || elapsed >= 330;
    }
    case 'dragon': {
      if (!battle.targets.length && elapsed >= 24) {
        const targets = cornerGroup(world);
        if (targets && setFleetBreakoutBox(world, ...groupBounds(targets))) battle.targets = targets;
      }
      return battle.targets.length > 0 && battle.targets.every(s => s.prepProgress >= 0.4);
    }
    case 'flare':
      if (elapsed < 40 || droplet.skillGlobalCd > 0 || droplet.energy < world.cfg.skillCostSnap) return false;
      setDropletKillBox(world, ...groupBounds(battle.targets));
      return true;
    case 'dash':
      if (trainingResult(battle).count === battle.targets.length && battle.signalTick == null) battle.signalTick = world.tick;
      return battle.signalTick != null
        ? world.tick - battle.signalTick >= 35 && !droplet.snapDash?.active
        : elapsed >= 240;
    case 'breakout':
      if (battle.signalTick == null && battle.targets.every(s => s.prepProgress >= 0.32)) {
        setDropletKillBox(world, ...groupBounds(battle.targets), true);
        battle.signalTick = world.tick;
      }
      return battle.signalTick != null && world.tick - battle.signalTick >= 21;
    case 'boost':
      return rangeToGroup(battle) <= 650;
    case 'brake':
      // Leave room for the interceptors to reach the Droplet before it hits the group.
      return rangeToGroup(battle) <= 400 && world.fleetState.energy >= 50 &&
        battle.targets.every(s => s.state === ShipState.DEEP_SEA_READY);
    case 'cloud':
      if (trainingResult(battle).count === battle.targets.length && battle.signalTick == null) battle.signalTick = world.tick;
      return (battle.signalTick != null && world.tick - battle.signalTick >= 50) || elapsed >= 300;
    default:
      return false;
  }
}

// Make the fleet gesture large enough at phone zoom. Only the top and right
// edges extend into empty space. Use the same bounds for preview and release.
function fleetGuideBounds(targets, zoom) {
  const [x0, y0, x1, y1] = groupBounds(targets);
  return [x0, Math.min(y0, y1 - 34 / zoom), Math.max(x1, x0 + 20 / zoom), y1];
}

export function snapTrainingDrag(targets, zoom, coords) {
  const [x0, y0, x1, y1] = coords;
  const drag = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  const near = fleetGuideBounds(targets, zoom).every((v, i) => Math.abs(drag[i] - v) * zoom <= 8);
  return near ? groupBounds(targets) : coords;
}

export function trainingGroupRect(targets, camera, drag = false) {
  const [x0, y0, x1, y1] = drag ? fleetGuideBounds(targets, camera.zoom) : groupBounds(targets);
  const a = camera.worldToScreen(x0, y0);
  const b = camera.worldToScreen(x1, y1);
  return {
    left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y),
  };
}

export function trainingResult(scene) {
  const fleet = scene.world.playerSide === 'fleet';
  const count = scene.targets.filter(ship => fleet
    ? ship.state === ShipState.AHEAD_FOUR || ship.state === ShipState.ESCAPED
    : ship.state === ShipState.DESTROYED).length;
  return { count, total: scene.targets.length };
}
