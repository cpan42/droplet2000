import { sendGameplayMetric } from './dailyApi.js';

// Per visible homepage load, anchored to its original acquisition minute.
// The flag says only whether this browser has started a formal game before.
export function createFirstMatch(store, current) {
  const key = 'dd_started_v1';
  let cohort, side, state = 'idle';
  const seen = new Set();

  function mark(stage) {
    const visit = current();
    if (!visit || !cohort || seen.has(stage)) return;
    seen.add(stage);
    sendGameplayMetric({ event: 'first_match', stage, cohort, side, visit });
  }

  return {
    open() {
      if (!current() || cohort) return;
      const played = store.getStorage(key, false) === true;
      cohort = played ? 'returning' : store.setStorage(key, false) ? 'new' : 'unknown';
      mark('home');
    },
    start(faction) {
      if (!current() || !cohort) return;
      if (state !== 'idle') {
        if (state === 'playing') mark('restart');
        if (state === 'finished') mark('again');
        state = 'later';
        return;
      }
      side = faction;
      state = 'playing';
      if (cohort === 'new') store.setStorage(key, true);
      mark('start');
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
      if (tick === 1800) mark('thirty');
      if (tick === 3600) mark('minute');
    },
    quit() {
      if (state !== 'playing') return;
      mark('quit');
      state = 'abandoned';
    },
    finish() {
      if (state !== 'playing') return;
      state = 'finished';
      mark('finish');
      if (seen.has('active')) mark('engaged');
    },
    // Capture eligibility on click, before awaiting the clipboard or Worker.
    shareAttempt() {
      if (state !== 'finished') return;
      mark('share');
      return () => mark('copied');
    },
  };
}
