// Wall-clock samples only. Keep simulation time, camera and input in their original units.
export function createFrameQuality(mobile, send, setCap) {
  const band = rate => rate < 20 ? 0 : rate < 30 ? 1 : rate < 45 ? 2 : rate < 55 ? 3 : 4;
  let before;
  let last, base, cap = 2, good = 0, recovery = 6;
  let elapsed = 0, count = 0, ms = 0, frames = 0, slow = 0;
  function flush(pixels) {
    if (ms >= 1000) {
      const fps = band(frames * 1000 / ms);
      const first = !base;
      if (first) base = { mobile, fps, minute: Math.floor(Date.now() / 60000) };
      send({ event: 'quality', mobile, fps, frames, slow, minute: first ? base.minute : undefined,
        mp: pixels < 1e6 ? 0 : pixels < 2e6 ? 1 : pixels < 4e6 ? 2 : 3 });
    }
    ms = frames = slow = 0;
  }
  return {
    reset() {
      before = last = undefined;
      elapsed = count = good = ms = frames = slow = 0;
    },
    flush(pixels) {
      if (base) flush(pixels);
      return base;
    },
    sample(now, pixels, native) {
      const dt = now - last;
      last = now;
      if (!(dt > 0 && dt <= 1000)) {
        before = undefined;
        return;
      }
      ms += dt;
      frames++;
      if (dt > 34) slow++;
      // Bound the influence of a single stall on scaling, but include it in telemetry.
      elapsed += Math.min(dt, 100);
      count++;
      if (elapsed < 3000) return;
      const rate = count * 1000 / elapsed;
      // Pair adjacent foreground windows only. Never compare across a pause or resize.
      if (before != null) {
        send({ event: 'journey', key: 'perf:' + (mobile ? 'm' : 'd') + ':drop:' + before + ':' + band(rate) });
        before = undefined;
      }
      elapsed = count = 0;
      const target = rate < 35 ? 1 : rate < 45 ? 1.25 : rate < 50 ? 1.5 : 2;
      let next = cap;
      if (target < Math.min(cap, native)) next = target;
      good = rate >= 55 ? good + 1 : 0;
      if (good >= recovery && cap < native) {
        next = cap === 1 ? 1.25 : cap === 1.25 ? 1.5 : 2;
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
