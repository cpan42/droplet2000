// Thin same-origin API client for Daily Battle (droplet2000.com).
// Automatically disabled (zero network calls) in offline standalone dist/index.html builds!

export const DAILY_ENGINE_VER = 'V4.8';
const DAILY_TOKEN_KEY = 'dd_daily_token_v1';
const DAILY_NICK_KEY = 'dd_daily_nick_v1';

export function isDailyOnlineEnabled() {
  return Boolean(typeof window !== 'undefined' && window.__DROPLET_ONLINE__ === true);
}

function generateSecureToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16);
    crypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getDailyPlayerToken(platform) {
  let tok = platform.getStorage(DAILY_TOKEN_KEY, '');
  if (typeof tok !== 'string' || tok.length < 16) {
    tok = generateSecureToken();
    platform.setStorage(DAILY_TOKEN_KEY, tok);
  }
  return tok;
}

export function getSavedDailyNickname(platform) {
  const val = platform.getStorage(DAILY_NICK_KEY, '');
  return typeof val === 'string' ? val : '';
}

export function setSavedDailyNickname(platform, name) {
  platform.setStorage(DAILY_NICK_KEY, String(name || '').trim().slice(0, 16));
}

export async function fetchDailyBoard(platform, { day, side }) {
  if (!isDailyOnlineEnabled()) return { offline: true };
  const token = getDailyPlayerToken(platform);
  const qs = new URLSearchParams({ day, side, token });
  const res = await fetch(`/api/daily?${qs.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function submitDailyScore(platform, { dailyKey, playerSide, nickname, replayDdr1 }) {
  if (!isDailyOnlineEnabled()) {
    throw new Error('Offline mode');
  }
  const playerToken = getDailyPlayerToken(platform);
  setSavedDailyNickname(platform, nickname);
  const res = await fetch('/api/daily/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      engineVer: DAILY_ENGINE_VER,
      dailyKey,
      playerSide,
      nickname,
      playerToken,
      replayDdr1,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function fetchDailyReplay(id) {
  if (!isDailyOnlineEnabled()) {
    throw new Error('Offline mode');
  }
  const res = await fetch(`/api/daily/replay/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}
