// Presentation only. No commands, simulation timers, RNG or changes to the fleet.
import { ShipState, BRAKE_COST } from '../core/world.js';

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
export function guideRect(world, camera, anchor, training = false) {
  const fleet = world.playerSide === 'fleet';
  const vertical = camera.portraitRotated;
  const length = training ? Math.max(76, camera.zoom * 800)
    : fleet ? Math.max(21, camera.zoom * 145) : Math.max(54, camera.zoom * 380);
  // Put the excess finger/mouse clearance outside the formation. This keeps the
  // highlighted group small at phone zoom without requiring a 3px-wide gesture.
  const breadth = training ? Math.max(18, camera.zoom * 54) : fleet ? 18 : 15;
  const inset = fleet ? camera.zoom * 20 : 7;
  const outward = training ? 0 : Math.max(0, breadth / 2 - inset) / camera.zoom;
  const project = ship => camera.worldToScreen(ship.x, ship.y - outward);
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
      : project({ x: sign * (fleet ? 900 : 475), y: edge });
    for (const ship of world.ships) {
      if (!selectable(ship)) continue;
      const p = project(ship);
      if (!fits(p)) continue;
      const score = (p.x - aim.x) ** 2 + (p.y - aim.y) ** 2;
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

export class FirstGuide {
  constructor(side, touch) {
    this.side = side;
    this.touch = touch;
    this.pans = 0;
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
    if (tick < this.until && !(this.tip?.key === 'guideLocked' && f.phase)) return this.tip;
    if (!this.boxed) {
      if (fleet && !f.phase) return { key: 'guideWatch' };
      const key = fleet ? 'guideFleet' : 'guideDrag';
      return { key: this.touch ? key + 'Touch' : key };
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
        (i !== 0 || s.prepProgress >= 0.15 || world.droplet.flareTimer > 0))) continue;
      this.stage = i + 1;
      this.hint(['guideBlue', 'guideYellow', 'guideRed'][i], tick, null, 240);
      return this.tip;
    }
    return null;
  }
}
