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

  lock(grade) {
    if (grade !== 'S') return;
    this.cues.note(659.25, .09, .01, .16, .18);
    this.cues.note(987.77, .09, .01, .16, .18, .045);
  }

  rejected() {
    this.cues.tone(175, 175, .074, .19);
    this.cues.tone(123, 123, .074, .19, .055);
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

  risingArpeggio() {
    if (!this.allow('arpeggio', .65)) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) =>
      this.cues.note(hz, .11, .015, .55, .6, i * .065));
  }

  // 归航: resolve G into C major once per wave of survivors.
  homecoming() {
    if (!this.allow('homecoming', 1.45)) return;
    const key = (hz, delay, level, duration, attack, pan) =>
      this.cues.tone(hz, hz, level, duration, delay, pan, attack);
    key(392, 0, .091, .79, .055, -.20);
    key(587.33, .012, .072, .55, .048, .2);
    key(783.99, .017, .118, .53, .022, .1);
    key(1046.5, .155, .085, .46, .014, -.18);
    key(523.25, .34, .105, 1.04, .038, .17);
    key(659.25, .347, .079, 1.13, .056, -.24);
    key(1318.51, .354, .089, .96, .023, .08);
    key(2093, .369, .021, .68, .023, .29);
    key(783.99, .36, .042, .95, .065, -.07);
  }

  ping() {
    if (this.allow('ping', .24)) this.cues.note(1180, .12, 0, .65, .7);
  }

  crit(clutch) {
    if (!this.allow('crit', .45)) return;
    const notes = clutch ? [659.25, 987.77, 1318.51] : [587.33, 880, 1174.66];
    notes.forEach((hz, i) => this.cues.note(hz, clutch ? .16 : .13, .015, .36, .38,
      i * .045, .0008, i === 2 ? 'triangle' : 'sine', 1.06));
  }

  consume(world) {
    const fleet = world.playerSide === 'fleet';
    const b = this.cues;
    for (const ev of world.events) {
      switch (ev.type) {
        case 'box_assigned':
          if (!fleet && !ev.isAuto) this.lock(ev.box.grade);
          break;
        case 'deep_sea_start':
          // AI wing orders have no box metadata and may arrive in waves.
          if (fleet && ev.isAuto !== false) break;
          if (fleet) this.lock(ev.grade);
          if (this.allow('dive', fleet ? 1.2 : 3)) {
            b.wash(1650, 180, .28, .81, 0, -.31, .047);
            b.wash(390, 110, .39, 1.35, .08, .23, .12);
            b.tone(175, 57, .135, .78, .07, 0, .036);
            b.wash(3100, 870, .21, .13, .26, .22);
          }
          break;
        case 'focus_pin_salvo':
          this.brake(fleet ? 1 : .56);
          break;
        case 'railgun_salvo':
          if (this.allow('rail', .32)) this.brake(.38);
          break;
        case 'snap_dash_start':
          b.wash(1200, 3200, .14, .09, 0, 0, .002, 3);
          if (!fleet) this.jade(8);
          break;
        case 'cloud_cage_launch':
          b.wash(1200, 3200, .14, .09, 0, 0, .002, 3);
          this.ping();
          break;
        case 'flare_pulse': case 'dragon_activate': case 'optical_scan':
        case 'fleet_global_order': case 'feint_beacon': case 'sacrifice_pin':
          this.ping();
          break;
        case 'overpressure_cast':
          this.risingArpeggio();
          this.jade(10);
          break;
        case 'nuke_kill':
          if (ev.isSpearCut && this.allow('cut', .2)) b.wash(4600, 2800, .33, .36);
          this.jade(ev.isSpearCut ? 10 : ev.combo || 0);
          break;
        case 'cloud_ignited': case 'avalanche': case 'cloud_cage_cast': case 'kamikaze_impact':
          if (ev.type === 'cloud_cage_cast') this.ping();
          if (this.allow('boom', .45)) this.impacts.wash(420, 55, .34, .9, 0, 0, .008, .7);
          break;
        case 'energy_gain': this.jade(9); break;
        case 'feint_lured': this.risingArpeggio(); break;
        case 'ship_escaped': if (!ev.overGDead) this.homecoming(); break;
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
