// On-demand personal battle share links + unified /r/:code resolver & dynamic OG social preview renderer.

import {
  ENGINE_VER,
  MAX_SUBMIT_BYTES,
  sanitizeNickname,
  decodeAndValidateDdr1,
  sha256Hex,
  readBoundedJson,
  generateShareCode,
  isValidShareCode,
  escapeHtmlAttr,
} from './validate.js';
import { checkRateLimit, checkDailyQuota } from './rateLimit.js';
import { jsonResponse } from './daily.js';
import {
  getRequestCountry,
  isSocialBotRequest,
  recordBusinessEvent,
  recordErrorEvent,
} from './telemetry.js';

function formatClockSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

async function lookupSharedBattleByCode(db, code, includeReplay = true) {
  const colsDaily = includeReplay
    ? `id, engine_ver, share_code, daily_key, seed, player_side, nickname, country, rank, score, destroyed, escaped,
       over_g_escaped, avg_dist_km, elapsed_sec, verify_status, replay_ddr1, created_at`
    : `id, engine_ver, share_code, daily_key, seed, player_side, nickname, country, rank, score, destroyed, escaped,
       over_g_escaped, avg_dist_km, elapsed_sec, verify_status, created_at`;

  const dailyRow = await db
    .prepare(
      `SELECT ${colsDaily}
       FROM daily_entries
       WHERE share_code = ?1 AND verify_status IN ('verified', 'pending')`
    )
    .bind(code)
    .first();

  if (dailyRow) {
    return {
      source: 'daily',
      engineVer: dailyRow.engine_ver || '',
      shareCode: dailyRow.share_code,
      dailyKey: dailyRow.daily_key || '',
      seed: dailyRow.seed,
      playerSide: dailyRow.player_side,
      nickname: dailyRow.nickname,
      country: dailyRow.country || '',
      rank: dailyRow.rank,
      score: dailyRow.score,
      destroyed: dailyRow.destroyed,
      escaped: dailyRow.escaped,
      overGEscaped: dailyRow.over_g_escaped || 0,
      avgDistKm: dailyRow.avg_dist_km || 0,
      elapsedSec: dailyRow.elapsed_sec || 0,
      verifyStatus: dailyRow.verify_status || 'pending',
      views: 0,
      ...(includeReplay ? { replayDdr1: dailyRow.replay_ddr1 } : {}),
      createdAt: dailyRow.created_at,
    };
  }

  const colsShared = includeReplay
    ? `engine_ver, share_code, seed, player_side, nickname, rank, score, destroyed, escaped,
       over_g_escaped, avg_dist_km, elapsed_sec, views, replay_ddr1, created_at`
    : `engine_ver, share_code, seed, player_side, nickname, rank, score, destroyed, escaped,
       over_g_escaped, avg_dist_km, elapsed_sec, views, created_at`;

  const sharedRow = await db
    .prepare(
      `SELECT ${colsShared}
       FROM shared_replays
       WHERE share_code = ?1`
    )
    .bind(code)
    .first();

  if (sharedRow) {
    return {
      source: 'shared',
      engineVer: sharedRow.engine_ver || '',
      shareCode: sharedRow.share_code,
      dailyKey: '',
      seed: sharedRow.seed,
      playerSide: sharedRow.player_side,
      nickname: sharedRow.nickname,
      country: '',
      rank: sharedRow.rank,
      score: sharedRow.score,
      destroyed: sharedRow.destroyed,
      escaped: sharedRow.escaped,
      overGEscaped: sharedRow.over_g_escaped || 0,
      avgDistKm: sharedRow.avg_dist_km || 0,
      elapsedSec: sharedRow.elapsed_sec || 0,
      verifyStatus: 'shared',
      views: Number(sharedRow.views || 0),
      ...(includeReplay ? { replayDdr1: sharedRow.replay_ddr1 } : {}),
      createdAt: sharedRow.created_at,
    };
  }

  return null;
}

