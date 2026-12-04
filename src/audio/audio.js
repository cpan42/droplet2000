// Zero-Asset Web Audio API Procedural Synthesizer
// Features: Chinese Pentatonic FM Jade Chime ("地质锤敲水滴"), 150BPM Halo Pulse, Low-pass Vacuum Nukes,
// Glass-Shatter Spear-Cut, Deep-Sea 450Hz Underwater Filter, iOS Touch Unlock & 1.0s End Silence.

import { platform } from '../core/platform.js';

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class ProceduralAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.deepSeaFilter = null;
    this.noiseBuffer = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneGain = null;
    this.muted = false;
    this.unlocked = false;
    this.lastChimeTime = 0;
    this.lastBoomTime = 0;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const ctx = platform.createAudioContext();
    if (!ctx) return;
    this.ctx = ctx;

    // Master chain: Voices -> DeepSea Filter -> Compressor -> Master Gain -> Destination
    this.deepSeaFilter = ctx.createBiquadFilter();
    this.deepSeaFilter.type = 'lowpass';
    this.deepSeaFilter.frequency.value = 18000;
    this.deepSeaFilter.Q.value = 1.2;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;

    this.deepSeaFilter.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);

    // Pre-generate 1.5s pink/white noise buffer for vacuum booms & spear shatters
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.65;
    }
    this.noiseBuffer = buf;

    // Play 1-sample silent buffer to satisfy iOS Safari WebView audio unlock policy
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silent.connect(ctx.destination);
    silent.start(0);

    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    // Subtle dark-space ambient synth drone
    this._startDrone();
    this.unlocked = true;
  }

  _startDrone() {
    if (!this.ctx || this.droneOsc1) return;
    const ctx = this.ctx;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.045;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;

    this.droneOsc1 = ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 55.0; // A1

    this.droneOsc2 = ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 82.41; // E2

    this.droneOsc1.connect(lp);
    this.droneOsc2.connect(lp);
    lp.connect(this.droneGain);
    this.droneGain.connect(this.deepSeaFilter);
    this.droneOsc1.start();
    this.droneOsc2.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.65, this.ctx.currentTime, 0.04);
    }
  }

  setDeepSeaMode(active) {
    if (!this.deepSeaFilter || !this.ctx) return;
    const target = active ? 460 : 18000;
    this.deepSeaFilter.frequency.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) this.ctx.resume().catch(() => {});
  }

  // FM Jade Chime ("叮——清脆而悠扬，像砸在玉石构成的大地上") ascending along Pentatonic Scale
  playJadeChime(combo = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.032) return; // throttle extreme 100-ship firecracker bursts cleanly
    this.lastChimeTime = now;

    const ctx = this.ctx;
    const semitone = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.max(0, combo % 11))];
    const freq = 523.25 * Math.pow(2, semitone / 12);

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.01, now);
    modGain.gain.setValueAtTime(freq * 0.45, now);
    modGain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(this.deepSeaFilter);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.62);
    mod.stop(now + 0.62);
  }

  playGrazeDull() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.deepSeaFilter);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playCritSurge(isClutch = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = isClutch ? [659.25, 987.77, 1318.51] : [587.33, 880.0, 1174.66];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 2 ? 'triangle' : 'sine';
      const t0 = now + i * 0.045;
      osc.frequency.setValueAtTime(freqs[i], t0);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.06, t0 + 0.24);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(isClutch ? 0.16 : 0.13, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.36);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    }
    if (isClutch) this.playSnapWhoosh();
  }

  playHaloPulse(tier = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = tier === 2 ? 96 : tier === 1 ? 74 : 58;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.4, now + 0.09);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.deepSeaFilter);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playSnapWhoosh() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.07);
    bp.Q.value = 3;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.deepSeaFilter);
    src.start(now);
    src.stop(now + 0.09);
  }

  playNukeBoom(heavy = false) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    if (!heavy && now - this.lastBoomTime < 0.07) return;
    this.lastBoomTime = now;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(heavy ? 420 : 260, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + (heavy ? 0.85 : 0.42));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.34 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.9 : 0.45));

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.deepSeaFilter);
    src.start(now);
    src.stop(now + 0.95);
  }

  playSpearCut() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // High glass-shatter burst + resonant chime
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.deepSeaFilter);
    src.start(now);
    src.stop(now + 0.35);
    this.playJadeChime(10);
  }

  playEscapeSuccess() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      gain.gain.setValueAtTime(0.001, now + idx * 0.065);
      gain.gain.linearRampToValueAtTime(0.11, now + idx * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.55);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.6);
    });
  }

  playSonarPing() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  playBoxLock(grade = 'A') {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = grade === 'S' ? [659.25, 987.77] : grade === 'C' ? [260, 210] : [523.25, 659.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.18);
    });
  }

  playEndSilenceAndEpilogue() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // 1.0s absolute silence, then a solitary lingering pentatonic note
    if (this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.0001, now, 0.05);
      this.droneGain.gain.setTargetAtTime(0.035, now + 1.15, 0.4);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392.0, now + 1.05); // G4 solitary reflection
    gain.gain.setValueAtTime(0.0001, now + 1.05);
    gain.gain.linearRampToValueAtTime(0.14, now + 1.25);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 3.4);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now + 1.05);
    osc.stop(now + 3.5);
  }

  consumeWorldEvents(world) {
    if (!this.unlocked || this.muted) return;
    // Toggle Deep-Sea underwater filter when Fleet player has active Deep-Sea prep
    const deepSeaActive =
      world.playerSide === 'fleet' &&
      world.squads.some((q) => q.deepSeaSyncing && q.prepCount > 0) &&
      !world.finished;
    this.setDeepSeaMode(deepSeaActive);

    // Modulate drone intensity by phase (+ rising suspense during V4.3 Fleet Last-Stand Climax!)
    if (this.droneGain && this.ctx && !world.finished) {
      const climaxLift = world.playerSide === 'fleet' && world.fleetState.endgameClimaxTriggered ? 0.015 : 0;
      const target = 0.035 + world.fleetState.phase * 0.015 + climaxLift;
      this.droneGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.3);
    }

    for (let i = 0; i < world.events.length; i++) {
      const ev = world.events[i];
      if (ev.type === 'halo_pulse' && world.playerSide === 'droplet') {
        this.playHaloPulse(ev.tier);
      } else if (ev.type === 'snap' && world.playerSide === 'droplet') {
        this.playSnapWhoosh();
      } else if (ev.type === 'snap_dash_start') {
        this.playSnapWhoosh();
        if (world.playerSide === 'droplet') this.playJadeChime(8);
      } else if (ev.type === 'crit_surge' && world.playerSide === 'droplet') {
        this.playCritSurge(ev.kind === 'clutch');
      } else if (ev.type === 'fleet_crit' && world.playerSide === 'fleet') {
        this.playCritSurge(ev.kind === 'escape');
      } else if (ev.type === 'box_assigned' && !ev.isAuto && world.playerSide === 'droplet') {
        this.playBoxLock(ev.box.grade);
      } else if (ev.type === 'flare_pulse' || ev.type === 'dragon_activate') {
        this.playSonarPing();
      } else if (ev.type === 'cloud_ignited') {
        this.playNukeBoom(true);
      } else if (ev.type === 'energy_gain') {
        this.playJadeChime(9);
      } else if (ev.type === 'overpressure_cast') {
        this.playEscapeSuccess();
        this.playJadeChime(10);
      } else if (ev.type === 'focus_pin_salvo') {
        this.playSpearCut();
      } else if (ev.type === 'feint_beacon' || ev.type === 'sacrifice_pin') {
        this.playSonarPing();
      } else if (ev.type === 'feint_lured') {
        this.playEscapeSuccess();
      } else if (ev.type === 'fleet_endgame_climax') {
        this.playCritSurge(true);
        this.playSonarPing();
      } else if (ev.type === 'cloud_cage_launch') {
        this.playSonarPing();
        this.playSnapWhoosh();
      } else if (ev.type === 'kamikaze_impact') {
        this.playNukeBoom(true);
      } else if (ev.type === 'cloud_cage_cast') {
        this.playNukeBoom(true);
        this.playSonarPing();
      } else if (ev.type === 'nuke_kill') {
        if (ev.isSpearCut) this.playSpearCut();
        else {
          this.playJadeChime(ev.combo || 0);
          this.playNukeBoom(false);
        }
      } else if (ev.type === 'graze_hit') {
        this.playGrazeDull();
      } else if (ev.type === 'avalanche') {
        this.playNukeBoom(true);
      } else if (ev.type === 'optical_scan' || ev.type === 'fleet_global_order') {
        this.playSonarPing();
      } else if (ev.type === 'ship_escaped') {
        this.playEscapeSuccess();
      } else if (ev.type === 'match_end') {
        this.playEndSilenceAndEpilogue();
      }
    }
  }
}
