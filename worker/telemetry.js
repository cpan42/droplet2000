// Structured JSON observability logging + Cloudflare Workers Analytics Engine metrics (zero PII / zero secrets).
//
// Analytics Engine dataset (`droplet2000_metrics`) locked field schema:
//   index1  : event name (e.g. 'match_start', 'match_end', 'replay_watch', 'daily_board_view',
//             'daily_submit', 'daily_verified', 'replay_shared', 'replay_viewed', 'share_page_open', 'error')
//   blob1   : event name
//   blob2   : player side ('droplet' | 'fleet' | '')
//   blob3   : mode or route ('daily' | 'custom' | 'challenge' | 'alltime' | 'day' | 'shared' | 'featured' | 'local' | 'coach' | '/api/...')
//   blob4   : rank ('SSS' | 'S' | 'A' | 'B' | 'C' | 'D' | '')
//   blob5   : country (2-letter CF-IPCountry or '')
//   blob6   : detail tag (e.g. 'zh:desktop', 'improved:new', 'reused:daily', 'human', 'bot', error code)
//   blob7   : reason / outcome (e.g. 'ok', 'turnstile_failed', 'rate_limited', 'validation_failed', 'callsign_taken', 'not_found', 'unhandled_error')
//   double1 : primary numeric metric (score, or HTTP status for errors, or entry count)
//   double2 : escaped ships (or verified count)
//   double3 : destroyed ships (or rejected count)
//   double4 : elapsedSec (or request latency / count)
//   double5 : avgDistKm (or secondary numeric)

import { readBoundedJson, isValidSide } from './validate.js';
import { checkRateLimit } from './rateLimit.js';

const MAX_METRICS_BYTES = 4096;
const ALLOWED_CLIENT_EVENTS = new Set(['match_start', 'match_end', 'replay_watch']);
const ALLOWED_MODES = new Set(['daily', 'custom', 'challenge', 'featured', 'shared', 'local', 'coach']);
const ALLOWED_RANKS = new Set(['SSS', 'S', 'A', 'B', 'C', 'D']);
const ALLOWED_LANGS = new Set(['zh', 'en']);
const BOT_UA_RE = /(bot|crawl|spider|slurp|facebookexternalhit|twitterbot|discordbot|telegrambot|slackbot|whatsapp|linkedinbot|micromessenger|bingpreview|embedly|quora|pinterest|preview)/i;

export function getRequestCountry(request) {
  const raw = request?.headers?.get?.('CF-IPCountry') || request?.cf?.country || '';
  const code = String(raw).trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : '';
}

export function isSocialBotRequest(request) {
  const ua = String(request?.headers?.get?.('User-Agent') || '');
  return Boolean(ua && BOT_UA_RE.test(ua));
}

function cleanStr(val, maxLen = 64) {
  return String(val ?? '').slice(0, maxLen);
}

