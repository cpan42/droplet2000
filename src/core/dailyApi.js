import { createTimeline } from './timeline.js';
// Thin same-origin API client for Daily Battle & Hall of Fame (droplet2000.com).
// Automatically disabled (zero network calls) in offline standalone dist/index.html builds!

import { ENGINE_VER } from './world.js';

export const DAILY_ENGINE_VER = ENGINE_VER;
const DAILY_TOKEN_KEY = 'dd_daily_token_v1';
const DAILY_NICK_KEY = 'dd_daily_nick_v1';
const DAILY_NICK_AUTO_KEY = 'dd_daily_nick_auto_v1';

// Use the English editions' names. Long names use the family name so
// the three-digit number fits the same 16-character limit as custom callsigns.
export const CALLSIGN_PROFILES = {
  LuoJi: ['Luo Ji', '罗辑 · 面壁者', 'Wallfacer'],
  Tyler: ['Frederick Tyler', '泰勒 · 面壁者', 'Wallfacer'],
  ReyDiaz: ['Manuel Rey Diaz', '雷迪亚兹 · 面壁者', 'Wallfacer'],
  BillHines: ['Bill Hines', '希恩斯 · 面壁者', 'Wallfacer'],
  Dongfang: ['Dongfang Yanxu', '东方延绪 · 自然选择号舰长', 'Captain of Natural Selection'],
  ChuYan: ['Chu Yan', '褚岩 · 蓝色空间号舰长', 'Captain of Blue Space'],
  NeilScott: ['Neil Scott', '「青铜时代」号舰长', 'Captain of Bronze Age'],
  Morovich: ['Joseph Morovich', '「万有引力」号舰长', 'Captain of Gravity'],
  ZhangBeihai: ['Zhang Beihai', '章北海 · 太空军', 'Space Force'],
  ChangWeisi: ['Chang Weisi', '常伟思 · 太空军将领', 'Space Force commander'],
  DingYi: ['Ding Yi', '丁仪 · 物理学家', 'Physicist'],
  GuanYifan: ['Guan Yifan', '关一帆 · 宇宙学家', 'Cosmologist'],
  Yamasuki: ['Keiko Yamasuki', '山杉惠子 · 脑科学家', 'Neuroscientist'],
  BiYunfeng: ['Bi Yunfeng', '毕云峰 · 星环集团', 'Halo Group'],
  CaoBin: ['Cao Bin', '曹彬 · 物理学家', 'Physicist'],
  BaiIce: ['Bai Ice', '白 Ice · 物理学家', 'Physicist'],
  YangDong: ['Yang Dong', '杨冬 · 物理学家', 'Physicist'],
  ThomasWade: ['Thomas Wade', '维德 · 战略情报局局长', 'PIA director'],
  YunTianming: ['Yun Tianming', '云天明 · 阶梯计划', 'Staircase Project'],
  ChengXin: ['Cheng Xin', '程心 · 航天工程师', 'Aerospace engineer'],
  ShiQiang: ['Shi Qiang', '史强 · 刑警', 'Detective'],
  YeWenjie: ['Ye Wenjie', '叶文洁 · 天体物理学家', 'Astrophysicist'],
  WangMiao: ['Wang Miao', '汪淼 · 纳米材料专家', 'Nanomaterials researcher'],
};
export const THREE_BODY_CALLSIGNS = Object.keys(CALLSIGN_PROFILES);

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
  const previous = avoidName.split('-')[0].toLowerCase();
  const names = THREE_BODY_CALLSIGNS.filter(name => name.toLowerCase() !== previous);
  const base = names[randomInt(0, names.length - 1)];
  return base + '-' + String(randomInt(1, 999)).padStart(3, '0');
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

function arenaFetch(url, options) {
  return fetch(url, { ...options, signal: AbortSignal.timeout?.(12000) });
}

