// A training run owns one disposable world. The director only issues orders
// after setup, so ships, movement, damage, cooldowns and trails carry through.
import {
  ShipState, createWorld, stepWorld,
  setDropletKillBox, setFleetBreakoutBox, evaluateBreakoutBox, evaluateKillBox,
  commandFleetGlobalScatter, commandFleetAheadFour, commandDropletSnapSkill, brakeTarget, BRAKE_COST,
} from '../core/world.js';
import { dispatchPlayerAction } from '../core/replay.js';

const tour = ['status', 'skills', 'optics', 'map', 'zoom', 'pan'];
const lessonOrder = {
  droplet: ['intro', ...tour, 'row', 'dragon', 'flare', 'chase', 'dash', 'return', 'finish'],
  fleet: ['intro', 'arrival', ...tour, 'diversion', 'breakout', 'boost', 'brake', 'cloud', 'rescue', 'finish'],
};

// At 60 Hz the two sides need different numbers of ticks to reach the same
// teaching beat. Scale playback only, leaving longer for the final action.
const lessonActions = {
  row: ['B'], dragon: ['D', 'act-dragon', 1.45], flare: ['F', 'act-flare', 1.6],
  chase: ['B', null, 0.65], dash: ['S', 'act-snap', 0.5], return: ['B', null, 1.45],
  diversion: ['O', null, 0.35], breakout: ['O', null, 0.3],
  boost: ['R', 'act-fleet-overpress', 1.35], brake: ['H', 'act-fleet-pin', 0.55],
  cloud: ['Z', 'act-fleet-cage', 0.6], rescue: ['H', 'act-fleet-pin', 1],
};

export const LESSON_PAUSE_SECONDS = 0.65;
// Let the last impact, floating text and launch trails play out before offering the recap.
export const LESSON_RESULT_SECONDS = 2;

