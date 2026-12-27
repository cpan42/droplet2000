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

import { ENGINE_VER, readBoundedJson, isValidSide, utcDateKey } from './validate.js';
import { recordPlayer } from './players.js';
import { timelineCountry, timelineStatement } from './timeline.js';
import { externalSite, normalizeSource, promotionChannel } from '../src/core/attribution.js';
import { checkRateLimit } from './rateLimit.js';

const MAX_METRICS_BYTES = 4096;
const ALLOWED_CLIENT_EVENTS = new Set(['match_start', 'match_end', 'replay_watch', 'ui_action', 'title_view', 'share_success', 'first_match', 'journey', 'retention', 'dwell', 'quality', 'depth', 'experience']);
const ALLOWED_UI_ACTIONS = new Set([
  'manual_open',
  'onboarding_start',
  'onboarding_done',
  'onboarding_skip',
  'daily_modal_open',
  'daily_alltime_tab',
  'my_battles_open',
  'ai_coach_same_seed',
  'replay_challenge',
  'lang_toggle',
  'audio_toggle',
  'pause_open',
  'match_restart',
  'match_quit',
  'export_png',
  'copy_summary',
  'replay_import',
  'about_open',
  'github_click',
  'flight_log_open',
]);
const ALLOWED_MODES = new Set(['daily', 'practice', 'custom', 'challenge', 'featured', 'shared', 'local', 'coach']);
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

function buildMetricUpsertStmt(db, day, metric, dim, cnt = 1, sum1 = 0, sum2 = 0, sum3 = 0) {
  return db
    .prepare(
      `INSERT INTO metrics_daily (day, metric, dim, cnt, sum1, sum2, sum3)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(day, metric, dim) DO UPDATE SET
         cnt = cnt + excluded.cnt,
         sum1 = sum1 + excluded.sum1,
         sum2 = sum2 + excluded.sum2,
         sum3 = sum3 + excluded.sum3`
    )
    .bind(
      day,
      cleanStr(metric, 32),
      cleanStr(dim || 'all', 48),
      Math.max(0, Math.round(cleanNum(cnt))),
      Math.round(cleanNum(sum1)),
      Math.round(cleanNum(sum2)),
      Math.round(cleanNum(sum3))
    );
}

const MINUTE_RETENTION_MINS = 170 * 60; // 7 days + 2h safety buffer for 15M..7D fine-grained windows

function mapToHotMinuteMetrics(r) {
  if (!r || !r.metric) return [];
  const dim = String(r.dim || '');
  switch (r.metric) {
    case 'match_start': {
      const side = dim.split(':')[0];
      return side === 'droplet' || side === 'fleet' ? ['match_start', `ms:${side}`] : ['match_start'];
    }
    case 'match_end': {
      const [side, rank] = dim.split(':');
      if ((side === 'droplet' || side === 'fleet') && rank) {
        return ['match_end', `rk:${side[0]}:${cleanStr(rank, 8)}`];
      }
      return ['match_end'];
    }
    case 'journey': return ['j:' + dim];
    case 'daily_board_view':
    case 'replay_viewed':
    case 'replay_watch':
    case 'daily_verified':
    case 'daily_submit':
    case 'replay_shared':
      return [r.metric];
    case 'share_page_open':
      return [dim.endsWith(':bot') ? 'share_page_open_bot' : 'share_page_open_human'];
    case 'ui_action':
      return dim ? [`ui:${cleanStr(dim, 28)}`] : [];
    case 'visit_region': return ['vr:' + dim];
    case 'promotion': return ['pm:' + dim];
    case 'acquisition':
      return ['aq:' + dim];
    case 'site_like_country':
      return ['like:' + dim];
    case 'geo':
      return dim ? [`geo:${cleanStr(dim, 8)}`] : [];
    case 'client':
      return dim ? [`cli:${cleanStr(dim, 24)}`] : [];
    case 'error': {
      const st = Number(dim.split(':')[1] || 0);
      const sev = st >= 500 ? 'error_5xx' : 'error_4xx';
      return dim ? [sev, `err:${cleanStr(dim, 44)}`] : [sev];
    }
    default:
      return [];
  }
}