// POST /api/replays/share
export async function handleShareReplay(request, env, ctx, url, nowMs = Date.now()) {
  const country = getRequestCountry(request);
  const rl = await checkRateLimit(env.DB, ctx, request, env, {
    limitPerMin: 10,
    scope: 'share',
    nowMs,
  });
  if (!rl.allowed) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'rate_limited',
      route: '/api/replays/share',
      status: 429,
      reason: 'rate_limited',
      country,
      detail: 'share_min',
      logFields: { count: rl.count, limit: rl.limit },
    });
    return jsonResponse(
      { error: 'Too many share requests, please wait a moment.' },
      { status: 429, extraHeaders: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const parsed = await readBoundedJson(request, MAX_SUBMIT_BYTES);
  if (!parsed.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/replays/share',
      status: parsed.status,
      reason: 'validation_failed',
      country,
      detail: 'json_body',
      logFields: { error: parsed.error },
    });
    return jsonResponse({ error: parsed.error }, { status: parsed.status });
  }
  const body = parsed.data;
  if (!body || typeof body !== 'object') {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/replays/share',
      status: 400,
      reason: 'validation_failed',
      country,
      detail: 'invalid_json',
    });
    return jsonResponse({ error: 'Invalid JSON object' }, { status: 400 });
  }

  const engineVer = String(body.engineVer || ENGINE_VER);
  if (engineVer !== ENGINE_VER) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/replays/share',
      status: 400,
      reason: 'validation_failed',
      country,
      detail: 'engine_ver',
    });
    return jsonResponse({ error: `Engine version mismatch (expected ${ENGINE_VER})` }, { status: 400 });
  }

  const replayCheck = decodeAndValidateDdr1(body.replayDdr1);
  if (!replayCheck.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/replays/share',
      status: 400,
      reason: 'validation_failed',
      country,
      detail: 'ddr1_invalid',
      logFields: { error: replayCheck.error },
    });
    return jsonResponse({ error: replayCheck.error }, { status: 400 });
  }

  const sm = replayCheck.summary;
  const nickname = sanitizeNickname(body.nickname) || 'Commander';
  const replayHash = await sha256Hex(body.replayDdr1);
  const origin = `${url.protocol}//${url.host}`;

  // 1. Reuse existing Daily Battle short code if this exact replay is already on the Daily Board
  const existingDaily = await env.DB.prepare(
    `SELECT share_code FROM daily_entries
     WHERE replay_hash = ?1 AND verify_status IN ('verified', 'pending') AND share_code IS NOT NULL AND share_code != ''`
  )
    .bind(replayHash)
    .first();

  if (existingDaily?.share_code) {
    const code = existingDaily.share_code;
    recordBusinessEvent(env, 'replay_shared', {
      ctx,
      nowMs,
      side: sm.playerSide,
      mode: 'daily',
      rank: sm.rank,
      country,
      detail: 'reused:daily',
      score: sm.score,
      escaped: sm.escaped,
      destroyed: sm.destroyed,
      elapsedSec: sm.elapsedSec,
      avgDistKm: sm.avgDistKm,
      rollupRows: [{ metric: 'replay_shared', dim: 'daily:reused' }],
      logFields: { shareCode: code, seed: sm.seed, reused: true, source: 'daily' },
    });
    return jsonResponse({
      shareCode: code,
      path: `/r/${code}`,
      url: `${origin}/r/${code}`,
      source: 'daily',
      reused: true,
    });
  }

  // 2. Reuse existing shared_replays short code if already shared
  const existingShared = await env.DB.prepare(
    `SELECT share_code FROM shared_replays WHERE replay_hash = ?1`
  )
    .bind(replayHash)
    .first();

  if (existingShared?.share_code) {
    const code = existingShared.share_code;
    recordBusinessEvent(env, 'replay_shared', {
      ctx,
      nowMs,
      side: sm.playerSide,
      mode: 'shared',
      rank: sm.rank,
      country,
      detail: 'reused:shared',
      score: sm.score,
      escaped: sm.escaped,
      destroyed: sm.destroyed,
      elapsedSec: sm.elapsedSec,
      avgDistKm: sm.avgDistKm,
      rollupRows: [{ metric: 'replay_shared', dim: 'shared:reused' }],
      logFields: { shareCode: code, seed: sm.seed, reused: true, source: 'shared' },
    });
    return jsonResponse({
      shareCode: code,
      path: `/r/${code}`,
      url: `${origin}/r/${code}`,
      source: 'shared',
      reused: true,
    });
  }

  // 3. Enforce per-IP daily share allocation quota before writing a brand-new row
  const dailyQuota = await checkDailyQuota(env.DB, ctx, request, env, {
    limitPerDay: 50,
    scope: 'share_day',
    nowMs,
  });
  if (!dailyQuota.allowed) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'rate_limited',
      route: '/api/replays/share',
      status: 429,
      reason: 'rate_limited',
      country,
      detail: 'share_day',
      logFields: { count: dailyQuota.count, limit: dailyQuota.limit },
    });
    return jsonResponse(
      { error: 'Daily share link limit reached — please try again tomorrow UTC.' },
      { status: 429, extraHeaders: { 'Retry-After': String(dailyQuota.retryAfterSec) } }
    );
  }

  // 4. Allocate a fresh unique 8-char share code and persist
  let shareCode = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateShareCode(8);
    const conflictDaily = await env.DB.prepare(
      `SELECT 1 AS hit FROM daily_entries WHERE share_code = ?1`
    )
      .bind(candidate)
      .first();
    if (conflictDaily) continue;

    const ins = await env.DB.prepare(
      `INSERT INTO shared_replays (
         share_code, engine_ver, seed, player_side, nickname, rank, score,
         destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
         exact_ticks, action_count, replay_ddr1, replay_hash, views, created_at
       ) VALUES (
         ?1, ?2, ?3, ?4, ?5, ?6, ?7,
         ?8, ?9, ?10, ?11, ?12,
         ?13, ?14, ?15, ?16, 0, ?17
       ) ON CONFLICT(share_code) DO NOTHING`
    )
      .bind(
        candidate,
        ENGINE_VER,
        sm.seed,
        sm.playerSide,
        nickname,
        sm.rank,
        sm.score,
        sm.destroyed,
        sm.escaped,
        sm.overGEscaped,
        sm.avgDistKm,
        sm.elapsedSec,
        sm.exactTicks,
        sm.actionCount,
        body.replayDdr1,
        replayHash,
        nowMs
      )
      .run();

    if (ins?.meta?.changes) {
      shareCode = candidate;
      break;
    }
  }

  if (!shareCode) {
    recordErrorEvent(env, {
      level: 'error',
      event: 'share_alloc_failed',
      route: '/api/replays/share',
      status: 503,
      reason: 'alloc_failed',
      country,
      side: sm.playerSide,
    });
    return jsonResponse({ error: 'Unable to allocate share code, please retry.' }, { status: 503 });
  }

  recordBusinessEvent(env, 'replay_shared', {
    ctx,
    nowMs,
    side: sm.playerSide,
    mode: 'shared',
    rank: sm.rank,
    country,
    detail: 'new:shared',
    score: sm.score,
    escaped: sm.escaped,
    destroyed: sm.destroyed,
    elapsedSec: sm.elapsedSec,
    avgDistKm: sm.avgDistKm,
    rollupRows: [{ metric: 'replay_shared', dim: 'shared:new' }],
    logFields: { shareCode, seed: sm.seed, reused: false, source: 'shared' },
  });

  return jsonResponse(
    {
      shareCode,
      path: `/r/${shareCode}`,
      url: `${origin}/r/${shareCode}`,
      source: 'shared',
      reused: false,
    },
    { status: 201 }
  );
}

