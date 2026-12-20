// Pure validation, UTC daily key/seed helpers, bounded body reader, and Web Crypto utilities.
// Shared cleanly between Cloudflare Workers runtime and Node.js unit tests (zero external deps).

export const ENGINE_VER = 'V5.6';
export const MAX_SUBMIT_BYTES = 24 * 1024;
export const MAX_ACTIONS = 1500;
export const MIN_ELAPSED_SEC = 60;
export const MAX_ELAPSED_SEC = 900;
export const GRACE_WINDOW_MS = 15 * 60 * 1000;
export const TOTAL_SHIPS = 2000;

const VALID_RANKS = new Set(['SSS', 'S', 'A', 'B', 'C', 'D']);
const VALID_SIDES = new Set(['droplet', 'fleet']);

export function utcDateKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function prevUtcDateKey(nowMs = Date.now()) {
  return utcDateKey(nowMs - 86_400_000);
}

export function nextUtcResetMs(nowMs = Date.now()) {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

export function dailySeedFromKey(dayKey) {
  return `D-${dayKey.replace(/-/g, '')}`;
}

export function isValidDayKey(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isAllowedSubmitDay(dayKey, nowMs = Date.now()) {
  if (!isValidDayKey(dayKey)) return false;
  const today = utcDateKey(nowMs);
  if (dayKey === today) return true;
  const d = new Date(nowMs);
  const msSinceMidnight =
    d.getUTCHours() * 3_600_000 +
    d.getUTCMinutes() * 60_000 +
    d.getUTCSeconds() * 1000 +
    d.getUTCMilliseconds();
  return msSinceMidnight <= GRACE_WINDOW_MS && dayKey === prevUtcDateKey(nowMs);
}

export function isValidSide(side) {
  return VALID_SIDES.has(side);
}

export function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 16) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$/.test(cleaned)) return '';
  if (!/[A-Za-z0-9]/.test(cleaned)) return '';
  return cleaned;
}

export function validatePlayerToken(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length < 16 || trimmed.length > 128) return '';
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) return '';
  return trimmed;
}