function cleanNum(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function emitStructuredLog(level, event, fields = {}) {
  const payload = {
    level,
    event: cleanStr(event, 48),
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function writeMetricPoint(env, {
  event,
  side = '',
  mode = '',
  rank = '',
  country = '',
  detail = '',
  reason = 'ok',
  score = 0,
  escaped = 0,
  destroyed = 0,
  elapsedSec = 0,
  avgDistKm = 0,
}) {
  const dataset = env?.ANALYTICS;
  if (!dataset || typeof dataset.writeDataPoint !== 'function') return;
  try {
    const ev = cleanStr(event, 48);
    dataset.writeDataPoint({
      indexes: [ev],
      blobs: [
        ev,
        cleanStr(side, 16),
        cleanStr(mode, 48),
        cleanStr(rank, 8),
        cleanStr(country, 8),
        cleanStr(detail, 64),
        cleanStr(reason, 48),
      ],
      doubles: [
        cleanNum(score),
        cleanNum(escaped),
        cleanNum(destroyed),
        cleanNum(elapsedSec),
        cleanNum(avgDistKm),
      ],
    });
  } catch {
    // Telemetry must never break gameplay or API responses
  }
}

export function recordBusinessEvent(env, event, {
  side = '',
  mode = '',
  rank = '',
  country = '',
  detail = '',
  reason = 'ok',
  score = 0,
  escaped = 0,
  destroyed = 0,
  elapsedSec = 0,
  avgDistKm = 0,
  logFields = {},
} = {}) {
  emitStructuredLog('info', event, {
    side: side || undefined,
    mode: mode || undefined,
    rank: rank || undefined,
    country: country || undefined,
    detail: detail || undefined,
    ...logFields,
  });
  writeMetricPoint(env, {
    event,
    side,
    mode,
    rank,
    country,
    detail,
    reason,
    score,
    escaped,
    destroyed,
    elapsedSec,
    avgDistKm,
  });
}

export function recordErrorEvent(env, {
  level = 'warn',
  event = 'api_error',
  route = '',
  status = 400,
  reason = 'error',
  country = '',
  side = '',
  detail = '',
  logFields = {},
} = {}) {
  emitStructuredLog(level, event, {
    route: route || undefined,
    status,
    reason,
    country: country || undefined,
    side: side || undefined,
    detail: detail || undefined,
    ...logFields,
  });
  writeMetricPoint(env, {
    event: 'error',
    side,
    mode: route || event,
    rank: '',
    country,
    detail: detail || event,
    reason,
    score: status,
  });
}

function boundedInt(val, min, max) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, n));
}

// POST /api/metrics — anonymous gameplay lifecycle beacon (online droplet2000.com only)
export async function handleClientMetrics(request, env, ctx, nowMs = Date.now()) {
  const country = getRequestCountry(request);
  if (env.DB) {
    const rl = await checkRateLimit(env.DB, ctx, request, env, {
      limitPerMin: 60,
      scope: 'metrics',
      nowMs,
    });
    if (!rl.allowed) {
      recordErrorEvent(env, {
        level: 'warn',
        event: 'rate_limited',
        route: '/api/metrics',
        status: 429,
        reason: 'rate_limited',
        country,
        detail: 'metrics',
      });
      return new Response(null, { status: 429, headers: { 'Cache-Control': 'no-store' } });
    }
  }

  const parsed = await readBoundedJson(request, MAX_METRICS_BYTES);
  if (!parsed.ok || !parsed.data || typeof parsed.data !== 'object') {
    return new Response(null, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const b = parsed.data;
  const event = String(b.event || '');
  if (!ALLOWED_CLIENT_EVENTS.has(event)) {
    return new Response(null, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const side = isValidSide(b.side) ? b.side : '';
  const mode = ALLOWED_MODES.has(b.mode) ? b.mode : 'custom';
  const lang = ALLOWED_LANGS.has(b.lang) ? b.lang : 'en';
  const device = b.mobile ? 'mobile' : 'desktop';
  const detail = `${lang}:${device}`;

  if (event === 'match_end') {
    const rank = ALLOWED_RANKS.has(b.rank) ? b.rank : '';
    const score = boundedInt(b.score, 0, 200_000);
    const destroyed = boundedInt(b.destroyed, 0, 2000);
    const escaped = boundedInt(b.escaped, 0, 2000);
    const elapsedSec = boundedInt(b.elapsedSec, 0, 3600);
    const avgDistKm = boundedInt(b.avgDistKm, 0, 10_000);

    recordBusinessEvent(env, 'match_end', {
      side,
      mode,
      rank,
      country,
      detail,
      score,
      escaped,
      destroyed,
      elapsedSec,
      avgDistKm,
      logFields: { score, destroyed, escaped, elapsedSec, avgDistKm, lang, device },
    });
  } else {
    recordBusinessEvent(env, event, {
      side,
      mode,
      country,
      detail,
      logFields: { lang, device },
    });
  }

  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
