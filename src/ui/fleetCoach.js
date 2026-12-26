// Match-local guidance only. Read committed player groups, never create orders.
import { evaluateBreakoutBox, getActiveBreakoutBoxes, ShipState } from '../core/world.js';
import { availableBreakoutSlots } from './breakoutSlots.js';
import { FirstGuide } from './firstGuide.js';

const examples = [[270], [420], [160], [520], [220, 65], [120]];

export class FleetCoach extends FirstGuide {
  constructor() {
    super('fleet');
    this.streak = 0;
  }

  order({ tick, fleetState: fleet, events }, drag) {
    const box = fleet.breakoutBoxes.at(-1);
    if (this.notice || fleet.endgameClimaxTriggered || !box || box.isAuto) return;
    this.pending = this.expires = 0;
    if (box.grade === 'S') {
      this.accent = events.at(-1);
      this.notice = { grade: 'S', group: box, speed: Math.round((box.speedMult - 1) * 100), until: tick + 132 };
    } else {
      this.streak = drag && box.grade === 'C' ? this.streak + 1 : 0;
      if (!this.shown && this.streak >= 2) this.pending = tick + 600;
    }
  }

  // When all slots are full, wait until the example can actually be used.
  ready(world) {
    if (!this.pending || world.tick >= this.pending || world.fleetState.endgameClimaxTriggered ||
        availableBreakoutSlots(world) <= 0) return false;
    this.pending = 0;
    this.shown = true;
    this.expires = world.tick + 300;
    return true;
  }

  message(world) {
    if (world.tick >= this.expires || world.fleetState.endgameClimaxTriggered) return null;
    if (world.tick < this.until) return this.tip;
    const groups = getActiveBreakoutBoxes(world).filter(b => !b.isAuto && b.grade === 'C');
    this.groups = groups;
    const targeted = groups.some(b => b.shipIds.includes(world.droplet.currentTargetId));
    return { key: targeted ? 'guideDecoy' : groups.length ? 'guideDivert' : 'guideSmall' };
  }

  // Sample a bounded set of live positions, then verify the rendered gesture
  // with the same rounded coordinates and grade checks as a real drag.
  example(world, camera) {
    const { tick, ships, droplet } = world;
    if (tick < this.until) return null;
    const test = (ship, [w, h = w]) => {
      const p = camera.worldToScreen(ship.x, ship.y);
      const width = Math.round(w * camera.zoom);
      const height = Math.round(h * camera.zoom);
      const left = Math.round(p.x - width / 2), top = Math.round(p.y - height / 2);
      if (Math.hypot(width, height) < 19 || left < 20 || left + width > camera.width - 20 ||
          top < camera.hudTopPad + 90 || top + height > camera.height - camera.hudBottomPad - 30) return;
      const a = camera.screenToWorld(left, top), b = camera.screenToWorld(left + width, top + height);
      if (evaluateBreakoutBox(world, ...[a.x, a.y, b.x, b.y].map(Math.round)).grade === 'S')
        return { left, top, width, height };
    };
    if (this.anchor) {
      const rect = test(this.anchor, this.size);
      if (rect) return rect;
      this.anchor = null;
    }
    if (tick < this.nextScan) return;
    this.nextScan = tick + 15;
    let best = 950 ** 2, result;
    for (let i = tick % 17; i < ships.length; i += 17) {
      const ship = ships[i];
      if (ship.state !== ShipState.ARRAY_IDLE && ship.state !== ShipState.MANEUVER) continue;
      const d = (x, y) => (x - ship.x) ** 2 + (y - ship.y) ** 2;
      let score = d(droplet.x, droplet.y);
      for (const b of this.groups) score = Math.min(score, d(b.cx, b.cy));
      if (score <= best) continue;
      for (const size of examples) {
        const rect = test(ship, size);
        if (!rect) continue;
        this.anchor = ship;
        this.size = size;
        best = score;
        result = rect;
        break;
      }
    }
    return result;
  }
}
