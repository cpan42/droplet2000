import { DT, ShipState } from '../core/world.js';

// Presentation only. Capture impacts before the event queue is cleared. Never
// sample simulation RNG or infer kills from the global combo / preview path.
export class OpticalAction {
  constructor() {
    this.cuts = [];
    this.turns = [];
    this.used = false;
    this.samples = new WeakMap();
  }

  commit(box) {
    if (this.used || !box?.initialCount || box.isAuto) return;
    this.used = true;
    this.order = { box, ids: new Set(box.routeQueue), age: 0, hits: 0 };
  }

  observe(world) {
    const d = world.droplet;
    this.firstImpact = null;
    if (!world.precisePursuit) this.trackPursuit(world);
    // Multiple inputs can arrive between simulation steps. Ignore superseded
    // assignments before the committed drag in that batch.
    for (const e of world.events) {
      if ((e.type === 'box_assigned' && e.box !== this.order?.box && d.activeBox !== this.order?.box) ||
          e.type === 'snap_dash_start' || e.type === 'kamikaze_impact') this.order = null;
      if (e.type === 'snap' && e.turnDeg >= 70) {
        if (this.turns.length === 3) this.turns.shift();
        this.turns.push({ x: e.x, y: e.y, angle: e.angle, age: 0 });
      }
      if (e.type !== 'nuke_kill' || e.isChain) continue;
      const s = world.ships[e.shipId];
      const selected = !!this.order?.ids.delete(e.shipId);
      if (selected && ++this.order.hits === 1) this.firstImpact = e;
      const angle = Math.atan2(d.y - d.prevY, d.x - d.prevX);
      if (this.cuts.length === 24) this.cuts.shift();
      this.cuts.push({
        x: e.x, y: e.y, bearing: s.angle, angle, fleet: s.fleet, heroId: s.heroId,
        spear: e.isSpearCut, dead: s.overGDead, selected, age: 0,
      });
    }
    if (this.order && d.activeBox !== this.order.box) this.order = null;
  }

  // V5.6 can oscillate around an Ahead Four lead point for many steps.
  // Only lock after a reversal on the same target, within one travel step.
  // Ships have already advanced one DT since the guidance calculation.
  trackPursuit({ droplet: d, ships, tick, fleetState }) {
    if (this.tick === tick) return; // hitstop
    const s = ships[d.currentTargetId];
    const target = s?.state === ShipState.AHEAD_FOUR && !d.snapDash?.active && !fleetState.cloudCage ? s : null;
    const same = target && target === this.target && tick === this.tick + 1;
    const lock = same && (this.pose || Math.cos(d.angle - this.heading) < 0);
    this.tick = tick;
    this.target = target;
    this.heading = d.angle;
    this.pose = null;
    if (!lock) return;
    const x = s.x + s.vx * (.08 - DT), y = s.y + s.vy * (.08 - DT);
    if (Math.hypot(x - d.x, y - d.y) > Math.hypot(d.x - d.prevX, d.y - d.prevY) + 1) return;
    this.pose = { x, y, angle: s.aheadFourAngle };
    const sample = d.trail.at(-1);
    if (sample && !sample.snap && sample.tick === tick) {
      this.samples.set(sample, { ...sample, x, y });
      this.lastSample = tick;
    }
  }

  view(world) {
    if (world.precisePursuit) return world;
    const d = world.droplet;
    const pose = this.tick === world.tick && world.ships[d.currentTargetId] === this.target ? this.pose : null;
    let trail = d.trail;
    if (trail[0]?.tick <= this.lastSample) {
      // Trail objects are also used for replays. Never edit them in place.
      if (this.tail !== trail.at(-1)) {
        this.tail = trail.at(-1);
        this.path = trail.map(p => this.samples.get(p) || p);
      }
      trail = this.path;
    }
    if (!pose && trail === d.trail) return world;
    return { ...world, droplet: { ...d, ...pose, trail } };
  }

  update(dt) {
    if (this.order) this.order.age += dt;
    for (const cut of this.cuts) cut.age += dt;
    while (this.cuts.length && this.cuts[0].age > .55) this.cuts.shift();
    for (const turn of this.turns) turn.age += dt;
    while (this.turns.length && this.turns[0].age > .24) this.turns.shift();
  }
}

export function drawFirstRow(ctx, action, zoom, reduced) {
  const o = action.order;
  const scale = 1 / zoom;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  if (o && o.age < .38) {
    const b = o.box;
    const inset = reduced ? 0 : Math.min(4, b.w * zoom / 4, b.h * zoom / 4) * Math.sin(Math.PI * Math.min(1, o.age / .18)) * scale;
    ctx.globalAlpha = 1 - (o.age / .38) ** 2;
    ctx.strokeStyle = '#d3f2ff';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const xx = (x < 0 ? b.minX : b.maxX) - x * inset;
      const yy = (y < 0 ? b.minY : b.maxY) - y * inset;
      ctx.moveTo(xx - x * 10 * scale, yy);
      ctx.lineTo(xx, yy);
      ctx.lineTo(xx, yy - y * 10 * scale);
    }
    ctx.stroke();
  }
  for (const c of action.cuts) {
    if (!c.selected || c.age >= .36) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.globalAlpha = (1 - c.age / .36) * (reduced ? .5 : 1);
    const length = Math.min(22, 8 * scale);
    ctx.fillStyle = '#163e57';
    ctx.fillRect(-length, -2.4 * scale, length * 2, 4.8 * scale);
    ctx.fillStyle = '#8fdbff';
    ctx.fillRect(-length, -1.65 * scale, length * 2, 3.3 * scale);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-length, -.7 * scale, length * 2, 1.4 * scale);
    ctx.restore();
  }
  ctx.restore();
}

