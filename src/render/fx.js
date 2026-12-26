import { OpticalAction } from './opticalAction.js';

// High-Impact Procedural FX Pool: Blue->Yellow->Red propulsion rings, blazing nuclear suns,
// dark crimson blood river embers, Solar Flare waves, Spear-Cut blazes & floating callouts.

export class FXSystem {
  constructor() {
    this.optics = new OpticalAction();
    this.halos = [];
    this.fireballs = [];
    this.embers = [];
    this.tracers = [];
    this.shockwaves = [];
    this.callouts = [];
    this.flashAlpha = 0;
    this.flashColor = '#ffffff';
    this.lowPerfMode = false;
  }

  clear() {
    this.optics = new OpticalAction();
    this.halos.length = 0;
    this.fireballs.length = 0;
    this.embers.length = 0;
    this.tracers.length = 0;
    this.shockwaves.length = 0;
    this.callouts.length = 0;
    this.flashAlpha = 0;
  }

  spawnHaloRing(x, y, angle, tier) {
    if (this.halos.length > 52) this.halos.shift();
    this.halos.push({
      x: x - Math.cos(angle) * 14,
      y: y - Math.sin(angle) * 14,
      angle,
      age: 0,
      maxAge: 0.45,
      maxR: tier === 2 ? 48 : 30,
    });
  }

