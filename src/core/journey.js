// A page load, not a visitor ID. No timer runs on a hidden document. A later
// checkpoint replaces the last histogram contribution in the arrival minute.
import { timeline, isDailyOnlineEnabled, isPrivacyOptOutEnabled, sendGameplayMetric } from './dailyApi.js';

export function observeVisit(store) {
  const enabled = () => isDailyOnlineEnabled() && !isPrivacyOptOutEnabled();
  let origin;
  const deferred = new Set();
  const seen = new Set();
  let since = null, elapsed = 0, last, timer, played = false;
  function signal(key, once = true) {
    if (!enabled() || (once && seen.has(key))) return;
    if (origin == null) { deferred.add(key); return; }
    if (once) seen.add(key);
    if (key.startsWith('fault:')) timeline.record('fault', 0, key.slice(6));
    sendGameplayMetric({ event: 'journey', key, minute: origin });
  }
  function save() {
    if (since === null || Date.now() / 60000 - origin >= 1440) return;
    const now = performance.now();
    elapsed += now - since;
    since = now;
    const seconds = elapsed / 1000;
    const bin = [5,10,20,30,45,60,90,120,150,180,210,240,270,300,360,420,480,600,900,1200,1800,2700,3600,7200]
      .filter(n => seconds >= n).length;
    const next = (played ? 'play' : 'browse') + ':' + bin;
    if (enabled() && last !== next) {
      sendGameplayMetric({ event: 'dwell', minute: origin, last, next });
      last = next;
    }
  }
  function pause() {
    clearTimeout(timer);
    save();
    since = null;
  }
  function resume() {
    if (document.hidden || since !== null || !enabled()) return;
    since = performance.now();
    origin ??= Math.floor(Date.now() / 60000);
    signal('visible');
    for (const key of deferred) signal(key);
    deferred.clear();
    const checkpoint = () => {
      save();
      timer = setTimeout(checkpoint, 300000);
    };
    timer = setTimeout(checkpoint, 60000);
  }
  if (enabled() && window.addEventListener) {
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    window.addEventListener('error', () => signal('fault:script'));
    window.addEventListener('unhandledrejection', () => signal('fault:promise'));
    resume();
  }
  function ready() {
    const ms = performance.now();
    signal('boot:' + (ms < 1000 ? 'fast' : ms < 3000 ? 'medium' : 'slow'));
  }

  function play() {
    if (!enabled()) return;
    if (!played) {
      played = true;
      if (last) save();
    }
    // First observed play since instrumentation. Return on the exact UTC day.
    const minute = Math.floor(Date.now() / 60000);
    const key = 'dd_retention_v1';
    const entry = store.getStorage(key);
    const start = entry?.start ?? minute;
    const day = Math.floor(minute / 1440) - Math.floor(start / 1440);
    if (![0,1,7].includes(day) || entry?.day >= day) return;
    if (store.setStorage(key, { start, day })) {
      sendGameplayMetric({ event: 'retention', start, day });
    }
  }
  return { signal, play, ready };
}
