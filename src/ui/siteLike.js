import { isDailyOnlineEnabled, isPrivacyOptOutEnabled } from '../core/dailyApi.js';
import { platform } from '../core/platform.js';

export function initSiteLike(t, acquisition) {
  if (!isDailyOnlineEnabled()) return () => {};
  const button = document.getElementById('btn-site-like');
  const count = document.getElementById('site-like-count');
  const note = document.getElementById('site-like-note');
  const key = 'dd_site_like_v1';
  // Before confirmation store the retry token. After success only the count is needed.
  const saved = platform.getStorage(key);
  let liked = Number.isSafeInteger(saved);
  let total = liked ? saved : null;
  let pending = false;
  let message = '';
  let hideTimer;
  let pollTimer;
  let inView = false;

  function render() {
    const label = t.t(liked ? 'siteLiked' : 'siteLike');
    const value = total === null ? '–' : total.toLocaleString(t.lang);
    count.textContent = value;
    button.disabled = liked || pending;
    button.setAttribute('aria-busy', String(pending));
    button.classList.toggle('liked', liked);
    button.title = label;
    button.setAttribute('aria-label', label + ' · ' + value);
    note.textContent = message ? t.t(message) : '';
  }

  function notify(key) {
    message = key;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { message = ''; render(); }, 2800);
  }

  async function request(options) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('/api/likes', { ...options, signal: controller.signal });
      if (!response.ok) throw new Error('Site likes unavailable');
      const data = await response.json();
      if (!Number.isSafeInteger(data.total) || data.total < 0) throw new Error('Invalid site likes');
      // A delayed poll must never reverse a confirmed like.
      total = Math.max(total ?? 0, data.total);
    } finally {
      clearTimeout(timeout);
    }
  }

  async function refresh() {
    try {
      await request();
      render();
    } catch { /* Retain the last known total until the next poll. */ }
  }
  function syncPolling() {
    clearInterval(pollTimer);
    if (inView && !document.hidden) {
      refresh();
      pollTimer = setInterval(refresh, 15000);
    }
  }

  function getToken() {
    const current = platform.getStorage(key);
    if (Number.isSafeInteger(current)) {
      liked = true;
      total = Math.max(total ?? 0, current);
      return null;
    }
    if (typeof current === 'string' && /^[a-f0-9]{32}$/.test(current)) return current;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    platform.setStorage(key, token);
    return platform.getStorage(key) === token ? token : null;
  }

  button.addEventListener('click', async () => {
    if (pending || liked) return;
    message = '';
    pending = true;
    render();
    try {
      // Serialize first-time token creation across simultaneous tabs.
      const token = navigator.locks ? await navigator.locks.request(key, getToken) : getToken();
      if (!token) {
        if (!liked) notify('siteLikeStorage');
        return;
      }
      await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, visit: acquisition?.current(), metrics: !isPrivacyOptOutEnabled(), lang: t.lang, mobile: window.innerWidth <= 680 }),
      });
      // A retry can confirm an earlier successful write whose response was lost.
      if (!liked) notify('siteLikeThanks');
      liked = true;
      platform.setStorage(key, total);
    } catch {
      if (!liked) notify('siteLikeError');
    } finally {
      pending = false;
      render();
    }
  });
  window.addEventListener('storage', event => {
    if (event.key !== key) return;
    const confirmed = platform.getStorage(key);
    if (Number.isSafeInteger(confirmed)) {
      liked = true;
      total = Math.max(total ?? 0, confirmed);
      render();
    }
  });
  document.addEventListener('visibilitychange', syncPolling);
  button.parentElement.classList.remove('hidden');
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPolling();
    }).observe(button);
  } else {
    const title = document.getElementById('title-overlay');
    const checkTitle = () => {
      inView = !title.classList.contains('hidden');
      syncPolling();
    };
    new MutationObserver(checkTitle).observe(title, { attributes: true, attributeFilter: ['class'] });
    checkTitle();
  }
  render();
  return render;
}