function decodeBase64UrlUtf8(b64) {
  if (typeof b64 !== 'string' || !b64 || !/^[A-Za-z0-9_-]+$/.test(b64)) {
    throw new Error('Invalid base64url encoding');
  }
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function isNonNegInt(n) {
  return Number.isInteger(n) && n >= 0;
}

export function decodeAndValidateDdr1(ddr1, { expectedSeed = '', expectedSide = '' } = {}) {
  if (typeof ddr1 !== 'string' || !ddr1.startsWith('DDR1:')) {
    return { ok: false, error: 'replayDdr1 must start with DDR1:' };
  }
  if (ddr1.length > MAX_SUBMIT_BYTES) {
    return { ok: false, error: 'replayDdr1 exceeds size limit' };
  }

  let payload;
  try {
    const jsonStr = decodeBase64UrlUtf8(ddr1.slice(5));
    payload = JSON.parse(jsonStr);
  } catch {
    return { ok: false, error: 'Malformed DDR1 payload' };
  }

  if (!payload || typeof payload !== 'object' || payload.v !== 1) {
    return { ok: false, error: 'Unsupported replay version' };
  }

  // Only a reviewed archive may specify the legacy HUD simulation.
  if (expectedSeed && payload.hud4 !== undefined) {
    return { ok: false, error: 'Archived replay cannot be submitted' };
  }
  const seed = String(payload.s || '').trim().toUpperCase().slice(0, 16);
  if (!/^[A-Z0-9_-]{2,16}$/.test(seed)) {
    return { ok: false, error: 'Invalid seed in replay' };
  }
  if (expectedSeed && seed !== expectedSeed) {
    return { ok: false, error: `Seed mismatch: expected ${expectedSeed}, got ${seed}` };
  }

  const side = payload.p === 'f' ? 'fleet' : payload.p === 'd' ? 'droplet' : '';
  if (!side) {
    return { ok: false, error: 'Invalid player side in replay' };
  }
  if (expectedSide && side !== expectedSide) {
    return { ok: false, error: 'Player side mismatch in replay' };
  }

  const diff = payload.d || 'n';
  if (diff !== 'n') {
    return { ok: false, error: 'Daily Battle requires standard difficulty' };
  }

  const actions = payload.ac;
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > MAX_ACTIONS) {
    return { ok: false, error: `Action count must be between 1 and ${MAX_ACTIONS}` };
  }

  let prevTick = -1;
  for (let i = 0; i < actions.length; i++) {
    const act = actions[i];
    if (!Array.isArray(act) || act.length < 2) {
      return { ok: false, error: 'Malformed action entry' };
    }
    const tick = act[0];
    const code = act[1];
    if (!isNonNegInt(tick) || tick < prevTick || tick > MAX_ELAPSED_SEC * 60 + 600) {
      return { ok: false, error: 'Invalid action tick order or range' };
    }
    if (typeof code !== 'string' || code.length !== 1) {
      return { ok: false, error: 'Invalid action code' };
    }
    prevTick = tick;
  }

  const sm = payload.sm;
  if (!sm || typeof sm !== 'object') {
    return { ok: false, error: 'Missing replay summary' };
  }

  const destroyed = Number(sm.destroyed);
  const escaped = Number(sm.escaped);
  const overGEscaped = sm.overGEscaped === undefined ? 0 : Number(sm.overGEscaped);
  const score = Number(sm.score);
  const elapsedSec = Number(sm.elapsedSec);
  const avgDistKm = sm.avgDistPerKill === undefined ? 0 : Number(sm.avgDistPerKill);
  const exactTicks = Number(payload.k) || elapsedSec * 60;
  const rank = String(sm.rank || '');

  if (!VALID_RANKS.has(rank)) {
    return { ok: false, error: 'Invalid rank' };
  }
  if (!isNonNegInt(destroyed) || !isNonNegInt(escaped) || !isNonNegInt(overGEscaped)) {
    return { ok: false, error: 'Ship counts must be non-negative integers' };
  }
  if (destroyed + escaped + overGEscaped !== TOTAL_SHIPS) {
    return { ok: false, error: `Ship conservation violated (sum=${destroyed + escaped + overGEscaped})` };
  }
  if (!isNonNegInt(score) || score > 200_000) {
    return { ok: false, error: 'Invalid score' };
  }
  if (!isNonNegInt(elapsedSec) || elapsedSec < MIN_ELAPSED_SEC || elapsedSec > MAX_ELAPSED_SEC) {
    return { ok: false, error: `Elapsed seconds must be within ${MIN_ELAPSED_SEC}..${MAX_ELAPSED_SEC}` };
  }
  if (!isNonNegInt(avgDistKm) || avgDistKm > 10_000) {
    return { ok: false, error: 'Invalid avgDistPerKill' };
  }
  if (!isNonNegInt(exactTicks) || exactTicks < MIN_ELAPSED_SEC * 60 || exactTicks > MAX_ELAPSED_SEC * 60 + 600) {
    return { ok: false, error: 'Invalid exactTicks' };
  }

  return {
    ok: true,
    summary: {
      seed,
      playerSide: side,
      rank,
      score,
      destroyed,
      escaped,
      overGEscaped,
      avgDistKm,
      elapsedSec,
      exactTicks,
      actionCount: actions.length,
    },
  };
}

const SHARE_CODE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function generateShareCode(len = 8) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += SHARE_CODE_ALPHABET[bytes[i] % SHARE_CODE_ALPHABET.length];
  }
  return out;
}

export function isValidShareCode(code) {
  return typeof code === 'string' && /^[A-Za-z0-9_-]{6,32}$/.test(code);
}

export function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Returns true if `candidate` strictly beats `existing` under the side's ranking rules.
export function isBetterEntry(candidate, existing, side) {
  if (!existing) return true;
  if (side === 'droplet') {
    if (candidate.escaped !== existing.escaped) return candidate.escaped < existing.escaped;
    if (candidate.score !== existing.score) return candidate.score > existing.score;
    if (candidate.avgDistKm !== existing.avgDistKm) return candidate.avgDistKm < existing.avgDistKm;
    return candidate.elapsedSec < existing.elapsedSec;
  }
  // fleet
  if (candidate.escaped !== existing.escaped) return candidate.escaped > existing.escaped;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  return candidate.elapsedSec < existing.elapsedSec;
}

export async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function timingSafeEqualStrings(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false;
  const enc = new TextEncoder();
  const [h1, h2] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(h1, h2);
  }
  const b1 = new Uint8Array(h1);
  const b2 = new Uint8Array(h2);
  let diff = 0;
  for (let i = 0; i < b1.length; i++) diff |= b1[i] ^ b2[i];
  return diff === 0;
}

// Bounded streaming JSON body reader — protects Worker 128 MB memory limit against oversized payloads.
export async function readBoundedJson(request, maxBytes = MAX_SUBMIT_BYTES) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    return { ok: false, status: 413, error: 'Payload too large' };
  }
  if (!request.body) {
    return { ok: false, status: 400, error: 'Empty request body' };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: 'Payload too large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body' };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(merged);
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body' };
  }
}
