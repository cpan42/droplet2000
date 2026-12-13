// Thin same-origin API client for Daily Battle & Hall of Fame (droplet2000.com).
// Automatically disabled (zero network calls) in offline standalone dist/index.html builds!

export const DAILY_ENGINE_VER = 'V4.8';
const DAILY_TOKEN_KEY = 'dd_daily_token_v1';
const DAILY_NICK_KEY = 'dd_daily_nick_v1';
const DAILY_NICK_AUTO_KEY = 'dd_daily_nick_auto_v1';

// Official English Three-Body character callsigns (<= 11 chars so Name-NNN always stays <= 15 chars).
const THREE_BODY_CALLSIGNS = [
  'Singer',
  'YunTianming',
  'LuoJi',
  'ZhangBeihai',
  'DingYi',
  'ShiQiang',
  'YeWenjie',
  'WangMiao',
  'ChengXin',
  'ThomasWade',
  'Sophon',
  'Dongfang',
  'ChangWeisi',
  'GuanYifan',
  'ReyDiaz',
  'BillHines',
  'MikeEvans',
  'ChuYan',
  'AiAA',
  'FredTaylor',
];

export function isDailyOnlineEnabled() {
  return Boolean(typeof window !== 'undefined' && window.__DROPLET_ONLINE__ === true);
}

export function getTurnstileSitekey() {
  if (typeof window === 'undefined') return '';
  const k = window.__DROPLET_TURNSTILE_SITEKEY__;
  return typeof k === 'string' ? k.trim() : '';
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

function randomInt(min, max) {
  const span = max - min + 1;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return min + (arr[0] % span);
  }
  return min + Math.floor(Math.random() * span);
}

export function sanitizeClientCallsign(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 16) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$/.test(cleaned)) return '';
  if (!/[A-Za-z0-9]/.test(cleaned)) return '';
  return cleaned;
}

export function generateDailyCallsign(avoidName = '') {
  for (let i = 0; i < 6; i++) {
    const base = THREE_BODY_CALLSIGNS[randomInt(0, THREE_BODY_CALLSIGNS.length - 1)];
    const num = randomInt(10, 999);
    const candidate = `${base}-${num}`;
    if (candidate.toLowerCase() !== String(avoidName || '').toLowerCase()) {
      return candidate;
    }
  }
  return `Singer-${randomInt(10, 999)}`;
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
  return sanitizeClientCallsign(typeof val === 'string' ? val : '');
}

export function isAutoDailyNickname(platform) {
  return Boolean(platform.getStorage(DAILY_NICK_AUTO_KEY, true));
}

export function setSavedDailyNickname(platform, name, isAuto = false) {
  const clean = sanitizeClientCallsign(name);
  if (!clean) return '';
  platform.setStorage(DAILY_NICK_KEY, clean);
  platform.setStorage(DAILY_NICK_AUTO_KEY, Boolean(isAuto));
  return clean;
}

export function getOrCreateDailyNickname(platform) {
  const existing = getSavedDailyNickname(platform);
  if (existing) return existing;
  const fresh = generateDailyCallsign();
  return setSavedDailyNickname(platform, fresh, true);
}

export function rollNewDailyNickname(platform) {
  const cur = getSavedDailyNickname(platform);
  const fresh = generateDailyCallsign(cur);
  return setSavedDailyNickname(platform, fresh, true);
}

// Opening the archive must not create a new leaderboard identity or count a board view.
export async function fetchArenaHonor(platform) {
  if (!isDailyOnlineEnabled()) return null;
  const token = platform.getStorage(DAILY_TOKEN_KEY, '');
  if (!token) return null;
  const res = await fetch('/api/daily?' + new URLSearchParams({ mode: 'honor', token }));
  return res.ok ? (await res.json()).arenaHonorAt : null;
}

export async function fetchDailyBoard(platform, { day, side, mode = 'day' }) {
  if (!isDailyOnlineEnabled()) return { offline: true };
  const token = getDailyPlayerToken(platform);
  const params = mode === 'alltime' ? { mode: 'alltime', side, token } : { day, side, token };
  const qs = new URLSearchParams(params);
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

export async function submitDailyScore(
  platform,
  { dailyKey, playerSide, nickname, autoNickname = false, replayDdr1, turnstileToken = '' }
) {
  if (!isDailyOnlineEnabled()) {
    throw new Error('Offline mode');
  }
  const playerToken = getDailyPlayerToken(platform);
  const res = await fetch('/api/daily/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      engineVer: DAILY_ENGINE_VER,
      dailyKey,
      playerSide,
      nickname,
      autoNickname: Boolean(autoNickname),
      playerToken,
      replayDdr1,
      'cf-turnstile-response': turnstileToken || '',
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.code = data?.code || '';
    err.status = res.status;
    throw err;
  }
  const finalNick = data.claimedNickname || data.entry?.nickname || nickname;
  setSavedDailyNickname(platform, finalNick, Boolean(autoNickname));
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

export function buildShareShortUrl(shareCode) {
  const path = `/r/${encodeURIComponent(shareCode)}`;
  if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export async function shareReplayOnline(platform, { replayDdr1, nickname = '' }) {
  if (!isDailyOnlineEnabled()) {
    throw new Error('Offline mode');
  }
  const res = await fetch('/api/replays/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      engineVer: DAILY_ENGINE_VER,
      replayDdr1,
      nickname: nickname || getOrCreateDailyNickname(platform),
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.shareCode) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.code = data?.code || '';
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchSharedReplayByCode(code) {
  if (!isDailyOnlineEnabled()) {
    throw new Error('Offline mode');
  }
  const res = await fetch(`/api/replays/${encodeURIComponent(code)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.replayDdr1) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function isPrivacyOptOutEnabled() {
  try {
    if (typeof navigator !== 'undefined') {
      if (navigator.globalPrivacyControl === true) return true;
      const dnt = String(navigator.doNotTrack ?? '').trim();
      if (dnt === '1' || dnt === 'yes') return true;
    }
    if (typeof window !== 'undefined' && String(window.doNotTrack ?? '').trim() === '1') {
      return true;
    }
  } catch {}
  return false;
}

export function sendGameplayMetric(payload) {
  if (!isDailyOnlineEnabled() || isPrivacyOptOutEnabled() || !payload || typeof payload !== 'object') return;
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && typeof Blob !== 'undefined') {
      const ok = navigator.sendBeacon('/api/metrics', new Blob([body], { type: 'application/json' }));
      if (ok) return;
    }
    if (typeof fetch === 'function') {
      fetch('/api/metrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Telemetry is strictly fire-and-forget and never affects gameplay
  }
}