export async function needsTurnstile() {
  const res = await arenaFetch('/api/daily/config', { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return (await res.json()).turnstileEnabled !== false;
}

// Opening the archive must not create a new leaderboard identity or count a board view.
export async function fetchArenaHonor(platform) {
  if (!isDailyOnlineEnabled()) return null;
  const token = platform.getStorage(DAILY_TOKEN_KEY, '');
  if (!token) return null;
  const res = await arenaFetch('/api/daily?' + new URLSearchParams({ mode: 'honor', token }));
  return res.ok ? (await res.json()).arenaHonorAt : null;
}

export async function fetchDailyBoard(platform, { day, side, mode = 'day' }) {
  if (!isDailyOnlineEnabled()) return { offline: true };
  const token = getDailyPlayerToken(platform);
  const params = mode === 'alltime' ? { mode: 'alltime', side, token } : { day, side, token };
  const qs = new URLSearchParams(params);
  const res = await arenaFetch(`/api/daily?${qs.toString()}`, {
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
  const res = await arenaFetch('/api/daily/submit', {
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
  const res = await arenaFetch(`/api/daily/replay/${encodeURIComponent(id)}`, {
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
  const res = await arenaFetch('/api/replays/share', {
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
  const res = await arenaFetch(`/api/replays/${encodeURIComponent(code)}`, {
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
    if (typeof window !== 'undefined' && window.__DROPLET_NO_METRICS__) return true;
    if (typeof window !== 'undefined' && String(window.doNotTrack ?? '').trim() === '1') {
      return true;
    }
  } catch {}
  return false;
}

// BEGIN site metrics transport
// One transport for existing counters and optional sequence blocks. Never retry
// counters. A missing block leaves a visible gap in the session sequence.
const pendingMetrics = [];
let metricsTimer;
const allowedMetrics = () => isDailyOnlineEnabled() && !isPrivacyOptOutEnabled();
export const timeline = createTimeline(allowedMetrics, flushMetrics,
  () => sendGameplayMetric({ event:'journey', key:'session:match_id' }));

export function discardExperience() {
  timeline.discardExperience();
  for (let i = pendingMetrics.length - 1; i >= 0; i--) {
    if (pendingMetrics[i].event === 'experience') pendingMetrics.splice(i, 1);
  }
}

export function flushMetrics() {
  clearTimeout(metricsTimer);
  metricsTimer = undefined;
  let trace = timeline.take();
  // Keep the opening row and its denominator in one beacon, even when a
  // burst of input before the first flush would split the envelope.
  if (trace?.seq === 1 && JSON.stringify([pendingMetrics, trace]).length > 3900) {
    const i = pendingMetrics.findIndex(item => item.event === 'title_view');
    if (i >= 0) {
      const [title] = pendingMetrics.splice(i, 1);
      transmitMetric({ ...title, trace:{ ...trace, rows:[trace.rows.shift()] } });
      trace.seq++;
      if (!trace.rows.length) trace = undefined;
    }
  }
  // Payloads are bounded ASCII enums, numbers and UUIDs. Split before 4 KiB.
  while (pendingMetrics.length) {
    let n = Math.min(pendingMetrics.length, 8);
    while (n > 1 && JSON.stringify(pendingMetrics.slice(0, n)).length > 3950) n--;
    const items = pendingMetrics.splice(0, n);
    const body = items.length === 1 ? items[0] : { event: 'batch', items };
    if (trace && !pendingMetrics.length && JSON.stringify([body, trace]).length < 3950) {
      return transmitMetric({ ...body, trace });
    }
    transmitMetric(body);
  }
  if (trace) transmitMetric({ event: 'timeline', trace });
}

export function sendGameplayMetric(payload) {
  if (!allowedMetrics() || !payload) return;
  pendingMetrics.push(payload);
  if (pendingMetrics.length >= 8) return flushMetrics();
  if (pendingMetrics.length === 1) {
    if (typeof document !== 'undefined' && document.hidden) queueMicrotask(flushMetrics);
    else metricsTimer = setTimeout(flushMetrics, 800);
  }
}

export function transmitMetric(payload) {
  if (!isDailyOnlineEnabled() || isPrivacyOptOutEnabled() || !payload || typeof payload !== 'object') return;
  try {
    const body = JSON.stringify({ ...payload, build: window.__DROPLET_BUILD__ });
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
// END site metrics transport