// GET /api/replays/:code
export async function handleGetSharedReplay(request, env, ctx, code) {
  const country = getRequestCountry(request);
  if (!isValidShareCode(code)) {
    return jsonResponse({ error: 'Invalid share code' }, { status: 400 });
  }

  const found = await lookupSharedBattleByCode(env.DB, code, true);
  if (!found) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'share_not_found',
      route: '/api/replays/:code',
      status: 404,
      reason: 'not_found',
      country,
      detail: code,
    });
    return jsonResponse({ error: 'Shared replay not found' }, { status: 404 });
  }

  if (found.source === 'shared' && ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(
      env.DB.prepare('UPDATE shared_replays SET views = views + 1 WHERE share_code = ?1')
        .bind(code)
        .run()
        .catch(() => {})
    );
  }

  recordBusinessEvent(env, 'replay_viewed', {
    ctx,
    side: found.playerSide,
    mode: found.source,
    rank: found.rank,
    country,
    detail: found.shareCode,
    score: found.score,
    escaped: found.escaped,
    destroyed: found.destroyed,
    elapsedSec: found.elapsedSec,
    rollupRows: [{ metric: 'replay_viewed', dim: found.source }],
    logFields: { shareCode: found.shareCode, source: found.source, seed: found.seed },
  });

  return jsonResponse(found, { cacheControl: 'public, max-age=3600' });
}

