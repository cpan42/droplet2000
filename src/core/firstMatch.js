import { createCommandDepth } from './commandDepth.js';
import { sendGameplayMetric } from './dailyApi.js';

// Per visible homepage load, anchored to its original acquisition minute.
// The flag says only whether this browser has started a formal game before.
export function createFirstMatch(store, current, site, history, promotion) {
  const key = 'dd_started_v1';
  let depth, cohort, side, state = 'idle';
  const seen = new Set();
  // Only this timestamp resets on a restart. The page keeps the first faction
  // and reports each threshold once, including across side changes.
  let firstOrder;

  function emit(payload) {
    const visit = current();
    if (!visit) return;
    if (promotion && (['home', 'start', 'active', 'finish', 'engaged', 'again'].includes(payload.stage) ||
        payload.flags?.some(key => key === 'drag2' || key === 'drag5'))) payload.promotion = promotion;
    sendGameplayMetric({ cohort, side, visit, ...payload });
  }
  function mark(stage) {
    if (!cohort || seen.has(stage)) return;
    seen.add(stage);
    history?.stage(stage);
    const payload = { event: 'first_match', stage };
    if (site && ['home', 'start', 'engaged'].includes(stage)) payload.site = site;
    emit(payload);
  }

  function flush() { depth?.flush(); }
  function close() {
    flush();
    depth = undefined;
  }

  return {
    command(world, kind, code) {
      depth?.command(world, kind, code);
      if (!side || seen.has('multi')) return;
      if (firstOrder === undefined) {
        firstOrder = world.tick;
        if (state === 'later') {
          if (seen.has('active') || seen.has('late')) {
            if (!seen.has('engaged')) mark('span');
            mark('multi');
          } else mark('late');
        }
      } else if (world.tick - firstOrder >= 1800 && !seen.has('engaged')) mark('span');
    },
    open() {
      if (!current() || cohort) return;
      const played = store.getStorage(key, false) === true;
      cohort = played ? 'returning' : store.setStorage(key, false) ? 'new' : 'unknown';
      mark('home');
      return cohort;
    },
    start(faction) {
      if (!current() || !cohort) return;
      firstOrder = undefined;
      if (state !== 'idle') {
        if (state === 'playing') { close(); mark('restart'); }
        if (state === 'finished') mark('again');
        state = 'later';
        return;
      }
      side = faction;
      state = 'playing';
      if (cohort === 'new') store.setStorage(key, true);
      mark('start');
      depth = createCommandDepth(emit);
      window.addEventListener?.('pagehide', flush);
      document.addEventListener?.('visibilitychange', () => { if (document.hidden) flush(); });
    },
    action() { if (state === 'playing') mark('active'); },
    report() { if (state === 'finished') mark('report'); },
    box(tick) {
      if (state !== 'playing' || seen.has('box')) return;
      mark('box');
      mark(tick < 600 ? 'under10' : tick < 1800 ? 'under30' : tick < 3600 ? 'under60' : 'later');
    },
    tap() { if (state === 'playing') mark('tap'); },
    watch() { if (state === 'finished') mark('watch'); },
    skill() { if (state === 'playing') mark('skill'); },
    advance(tick) {
      if (state !== 'playing') return;
      if (tick % 900 === 0) depth?.advance(tick / 60);
      if (tick === 1800) mark('thirty');
      if (tick === 3600) mark('minute');
    },
    quit() {
      if (state !== 'playing') return;
      close();
      mark('quit');
      state = 'abandoned';
    },
    finish() {
      if (state !== 'playing') return;
      close();
      state = 'finished';
      mark('finish');
      if (seen.has('active')) {
        mark('engaged');
        if (seen.has('span')) mark('overlap');
      }
    },
    // Capture eligibility on click, before awaiting the clipboard or Worker.
    shareAttempt() {
      if (state !== 'finished') return;
      mark('share');
      return () => mark('copied');
    },
  };
}
