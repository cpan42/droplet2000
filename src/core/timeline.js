// Optional, page-local journey. Each batch is consecutive, starting at seq.
// Relative time is in tenths of a second. Simulation ticks stop during pauses.
export function createTimeline(allowed, flush) {
  let sid, mid, origin, seq, meta, timer;
  let rows = [];
  function stop() {
    clearTimeout(timer);
    timer = sid = mid = meta = null;
    rows = [];
  }
  function enabled() {
    if (sid && !allowed()) stop();
    return !!sid;
  }
  function record(kind, tick = 0, ...fields) {
    if (!enabled()) return;
    rows.push([Math.floor((performance.now() - origin) / 100), mid, kind, tick, ...fields]);
    if (kind === 'quit' || kind === 'restart' || kind === 'report') mid = null;
    if (rows.length === 1) timer = setTimeout(flush, 10000);
    if (rows.length >= 24) flush();
  }
  return {
    stop, record,
    enable(visit) {
      stop();
      if (!allowed() || !visit) return false;
      try { sid = crypto.randomUUID(); } catch { return false; }
      origin = performance.now();
      seq = 1;
      meta = { source: visit.source, client: (visit.lang === 'zh' ? 'z' : 'e') + (visit.mobile ? 'm' : 'd') };
      record('visit');
      return true;
    },
    start(side, mode) {
      if (!enabled()) return;
      try { mid = crypto.randomUUID(); } catch { return stop(); }
      record('start', 0, side, mode);
    },
    take() {
      if (!enabled() || !rows.length) return;
      clearTimeout(timer);
      const data = { ...meta, sid, seq, rows };
      seq += rows.length;
      rows = [];
      return data;
    },
  };
}