export function trainingStep(side, index, skipTour = false) {
  const order = skipTour ? lessonOrder[side].filter(id => !tour.includes(id)) : lessonOrder[side];
  const id = order[index];
  const [code, button, pace = 1] = lessonActions[id] || [];
  return {
    id, index, skipTour, total: order.length, code, button, pace: id === 'arrival' ? 2 : pace,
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
  const { fleetState } = world;
  const fleet = side === 'fleet';
  // Drill choreography uses fixed local pacing so every camera beat and sightline stays deterministic across viewports.
  world.cfg = {
    ...world.cfg,
    baseDropletSpeeds: [305, 490, 810],
    snapDashSpeed: 2300,
    transitBoxMult: 1.5,
    aheadThreeSpeed: 26,
    aheadFourEscapeDuration: 6.3,
    deepSeaTime: fleet ? 11 : 7.6,
    deepSeaIgniteTime: 3.0,
  };
  // Keep the real entry point, blindness, damage and unlock conditions. The
  // initial route draws the Droplet away from the squad we'll select at unlock.
  if (fleet) setDropletKillBox(world, -1130, -170, -590, 260, true);
  else {
    fleetState.awakeTick = 3 * 60;
    // Give the lone runner a head start on the opposite wing.
    setFleetBreakoutBox(world, ...groupBounds([world.ships[world.cfg.matrixCols - 1]]), true);
  }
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
    // Leave room for the first fleet drag just below the instruction bar.
    const intercept = world.playerSide === 'droplet' && world.tick;
    const top = world.playerSide === 'fleet' ? 234 : intercept ? 228 : 195;
    const zoom = Math.max(intercept ? 0.07 : 0.09, Math.min((width - 40) / 1350, (height - top - 115) / (intercept ? 3100 : 2550), 0.4));
    camera.zoom = camera.targetZoom = zoom;
    camera.panToWorld((intercept ? -1500 : -1240) + (centerY - top) / zoom, 0, true);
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
  if (step.code === 'B') {
    const box = evaluateKillBox(world, ...coords, 0);
    if (!box.count) return { error: 'guideEmpty' };
    // The opening must cross the central strip so the next blast spares both flanks.
    if (step.id === 'row') {
      const central = box.minX <= 400 && box.maxX >= -400;
      if (!central || box.minX < -1100 || box.maxX > 1100) return { error: 'trainAim' };
      return box.gradeKey === 'gradeS_strip' && box.w > box.h ? { coords } : { error: 'trainStrip' };
    }
    // Nearby ships can drift into a correct box. Limit its margins, not its headcount.
    const [x, y, right, bottom] = groupBounds(targets);
    if (box.w > right - x + 140 || box.h > bottom - y + 140) return { error: 'trainTight' };
    if (!targets.every(s => box.routeIds.includes(s.id))) return { error: 'trainAim' };
    return { coords: [x, y, right, bottom] };
  }
  const box = evaluateBreakoutBox(world, ...coords);
  if (!box.count) return { error: 'guideEmpty' };
  const hits = targets.filter(s => box.shipIds.includes(s.id)).length;
  if (step.id === 'diversion') {
    return hits >= 12 && box.rawCount <= 30 ? { coords } : { error: 'trainDiversion' };
  }
  if (hits !== targets.length) return { error: 'trainMiss', vars: { n: targets.length - hits } };
  if (box.count > targets.length) return { error: 'trainSmall' };
  return { coords: groupBounds(targets) };
}

// A skipped action is demonstrated in the same world, including skill costs.
export function issueTrainingOrder(battle, step, coords) {
  const { world, targets } = battle;
  if (!step.code || (step.code === 'O' && !targets.length)) return false;
  if (!coords) coords = step.id === 'row' ? [-400, -27, 400, 27]
    : step.box ? groupBounds(targets) : [];
  if (!dispatchPlayerAction(world, null, step.code, ...coords)) return false;
  // The drill directs the opponent, just as it does for the final intercept.
  if (step.id === 'diversion') setDropletKillBox(world, ...groupBounds(targets), true);
  // The shock of Silver Dragon sends the surviving squads into the same
  // staggered radial evasion used in battle. The opening remains stationary.
  if (step.id === 'dragon') {
    // Separate the close pair on the current route from the later return targets.
    const pair = row => [row, row + 1].map(r => world.ships[r * world.cfg.matrixCols]);
    const wing = pair(2);
    setFleetBreakoutBox(world, ...groupBounds(wing), true);
    battle.targets = wing;
    battle.objective = [...pair(14), ...wing, world.ships[world.cfg.matrixCols - 1]];
    commandFleetGlobalScatter(world);
  }
  battle.orderTick = world.tick;
  // Give the second squad 1.5 simulation seconds before the pursuit switches.
  if (step.id === 'breakout') battle.turnTick = world.tick + 90;
  if (step.id !== 'rescue') battle.signalTick = null;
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
    // TUT-01 opens near the left flank. Use its intact 4 × 5 corner as
    // the loud first signal, keeping the opposite flank free for the rescue.
    battle.targets = world.ships.filter(s => s.col < 4 && s.row < 5);
    battle.interrupted = world.finished || battle.targets.some(s => s.state === ShipState.DESTROYED);
    return true;
  }
  const elapsed = world.tick - battle.orderTick;
  // Only time automatic playback. Reading a prompt never spends this budget.
  // If a required state becomes unreachable, offer a retry instead of waiting forever.
  if (step.lastAction) {
    const { count, total } = trainingResult(battle);
    if (total && count === total) return true;
  }
  if (world.finished || elapsed >= (step.lastAction || step.id === 'dragon' ? 12 : 8) * 60) {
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
      const runner = battle.objective.at(-1);
      if (elapsed === 240) setFleetBreakoutBox(world, ...groupBounds(battle.objective.slice(0, 2)));
      // Enter the first pair after Silver Dragon. The later pair is still
      // filling when the opposite runner is about to launch.
      if (elapsed === 280) setDropletKillBox(world, ...groupBounds(battle.targets.slice(-1)));
      if (elapsed < 280 || droplet.energy < world.cfg.skillCostFlare ||
          runner.state !== ShipState.DEEP_SEA_READY || !battle.targets.some(s => s.state === ShipState.DESTROYED)) return false;
      battle.targets = [runner];
      return true;
    }
    case 'flare': {
      const [runner] = battle.targets;
      return runner.state === ShipState.DEEP_SEA_READY && runner.readyCountdown <= 0.7;
    }
    case 'chase': {
      const [runner] = battle.targets;
      if (runner.state === ShipState.DEEP_SEA_READY && runner.readyCountdown <= 0) commandFleetAheadFour(world, [runner.squadId]);
      // A wider opening strip may still be uncleared when Dragon starts.
      // Let propulsion refill during pursuit before pausing for the paid Snap.
      return runner.state === ShipState.AHEAD_FOUR && runner.aheadFourTimer >= 0.3 &&
        droplet.energy >= world.cfg.skillCostSnap;
    }
    case 'dash':
      if (battle.targets[0].state !== ShipState.DESTROYED || droplet.snapDash?.active) return false;
      battle.targets = battle.objective.filter(s => s.state !== ShipState.DESTROYED);
      battle.interrupted = !battle.targets.length;
      return true;
    case 'return':
      // The last ships drift out of the original box on the long trip back.
      if (elapsed % 90 === 0) {
        const left = battle.targets.filter(s => s.state !== ShipState.DESTROYED);
        if (left.length) setDropletKillBox(world, ...groupBounds(left));
      }
      return false;
    case 'diversion':
      if (elapsed < 24) return false;
      battle.targets = cornerGroup(world) || [];
      battle.interrupted = !battle.targets.length;
      return true;
    case 'breakout':
      // Stop while BOTH boxes are filling. E must visibly advance both.
      return elapsed >= 36 && battle.targets.every(s => s.state === ShipState.DEEP_SEA_PREP);
    case 'boost':
      if (world.tick === battle.turnTick) setDropletKillBox(world, ...groupBounds(battle.targets), true);
      return rangeToGroup(battle) <= 650;
    case 'brake':
      // One explicit training grant lets the player try Cloud after spending on E and Q.
      if (rangeToGroup(battle) > 400 || !battle.targets.every(s => s.state === ShipState.DEEP_SEA_READY)) return false;
      if (!battle.supplied) {
        const f = world.fleetState;
        f.energy = Math.min(f.energyMax, f.energy + 50);
        battle.supplied = true;
      }
      return true;
    case 'cloud':
      if (battle.signalTick == null && battle.targets.every(s => s.state === ShipState.AHEAD_FOUR)) {
        battle.signalTick = world.tick;
        step.pace = 2;
      }
      // The first salvo has recharged. Let the hunter reacquire a runner
      // after the cloud clears, then freeze on the real interception cue.
      if (battle.signalTick != null && !world.fleetState.cloudCage &&
          world.fleetState.pinSkillCd <= 0 && world.fleetState.energy >= BRAKE_COST) {
        if (!battle.pursuit) {
          setDropletKillBox(world, ...groupBounds(battle.targets), true);
          battle.pursuit = commandDropletSnapSkill(world);
        }
        const risk = brakeTarget(world);
        if (risk && battle.targets.includes(risk.ship)) return true;
      }
      return false;
    default:
      return false;
  }
}

