// All sources, including Afterglow and direct feedback, pass through one
// output stage. Afterglow and effects use independent, persistent faders.
import { platform } from '../core/platform.js';
import { BattleEffects } from './effects.js';
import { VoiceLayer } from './voices.js';

export const MIX_DEFAULTS = { music: 70, effects: 80 };

// Keep the production mix at the default fader settings.
function trackGain(track, value) {
  return track === 'effects' ? .65 * value / MIX_DEFAULTS.effects : value / 100;
}

export class ProceduralAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.scene = '';
    this.levels = { ...MIX_DEFAULTS };
  }

  unlock() {
    if (this.ctx) {
      this.resume();
      return;
    }
    let ctx;
    try {
      ctx = platform.createAudioContext();
    } catch {
      // A browser can deny a new device or exhaust its context quota.
      return;
    }
    if (!ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.music = ctx.createGain();
    this.effects = ctx.createGain();
    this.music.gain.value = this.levels.music / 100;
    this.effects.gain.value = trackGain('effects', this.levels.effects);

    // Original jade signal path. Never close the filter during fleet prep.
    this.chimes = ctx.createBiquadFilter();
    this.chimes.type = 'lowpass';
    this.chimes.frequency.value = 18000;
    this.chimes.Q.value = 1.2;
    const jadeComp = ctx.createDynamicsCompressor();
    jadeComp.threshold.value = -14;
    jadeComp.ratio.value = 6;
    this.chimes.connect(jadeComp);
    jadeComp.connect(this.effects);

    // Afterglow keeps its own dynamics, isolated from battle transients.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 9;
    comp.ratio.value = 5;
    comp.attack.value = .004;
    comp.release.value = .16;
    this.music.connect(comp);
    const trim = ctx.createGain();
    trim.gain.value = .83;
    comp.connect(trim);
    // Transparent up to -6 dBFS, then round peaks toward a fixed ceiling.
    const limit = ctx.createWaveShaper();
    limit.curve = Float32Array.from({length: 4097}, (_, i) => {
      const x = i / 2048 - 1;
      return Math.abs(x) <= .5 ? x : Math.sign(x) * (.5 + .46 * Math.tanh((Math.abs(x) - .5) / .46));
    });
    trim.connect(limit);
    this.effects.connect(limit);
    limit.connect(this.master);
    this.master.connect(ctx.destination);

    this.noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = .997*b0 + white*.029;
      b1 = .985*b1 + white*.032;
      b2 = .95*b2 + white*.048;
      data[i] = (b0+b1+b2+white*.18)*.65;
    }
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silent.connect(ctx.destination);
    silent.start(0);
    this.resume();
  }

  setLevel(track, value) {
    if (!Object.hasOwn(MIX_DEFAULTS, track) || !Number.isFinite(value)) return;
    this.levels[track] = Math.round(Math.min(100, Math.max(0, value)));
    if (this.ctx) this[track].gain.setTargetAtTime(trackGain(track, this.levels[track]), this.ctx.currentTime, .025);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, .018);
      if (!muted) this.resume();
    }
  }

  suspend() {
    if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx?.state === 'suspended' && !this.muted) this.ctx.resume().catch(() => {});
  }

  sample(track) {
    if (!this.ctx || this.muted || !this.levels[track]) return;
    this.example?.fade(.06);
    const bus = this.example = new VoiceLayer(this.ctx, track === 'effects' ? this.chimes : this.music, this.noiseBuffer, 4);
    if (track === 'music') {
      bus.tone(293.66,293.66,.084,1.7,0,-.3,.065);
      bus.tone(440,440,.055,1.4,.14,.3,.052);
    } else bus.jade(784);
  }

  update(scene, world) {
    if (!this.ctx) return;
    if (this.muted) scene = 'silence';
    const playing = scene === 'playing' || scene === 'training';
    if (playing && world.finished) scene = 'silence';
    // A replay seek or instant restart can replace the world in the same scene.
    const source = playing && !world.finished ? world : null;
    if (this.scene !== scene || this.source !== source) {
      const cut = !source;
      this.battle?.stop(cut ? .035 : .12);
      this.example?.fade(.07);
      this.example = null;
      this.source = source;
      this.scene = scene;
      this.battle = source ? new BattleEffects(this.ctx, this.effects, this.noiseBuffer, this.chimes) : null;
    }
  }

  rejected() {
    if (!this.muted && this.battle?.allow('rejected', .3)) this.battle.rejected();
  }

  consumeWorldEvents(world, accentBox, firstImpact) {
    if (!this.ctx || this.muted) return;
    if (world.finished) {
      this.update('silence');
      return;
    }
    if (this.source !== world) this.update('playing', world);
    if (this.levels.effects) this.battle.consume(world, accentBox, firstImpact);
  }
}