function buildMinuteUpsertStmt(db, bucketMin, metric, cnt = 1) {
  return db
    .prepare(
      `INSERT INTO metrics_minute (bucket_min, metric, cnt)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(bucket_min, metric) DO UPDATE SET cnt = cnt + excluded.cnt`
    )
    .bind(bucketMin, cleanStr(metric, 48), Math.max(0, Math.round(cleanNum(cnt))));
}

// Admit a domain in the same write that counts it. Any stage can arrive
// first. The following minute write in the D1 batch requires admission.
function siteRollup(db, day, bucket, r) {
  const { dim, stage } = r;
  return [
    db.prepare(`INSERT INTO metrics_daily (day, metric, dim, cnt, sum1, sum2)
      SELECT ?, 'ref_domain', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM metrics_daily WHERE day=? AND metric='ref_domain' AND dim=?)
         OR (SELECT COUNT(*) FROM metrics_daily WHERE day=? AND metric='ref_domain') < 32
      ON CONFLICT(day, metric, dim) DO UPDATE SET
        cnt=cnt+excluded.cnt, sum1=sum1+excluded.sum1, sum2=sum2+excluded.sum2`)
      .bind(day, dim, +(stage === 'h'), +(stage === 's'), +(stage === 'e'), day, dim, day),
    db.prepare(`INSERT INTO metrics_minute (bucket_min, metric, cnt)
      SELECT ?, ?, 1 WHERE EXISTS (SELECT 1 FROM metrics_daily WHERE day=? AND metric='ref_domain' AND dim=?)
      ON CONFLICT(bucket_min, metric) DO UPDATE SET cnt=cnt+1`)
      .bind(bucket, 'rd:' + stage + ':' + dim, day, dim),
  ];
}

let nextRollupWarning = 0;

export function enqueueMetricsRollup(env, ctx, rows, nowMs = Date.now()) {
  const db = env?.DB;
  if (!db || !Array.isArray(rows) || rows.length === 0) return;
  // Validate a whole client envelope before submitting a single D1 batch per minute.
  if (ctx?.metricRows) {
    const at = Math.floor(nowMs / 60000) * 60000;
    if (!ctx.metricRows.has(at)) ctx.metricRows.set(at, []);
    ctx.metricRows.get(at).push(...rows);
    return;
  }
  const day = utcDateKey(nowMs);
  const bucketMin = Math.floor(nowMs / 60_000);
  const run = async () => {
    try {
      const stmts = rows.flatMap((r) => r.metric === 'ref_domain' ? siteRollup(db, day, bucketMin, r) :
        buildMetricUpsertStmt(db, day, r.metric, r.dim, r.cnt ?? 1, r.sum1 ?? 0, r.sum2 ?? 0, r.sum3 ?? 0)
      );
      const hotSeen = new Map();
      for (const r of rows) {
        if (['daily_submit','replay_watch','replay_shared'].includes(r.metric)) {
          const name = 'j:' + r.metric + ':' + r.dim;
          hotSeen.set(name, (hotSeen.get(name) || 0) + (r.cnt ?? 1));
        }
        if (r.metric === 'fleet_tactics') {
          for (const [i, n] of [r.cnt, r.sum1, r.sum2, r.sum3].entries()) {
            const key = 'fleet:' + r.dim + ':' + i;
            if (n) hotSeen.set(key, (hotSeen.get(key) || 0) + n);
          }
        }
        // Numeric sums use the same event minute as their denominator.
        if (r.metric === 'match_end' || r.metric === 'daily_verified') {
          const prefix = r.metric === 'daily_verified' ? 'verify' : 'total:' + r.dim[0];
          for (const [i, n] of [r.cnt ?? 1, r.sum1, r.sum2, r.sum3].entries()) {
            if (n) hotSeen.set(prefix + ':' + i, (hotSeen.get(prefix + ':' + i) || 0) + n);
          }
        }
        for (const hm of mapToHotMinuteMetrics(r)) {
          if (hm) hotSeen.set(hm, (hotSeen.get(hm) || 0) + (r.cnt ?? 1));
        }
      }
      for (const [hm, cnt] of hotSeen.entries()) {
        stmts.push(buildMinuteUpsertStmt(db, bucketMin, hm, cnt));
      }
      if (hotSeen.size > 0 && bucketMin % 5 === 0) {
        stmts.push(
          db.prepare('DELETE FROM metrics_minute WHERE bucket_min < ?1').bind(bucketMin - MINUTE_RETENTION_MINS)
        );
      }
      if (typeof db.batch === 'function' && stmts.length > 1) {
        await db.batch(stmts);
      } else {
        for (const s of stmts) await s.run();
      }
    } catch {
      // Independent of D1, with no request data or raw exception text.
      if (Date.now() >= nextRollupWarning) {
        nextRollupWarning = Date.now() + 60000;
        emitStructuredLog('error', 'metrics_rollup_failed');
      }
    }
  };
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(run());
  } else {
    return run();
  }
}