// Make the wing gesture large enough at phone zoom. Only the top and
// outer edges extend into empty space. Use the same bounds for preview and release.
function wingGuideBounds(targets, zoom) {
  if (targets.length === 1) {
    // Center the gesture on the isolated runner, even in portrait.
    const [{ x, y }] = targets;
    const r = Math.max(18 / zoom, 46);
    return [x - r, y - r, x + r, y + r];
  }
  const [x0, y0, x1, y1] = groupBounds(targets);
  const extra = Math.max(0, 20 / zoom - (x1 - x0));
  const left = targets[0].col === 0;
  return [left ? x0 - extra : x0, Math.min(y0, y1 - 34 / zoom), left ? x1 : x1 + extra, y1];
}

export function snapTrainingDrag(targets, zoom, coords) {
  const [x0, y0, x1, y1] = coords;
  const drag = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  const near = wingGuideBounds(targets, zoom).every((v, i) => Math.abs(drag[i] - v) * zoom <= 8);
  return near ? groupBounds(targets) : coords;
}

export function trainingGroupRect(targets, camera, drag = false) {
  const [x0, y0, x1, y1] = drag || targets.length === 1 ? wingGuideBounds(targets, camera.zoom) : groupBounds(targets);
  const a = camera.worldToScreen(x0, y0);
  const b = camera.worldToScreen(x1, y1);
  return {
    left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y),
  };
}

export function trainingResult(scene) {
  const fleet = scene.world.playerSide === 'fleet';
  const targets = scene.objective || scene.targets;
  const count = targets.filter(ship => fleet
    ? ship.state === ShipState.ESCAPED && !ship.overGDead
    : ship.state === ShipState.DESTROYED).length;
  return { count, total: targets.length };
}