// Clip the actual fleet sprite against the incoming track in local cut space.
// The two halves separate along the normal, leaving the engine dark.
export function drawSeveredHulls(ctx, action, sprites, simple) {
  for (const c of action.cuts) {
    const p = c.age / .34;
    if (p >= 1 && !c.spear) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    if (c.spear) {
      ctx.save();
      ctx.rotate(c.bearing);
      const gap = 14 + 52 * c.age;
      ctx.globalAlpha = 1 - c.age / .55;
      const plume = ctx.createLinearGradient(-gap, 0, -gap - 66, 0);
      plume.addColorStop(0, c.dead ? '#cfb8fa' : '#ffe7c1');
      plume.addColorStop(.18, c.dead ? '#916cb0' : '#ee7d45');
      plume.addColorStop(1, 'transparent');
      ctx.fillStyle = plume;
      ctx.fillRect(-gap - 66, -1.8, 66, 3.6);
      ctx.restore();
    }
    if (p < 1) {
      ctx.rotate(c.angle);
      const w = c.heroId ? 33 : 26.5;
      const sprite = sprites?.[c.fleet]?.[c.heroId ? 'hero' : 'normal'];
      const extent = Math.abs(Math.cos(c.angle - c.bearing)) * 8 + 5;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.translate(0, sign * (simple ? .9 : .45 + 6 * p));
        ctx.globalAlpha = (1 - p * p) * .84;
        ctx.beginPath();
        ctx.rect(-24, 0, 48, sign * 22);
        ctx.clip();
        if (sprite) {
          ctx.save();
          ctx.rotate(c.bearing - c.angle + (simple ? 0 : sign * p * .34));
          ctx.drawImage(sprite, -w * .485, -w * .2125, w, w * .425);
          ctx.restore();
        }
        ctx.fillStyle = p < .27 && !simple ? '#cfedff' : '#f5a663';
        ctx.fillRect(-extent, 0, extent * 2, sign * 1.15);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

export function drawGlints(ctx, d, ships, near, fx, simple) {
  const cos = Math.cos(d.angle), sin = Math.sin(d.angle);
  const turn = fx.optics.turns.at(-1);
  ctx.save();
  if (turn && !simple) {
    const p = turn.age / .24;
    ctx.fillStyle = 'rgba(211,234,255,.6)';
    ctx.fillRect(11 - p * 28, -6, 2, 11);
  }
  if (!simple) {
    ctx.fillStyle = '#c5e5fc';
    for (const id of near) {
      const s = ships[id];
      if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      const x = s.x - d.x, y = s.y - d.y;
      const u = x * cos + y * sin, v = y * cos - x * sin;
      if (Math.abs(u) > 130 || Math.abs(v) > 100) continue;
      ctx.globalAlpha = .88 - .006 * Math.abs(v);
      ctx.fillRect(u * .10, v * .023 - .6, 1.25, .7);
    }
  }
  for (const f of fx.fireballs) {
    const x = f.x - d.x, y = f.y - d.y;
    const dist = Math.hypot(x, y);
    if (dist > 300) continue;
    ctx.globalAlpha = Math.min(.88, (1 - dist / 300) * 1.5);
    ctx.fillStyle = f.isSpearCut ? '#d4eaff' : '#ffab56';
    ctx.fillRect(7 + (x * cos + y * sin) * .065, 2.35 + Math.sin(dist * .1), 2.2, 1.15);
  }
  ctx.restore();
}

export function drawMetalStorm(ctx, rect, cage, simple) {
  const { x, y, w, h } = rect;
  const t = cage.maxTimer - cage.timer;
  const strength = Math.min(1, t * 6, cage.timer * 3);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.globalAlpha = strength * (simple ? .38 : .87);
  const veil = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) * .62);
  veil.addColorStop(0, '#39221bea');
  veil.addColorStop(.55, '#79422b');
  veil.addColorStop(1, '#110e10');
  ctx.fillStyle = veil;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (!simple) for (let i = 1; i <= 96; i++) {
    const a = i * 2.4 + 3 * Math.sin(i * 53) + t * (.1 + i % 5 * .15);
    const r = (i * .618 + t * (.21 + i % 3 * .05)) % 1;
    ctx.fillStyle = i % 4 ? '#aa8772' : '#ffcb82';
    ctx.save();
    ctx.translate(Math.cos(a) * w * r * .65, Math.sin(a) * h * r * .65);
    ctx.rotate(a + t * 4);
    ctx.fillRect(0, 0, 1 + 5 * r, .7 + r);
    ctx.restore();
  }
  ctx.restore();
}