export function recordBusinessEvent(env, event, {
  ctx = null,
  nowMs = Date.now(),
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
  rollupRows = null,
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
  if (rollupRows && rollupRows.length > 0) {
    enqueueMetricsRollup(env, ctx, rollupRows, nowMs);
  }
}

export function recordErrorEvent(env, {
  ctx = null,
  nowMs = Date.now(),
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
  enqueueMetricsRollup(
    env,
    ctx,
    [{ metric: 'error', dim: `${cleanStr(event, 32)}:${Math.round(cleanNum(status))}` }],
    nowMs
  );
}

function boundedInt(val, min, max) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, n));
}

function isAllowedMetricsOrigin(request, env) {
  const secFetchSite = String(request?.headers?.get?.('Sec-Fetch-Site') || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const origin = String(request?.headers?.get?.('Origin') || '').trim();
  if (!origin) return true;

  let originHost = '';
  try {
    originHost = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!originHost) return false;

  const allowed = new Set();
  try {
    const reqHost = new URL(request.url).hostname.toLowerCase();
    if (reqHost) allowed.add(reqHost);
  } catch {}
  const configured = String(env?.TURNSTILE_HOSTNAMES || '');
  for (const part of configured.split(',')) {
    const h = part.trim().toLowerCase();
    if (h) allowed.add(h);
  }
  return allowed.has(originHost);
}

// The hot key is limited to 48 characters, including source and country.
// f + browser cohort + side (x before choice) + stage. Keep in sync with stats.
const FIRST_COHORT = new Map([['new', 'n'], ['returning', 'r'], ['unknown', 'u']]);
const FIRST_STAGES = new Map(Object.entries({
  late: 'l', span: 'g', multi: 'j', overlap: 'z',
  active: 'v', engaged: 'e', report: 'o', home: 'h', start: 's', box: 'b', tap: 'i', skill: 'k', watch: 'w', thirty: 't', minute: 'm',
  finish: 'f', again: 'a', restart: 'r', quit: 'q', share: 'p', copied: 'c',
  under10: '1', under30: '2', under60: '3', later: '4',
}));

// Do not classify actual WeChat app sessions as link previews.
const isMetricsBot = request => /(bot|crawler|spider|preview|facebookexternalhit|slurp|embedly)/i.test(request.headers.get('User-Agent') || '');

// Only the edge supplies the first-level subdivision. Keep the rollup separate
// from acquisition dimensions, page traces and browser IDs. Hot keys fit 48 chars.
function visitRegion(cf, country) {
  if (country === 'XX' || cf?.country !== country || typeof cf.regionCode !== 'string') return '';
  const code = cf.regionCode.toUpperCase();
  if (!/^[A-Z0-9]{1,3}$/.test(code)) return '';
  const name = typeof cf.region === 'string' ? cf.region.trim().normalize('NFC') : '';
  const label = name.length <= 38 && /^[\p{L}][\p{L}\p{M}0-9 .,’'()-]*$/u.test(name) ? name : '';
  return [country, code, label].join(':');
}

// Activity stays in its event window. Group acquisition outcomes by landing minute
// so a game ending after midnight counts toward the visit that started it.
export function recordAcquisition(request, env, ctx, stage, visit, nowMs = Date.now(), cnt = 1, site, promotion) {
  if (!visit || typeof visit !== 'object' || !stage) return;
  if (isMetricsBot(request)) return;
  const source = normalizeSource(visit);
  const country = getRequestCountry(request) || 'XX';
  const client = (visit.lang === 'zh' ? 'z' : 'e') + (visit.mobile === true ? 'm' : 'd');
  const dim = [stage, source, country, client].join(':');
  const landed = Number.isSafeInteger(visit.minute) ? visit.minute * 60_000 : nowMs;
  const at = landed <= nowMs && landed > nowMs - 86_400_000 ? landed : nowMs;
  const rows = [{ metric: 'acquisition', dim, cnt }];
  if (stage === 'visit') {
    const region = visitRegion(request.cf, country);
    if (region) rows.push({ metric: 'visit_region', dim: region, cnt });
  }
  // Separate rollups preserve the original acquisition rows and all denominators.
  const channel = promotionChannel(promotion);
  if (channel && /^f[nru](xh|[df]([svfea]|xdrag[25]))$/.test(stage)) {
    rows.push({ metric: 'promotion', dim: channel + ':' + dim, cnt });
  }
  if (source === 'external' && site && /^(?:f[nru]xh|f[nru][df][se])$/.test(stage) && externalSite(site) === site) {
    rows.push({ metric: 'ref_domain', dim: site, stage: stage[3] });
  }
  enqueueMetricsRollup(env, ctx, rows, at);
}

// POST /api/metrics — anonymous gameplay lifecycle beacon (online droplet2000.com only)
export async function handleClientMetrics(request, env, ctx, nowMs = Date.now()) {
  if (isMetricsBot(request) || request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1') {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  const country = getRequestCountry(request);
  if (!isAllowedMetricsOrigin(request, env)) {
    recordErrorEvent(env, {
      ctx,
      nowMs,
      level: 'warn',
      event: 'metrics_origin_blocked',
      route: '/api/metrics',
      status: 403,
      reason: 'cross_origin',
      country,
      detail: cleanStr(request?.headers?.get?.('Origin') || request?.headers?.get?.('Sec-Fetch-Site') || 'invalid', 64),
    });
    return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (env.DB) {
    const rl = await checkRateLimit(env.DB, ctx, request, env, {
      limitPerMin: 60,
      scope: 'metrics',
      nowMs,
    });
    if (!rl.allowed) {
      recordErrorEvent(env, {
        ctx,
        nowMs,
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

  const body = parsed.data;
  if (body.event === 'player') {
    // Keep IDs out of general metric rows and logs.
    const write = recordPlayer(request, env, body, nowMs).catch(() => console.warn('player_summary_failed'));
    if (ctx?.waitUntil) ctx.waitUntil(write);
    else await write;
    return new Response(null, { status:204, headers:{'Cache-Control':'no-store'} });
  }
  const onlyTrace = body.event === 'timeline';
  const items = onlyTrace ? [] : body.event === 'batch' ? body.items : [body];
  const invalid = () => new Response(null, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  if (!Array.isArray(items) || (!onlyTrace && !items.length) || items.length > 8) return invalid();
  const build = typeof body.build === 'string' && /^[0-9a-f]{8}$/.test(body.build) ? body.build : '';
  const metricRows = new Map();
  for (const item of items) {
    if (!ALLOWED_CLIENT_EVENTS.has(item?.event) ||
        !ingest(request, env, { metricRows }, nowMs, item, country, build)) return invalid();
  }
  // Older pages have no detail status. Only new, eligible homepage
  // envelopes contribute one outcome each, at server receipt time.
  const opening = items.find(item => item.event === 'title_view' && item.visit &&
    ['native','fallback','unavailable','unmarked'].includes(item.detail));
  let invalidDetail = false;
  if (opening || body.trace || onlyTrace) {
    const region = timelineCountry(request, env);
    const count = key => enqueueMetricsRollup(env, { metricRows }, [row('session:' + key)], nowMs);
    const trace = body.trace;
    if (!region) {
      // A page with a trace lost eligibility. Never store its rows or IDs.
      if (trace) count('filtered');
    } else if (!trace && !onlyTrace) {
      count(opening.detail === 'unmarked' ? 'unmarked' :
        opening.detail === 'unavailable' ? 'no_id' : 'missing');
    } else {
      const stmt = timelineStatement(env.DB, trace, region, nowMs, ALLOWED_UI_ACTIONS);
      const header = opening && trace?.seq === 1 && trace.rows?.[0]?.[2] === 'visit';
      if (!stmt) {
        count(opening ? 'invalid' : 'batch_invalid');
        invalidDetail = onlyTrace;
      } else {
        if (opening && !header) count('missing');
        // A successful HTTP response alone gives no indication of D1 success.
        // Keep outcome writes independent of the normal aggregate batch.
        const write = async () => {
          let outcome;
          try {
            const result = await stmt.run();
            if (result?.success === false) throw new Error();
            if (header) outcome = result?.meta?.changes === 0 ? 'duplicate' :
              opening.detail === 'fallback' ? 'fallback' : 'stored';
          } catch {
            console.warn('timeline_write_failed');
            outcome = header ? 'write' : 'batch_write';
          }
          if (outcome) await enqueueMetricsRollup(env, null, [row('session:' + outcome)], nowMs);
        };
        if (ctx?.waitUntil) ctx.waitUntil(write());
        else await write();
      }
    }
  }
  for (const [at, rows] of metricRows) enqueueMetricsRollup(env, ctx, rows, at);
  if (invalidDetail) return invalid();
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

const JOURNEY_KEYS = /^(box:d:(tapHint|tapBox)|box:[df]:(shown|skip|empty|busy|pan|under10|under30|later)|perf:[dm]:drop:[0-3]:[0-4]|visible|boot:(fast|medium|slow)|fault:(script|promise|replay)|fps:(low|ok)|shared:(land|start|play|watch|challenge)|arena:(open|play|finish|practice|attempt|failed|success|retry)|order:[df]:(early|mid|late)|exit:[df]:(restart|quit):(early|mid|late)|lesson:[df]:(intro|start|tour|reuse|skip|interrupted|assisted|done|play|order|(exit|pass|demo):(arrival|status|skills|optics|map|zoom|pan|row|dragon|flare|chase|dash|return|diversion|breakout|boost|brake|cloud|rescue)))$/;
const DWELL = /^(play|browse):([0-9]|1[0-9]|2[0-4])$/;
const row = dim => ({ metric: 'journey', dim });
// Stable bit assignments for aggregate rescue counts. Never persist a ship name supplied by a client.
const FLAGSHIPS = ['quantum', 'bronze', 'northern', 'kunpeng', 'einstein', 'ark'];
function balanceRows(b, side, rank) {
  if (!side || !rank || b.engine !== ENGINE_VER || typeof b.active !== 'boolean' ||
      typeof b.trained !== 'boolean' || !Number.isSafeInteger(b.escaped) || b.escaped < 0 || b.escaped > 2000) return [];
  const cohort = [ENGINE_VER, side[0], +b.active, +b.trained].join(':');
  // Exact, bounded histogram. Keep the actual rank since SSS also depends on kills.
  const rows = [row('bal:' + cohort + ':' + b.escaped + ':' + rank)];
  if (side === 'droplet' && Number.isSafeInteger(b.destroyed) && b.destroyed > 0 &&
      Number.isSafeInteger(b.avgDistKm) && b.avgDistKm > 0 && b.avgDistKm <= 10000) {
    rows.push(row('kmn:' + cohort), { metric: 'journey', dim: 'kms:' + cohort, cnt: b.avgDistKm });
  }
  const ships = b.savedFlagships;
  if (side === 'fleet' && Array.isArray(ships) && ships.length <= Math.min(b.escaped, FLAGSHIPS.length) &&
      new Set(ships).size === ships.length && ships.every(id => FLAGSHIPS.includes(id))) {
    const mask = ships.reduce((bits, id) => bits | (1 << FLAGSHIPS.indexOf(id)), 0);
    rows.push(row('ships:' + cohort + ':' + mask));
  }
  return rows;
}

// Keep the original five series comparable. Only new clients contribute
// finer bands, with their own opening denominators and no inferred history.
function hasFineRate(sample) {
  return Number.isInteger(sample.fine) && sample.fine >= 0 &&
    (sample.fps ? sample.fine === sample.fps + 3 : sample.fine < 4);
}
const frameBands = [
  ['logic', [20,50,100,200]], // tenths of a millisecond per rendered frame
  ['paint', [20,50,100,200]],
  ['pace', [50,75,95,106]],   // percent of foreground time
  ['lost', [1,10,25,50]],
  ['tactical', [1,10,25,50]],
];

function qualityPrefix(sample) {
  if (typeof sample?.mobile !== 'boolean' || !Number.isInteger(sample.fps) || sample.fps < 0 || sample.fps > 4) return '';
  return sample.mobile ? 'perf:m:' : 'perf:d:';
}

// Fixed vocabulary. Each checkpoint has its own exposure, activity and gap
// denominators. Never mix a partial interval or an older client into them.
const DEPTH_COMMON = ['base', 'drag1', 'drag2', 'drag5'];
const DEPTH_FLAGS = {
  droplet: new Set([...DEPTH_COMMON, 'strip', 'pierce', 'flare', 'target']),
  fleet: new Set([...DEPTH_COMMON, 'pair', 'triple', 'refill', 'cloud']),
};
function ingestDepth(request, env, ctx, nowMs, b) {
  const { side, flags, delta, sample, visit } = b;
  const cohort = FIRST_COHORT.get(b.cohort);
  const bounded = v => Number.isSafeInteger(v) && v >= 0 && v <= 10000;
  if (!isValidSide(side) || !cohort || !Number.isSafeInteger(visit?.minute) ||
      !Array.isArray(flags) || flags.length > 8 || new Set(flags).size !== flags.length ||
      !flags.every(key => DEPTH_FLAGS[side].has(key)) || !bounded(delta)) return false;
  const add = (key, count = 1) => {
    if (count) recordAcquisition(request, env, ctx, 'f' + cohort + side[0] + 'x' + key, visit, nowMs, count, undefined, b.promotion);
  };
  if (sample !== undefined) {
    if (!sample || ![15,30,60,120,180].includes(sample.end)) return false;
    const { end, orders, gap, minute } = sample;
    if (!bounded(orders) || (gap === null ? orders !== 0 :
        !Number.isInteger(gap) || gap < 0 || gap > end) ||
        (end === 60 ? !bounded(minute) || minute < orders || (gap === null) !== (minute === 0)
          : minute !== undefined)) return false;
    add(end + 'n');
    add(end + 'orders', orders);
    if (orders) add(end + 'live');
    if (gap !== null) {
      add(end + 'acted');
      add(end + 'gap', gap);
    }
    if (end === 60) add('minute', minute);
  }
  for (const flag of flags) add(flag);
  add('orders', delta);
  return true;
}

function ingest(request, env, ctx, nowMs, b, country, build) {
  const { event } = b;
  const minute = Math.floor(nowMs / 60000);
  const at = m => Number.isSafeInteger(m) && m <= minute && m >= minute - 1440 ? m * 60000 : nowMs;
  const record = (keys, when = nowMs) => enqueueMetricsRollup(env, ctx, keys.map(row), when);
  if (event === 'experience') {
    if (typeof b.key !== 'string' || b.key.length > 24 || !Number.isSafeInteger(b.minute) ||
        !/^(?:v:[0-4]:[0-4]|(?:days|streak):[0-4]|gap:[0-5]|m:[df]:[0-4]:(?:start|order|drag|skill|trio|finish|active|high|sss)|m:f:[0-4]:triple|first:(?:drag|skill|trio|triple|finish|high|sss|both):[0-4])$/.test(b.key)) return false;
    record(['xp:' + b.key], at(b.minute));
    return true;
  }
  if (event === 'depth') return ingestDepth(request, env, ctx, nowMs, b);
  if (event === 'quality') {
    const prefix = qualityPrefix(b);
    if (!prefix || !Number.isInteger(b.mp) || b.mp < 0 || b.mp > 3 ||
        !Number.isSafeInteger(b.frames) || b.frames < 1 || b.frames > 32768 ||
        !Number.isSafeInteger(b.slow) || b.slow < 0 || b.slow > b.frames ||
        (b.minute !== undefined && !Number.isSafeInteger(b.minute))) return false;
    const rows = [row(prefix + 'fps:' + b.fps), row(prefix + 'mp:' + b.mp),
      { ...row(prefix + 'frames'), cnt: b.frames }];
    if (b.slow) rows.push({ ...row(prefix + 'slow'), cnt: b.slow });
    if (b.minute !== undefined) rows.push(row(prefix + 'base:' + b.fps));
    if (b.fine !== undefined) {
      if (!hasFineRate(b)) return false;
      rows.push(row(prefix + 'fine:' + b.fine));
      if (b.minute !== undefined) rows.push(row(prefix + 'opening:' + b.fine));
    }
    if (b.timing !== undefined) {
      if (!Array.isArray(b.timing) || b.timing.length !== frameBands.length) return false;
      for (const [i, [name, cuts]] of frameBands.entries()) {
        const value = b.timing[i];
        if (!Number.isSafeInteger(value) || value < 0 || value > [600000,600000,200,100,100][i]) return false;
        rows.push(row(prefix + name + ':' + cuts.filter(c => value >= c).length));
      }
    }
    // Preserve the original rollups. A second series keeps build, initial
    // viewport class and actual backing pixels together for matched comparisons.
    if (build) {
      const key = 'render:' + build + ':' + (b.mobile ? 'm' : 'd') + ':' + b.mp + ':';
      rows.push(row(key + (b.minute === undefined ? 'play' : 'open') + b.fps),
        { ...row(key + 'frames'), cnt: b.frames });
      if (b.slow) rows.push({ ...row(key + 'slow'), cnt: b.slow });
    }
    enqueueMetricsRollup(env, ctx, rows, at(b.minute));
    return true;
  }
  if (event === 'journey') {
    if (b.key === 'session:match_id') {
      if (timelineCountry(request, env)) record([b.key]);
      return true;
    }
    if (typeof b.key !== 'string' || !JOURNEY_KEYS.test(b.key)) return false;
    record([b.key], /^(arena|shared|box):/.test(b.key) ? at(b.minute) : nowMs);
    return true;
  }
  if (event === 'dwell') {
    if (typeof b.next !== 'string' || !DWELL.test(b.next) || (b.last !== undefined &&
      (typeof b.last !== 'string' || !DWELL.test(b.last) ||
       Number(b.last.split(':')[1]) > Number(b.next.split(':')[1]) ||
       (b.last.startsWith('play') && b.next.startsWith('browse'))))) return false;
    record(['stay:' + b.next, ...(b.last ? ['move:' + b.last] : [])], at(b.minute));
    return true;
  }
  if (event === 'retention') {
    if (!Number.isSafeInteger(b.start) || b.start > minute + 5 || ![0,1,7].includes(b.day)) return false;
    const target = Math.floor(b.start / 1440) + b.day;
    if (minute < target * 1440 - 5 || minute >= (target + 1) * 1440 + 5) return false;
    record(['return:d' + b.day]);
    record(['cohort:d' + b.day], Math.min(minute, b.start) * 60000);
    return true;
  }
  const side = isValidSide(b.side) ? b.side : '';
  const mode = ALLOWED_MODES.has(b.mode) ? b.mode : 'custom';
  const lang = ALLOWED_LANGS.has(b.lang) ? b.lang : 'en';
  const device = b.mobile ? 'mobile' : 'desktop';
  const detail = `${lang}:${device}`;

  if (event === 'first_match') {
    const stage = FIRST_STAGES.get(b.stage);
    const cohort = FIRST_COHORT.get(b.cohort);
    if (!stage || !cohort || (!side && b.stage !== 'home') || !b.visit || typeof b.visit !== 'object') {
      return false;
    }
    const faction = b.stage === 'home' ? 'x' : side[0];
    recordAcquisition(request, env, ctx, 'f' + cohort + faction + stage, b.visit, nowMs, 1, b.site, b.promotion);
    if (build && b.stage === 'start') recordAcquisition(request, env, ctx, 'f' + cohort + faction + 'y', b.visit, nowMs);
    if (build && ['start','engaged'].includes(b.stage)) {
      record(['build:' + build + ':' + b.stage], at(b.visit.minute));
    }
  } else if (event === 'title_view' || event === 'share_success') {
    recordAcquisition(request, env, ctx, event === 'title_view' ? 'visit' : 'share', b.visit, nowMs);
  } else if (event === 'ui_action') {
    const action = String(b.action || '');
    if (!ALLOWED_UI_ACTIONS.has(action)) {
      return false;
    }
    recordBusinessEvent(env, 'ui_action', {
      ctx,
      nowMs,
      side,
      mode: action,
      country,
      detail,
      rollupRows: [{ metric: 'ui_action', dim: action }],
      logFields: { action, lang, device },
    });
  } else if (event === 'match_end') {
    // Attribute completion to the opening sample, even across a UTC boundary.
    const prefix = qualityPrefix(b.baseline);
    if (side && prefix && Number.isSafeInteger(b.baseline.minute)) {
      const keys = [prefix + 'end:' + b.baseline.fps];
      if (hasFineRate(b.baseline)) keys.push(prefix + 'completed:' + b.baseline.fine);
      record(keys, at(b.baseline.minute));
    }
    if (side) recordAcquisition(request, env, ctx, 'finish', b.visit, nowMs);
    const rank = ALLOWED_RANKS.has(b.rank) ? b.rank : '';
    const score = boundedInt(b.score, 0, 200_000);
    const destroyed = boundedInt(b.destroyed, 0, 2000);
    const escaped = boundedInt(b.escaped, 0, 2000);
    const elapsedSec = boundedInt(b.elapsedSec, 0, 3600);
    const avgDistKm = boundedInt(b.avgDistKm, 0, 10_000);

    if (side && typeof b.active === 'boolean') {
      const suffix = side[0] + ':' + (b.trained === true ? 'trained' : 'other');
      if (side === 'droplet') {
        record(['kills:' + (destroyed < 1500 ? 'under1500' : destroyed < 1900 ? '1500-1899' : '1900plus')]);
        if (destroyed && avgDistKm) record(['distance:' + (avgDistKm < 100 ? 'under100' : avgDistKm < 200 ? '100-199' : '200plus')]);
      }
      record(['end:' + suffix, 'finish:' + mode, ...(b.active ? ['active:' + suffix] : []),
        ...[...'SDFHRZ'].filter(k => Array.isArray(b.skills) && b.skills.includes(k)).map(k => 'skill:' + k)]);
    }
    // Only completed, actively played fleet matches running an instrumented client.
    const brake = side === 'fleet' && b.active === true && b.brake;
    const tactics = brake && ['warnings', 'interrupts', 'saved', 'clouds'].every(k =>
      Number.isSafeInteger(brake[k]) && brake[k] >= 0 && brake[k] <= 2000)
      && brake.saved <= Math.min(brake.interrupts, escaped)
      ? [{ metric: 'fleet_tactics', dim: 'brake', cnt: 1, sum1: brake.warnings, sum2: brake.interrupts, sum3: brake.saved },
         { metric: 'fleet_tactics', dim: 'cloud', cnt: 1, sum1: brake.clouds }] : [];
    recordBusinessEvent(env, 'match_end', {
      ctx,
      nowMs,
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
      rollupRows: [
        {
          metric: 'match_end',
          dim: `${side || 'unknown'}:${rank || 'U'}`,
          cnt: 1,
          sum1: score,
          sum2: escaped,
          sum3: elapsedSec,
        },
        ...tactics,
        ...balanceRows(b, side, rank),
      ],
      logFields: { score, destroyed, escaped, elapsedSec, avgDistKm, lang, device },
    });
  } else {
    if (event === 'match_start' && side && typeof b.trained === 'boolean') {
      record(['begin:' + side[0] + ':' + (b.trained ? 'trained' : 'other'), 'start:' + mode]);
    }
    if (event === 'match_start' && side && b.controls === 'left1') record(['controls:left1:' + side[0]]);
    if (event === 'match_start' && side && b.visit) {
      const stage = b.visit.order === 1 ? side : b.visit.order === 2 ? 'second' : 'more';
      recordAcquisition(request, env, ctx, stage, b.visit, nowMs);
    }
    const rollupRows =
      event === 'match_start'
        ? [
            { metric: 'match_start', dim: `${side || 'unknown'}:${mode}` },
            { metric: 'client', dim: detail },
            ...(country ? [{ metric: 'geo', dim: country }] : []),
          ]
        : [{ metric: 'replay_watch', dim: mode }];
    recordBusinessEvent(env, event, {
      ctx,
      nowMs,
      side,
      mode,
      country,
      detail,
      rollupRows,
      logFields: { lang, device },
    });
  }

  return true;
}