  spawnFireball(x, y, isSpearCut = false, fxRng) {
    if (this.fireballs.length > (this.lowPerfMode ? 65 : 150)) {
      this.fireballs.shift();
    }
    this.fireballs.push({
      x,
      y,
      age: 0,
      maxAge: isSpearCut ? 1.65 : 1.35,
      maxR: isSpearCut ? 145 : 64,
      isSpearCut,
    });

    const emberCount = this.lowPerfMode ? 3 : (isSpearCut ? 20 : 7);
    const cap = this.lowPerfMode ? 340 : 820;
    for (let i = 0; i < emberCount; i++) {
      if (this.embers.length >= cap) this.embers.shift();
      const a = fxRng.next() * Math.PI * 2;
      const spd = (isSpearCut ? 210 : 95) * (0.25 + fxRng.next() * 0.95);
      this.embers.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        age: 0,
        maxAge: 3.5 + fxRng.next() * 5.0,
        size: 2.0 + fxRng.next() * 3.0,
        color: isSpearCut && i % 2 === 0 ? '#e6edf3' : '#9c2e1c',
      });
    }
  }

  spawnShockwave(x, y, maxR, color = '#c9d7e2', duration = 0.7) {
    if (this.shockwaves.length > 24) this.shockwaves.shift();
    this.shockwaves.push({ x, y, maxR, color, age: 0, maxAge: duration });
  }

  spawnTracer(x0, y0, x1, y1, color = '#d6b874', width = 2.4) {
    if (this.tracers.length > 90) this.tracers.shift();
    this.tracers.push({ x0, y0, x1, y1, color, width, age: 0, maxAge: 0.38 });
  }

  spawnCallout(x, y, text, color = '#ffffff', size = 20) {
    if (this.callouts.length > 22) this.callouts.shift();
    this.callouts.push({ x, y, text, color, size, age: 0, maxAge: 1.35 });
  }

  triggerFlash(alpha, color = '#ffffff', reduceFlash = false) {
    if (reduceFlash) alpha *= 0.25;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
    this.flashColor = color;
  }

  consumeWorldEvents(world, camera, fxRng, settings, t) {
    if (world.playerSide !== 'spectator') this.optics.observe(world);
    for (let i = 0; i < world.events.length; i++) {
      const ev = world.events[i];
      if (ev.type === 'halo_pulse') {
        const pose = this.optics.pose || ev;
        this.spawnHaloRing(pose.x, pose.y, pose.angle, ev.tier);
      } else if (ev.type === 'nuke_kill') {
        this.spawnFireball(ev.x, ev.y, ev.isSpearCut, fxRng);
        camera.addShake(ev.isSpearCut ? 9 : 2.2, settings.reduceShake);
        if (ev.isSpearCut) {
          this.triggerFlash(0.28, '#eef3f7', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#e6edf3', 0.65);
          this.spawnCallout(ev.x, ev.y - 34, t.lang === 'en' ? 'SPEAR CUT +20ϟ' : '斩矛 +20ϟ', '#e6edf3', 28);
        } else if (ev.isDeepSeaKill) {
          this.spawnShockwave(ev.x, ev.y, 110, '#c9d7e2', 0.42);
          if (this.callouts.length < 8) {
            this.spawnCallout(ev.x, ev.y - 26, t.lang === 'en' ? 'DEEP-SEA +3ϟ' : '深海狙杀 +3ϟ', '#c9d7e2', 18);
          }
        } else if (ev.combo >= 10 && ev.combo % 10 === 0) {
          this.spawnCallout(ev.x, ev.y - 24, `×${ev.combo}`, '#d6b874', 22);
        }
      } else if (ev.type === 'graze_kill') {
        this.spawnFireball(ev.x, ev.y, false, fxRng);
      } else if (ev.type === 'snap') {
        this.spawnHaloRing(ev.x, ev.y, ev.angle, 2);
        if (ev.isMajorSurge) {
          this.spawnShockwave(ev.x, ev.y, 190, '#c9d7e2', 0.45);
          camera.addShake(4, settings.reduceShake);
        }
      } else if (ev.type === 'snap_dash_start') {
        this.triggerFlash(0.18, '#eef3f7', settings.reduceFlash);
        this.spawnShockwave(ev.x0, ev.y0, 240, '#e6edf3', 0.48);
        this.spawnTracer(ev.x0, ev.y0, ev.x1, ev.y1, '#ffffff', 5.2);
        this.spawnTracer(ev.x0, ev.y0, ev.x1, ev.y1, '#c9d7e2', 9.0);
        camera.addShake(5.5, settings.reduceShake);
      } else if (ev.type === 'crit_surge') {
        if (ev.kind === 'clutch') {
          this.triggerFlash(0.24, '#e4cf98', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 340, '#d6b874', 0.62);
          this.spawnShockwave(ev.x, ev.y, 190, '#ffffff', 0.40);
          if (ev.tx !== undefined) {
            this.spawnTracer(ev.x, ev.y, ev.tx, ev.ty, '#d6b874', 6.5);
            this.spawnTracer(ev.x, ev.y, ev.tx, ev.ty, '#ffffff', 2.8);
          }
          camera.addShake(7.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 36,
            t.lang === 'en' ? 'CLUTCH CRIT +100%' : '极限追击暴击 +100%',
            '#d6b874',
            28
          );
        } else if (ev.kind === 'fusion') {
          this.triggerFlash(0.20, '#d99a6a', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#c9703f', 0.56);
          this.spawnShockwave(ev.x, ev.y, 140, '#e4cf98', 0.36);
          camera.addShake(6.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 32,
            t.lang === 'en' ? `FUSION CRIT ×${ev.chain} +8ϟ` : `聚变暴击 ×${ev.chain} +8ϟ`,
            '#d99a6a',
            25
          );
        } else {
          this.triggerFlash(0.16, '#efe3c0', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 280, '#d6b874', 0.55);
          this.spawnShockwave(ev.x, ev.y, 160, '#ffffff', 0.38);
          camera.addShake(5.0, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 32,
            t.lang === 'en' ? 'CRIT OVERDRIVE +50% · 3s' : '暴击超频 +50% · 3s',
            '#e4cf98',
            24
          );
        }
      } else if (ev.type === 'box_assigned' && !ev.isAuto) {
        const c = ev.box.grade === 'S' ? '#d6b874' : ev.box.grade === 'A' ? '#c9d7e2' : '#a3abb1';
        this.spawnShockwave(ev.box.cx, ev.box.cy, Math.min(340, Math.max(ev.box.w, ev.box.h) * 0.65), c, 0.5);
      } else if (ev.type === 'flare_pulse') {
        this.triggerFlash(0.28, '#f2f5f8', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 3400, '#eef3f7', 1.15);
        this.spawnShockwave(ev.x, ev.y, 1800, '#d6b874', 0.85);
        camera.addShake(5.5, settings.reduceShake);
        if (ev.disruptedDeepSea > 0) {
          this.spawnCallout(
            ev.x,
            ev.y - 42,
            t.lang === 'en' ? `DEEP-SEA -20% (${ev.disruptedDeepSea})` : `深海打断 -20% (${ev.disruptedDeepSea}舰)`,
            '#e6edf3',
            22
          );
        }
      } else if (ev.type === 'dragon_activate') {
        this.triggerFlash(0.24, '#f2e6cc', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 460, '#d6b874', 0.65);
        camera.addShake(5.5, settings.reduceShake);
      } else if (ev.type === 'dragon_overheat') {
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.2, '#d99a6a', 0.42);
      } else if (ev.type === 'cloud_ignited') {
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.25, '#d6b874', 0.65);
        this.spawnShockwave(ev.x, ev.y, ev.r * 0.85, '#ffffff', 0.42);
        this.spawnFireball(ev.x, ev.y, false, fxRng);
        camera.addShake(4.5, settings.reduceShake);
        for (let k = 0; k < 7; k++) {
          const a = (Math.PI * 2 * k) / 7 + fxRng.next() * 0.5;
          this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(a) * ev.r * 1.1, ev.y + Math.sin(a) * ev.r * 1.1, k % 2 === 0 ? '#d6b874' : '#d4573c', 3.0);
        }
      } else if (ev.type === 'energy_gain') {
        const gain = ev.restored === undefined ? ev.amount : Math.round(ev.restored * 10) / 10;
        if (gain > 0) this.spawnCallout(ev.x, ev.y - 30, `+${gain} ϟ`, '#c9d0d4', 20);
      } else if (ev.type === 'railgun_salvo') {
        for (let k = 0; k < 7; k++) {
          this.spawnTracer(
            ev.x + (fxRng.next() - 0.5) * 100,
            ev.y + (fxRng.next() - 0.5) * 100,
            ev.tx + (fxRng.next() - 0.5) * 80,
            ev.ty + (fxRng.next() - 0.5) * 80,
            k % 2 === 0 ? '#ecdcb0' : '#ffffff',
            2.4
          );
        }
      } else if (ev.type === 'fleet_global_order') {
        const isEvade = ev.kind === 'evade';
        const isRadial = ev.kind === 'radial';
        this.spawnShockwave(ev.x, ev.y, isEvade || isRadial ? 2200 : 1400, isEvade || isRadial ? '#c9d7e2' : '#d6b874', 0.85);
        this.spawnCallout(
          ev.x,
          ev.y - 42,
          isEvade
            ? (t.lang === 'en' ? 'EMERGENCY EVADE' : '紧急疏散')
            : isRadial
              ? (t.lang === 'en' ? 'GLOBAL RADIAL SCATTER' : '全军离心散开')
              : (t.lang === 'en' ? 'PERPENDICULAR SPLIT' : '垂直分流避刃'),
          isEvade || isRadial ? '#c9d7e2' : '#d6b874',
          24
        );
      } else if (ev.type === 'overpressure_cast') {
        const pts = ev.points || [];
        this.triggerFlash(ev.isCrit ? 0.22 : 0.12, '#e6edf3', settings.reduceFlash);
        camera.addShake(ev.isCrit ? 5.0 : 2.8, settings.reduceShake);
        for (let k = 0; k < pts.length; k++) {
          this.spawnShockwave(pts[k][0], pts[k][1], ev.isCrit ? 340 : 240, ev.isCrit ? '#d6b874' : '#c9d7e2', 0.65);
          this.spawnCallout(
            pts[k][0],
            pts[k][1] - 34,
            ev.isCrit
              ? (t.lang === 'en' ? 'OVERPRESS CRIT +44%' : '超压注液暴击 +44%')
              : (t.lang === 'en' ? `OVERPRESSURE +${ev.boostPct}%` : `超压注液 +${ev.boostPct}%`),
            ev.isCrit ? '#d6b874' : '#e6edf3',
            ev.isCrit ? 24 : 21
          );
        }
      } else if (ev.type === 'focus_pin_salvo') {
        // V4.0 Q 聚火急停: 16 blazing golden-white beams converging on The Droplet + spark storm!
        const beams = ev.beams || [];
        for (let k = 0; k < beams.length; k++) {
          this.spawnTracer(beams[k][0], beams[k][1], ev.tx, ev.ty, k % 2 === 0 ? '#d6b874' : '#ffffff', ev.isCrit ? 4.4 : 3.2);
        }
        this.spawnShockwave(ev.tx, ev.ty, ev.isCrit ? 340 : 220, '#d6b874', 0.55);
        this.triggerFlash(ev.isCrit ? 0.22 : 0.10, '#efe3c0', settings.reduceFlash);
        camera.addShake(ev.isCrit ? 7.0 : 4.0, settings.reduceShake);
        if (world.coordinatedFleet) {
          this.spawnCallout(ev.tx, ev.ty - 36, t.lang === 'en' ? 'SNAP INTERRUPTED' : '电磁急停 · 穿刺中断', '#d6b874', 22);
        } else if (!ev.isCrit) {
          this.spawnCallout(ev.tx, ev.ty - 36, t.lang === 'en' ? 'EM SALVO · DROPLET SLOWED' : '电磁弹命中 · 水滴减速', '#d6b874', 22);
        }
      } else if (ev.type === 'feint_beacon') {
        this.spawnShockwave(ev.x, ev.y, 480, '#d6b874', 0.85);
        this.spawnShockwave(ev.x, ev.y, 260, '#d4573c', 0.60);
        this.spawnCallout(ev.x, ev.y - 38, t.lang === 'en' ? 'FEINT BEACON · LURING DROPLET' : '声东击西 · 诱饵亮灯', '#d6b874', 24);
      } else if (ev.type === 'feint_lured') {
        this.spawnShockwave(ev.x, ev.y, 320, '#c9d7e2', 0.60);
        this.spawnCallout(ev.x, ev.y - 36, t.lang === 'en' ? 'DROPLET LURED +14ϟ' : '调虎离山成功 +14ϟ', '#c9d7e2', 24);
      } else if (ev.type === 'sacrifice_pin') {
        this.spawnShockwave(ev.x, ev.y, 340, '#d4573c', 0.65);
        this.spawnCallout(ev.x, ev.y - 36, t.lang === 'en' ? `SACRIFICE PIN ×${ev.count} +8ϟ` : `死士合围筑云 ×${ev.count} +8ϟ`, '#e9a48f', 23);
      } else if (ev.type === 'fleet_endgame_climax') {
        // V4.3 Last-Stand Breakout Climax: dramatic gold-cyan global shockwave & adrenaline pulse!
        this.triggerFlash(0.22, '#d6b874', settings.reduceFlash);
        this.spawnShockwave(0, 0, 3200, '#d6b874', 1.25);
        this.spawnShockwave(ev.x, ev.y, 750, '#c9d7e2', 0.85);
        camera.addShake(6.0, settings.reduceShake);
        this.spawnCallout(
          ev.x,
          ev.y - 52,
          t.lang === 'en' ? 'LAST-STAND OVERDRIVE · 4 SLOTS · LONE-ARK SPEED' : '末日绝境超频 · 4 突围槽 · 孤舟极速逃亡',
          '#d6b874',
          28
        );
      } else if (ev.type === 'cloud_cage_launch') {
        // V4.2 Space 舍身铸云: 8 nearest ships unconditionally ignite 120G Ahead Four & streak across space into The Droplet!
        const origins = ev.origins || [];
        for (let k = 0; k < origins.length; k++) {
          this.spawnTracer(origins[k][0], origins[k][1], ev.x, ev.y, k % 2 === 0 ? '#d4573c' : '#d6b874', 4.6);
          this.spawnShockwave(origins[k][0], origins[k][1], 140, '#c9703f', 0.45);
        }
        this.triggerFlash(0.18, '#d99a6a', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 320, '#d4573c', 0.65);
        camera.addShake(5.5, settings.reduceShake);
        if (!ev.isCrit && !world.coordinatedFleet) {
          this.spawnCallout(
            ev.x,
            ev.y - 44,
            t.lang === 'en' ? `KAMIKAZE CHARGE · ${ev.count} SHIPS AT AHEAD FOUR` : `舍身铸云 · ${ev.count} 舰挂前进四决死撞击`,
            '#d99a6a',
            26
          );
        }
      } else if (ev.type === 'kamikaze_impact') {
        // Sequential nuclear detonation chain as each kamikaze ship slams into The Droplet!
        this.spawnFireball(ev.x, ev.y, false, fxRng);
        this.spawnShockwave(ev.x, ev.y, (ev.r || 460) * 0.92, ev.isCrit ? '#d6b874' : '#d4573c', 0.72);
        this.spawnShockwave(ev.x, ev.y, (ev.r || 460) * 0.50, '#ffffff', 0.38);
        this.triggerFlash(0.14, '#d6b874', settings.reduceFlash);
        camera.addShake(6.5, settings.reduceShake);
      } else if (ev.type === 'cloud_cage_cast') {
        // V4.0 Space 舍身铸云: 8 heroic tether lines -> ring of nuclear fireballs -> 500u Super Molten Cloud Cage!
        const origins = ev.origins || [];
        for (let k = 0; k < origins.length; k++) {
          this.spawnTracer(origins[k][0], origins[k][1], ev.x, ev.y, k % 2 === 0 ? '#d4573c' : '#d6b874', 4.5);
        }
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          this.spawnFireball(ev.x + Math.cos(a) * 140, ev.y + Math.sin(a) * 140, false, fxRng);
        }
        this.triggerFlash(0.30, '#d99a6a', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.15, '#d4573c', 0.95);
        this.spawnShockwave(ev.x, ev.y, ev.r * 0.72, '#d6b874', 0.68);
        camera.addShake(9.5, settings.reduceShake);
        if (!ev.isCrit) {
          this.spawnCallout(ev.x, ev.y - 44, t.lang === 'en' ? `MOLTEN CAGE · ${ev.duration.toFixed(1)}s BLIND` : `舍身铸云 · 囚笼致盲 ${ev.duration.toFixed(1)}s`, '#d99a6a', 26);
        }
      } else if (ev.type === 'fleet_crit') {
        if (ev.kind === 'barrage') {
          this.triggerFlash(0.22, '#d6b874', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 380, '#d6b874', 0.65);
          this.spawnShockwave(ev.x, ev.y, 210, '#c9d7e2', 0.44);
          camera.addShake(6.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 38,
            t.lang === 'en' ? 'EM SALVO · CRITICAL HIT' : '电磁弹暴击 · 水滴大幅减速',
            '#d6b874',
            26
          );
        } else if (ev.kind === 'cage') {
          this.triggerFlash(0.28, '#d6b874', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, (ev.r || 540) * 1.15, '#d6b874', 1.0);
          camera.addShake(9.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 46,
            t.lang === 'en' ? `MARTYR NEBULA CRIT · +20ϟ · ${ev.duration}s` : `烈士星云暴击 · +20ϟ · ${ev.duration}s`,
            '#d6b874',
            27
          );
        } else if (ev.kind === 'escape') {
          this.triggerFlash(0.18, '#e6edf3', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#d6b874', 0.55);
          this.spawnShockwave(ev.x, ev.y, 150, '#ffffff', 0.36);
          if (ev.angle !== undefined) {
            this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(ev.angle) * 420, ev.y + Math.sin(ev.angle) * 420, '#d6b874', 5.2);
          }
          camera.addShake(5.0, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 34,
            t.lang === 'en' ? 'ESCAPE CRIT +85% TURBO' : '极限逃生暴击 +85%',
            '#d6b874',
            26
          );
        } else {
          this.spawnShockwave(ev.x, ev.y, 300, '#c9d7e2', 0.55);
          this.spawnShockwave(ev.x, ev.y, 170, '#d6b874', 0.38);
          camera.addShake(3.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 34,
            t.lang === 'en' ? 'DEEP-SEA CRIT +35% PREP' : '深海共振暴击 · 注液 +35%',
            '#e6edf3',
            24
          );
        }
      } else if (ev.type === 'deep_sea_start' && ev.x !== undefined) {
        const col = ev.grade === 'S' ? '#d6b874' : ev.grade === 'A' ? '#c9d7e2' : '#a3abb1';
        this.spawnShockwave(ev.x, ev.y, 260, col, 0.52);
        if (!ev.isAuto && ev.grade) {
          this.spawnCallout(
            ev.x,
            ev.y - 30,
            t.lang === 'en' ? `BREAKOUT [${ev.grade}] · ${ev.count}` : `深海突围 [${ev.grade}] · ${ev.count}舰`,
            col,
            20
          );
        }
      } else if (ev.type === 'dragon_shrapnel') {
        for (let k = 0; k < 5; k++) {
          const a = ev.angle + (fxRng.next() - 0.5) * 0.8;
          this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(a) * 210, ev.y + Math.sin(a) * 210, '#d98a6a', 2.6);
        }
      } else if (ev.type === 'ship_escaped') {
        this.spawnTracer(
          ev.x - Math.cos(ev.angle) * 520,
          ev.y - Math.sin(ev.angle) * 520,
          ev.x + Math.cos(ev.angle) * 320,
          ev.y + Math.sin(ev.angle) * 320,
          '#e6edf3',
          4.2
        );
      }
    }
  }

  update(dt) {
    this.optics.update(dt);
    for (let i = this.halos.length - 1; i >= 0; i--) {
      this.halos[i].age += dt;
      if (this.halos[i].age >= this.halos[i].maxAge) this.halos.splice(i, 1);
    }
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      this.fireballs[i].age += dt;
      if (this.fireballs[i].age >= this.fireballs[i].maxAge) this.fireballs.splice(i, 1);
    }
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.exp(-0.35 * dt);
      e.vy *= Math.exp(-0.35 * dt);
      if (e.age >= e.maxAge) this.embers.splice(i, 1);
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].age += dt;
      if (this.tracers[i].age >= this.tracers[i].maxAge) this.tracers.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += dt;
      if (this.shockwaves[i].age >= this.shockwaves[i].maxAge) this.shockwaves.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].age += dt;
      this.callouts[i].y -= 26 * dt;
      if (this.callouts[i].age >= this.callouts[i].maxAge) this.callouts.splice(i, 1);
    }
    if (this.flashAlpha > 0.005) this.flashAlpha *= Math.exp(-7.5 * dt);
    else this.flashAlpha = 0;
  }

  getActiveFireballCount() {
    return this.fireballs.length;
  }
}
