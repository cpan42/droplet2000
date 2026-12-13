// Seconds on the Web Audio clock. A layer owns its scheduled tails, including
// sounds that have not started when the user leaves the current scene.
export class VoiceLayer {
  constructor(ctx, output, noise, limit) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.connect(output);
    this.noise = noise;
    this.limit = limit;
    this.voices = new Map();
  }

  available(now) {
    if (this.voices.size >= this.limit) {
      for (const [node, end] of this.voices) if (end <= now) this.voices.delete(node);
    }
    return this.voices.size < this.limit;
  }

  voice(source, delay, duration, level, attack, pan, filter) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (!this.available(now)) return;
    const t = now + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(level * .05, t + attack + (duration - attack) * .6);
    gain.gain.exponentialRampToValueAtTime(.00002, t + duration);
    let tail = source;
    if (filter) {
      tail.connect(filter);
      tail = filter;
    }
    tail.connect(gain);
    tail = gain;
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      if (Array.isArray(pan)) {
        stereo.pan.setValueAtTime(pan[0], t);
        stereo.pan.linearRampToValueAtTime(pan[1], t + duration * .65);
      } else stereo.pan.value = pan;
      gain.connect(stereo);
      tail = stereo;
    }
    tail.connect(this.output);
    this.schedule(source, tail, t, duration, filter ? Math.random() * this.noise.duration : 0);
  }

  schedule(source, tail, t, duration, offset = 0) {
    this.voices.set(source, t + duration);
    source.onended = () => {
      this.voices.delete(source);
      tail.disconnect();
    };
    if (source.buffer) source.start(t, offset);
    else source.start(t);
    source.stop(t + duration);
  }

  tone(hz, endHz, level, duration, delay = 0, pan = 0, attack = .006, type = 'sine') {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const t = this.ctx.currentTime + delay;
    osc.frequency.setValueAtTime(hz, t);
    if (endHz !== hz) osc.frequency.exponentialRampToValueAtTime(endHz, t + duration * .74);
    this.voice(osc, delay, duration, level, attack, pan);
  }

  // Use different parts of the same noise bed so a volley doesn't sum in phase.
  wash(hz, endHz, level, duration, delay = 0, pan = 0, attack = .008, q = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = .87 + Math.random() * .26;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const t = this.ctx.currentTime + delay;
    bp.frequency.setValueAtTime(hz, t);
    bp.frequency.exponentialRampToValueAtTime(endHz, t + duration * .64);
    bp.Q.value = q;
    this.voice(src, delay, duration, level, attack, pan, bp);
  }

  // Classic short notes use a single exponential decay, including the
  // original 6 ms attack and 40 ms tail on the FM carrier.
  note(hz, level, attack, decay, duration, delay = 0, end = .001, type = 'sine', rise = 1) {
    const ctx = this.ctx;
    if (!this.available(ctx.currentTime)) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    if (rise !== 1) osc.frequency.exponentialRampToValueAtTime(hz * rise, t + .24);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(attack ? .001 : level, t);
    if (attack) gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(end, t + decay);
    osc.connect(gain);
    gain.connect(this.output);
    this.schedule(osc, gain, t, duration);
    return osc;
  }

  jade(hz) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const carrier = this.note(hz, .18, .006, .58, .62, 0, .0008);
    if (!carrier) return;
    const mod = ctx.createOscillator();
    const fm = ctx.createGain();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(hz * 2.01, now);
    fm.gain.setValueAtTime(hz * .45, now);
    fm.gain.exponentialRampToValueAtTime(.01, now + .35);
    mod.connect(fm);
    fm.connect(carrier.frequency);
    mod.start(now);
    mod.stop(now + .62);
  }

  fade(seconds = .15) {
    const t = this.ctx.currentTime;
    this.output.gain.cancelScheduledValues(t);
    this.output.gain.setTargetAtTime(0, t, seconds / 6);
    for (const [voice, end] of this.voices) {
      if (end > t + seconds) voice.stop(t + seconds);
    }
  }
}