// GET /r/:code — Serves index.html with dynamically rewritten OpenGraph / Twitter cards & instant replay code
export async function handleSharePageRoute(request, env, url, code, ctx = null) {
  const country = getRequestCountry(request);
  const bot = isSocialBotRequest(request);
  if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return new Response('Assets binding unavailable', { status: 503 });
  }

  const assetRes = await env.ASSETS.fetch(
    new Request(new URL('/', url).toString(), {
      method: 'GET',
      headers: { Accept: 'text/html' },
    })
  );
  if (!assetRes.ok) return assetRes;

  let html = await assetRes.text();
  // Preserve the asset's CSP and script hashes. Only metadata varies by replay.
  const headers = new Headers(assetRes.headers);
  headers.delete('ETag');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=300, must-revalidate');

  if (!isValidShareCode(code) || !env.DB) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'share_not_found',
      route: '/r/:code',
      status: 404,
      reason: 'not_found',
      country,
      detail: bot ? 'bot' : 'human',
    });
    html = html.replace('</head>', '  <meta name="droplet-replay" content="" />\n</head>');
    return new Response(html, { status: 404, headers });
  }

  const meta = await lookupSharedBattleByCode(env.DB, code, false);
  if (!meta) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'share_not_found',
      route: '/r/:code',
      status: 404,
      reason: 'not_found',
      country,
      detail: `${bot ? 'bot' : 'human'}:${code}`,
    });
    html = html.replace('</head>', '  <meta name="droplet-replay" content="" />\n</head>');
    return new Response(html, { status: 404, headers });
  }

  recordBusinessEvent(env, 'share_page_open', {
    ctx,
    side: meta.playerSide,
    mode: meta.source,
    rank: meta.rank,
    country,
    detail: bot ? 'bot' : 'human',
    score: meta.score,
    escaped: meta.escaped,
    destroyed: meta.destroyed,
    elapsedSec: meta.elapsedSec,
    rollupRows: [{ metric: 'share_page_open', dim: `${meta.source}:${bot ? 'bot' : 'human'}` }],
    logFields: { shareCode: meta.shareCode, source: meta.source, seed: meta.seed, isBotPreview: bot },
  });

  const isDroplet = meta.playerSide === 'droplet';
  const sideLabel = isDroplet ? '三体水滴 · The Droplet' : '人类联合舰队 · Joint Fleet';
  const statSnippet = isDroplet
    ? `${meta.destroyed}/2000 destroyed · ${meta.escaped} escaped · ${meta.avgDistKm}km/kill`
    : `${meta.escaped} escaped · ${meta.destroyed}/2000 lost`;
  const titleText = `${meta.rank} · ${sideLabel} (${Number(meta.score).toLocaleString()}) | DOOMSDAY: THE DROPLET`;
  const descText = `${meta.nickname} · #${meta.seed} · ${statSnippet} · ${formatClockSec(meta.elapsedSec)} — Watch the 60Hz deterministic battle replay live.`;
  const shareUrl = `${url.protocol}//${url.host}/r/${meta.shareCode}`;

  const escTitle = escapeHtmlAttr(titleText);
  const escDesc = escapeHtmlAttr(descText);
  const escUrl = escapeHtmlAttr(shareUrl);

  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escTitle}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${escDesc}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${escUrl}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${escUrl}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${escTitle}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${escDesc}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${escTitle}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${escDesc}$2`)
    .replace(
      '</head>',
      `  <meta name="droplet-replay" content="${escapeHtmlAttr(meta.shareCode)}" />\n</head>`
    );

  return new Response(html, { status: 200, headers });
}
