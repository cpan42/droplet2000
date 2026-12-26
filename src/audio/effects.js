import { VoiceLayer } from './voices.js';

const JADE_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class BattleEffects {
  constructor(ctx, out, noise, chimes) {
    this.ctx = ctx;
    // A 620 ms note, retriggered every 32 ms, needs up to 20 carriers.
    this.impacts = new VoiceLayer(ctx, chimes, noise, 24);
    this.cues = new VoiceLayer(ctx, out, noise, 32);
    this.next = new Map([['jade', .032]]);
    this.lastPrep = 0;
  }

  stop(seconds) {
    this.cues.fade(seconds);
    this.impacts.fade(seconds);
  }

  allow(key, interval) {
    const t = this.ctx.currentTime;
    if (t < (this.next.get(key) || 0)) return false;
    this.next.set(key, t + interval);
    return true;
  }

  jade(combo) {
    // First hit in a burst sets the pitch, in simulation event order.
    if (!this.allow('jade', .032)) return;
    const step = JADE_STEPS[Math.max(0, combo % JADE_STEPS.length)];
    this.impacts.jade(523.25 * 2 ** (step / 12));
  }

  lock(grade, accent = false) {
    // Bring the existing confirmation forward without layering extra voices.
    const gain = accent ? 1.65 : 1;
    if (grade === 'S') {
      this.cues.note(659.25, .09 * gain, .01, .16, .18);
      this.cues.note(987.77, .09 * gain, .01, .16, .18, .045);
    } else if ((grade === 'A' || grade === 'B' || grade === 'C') && (this.allow('lock', .08) || accent)) {
      this.cues.note(659.25, .052 * gain, .004, .075, .085);
    }
  }

  rejected() {
    this.cues.tone(293.66, 293.66, .068, .15, 0, -.12, .004);
    this.cues.tone(220, 220, .072, .18, .052, .12, .004);
  }

  // A: high-Q EM convergence into C-pentatonic mirror ricochet + clean C4->G3 drag.
  brake(level) {
    const b = this.cues;
    const g = level;
    // Stereo high-Q electromagnetic field gather (no woody low-mid pink noise)
    b.wash(2200, 6200, .26 * g, .115, 0, [-.65, 0], .055, 3);
    b.wash(3100, 7400, .2 * g, .112, .004, [.65, 0], .055, 3.4);
    b.tone(392, 392, .055 * g, .125, 0, -.18, .055);
    b.tone(587.33, 587.33, .048 * g, .12, .004, .18, .055);
    // Crystalline mirror ricochet impact (pure C-major pentatonic partials)
    b.wash(4200, 7800, .42 * g, .044, .094, -.22, .001, 3.2);
    b.wash(3200, 5600, .32 * g, .068, .098, .24, .0015, 2.8);
    b.tone(783.99, 783.99, .115 * g, .185, .096, -.14, .0012);
    b.tone(1174.66, 1174.66, .092 * g, .155, .096, .18, .0012);
    b.tone(1567.98, 1567.98, .068 * g, .125, .098, -.26, .001);
    b.tone(2093, 2093, .046 * g, .095, .1, .28, .001);
    b.tone(3135.96, 3135.96, .024 * g, .065, .102, 0, .001);
    // Clean low-end magnetic brake anchor (C4 -> G3)
    b.tone(261.63, 196, .125 * g, .22, .096, 0, .003);
  }

  // 120G Ahead Four ignition: fusion thrust for fleet, crisp high alert for droplet, dark cutoff for over-G.
  aheadFour(fleet, overG) {
    if (!this.allow('ahead4', 1.5)) return;
    const b = this.cues;
    if (overG) {
      b.wash(2400, 900, .24, .18, 0, 0, .006, 2.4);
      b.tone(392, 261.63, .12, .24, 0, -.14, .004);
      b.tone(261.63, 196, .11, .28, .02, .14, .004);
      b.tone(587.33, 523.25, .052, .14, .05, 0, .002);
    } else if (fleet) {
      b.wash(1800, 6200, .26, .24, 0, [-.45, .45], .04, 3);
      b.tone(392, 587.33, .11, .26, 0, -.18, .012);
      b.tone(587.33, 783.99, .1, .28, .025, .18, .012);
      b.tone(1174.66, 1567.98, .065, .24, .09, 0, .01);
      b.tone(261.63, 392, .085, .22, 0, 0, .015);
    } else {
      b.wash(3200, 6800, .2, .18, 0, [.35, -.35], .02, 3.8);
      b.tone(1174.66, 1567.98, .1, .22, 0, -.16, .004);
      b.tone(1567.98, 2093, .072, .2, .065, .16, .004);
      b.tone(783.99, 783.99, .055, .24, 0, 0, .01);
    }
  }

  // Silver Dragon (Space): C3+G3 incandescent fifth swell + rising pentatonic arc.
  dragon() {
    if (!this.allow('dragon', .3)) return;
    const b = this.cues;
    b.wash(1400, 6800, .3, .42, 0, [-.6, .6], .08, 2.6);
    b.tone(130.81, 130.81, .14, .52, 0, -.15, .025);
    b.tone(196, 196, .11, .48, .02, .15, .025);
    [523.25, 783.99, 1174.66, 1567.98].forEach((hz, i) =>
      b.tone(hz, hz, .085 - i * .012, .3, .04 + i * .034, i % 2 ? .24 : -.24, .004));
  }

  // Deep-Sea Flare (E): wide icy radar sweep + E6->B6 octave echo of S-lock.
  flare() {
    if (!this.allow('flare', .3)) return;
    const b = this.cues;
    b.wash(6400, 1800, .28, .32, 0, [-.72, .72], .012, 3.4);
    b.tone(1318.51, 1318.51, .098, .3, 0, -.22, .003);
    b.tone(1975.53, 1975.53, .078, .34, .055, .22, .003);
    b.tone(659.25, 659.25, .062, .36, .01, 0, .015);
  }

  // Fleet command unlock (Phase 0 -> 1): restrained C-G-D-G fifths unfolding.
  fleetAwake() {
    if (!this.allow('awake', 2)) return;
    const b = this.cues;
    b.wash(1800, 4400, .18, .38, 0, [-.6, .6], .08, 3);
    b.tone(261.63, 261.63, .085, .58, 0, -.28, .05);
    b.tone(392, 392, .082, .56, .045, .28, .05);
    b.tone(587.33, 587.33, .072, .52, .095, -.14, .03);
    b.tone(783.99, 783.99, .062, .48, .145, .14, .02);
  }

  risingArpeggio() {
    if (!this.allow('arpeggio', .65)) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) =>
      this.cues.note(hz, .11, .015, .55, .6, i * .065));
  }

  // 归航: resolve G into C major once per wave of survivors (+ silver bell tail for hero ships).
  homecoming(isHero = false) {
    const key = (hz, delay, level, duration, attack, pan) =>
      this.cues.tone(hz, hz, level, duration, delay, pan, attack);
    const shimmer = (offset) => {
      if (!this.allow('heroBell', 1.2)) return;
      key(1567.98, offset, .062, .92, .012, -.26);
      key(2093, offset + .08, .058, 1.05, .01, .24);
      key(2637.02, offset + .16, .032, .88, .01, 0);
    };
    if (!this.allow('homecoming', 1.45)) {
      if (isHero) shimmer(0);
      return;
    }
    key(392, 0, .091, .79, .055, -.20);
    key(587.33, .012, .072, .55, .048, .2);
    key(783.99, .017, .118, .53, .022, .1);
    key(1046.5, .155, .085, .46, .014, -.18);
    key(523.25, .34, .105, 1.04, .038, .17);
    key(659.25, .347, .079, 1.13, .056, -.24);
    key(1318.51, .354, .089, .96, .023, .08);
    key(2093, .369, .021, .68, .023, .29);
    key(783.99, .36, .042, .95, .065, -.07);
    if (isHero) shimmer(.52);
  }

  ping() {
    if (this.allow('ping', .24)) this.cues.note(1174.66, .12, 0, .65, .7);
  }

  crit(clutch) {
    if (!this.allow('crit', .45)) return;
    const notes = clutch ? [659.25, 987.77, 1318.51] : [587.33, 880, 1174.66];
    notes.forEach((hz, i) => this.cues.note(hz, clutch ? .16 : .13, .015, .36, .38,
      i * .045, .0008, i === 2 ? 'triangle' : 'sine', 1.06));
  }

  consume(world, accentBox, firstImpact) {
    const fleet = world.playerSide === 'fleet';
    const b = this.cues;
    for (const ev of world.events) {
      switch (ev.type) {
        case 'box_assigned':
          if (!fleet && !ev.isAuto) this.lock(ev.box.grade, ev.box === accentBox);
          break;
        case 'deep_sea_start':
          // AI wing orders have no box metadata and may arrive in waves.
          if (fleet && ev.isAuto !== false) break;
          if (fleet) this.lock(ev.grade, ev === accentBox);
          if (this.allow('dive', fleet ? 1.2 : 3)) {
            b.wash(1650, 196, .26, .81, 0, -.31, .047);
            b.wash(392, 130.81, .36, 1.32, .08, .23, .12);
            b.tone(196, 65.41, .135, .78, .07, 0, .036);
            b.wash(3136, 880, .2, .13, .26, .22);
          }
          break;
        case 'ahead_four_launch':
          this.aheadFour(fleet, Boolean(ev.overG));
          break;
        case 'fleet_awake':
          if (fleet) this.fleetAwake();
          break;
        case 'focus_pin_salvo':
          this.brake(fleet ? 1 : .56);
          break;
        case 'railgun_salvo':
          if (this.allow('rail', .32)) this.brake(.38);
          break;
        case 'snap_dash_start':
          b.wash(2200, 7400, .24, .072, 0, [-.35, .35], .001, 4.2);
          b.tone(1046.5, 2093, .085, .078, 0, 0, .001);
          if (!fleet) this.jade(8);
          break;
        case 'cloud_cage_launch':
          b.wash(1200, 3200, .14, .09, 0, 0, .002, 3);
          this.ping();
          break;
        case 'dragon_activate':
          this.dragon();
          break;
        case 'flare_pulse':
          this.flare();
          break;
        case 'optical_scan':
        case 'fleet_global_order': case 'feint_beacon': case 'sacrifice_pin':
          this.ping();
          break;
        case 'overpressure_cast':
          this.risingArpeggio();
          this.jade(10);
          break;
        case 'nuke_kill':
          // One dry metal transient at contact. A spear cut has its own cue.
          if (ev === firstImpact && !ev.isSpearCut) {
            b.wash(7200, 3100, .095, .085, 0, [-.12, .12], .001, 2);
            b.tone(2780, 2330, .085, .145, 0, 0, .001);
          }
          if (ev.isSpearCut && this.allow('cut', .2)) {
            b.wash(5800, 2400, .3, .22, 0, [-.3, .3], .0015, 3.6);
            b.tone(2093, 1567.98, .105, .2, 0, -.18, .0015);
            b.tone(1318.51, 1318.51, .085, .28, .042, .18, .002);
            b.tone(392, 261.63, .08, .18, 0, 0, .002);
          }
          this.jade(ev.isSpearCut ? 10 : ev.combo || 0);
          break;
        case 'cloud_ignited': case 'avalanche': case 'cloud_cage_cast': case 'kamikaze_impact':
          if (ev.type === 'cloud_cage_cast') this.ping();
          if (this.allow('boom', .45)) this.impacts.wash(420, 55, .34, .9, 0, 0, .008, .7);
          break;
        case 'energy_gain': this.jade(9); break;
        case 'feint_lured': this.risingArpeggio(); break;
        case 'ship_escaped': if (!ev.overGDead) this.homecoming(Boolean(ev.isHero)); break;
        case 'crit_surge': if (!fleet) this.crit(ev.kind === 'clutch'); break;
        case 'fleet_crit': if (fleet) this.crit(ev.kind === 'escape'); break;
        case 'fleet_endgame_climax':
          if (fleet) {
            this.crit(true);
            this.ping();
          }
          break;
      }
    }
    if (fleet) {
      let prep = 0;
      for (const box of world.fleetState.breakoutBoxes) {
        if (!box.isAuto && box.maxPrep < 1) prep = Math.max(prep, box.maxPrep);
      }
      if (prep > .78 && prep > this.lastPrep && this.allow('ready', .19 + (1-prep)*2)) {
        b.tone(587, 587, .045, .12, 0, -.21);
      }
      this.lastPrep = prep;
    }
  }
}
