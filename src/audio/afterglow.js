// Afterglow / 余烬. Eight nine-second phrases. The jade chime returns in
// half-light over overlapping, slowly beating fifths. Notes are MIDI pitches.
const AFTERGLOW = [
  [38, 45, 53, [0.65, 69], [4.4, 65], [6.1, 62]],
  [34, 41, 50, [3.2, 60], [5.8, 57]],
  [29, 41, 48, [1.0, 65], [3.6, 67], [6.6, 69]],
  [36, 43, 50, [1.5, 72], [5.1, 67]],
  [31, 38, 46, [0.5, 69], [4.4, 65], [6.1, 62]],
  [34, 41, 53, [1.4, 74], [4.2, 72], [5.9, 69]],
  [33, 45, 52, [0.8, 67], [3.2, 65], [6.4, 60]],
  [38, 45, 50, [1.6, 62]],
];

export class Afterglow {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.65);
    this.bus.connect(output);
    this.voices = new Set();
    this.next = ctx.currentTime + 0.04;
    this.index = 0;
    this.schedule();
  }

  tone(start, hz, level, attack, duration, pan) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.frequency.value = hz;
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(level, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.00001, start + duration);
    osc.connect(amp);
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      amp.connect(stereo);
      stereo.connect(this.bus);
    } else amp.connect(this.bus);
    this.voices.add(osc);
    osc.onended = () => {
      this.voices.delete(osc);
      if (this.stopped && !this.voices.size) this.bus.disconnect();
    };
    osc.start(start);
    osc.stop(start + duration);
  }

  // The existing frame loop only queues phrases. All timing, including tails
  // across the repeat, belongs to the shared audio clock (suspended on blur).
  schedule() {
    const now = this.ctx.currentTime;
    if (this.next > now + 1) return;
    const at = Math.max(now, this.next);
    const [bass, fifth, top, ...notes] = AFTERGLOW[this.index];
    const pitch = n => 440 * 2 ** ((n - 69) / 12);
    for (const [n, volume, delay] of [[bass, 0.115, 0], [fifth, 0.064, 0.6], [top, 0.042, 1.2]]) {
      const f = pitch(n);
      this.tone(at + delay, f, volume, 2.8, 23, -0.4);
      this.tone(at + delay, f * 1.003, volume * 0.70, 3.9, 23, 0.4);
      this.tone(at + delay, f * 2, volume * 0.34, 4.2, 20, 0);
      this.tone(at + delay, f * 3.001, volume * 0.13, 5.6, 19, 0.32);
    }
    for (const [offset, n] of notes) {
      const f = pitch(n);
      const side = n % 2 ? 0.38 : -0.38;
      this.tone(at + offset, f, 0.064, 0.09, 8, side);
      this.tone(at + offset, f * 2.01, 0.017, 0.032, 3.4, side);
      this.tone(at + offset, f * 3.98, 0.004, 0.01, 1.3, side);
      this.tone(at + offset + 0.73, f * 0.999, 0.023, 0.58, 9, -side);
    }
    this.index = (this.index + 1) % AFTERGLOW.length;
    this.next = at + 9;
  }

  stop() {
    const now = this.ctx.currentTime;
    this.stopped = true;
    this.bus.gain.setTargetAtTime(0, now, 0.14);
    for (const voice of this.voices) voice.stop(now + 1);
  }
}
