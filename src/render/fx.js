// High-Impact Procedural FX Pool: Blue->Yellow->Red propulsion rings, blazing nuclear suns,
// dark crimson blood river embers, Solar Flare waves, Spear-Cut blazes & floating callouts.

export class FXSystem {
  constructor() {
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
        color: isSpearCut && i % 2 === 0 ? '#80f4ff' : '#c62828',
      });
    }
  }

  spawnShockwave(x, y, maxR, color = '#40e0ff', duration = 0.7) {
    if (this.shockwaves.length > 24) this.shockwaves.shift();
    this.shockwaves.push({ x, y, maxR, color, age: 0, maxAge: duration });
  }

  spawnTracer(x0, y0, x1, y1, color = '#ffd740', width = 2.4) {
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
    for (let i = 0; i < world.events.length; i++) {
      const ev = world.events[i];
      if (ev.type === 'halo_pulse') {
        this.spawnHaloRing(ev.x, ev.y, ev.angle, ev.tier);
      } else if (ev.type === 'nuke_kill') {
        this.spawnFireball(ev.x, ev.y, ev.isSpearCut, fxRng);
        camera.addShake(ev.isSpearCut ? 9 : 2.2, settings.reduceShake);
        if (ev.isSpearCut) {
          this.triggerFlash(0.28, '#90f4ff', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#80f4ff', 0.65);
          this.spawnCallout(ev.x, ev.y - 34, t.lang === 'en' ? 'SPEAR CUT! +20⚡' : '斩矛! +20⚡', '#80f4ff', 28);
        } else if (ev.isDeepSeaKill) {
          this.spawnShockwave(ev.x, ev.y, 110, '#40f4ff', 0.42);
          if (this.callouts.length < 8) {
            this.spawnCallout(ev.x, ev.y - 26, t.lang === 'en' ? 'DEEP-SEA +3⚡' : '深海狙杀 +3⚡', '#40f4ff', 18);
          }
        } else if (ev.combo >= 10 && ev.combo % 10 === 0) {
          this.spawnCallout(ev.x, ev.y - 24, `×${ev.combo}`, '#ffd740', 22);
        }
      } else if (ev.type === 'graze_kill') {
        this.spawnFireball(ev.x, ev.y, false, fxRng);
      } else if (ev.type === 'snap') {
        this.spawnHaloRing(ev.x, ev.y, ev.angle, 2);
        if (ev.isMajorSurge) {
          this.spawnShockwave(ev.x, ev.y, 190, '#40c4ff', 0.45);
          camera.addShake(4, settings.reduceShake);
        }
      } else if (ev.type === 'snap_dash_start') {
        this.triggerFlash(0.18, '#b8f4ff', settings.reduceFlash);
        this.spawnShockwave(ev.x0, ev.y0, 240, '#80f4ff', 0.48);
        this.spawnTracer(ev.x0, ev.y0, ev.x1, ev.y1, '#ffffff', 5.2);
        this.spawnTracer(ev.x0, ev.y0, ev.x1, ev.y1, '#40e0ff', 9.0);
        camera.addShake(5.5, settings.reduceShake);
      } else if (ev.type === 'crit_surge') {
        if (ev.kind === 'clutch') {
          this.triggerFlash(0.24, '#ffe57f', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 340, '#ffd740', 0.62);
          this.spawnShockwave(ev.x, ev.y, 190, '#ffffff', 0.40);
          if (ev.tx !== undefined) {
            this.spawnTracer(ev.x, ev.y, ev.tx, ev.ty, '#ffd740', 6.5);
            this.spawnTracer(ev.x, ev.y, ev.tx, ev.ty, '#ffffff', 2.8);
          }
          camera.addShake(7.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 36,
            t.lang === 'en' ? '🔥 CLUTCH CRIT +100%!!' : '🔥 极限追击暴击 +100%!!',
            '#ffd740',
            28
          );
        } else if (ev.kind === 'fusion') {
          this.triggerFlash(0.20, '#ffab40', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#ff9100', 0.56);
          this.spawnShockwave(ev.x, ev.y, 140, '#ffe57f', 0.36);
          camera.addShake(6.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 32,
            t.lang === 'en' ? `💥 FUSION CRIT ×${ev.chain} +8⚡` : `💥 聚变暴击 ×${ev.chain} +8⚡`,
            '#ffab40',
            25
          );
        } else {
          this.triggerFlash(0.16, '#fff59d', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 280, '#ffd740', 0.55);
          this.spawnShockwave(ev.x, ev.y, 160, '#ffffff', 0.38);
          camera.addShake(5.0, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 32,
            t.lang === 'en' ? '⚡ CRIT OVERDRIVE +50% · 3s' : '⚡ 暴击超频 +50% · 3s',
            '#ffe57f',
            24
          );
        }
      } else if (ev.type === 'box_assigned' && !ev.isAuto) {
        const c = ev.box.grade === 'S' ? '#ffd740' : ev.box.grade === 'A' ? '#40e0ff' : '#90caf9';
        this.spawnShockwave(ev.box.cx, ev.box.cy, Math.min(340, Math.max(ev.box.w, ev.box.h) * 0.65), c, 0.5);
      } else if (ev.type === 'flare_pulse') {
        this.triggerFlash(0.28, '#e8f8ff', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 3400, '#b8f4ff', 1.15);
        this.spawnShockwave(ev.x, ev.y, 1800, '#ffd740', 0.85);
        camera.addShake(5.5, settings.reduceShake);
        if (ev.disruptedDeepSea > 0) {
          this.spawnCallout(
            ev.x,
            ev.y - 42,
            t.lang === 'en' ? `DEEP-SEA -20% (${ev.disruptedDeepSea})` : `深海打断 -20% (${ev.disruptedDeepSea}舰)`,
            '#80f4ff',
            22
          );
        }
      } else if (ev.type === 'dragon_activate') {
        this.triggerFlash(0.24, '#ffe8b8', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 460, '#ffd740', 0.65);
        camera.addShake(5.5, settings.reduceShake);
      } else if (ev.type === 'dragon_overheat') {
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.2, '#ffab40', 0.42);
      } else if (ev.type === 'cloud_ignited') {
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.25, '#ffd740', 0.65);
        this.spawnShockwave(ev.x, ev.y, ev.r * 0.85, '#ffffff', 0.42);
        this.spawnFireball(ev.x, ev.y, false, fxRng);
        camera.addShake(4.5, settings.reduceShake);
        for (let k = 0; k < 7; k++) {
          const a = (Math.PI * 2 * k) / 7 + fxRng.next() * 0.5;
          this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(a) * ev.r * 1.1, ev.y + Math.sin(a) * ev.r * 1.1, k % 2 === 0 ? '#ffd740' : '#ff7043', 3.0);
        }
      } else if (ev.type === 'energy_gain') {
        this.spawnCallout(ev.x, ev.y - 30, `+${ev.amount} ⚡`, '#5ce1e6', 20);
      } else if (ev.type === 'railgun_salvo') {
        for (let k = 0; k < 7; k++) {
          this.spawnTracer(
            ev.x + (fxRng.next() - 0.5) * 100,
            ev.y + (fxRng.next() - 0.5) * 100,
            ev.tx + (fxRng.next() - 0.5) * 80,
            ev.ty + (fxRng.next() - 0.5) * 80,
            k % 2 === 0 ? '#ffe082' : '#ffffff',
            2.4
          );
        }
      } else if (ev.type === 'fleet_global_order') {
        const isEvade = ev.kind === 'evade';
        const isRadial = ev.kind === 'radial';
        this.spawnShockwave(ev.x, ev.y, isEvade || isRadial ? 2200 : 1400, isEvade || isRadial ? '#40f4ff' : '#ffd740', 0.85);
        this.spawnCallout(
          ev.x,
          ev.y - 42,
          isEvade
            ? (t.lang === 'en' ? '✦ EMERGENCY EVADE!' : '✦ 紧急疏散！')
            : isRadial
              ? (t.lang === 'en' ? '✦ GLOBAL RADIAL SCATTER!' : '✦ 全军离心散开！')
              : (t.lang === 'en' ? '⇵ PERPENDICULAR SPLIT!' : '⇵ 垂直分流避刃！'),
          isEvade || isRadial ? '#40f4ff' : '#ffd740',
          24
        );
      } else if (ev.type === 'overpressure_cast') {
        const pts = ev.points || [];
        this.triggerFlash(ev.isCrit ? 0.22 : 0.12, '#80f4ff', settings.reduceFlash);
        camera.addShake(ev.isCrit ? 5.0 : 2.8, settings.reduceShake);
        for (let k = 0; k < pts.length; k++) {
          this.spawnShockwave(pts[k][0], pts[k][1], ev.isCrit ? 340 : 240, ev.isCrit ? '#ffd740' : '#40f4ff', 0.65);
          this.spawnCallout(
            pts[k][0],
            pts[k][1] - 34,
            ev.isCrit
              ? (t.lang === 'en' ? '💥 OVERPRESS CRIT +44%!!' : '💥 超压注液暴击 +44%!!')
              : (t.lang === 'en' ? `⚡ OVERPRESSURE +${ev.boostPct}%` : `⚡ 超压注液 +${ev.boostPct}%`),
            ev.isCrit ? '#ffd740' : '#80f4ff',
            ev.isCrit ? 24 : 21
          );
        }
      } else if (ev.type === 'focus_pin_salvo') {
        // V4.0 Q 聚火急停: 16 blazing golden-white beams converging on The Droplet + spark storm!
        const beams = ev.beams || [];
        for (let k = 0; k < beams.length; k++) {
          this.spawnTracer(beams[k][0], beams[k][1], ev.tx, ev.ty, k % 2 === 0 ? '#ffd740' : '#ffffff', ev.isCrit ? 4.4 : 3.2);
        }
        this.spawnShockwave(ev.tx, ev.ty, ev.isCrit ? 340 : 220, '#ffd740', 0.55);
        this.triggerFlash(ev.isCrit ? 0.22 : 0.10, '#fff59d', settings.reduceFlash);
        camera.addShake(ev.isCrit ? 7.0 : 4.0, settings.reduceShake);
        if (!ev.isCrit) {
          this.spawnCallout(ev.tx, ev.ty - 36, t.lang === 'en' ? '⚡ FOCUS PIN! 30% SLOW' : '⚡ 聚火急停！减速 30%', '#ffd740', 22);
        }
      } else if (ev.type === 'feint_beacon') {
        this.spawnShockwave(ev.x, ev.y, 480, '#ffd740', 0.85);
        this.spawnShockwave(ev.x, ev.y, 260, '#ff5252', 0.60);
        this.spawnCallout(ev.x, ev.y - 38, t.lang === 'en' ? '⚠ FEINT BEACON! LURING DROPLET' : '⚠ 声东击西！诱饵亮灯！', '#ffd740', 24);
      } else if (ev.type === 'feint_lured') {
        this.spawnShockwave(ev.x, ev.y, 320, '#40f4ff', 0.60);
        this.spawnCallout(ev.x, ev.y - 36, t.lang === 'en' ? '✓ DROPLET LURED! +14⚡' : '✓ 调虎离山成功！+14⚡', '#40f4ff', 24);
      } else if (ev.type === 'sacrifice_pin') {
        this.spawnShockwave(ev.x, ev.y, 340, '#ff5252', 0.65);
        this.spawnCallout(ev.x, ev.y - 36, t.lang === 'en' ? `🔴 SACRIFICE PIN ×${ev.count} +8⚡` : `🔴 死士合围筑云 ×${ev.count} +8⚡`, '#ff8a80', 23);
      } else if (ev.type === 'fleet_endgame_climax') {
        // V4.3 Last-Stand Breakout Climax: dramatic gold-cyan global shockwave & adrenaline pulse!
        this.triggerFlash(0.22, '#ffd740', settings.reduceFlash);
        this.spawnShockwave(0, 0, 3600, '#ffd740', 1.25);
        this.spawnShockwave(ev.x, ev.y, 750, '#40f4ff', 0.85);
        camera.addShake(6.0, settings.reduceShake);
        this.spawnCallout(
          ev.x,
          ev.y - 52,
          t.lang === 'en' ? '🔥 LAST-STAND OVERDRIVE! 4 SLOTS · LONE-ARK SPEED!' : '🔥 末日绝境超频！4 突围槽 · 孤舟极速逃亡!!',
          '#ffd740',
          28
        );
      } else if (ev.type === 'cloud_cage_launch') {
        // V4.2 Space 舍身铸云: 8 nearest ships unconditionally ignite 120G Ahead Four & streak across space into The Droplet!
        const origins = ev.origins || [];
        for (let k = 0; k < origins.length; k++) {
          this.spawnTracer(origins[k][0], origins[k][1], ev.x, ev.y, k % 2 === 0 ? '#ff7043' : '#ffd740', 4.6);
          this.spawnShockwave(origins[k][0], origins[k][1], 140, '#ff9100', 0.45);
        }
        this.triggerFlash(0.18, '#ffab40', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, 320, '#ff7043', 0.65);
        camera.addShake(5.5, settings.reduceShake);
        if (!ev.isCrit) {
          this.spawnCallout(
            ev.x,
            ev.y - 44,
            t.lang === 'en' ? `🔥 KAMIKAZE CHARGE! ${ev.count} SHIPS AT AHEAD FOUR!!` : `🔥 舍身铸云！${ev.count} 舰挂前进四决死撞击!!`,
            '#ffab40',
            26
          );
        }
      } else if (ev.type === 'kamikaze_impact') {
        // Sequential nuclear detonation chain as each kamikaze ship slams into The Droplet!
        this.spawnFireball(ev.x, ev.y, false, fxRng);
        this.spawnShockwave(ev.x, ev.y, (ev.r || 460) * 0.92, ev.isCrit ? '#ffd740' : '#ff7043', 0.72);
        this.spawnShockwave(ev.x, ev.y, (ev.r || 460) * 0.50, '#ffffff', 0.38);
        this.triggerFlash(0.14, '#ffd740', settings.reduceFlash);
        camera.addShake(6.5, settings.reduceShake);
      } else if (ev.type === 'cloud_cage_cast') {
        // V4.0 Space 舍身铸云: 8 heroic tether lines -> ring of nuclear fireballs -> 500u Super Molten Cloud Cage!
        const origins = ev.origins || [];
        for (let k = 0; k < origins.length; k++) {
          this.spawnTracer(origins[k][0], origins[k][1], ev.x, ev.y, k % 2 === 0 ? '#ff7043' : '#ffd740', 4.5);
        }
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI * 2 * k) / 6;
          this.spawnFireball(ev.x + Math.cos(a) * 140, ev.y + Math.sin(a) * 140, false, fxRng);
        }
        this.triggerFlash(0.30, '#ffab40', settings.reduceFlash);
        this.spawnShockwave(ev.x, ev.y, ev.r * 1.15, '#ff7043', 0.95);
        this.spawnShockwave(ev.x, ev.y, ev.r * 0.72, '#ffd740', 0.68);
        camera.addShake(9.5, settings.reduceShake);
        if (!ev.isCrit) {
          this.spawnCallout(ev.x, ev.y - 44, t.lang === 'en' ? `🔥 MOLTEN CAGE! ${ev.duration.toFixed(1)}s BLIND` : `🔥 舍身铸云！囚笼致盲 ${ev.duration.toFixed(1)}s`, '#ffab40', 26);
        }
      } else if (ev.type === 'fleet_crit') {
        if (ev.kind === 'barrage') {
          this.triggerFlash(0.22, '#ffd740', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 380, '#ffd740', 0.65);
          this.spawnShockwave(ev.x, ev.y, 210, '#40f4ff', 0.44);
          camera.addShake(6.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 38,
            t.lang === 'en' ? '⚡ EM BRAKE CRIT! 20% SLOW · 3.4s' : '⚡ 电磁急停暴击！20%龟速 · 3.4s',
            '#ffd740',
            26
          );
        } else if (ev.kind === 'cage') {
          this.triggerFlash(0.28, '#ffd740', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, (ev.r || 540) * 1.15, '#ffd740', 1.0);
          camera.addShake(9.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 46,
            t.lang === 'en' ? '💥 MARTYR NEBULA CRIT! 8× AHEAD-4 · +20⚡ · 5.5s!' : '💥 烈士星云暴击！8舰前进四撞击 · +20⚡ · 5.5s!!',
            '#ffd740',
            27
          );
        } else if (ev.kind === 'escape') {
          this.triggerFlash(0.18, '#80f4ff', settings.reduceFlash);
          this.spawnShockwave(ev.x, ev.y, 260, '#ffd740', 0.55);
          this.spawnShockwave(ev.x, ev.y, 150, '#ffffff', 0.36);
          if (ev.angle !== undefined) {
            this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(ev.angle) * 420, ev.y + Math.sin(ev.angle) * 420, '#ffd740', 5.2);
          }
          camera.addShake(5.0, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 34,
            t.lang === 'en' ? '🔥 ESCAPE CRIT +85% TURBO!!' : '🔥 极限逃生暴击 +85%!!',
            '#ffd740',
            26
          );
        } else {
          this.spawnShockwave(ev.x, ev.y, 300, '#40f4ff', 0.55);
          this.spawnShockwave(ev.x, ev.y, 170, '#ffd740', 0.38);
          camera.addShake(3.5, settings.reduceShake);
          this.spawnCallout(
            ev.x,
            ev.y - 34,
            t.lang === 'en' ? '💠 DEEP-SEA CRIT +35% PREP!!' : '💠 深海共振暴击 · 注液 +35%!!',
            '#80f4ff',
            24
          );
        }
      } else if (ev.type === 'deep_sea_start' && ev.x !== undefined) {
        const col = ev.grade === 'S' ? '#ffd740' : ev.grade === 'A' ? '#40e0ff' : '#90caf9';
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
          this.spawnTracer(ev.x, ev.y, ev.x + Math.cos(a) * 210, ev.y + Math.sin(a) * 210, '#ff8a65', 2.6);
        }
      } else if (ev.type === 'ship_escaped') {
        this.spawnTracer(
          ev.x - Math.cos(ev.angle) * 520,
          ev.y - Math.sin(ev.angle) * 520,
          ev.x + Math.cos(ev.angle) * 320,
          ev.y + Math.sin(ev.angle) * 320,
          '#80f4ff',
          4.2
        );
      }
    }
  }

  update(dt) {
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
