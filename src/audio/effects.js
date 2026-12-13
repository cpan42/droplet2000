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

  // C: close the field inward, then stop on a dry mechanical click.
  brake(level) {
    const b = this.cues;
    // Match the audition level without the prototype's reverb and compressor.
    const gain = 1.88 * level;
    const mode = (hz, amp, len, at, pan = 0, attack = .0015) =>
      b.tone(hz, hz, amp * gain, len, at, pan, attack);
    const noise = (hz, end, amp, len, at, pan, attack = .0015, q = .72) =>
      b.wash(hz, end, amp * gain, len, at, pan, attack, q);
    noise(900, 3500, .47, .185, 0, [-.7, 0], .103, .62);
    noise(1750, 5000, .38, .178, .002, [.7, 0], .105, .73);
    mode(329.63, .063, .159, 0, -.21, .098);
    mode(336, .069, .153, 0, .21, .098);
    mode(985, .024, .168, .01, 0, .096);
    noise(5100, 2500, .53, .043, .133, -.24);
    noise(1850, 1040, .64, .105, .135, .2);
    noise(470, 310, .39, .193, .137, 0);
    mode(286, .107, .21, .135);
    mode(704, .078, .16, .135, -.18);
    mode(1837, .041, .12, .135, .27);
    noise(2600, 2100, .3, .055, .188, .4);
    mode(1174, .025, .09, .188, .32);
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
