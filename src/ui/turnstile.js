import { isDailyOnlineEnabled, getTurnstileSitekey } from '../core/dailyApi.js';
import { $ } from './dom.js';

export function createTurnstileController(slotId, action, { removeOnReset = false, onInteractiveChange = null } = {}) {
  const st = {
    widgetId: null,
    token: '',
    interactive: false,
    waiters: [],
    pollTimer: null,
  };

  const setInteractive = (flag) => {
    const next = Boolean(flag);
    if (st.interactive === next) return;
    st.interactive = next;
    if (onInteractiveChange) onInteractiveChange(next, st.waiters.length > 0);
  };

  const resolveWaiters = (result) => {
    const list = st.waiters.splice(0);
    for (const w of list) {
      clearTimeout(w.timer);
      w.resolve(result);
    }
  };

  const extendWaiters = (ms) => {
    for (const w of st.waiters) {
      clearTimeout(w.timer);
      w.timer = setTimeout(() => {
        const idx = st.waiters.indexOf(w);
        if (idx >= 0) st.waiters.splice(idx, 1);
        w.resolve({ token: '', cancelled: false });
      }, ms);
    }
  };

  const destroyWidget = () => {
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      try {
        window.turnstile.remove(st.widgetId);
      } catch {
        // ignore removal errors
      }
    }
    st.widgetId = null;
    const slot = $(slotId);
    if (slot) slot.innerHTML = '';
  };

  const ensureRendered = () => {
    const sitekey = getTurnstileSitekey();
    if (!sitekey || !isDailyOnlineEnabled()) return;
    const slot = $(slotId);
    if (!slot) return;

    if (st.widgetId !== null) {
      if (typeof window !== 'undefined' && window.turnstile && !st.token) {
        const existing = window.turnstile.getResponse(st.widgetId);
        if (existing) st.token = existing;
      }
      return;
    }

    const tryRender = () => {
      if (st.widgetId !== null) return true;
      if (typeof window === 'undefined' || !window.turnstile || typeof window.turnstile.render !== 'function') {
        return false;
      }
      st.widgetId = window.turnstile.render(slot, {
        sitekey,
        action,
        theme: 'dark',
        appearance: 'interaction-only',
        callback(tok) {
          st.token = String(tok || '');
          setInteractive(false);
          resolveWaiters({ token: st.token, cancelled: false });
        },
        'before-interactive-callback'() {
          setInteractive(true);
          extendWaiters(90000);
        },
        'after-interactive-callback'() {
          setInteractive(false);
        },
        'expired-callback'() {
          st.token = '';
        },
        'timeout-callback'() {
          st.token = '';
          setInteractive(false);
          resolveWaiters({ token: '', cancelled: false });
        },
        'error-callback'() {
          st.token = '';
          setInteractive(false);
          resolveWaiters({ token: '', cancelled: false });
        },
      });
      return true;
    };

    if (tryRender()) return;
    if (st.pollTimer) return;
    let attempts = 0;
    st.pollTimer = setInterval(() => {
      attempts++;
      if (tryRender() || attempts >= 60) {
        clearInterval(st.pollTimer);
        st.pollTimer = null;
        if (st.widgetId === null) resolveWaiters({ token: '', cancelled: false });
      }
    }, 150);
  };

  const consumeCleanup = () => {
    st.token = '';
    setInteractive(false);
    if (removeOnReset) {
      destroyWidget();
      return;
    }
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      try {
        window.turnstile.reset(st.widgetId);
      } catch {
        // ignore widget reset errors if DOM was detached
      }
    }
  };

  const cancel = () => {
    const hadWaiters = st.waiters.length > 0;
    const wasInteractive = st.interactive;
    st.token = '';
    setInteractive(false);
    if (hadWaiters) resolveWaiters({ token: '', cancelled: true });
    if (removeOnReset && (hadWaiters || wasInteractive)) {
      destroyWidget();
    }
  };

  const acquireToken = () => {
    const sitekey = getTurnstileSitekey();
    if (!sitekey || !isDailyOnlineEnabled()) return Promise.resolve({ token: '', cancelled: false });
    ensureRendered();
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      const current = window.turnstile.getResponse(st.widgetId) || st.token;
      if (current) return Promise.resolve({ token: current, cancelled: false });
    }
    if (st.token) return Promise.resolve({ token: st.token, cancelled: false });
    if (st.interactive && onInteractiveChange) onInteractiveChange(true, true);
    return new Promise((resolve) => {
      const waitMs = st.interactive ? 90000 : 15000;
      const waiter = { resolve, timer: null };
      waiter.timer = setTimeout(() => {
        const idx = st.waiters.indexOf(waiter);
        if (idx >= 0) st.waiters.splice(idx, 1);
        resolve({ token: '', cancelled: false });
      }, waitMs);
      st.waiters.push(waiter);
    });
  };

  return { ensureRendered, consumeCleanup, cancel, acquireToken };
}
