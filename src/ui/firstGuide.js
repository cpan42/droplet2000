// Presentation only. No commands, simulation timers, RNG or changes to the fleet.
import { PREP_RING_THRESHOLD, ShipState, BRAKE_COST, getActiveBreakoutBoxes } from '../core/world.js';

export function skillFailure(world, code) {
  const { droplet: d, cfg, fleetState: f } = world;
  const fleet = world.playerSide === 'fleet';
  if (fleet && !f.phase) return { key: 'guideLocked' };
  const [cost, cd] = {
    S: [cfg.skillCostSnap, 0], D: [cfg.skillCostDragon, d.dragonCd], F: [cfg.skillCostFlare, d.flareCd],
    H: [BRAKE_COST, f.pinSkillCd], R: [35, f.overpressSkillCd], Z: [50, f.cageSkillCd],
  }[code];
  if (code === 'S' && d.snapDash?.active) return { key: 'guideActive' };
  const remaining = Math.max(cd, fleet ? 0 : d.skillGlobalCd, code === 'D' ? d.dragonTimer : 0);
  if (remaining > 0) return { key: 'guideCooldown', vars: { s: Math.ceil(remaining * 10) / 10 } };
  const missing = cost - Math.floor(fleet ? f.energy : d.energy);
  if (missing > 0) return { key: 'guideEnergy', vars: { n: missing } };
  return { key: code === 'R' ? 'guideNoBox' : 'guideNoTarget' };
}

function selectable(ship) {
  return ship.state === ShipState.ARRAY_IDLE || ship.state === ShipState.MANEUVER;
}

// Keep a stable live ship inside the example, even after the formation breaks.
export function guideRect(world, camera, anchor, training = false, groups) {
  const fleet = world.playerSide === 'fleet';
  const vertical = camera.portraitRotated;
  const length = training ? Math.max(76, camera.zoom * 800)
    : fleet ? Math.max(21, camera.zoom * 145) : Math.max(54, camera.zoom * 380);
  // Put the excess finger/mouse clearance outside the formation. This keeps the
  // highlighted group small at phone zoom without requiring a 3px-wide gesture.
  const breadth = training ? Math.max(18, camera.zoom * 54) : fleet ? 18 : 15;
  const inset = fleet ? camera.zoom * 20 : 7;
  const outward = training ? 0 : Math.max(0, breadth / 2 - inset) / camera.zoom;
  const project = ship => camera.worldToScreen(ship.x, ship.y + (fleet && ship.y > 0 ? outward : -outward));
  const width = vertical ? breadth : length;
  const height = vertical ? length : breadth;
  const fits = (p) => Math.abs(p.x - camera.width / 2) + width / 2 < camera.width * 0.44
    && p.y - height / 2 > camera.hudTopPad + 60 && p.y + height / 2 < camera.height - camera.hudBottomPad - 38;
  if (!anchor || !selectable(anchor) || !fits(project(anchor))) {
    anchor = null;
    let best = Infinity;
    const sign = world.droplet.x < 0 ? 1 : -1;
    const edge = -world.cfg.matrixRows * world.cfg.shipSpacingY / 2;
    // Practice along the center of the formation, also when rotated for portrait.
    const aim = training
      ? project({ x: 0, y: 0 })
      : project({ x: fleet ? sign * 1180 : 0, y: fleet ? edge : 0 });
    for (const ship of world.ships) {
      if (!selectable(ship)) continue;
      const p = project(ship);
      if (!fits(p)) continue;
      let score = (p.x - aim.x) ** 2 + (p.y - aim.y) ** 2;
      if (groups) {
        // Maximize clearance from both the probe and the player's actual groups.
        const distance = (x, y) => (ship.x - x) ** 2 + (ship.y - y) ** 2;
        score = -distance(world.droplet.x, world.droplet.y);
        for (const b of groups) score = Math.max(score, -distance(b.cx, b.cy));
      }
      if (score < best) {
        best = score;
        anchor = ship;
      }
    }
  }
  if (!anchor) return null;
  const p = project(anchor);
  return { anchor, left: p.x - width / 2, top: p.y - height / 2, width, height };
}

// Exposure alone never disables future hints. Keep a fallback for blocked storage.
const guidedSides = new Set();
export function rememberBox(side, store) {
  if (guidedSides.has(side)) return;
  guidedSides.add(side);
  store.setStorage('dd_box_' + side, 'done');
}

