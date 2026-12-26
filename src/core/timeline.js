// Older WebViews may expose only getRandomValues. Never substitute a clock,
// persistent identifier or gameplay RNG if secure randomness is unavailable.
export function newId() {
  try {
    const id = crypto.randomUUID();
    if (typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))
      return { id, method:'native' };
  } catch {}
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    return { id:[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-'), method:'fallback' };
  } catch { return { method:'unavailable' }; }
}

// Optional, page-local journey. Each batch is consecutive, starting at seq.
// Relative time is in tenths of a second. Simulation ticks stop during pauses.
export function createTimeline(allowed, flush, matchIdFailed) {
  let sid, mid, origin, seq, meta, timer;
  let method;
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
  const elapsed = () => Math.floor((performance.now() - origin) / 100);
  function record(kind, tick = 0, ...fields) {
    if (enabled()) append(elapsed(), kind, tick, ...fields);
  }
  function append(time, kind, tick, ...fields) {
    rows.push([time, mid, kind, tick, ...fields]);
    if (kind === 'quit' || kind === 'restart' || kind === 'report') mid = null;
    if (rows.length === 1) timer = setTimeout(flush, 10000);
    if (rows.length >= 24) flush();
  }
  return {
    stop, record,
    get pageId() { return sid; },
    get method() { return method; },
    // Combine even interleaved keys in the same page second. Any other
    // event (especially a cast), batch or match boundary ends the group.
    // [attempts, occupied tenths relative to the first failure] keeps
    // coarse overlaps and the last failure time without a per-key log.
    skillFailed(tick, code, reason, source) {
      if (!mid || !enabled()) return;
      const now = elapsed();
      for (let i = rows.length - 1; i >= 0; i--) {
        const [time, id, kind, , key, why, input, group] = rows[i];
        if (kind !== 'skill_failed' || id !== mid || Math.floor(time / 10) !== Math.floor(now / 10)) break;
        if (key !== code || why !== reason || input !== source) continue;
        if (group[0] >= 255) break;
        group[0]++;
        group[1] |= 1 << (now - time);
        return;
      }
      append(now, 'skill_failed', tick, code, reason, source, [1, 1]);
    },
    // Read committed selections only. Never run the route solver for telemetry.
    selection(world, kind, code) {
      if (!mid || !enabled()) return;
      const { droplet: d, fleetState: f, tick } = world;
      if (code === 'O') {
        const boxes = f.breakoutBoxes.filter(b => !b.isAuto);
        const box = boxes.at(-1);
        if (box) record(kind, tick, box.grade, box.shipIds.length, boxes.length);
      } else if (kind === 'drag') {
        const box = code === 'N' && d.queuedBox || d.activeBox;
        if (box) record(kind, tick, box.grade, box.count ?? box.remainingCount, 0);
      } else record(kind, tick);
    },
    discardExperience() {
      for (const row of rows) if (row[2] === 'visit') row.length = Math.min(row.length, 6);
    },
    enable(visit, cohort = 'unknown', experience) {
      stop();
      if (!allowed() || !visit) return false;
      ({ id:sid, method } = newId());
      if (!sid) return false;
      origin = performance.now();
      seq = 1;
      meta = { source: visit.source, client: (visit.lang === 'zh' ? 'z' : 'e') + (visit.mobile ? 'm' : 'd') };
      record('visit', 0, cohort, window.__DROPLET_BUILD__ || '', ...(experience == null ? [] : [experience]));
      return true;
    },
    start(side, mode) {
      if (!enabled()) return;
      mid = newId().id;
      if (!mid) {
        flush();
        stop();
        matchIdFailed?.();
        return;
      }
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
