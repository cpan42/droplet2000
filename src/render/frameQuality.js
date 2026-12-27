// Only live play borrows more than 50 ms. A long stall is not a turn to catch up.
// Leave the presentation, tutorial, replay and fixed 60 Hz simulation clocks alone.
export function liveDelta(seconds) {
  return seconds > .25 ? .05 : Math.min(.1, seconds);
}

// Wall-clock samples only. Keep simulation time, camera and input in their original units.
export function createFrameQuality(mobile, send, setCap) {
  const band = rate => rate < 20 ? 0 : rate < 30 ? 1 : rate < 45 ? 2 : rate < 55 ? 3 : 4;
  let before, light = false;
  let last, base, cap = 2, good = 0, recovery = 6;
  let elapsed = 0, count = 0, ms = 0, frames = 0, slow = 0;
  let logic = 0, paint = 0, ticks = 0, lost = 0, tactical = 0;
  function flush(pixels) {
    if (ms >= 1000) {
      const fps = band(frames * 1000 / ms);
      const first = !base;
      const fine = fps ? fps + 3 : Math.floor(frames * 200 / ms);
      // Tenths of ms per frame and percentages of foreground wall time.
      const timing = [logic * 10 / frames, paint * 10 / frames, ticks * 100000 / (60 * ms),
        lost * 100 / ms, tactical * 100 / ms].map(Math.round);
      if (first) base = { mobile, fps, fine, minute: Math.floor(Date.now() / 60000) };
      send({ event: 'quality', mobile, fps, fine, timing, frames, slow, minute: first ? base.minute : undefined,
        mp: pixels < 1e6 ? 0 : pixels < 2e6 ? 1 : pixels < 4e6 ? 2 : 3 });
    }
    ms = frames = slow = logic = paint = ticks = lost = tactical = 0;
  }
  return {
    get light() { return light; },
    reset() {
      before = last = undefined;
      elapsed = count = good = ms = frames = slow = logic = paint = ticks = lost = tactical = 0;
    },
    flush(pixels) {
      if (base) flush(pixels);
      return base;
    },
    sample(now, pixels, native, simMs = 0, drawMs = 0, advanced = 0, clipped = 0, drag = 0) {
      const dt = now - last;
      last = now;
      if (!(dt > 0 && dt <= 1000)) {
        before = undefined;
        return;
      }
      logic += simMs;
      paint += drawMs;
      ticks += advanced;
      lost += clipped;
      tactical += drag;
      ms += dt;
      frames++;
      if (dt > 34) slow++;
      // Bound the influence of a single stall on scaling, but include it in telemetry.
      elapsed += Math.min(dt, 250);
      count++;
      if (elapsed >= 750 && count * 1000 < 28 * elapsed) light = true;
      if (elapsed < 3000) return;
      const rate = count * 1000 / elapsed;
      // Pair adjacent foreground windows only. Never compare across a pause or resize.
      if (before != null) {
        send({ event: 'journey', key: 'perf:' + (mobile ? 'm' : 'd') + ':drop:' + before + ':' + band(rate) });
        before = undefined;
      }
      elapsed = count = 0;
      // A second, sustained low reading can lower the backing resolution below
      // CSS size. Keep small screens readable. Recovery still needs 18 good seconds.
      const target = rate < 20 && Math.min(cap, native) <= 1 && pixels >= 700000
        ? (rate < 12 ? .7 : .85) : rate < 35 ? 1 : rate < 45 ? 1.25 : rate < 50 ? 1.5 : 2;
      let next = cap;
      if (target < Math.min(cap, native)) next = target;
      good = rate >= 55 ? good + 1 : 0;
      if (good >= 3 && cap >= 1) light = false;
      if (good >= recovery && cap < native) {
        next = cap < 1 ? 1 : cap === 1 ? 1.25 : cap === 1.25 ? 1.5 : 2;
        // Space out future probes on devices that cannot sustain the higher tier.
        recovery = Math.min(32, recovery * 2);
      }
      if (!base || ms >= 30000 || next !== cap) flush(pixels);
      if (next !== cap) {
        if (next < Math.min(cap, native)) before = band(rate);
        good = 0;
        setCap(cap = next);
      }
    },
  };
}