export function openingGuide(side, store, send) {
  if (guidedSides.has(side) || store.getStorage('dd_box_' + side) === 'done' ||
      store.getStorage('dd_onboarding_done_' + side)) return null;
  const guide = new FirstGuide(side);
  const marks = new Set();
  let minute;
  guide.mark = (stage, tick) => {
    if (guide.stage || marks.has(stage)) return;
    if (stage === 'shown') {
      guide.since = tick;
      minute = Math.floor(Date.now() / 60000);
    }
    if (minute == null) return;
    marks.add(stage);
    send({ event: 'journey', key: 'box:' + side[0] + ':' + stage, minute });
  };
  return guide;
}

export class FirstGuide {
  constructor(side) {
    this.side = side;
    this.pans = 0;
    this.taps = 0;
    this.boxed = false;
    this.stage = 0;
    this.nextScan = 0;
    this.until = 0;
    this.tip = null;
  }

  hint(key, tick, vars, duration = 150) {
    this.tip = { key, vars };
    this.skillError = false;
    this.until = tick + duration;
  }

  // Automatic hints are brief. The optional manual guide keeps its follow-up tips.
  remind(tick) {
    if (this.mark && !this.reminded && tick >= this.since + 600) {
      this.reminded = true;
      this.hint(this.dragKey(), tick, null, 240);
    }
  }

  dragKey() {
    return this.side === 'fleet' ? 'guideFleet' : 'guideDrag';
  }

  // Only the first valid drag contributes to the first-drag funnel.
  nextBox(tick) {
    if (this.tapHint) this.mark('tapBox');
    const dt = tick - this.since;
    this.mark(dt < 600 ? 'under10' : dt < 1800 ? 'under30' : 'later');
    if (this.side !== 'fleet' || ++this.stage >= 3) return false;
    this.anchor = null;
    this.since = tick;
    this.until = this.pans = 0;
    return true;
  }

  onBox(tick) {
    if (this.boxed) return;
    this.boxed = true;
    if (this.side === 'fleet') this.hint('guideLaunch', tick, null, 240);
    else {
      this.tip = null;
      this.until = tick + 135; // Let the player watch the first pass.
    }
  }

  message(world) {
    const { tick, fleetState: f, ships } = world;
    const fleet = this.side === 'fleet';
    if (this.mark) {
      if (this.stage) {
        this.groups = getActiveBreakoutBoxes(world).filter(b => !b.isAuto);
        const n = this.groups.length;
        if (!n || n >= 3 || tick >= this.since + 360) return null;
        return tick < this.until ? this.tip : { key: 'guideSplit', vars: { n: n + 1 } };
      }
      if (fleet && !f.phase) return null;
      if (this.since == null) this.mark('shown', tick);
      // One follow-up per opening. Don't replace an error or reset the first-box clock.
      if (!fleet && !this.reminded && this.taps >= 5 && tick >= this.since + 480 && tick >= this.until) {
        this.reminded = this.tapHint = true;
        this.hint('guideTapRow', tick, null, 300);
        this.mark('tapHint');
      }
      if (this.usedSkill && tick >= this.until) this.remind(tick);
      if (tick >= this.since + 480 && tick >= this.until) return null;
    }
    if (tick < this.until && !(this.tip?.key === 'guideLocked' && f.phase)) return this.tip;
    if (!this.boxed) {
      if (fleet && !f.phase) return { key: 'guideWatch' };
      return { key: this.dragKey() };
    }
    if (fleet) {
      if (this.stage === 0) {
        this.stage++;
        this.hint('guideBoost', tick, null, 270);
        return this.tip;
      }
      return null;
    }
    // Match the renderer's visibility rule for blue preparation rings.
    if (this.stage >= 3 || tick < this.nextScan) return null;
    this.nextScan = tick + 6;
    const signals = [ShipState.DEEP_SEA_PREP, ShipState.DEEP_SEA_READY, ShipState.AHEAD_FOUR];
    for (let i = 2; i >= this.stage; i--) {
      if (!ships.some(s => s.state === signals[i] && !s.overGDead &&
        (i !== 0 || s.prepProgress >= PREP_RING_THRESHOLD || world.droplet.flareTimer > 0))) continue;
      this.stage = i + 1;
      this.hint(['guideBlue', 'guideYellow', 'guideRed'][i], tick, null, 240);
      return this.tip;
    }
    return null;
  }
}
