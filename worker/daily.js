// Daily Battle API handlers for Cloudflare Workers + D1 SQLite.

import {
  ENGINE_VER,
  MAX_SUBMIT_BYTES,
  utcDateKey,
  nextUtcResetMs,
  dailySeedFromKey,
  isValidDayKey,
  isAllowedSubmitDay,
  isValidSide,
  sanitizeNickname,
  validatePlayerToken,
  decodeAndValidateDdr1,
  isBetterEntry,
  sha256Hex,
  timingSafeEqualStrings,
  readBoundedJson,
  generateShareCode,
} from './validate.js';
import { checkRateLimit } from './rateLimit.js';
import {
  getRequestCountry,
  emitStructuredLog,
  recordBusinessEvent,
  recordErrorEvent,
} from './telemetry.js';

export function jsonResponse(body, { status = 200, cacheControl = 'no-store', extraHeaders = {} } = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function orderByClause(side) {
  if (side === 'droplet') {
    return 'escaped ASC, score DESC, avg_dist_km ASC, elapsed_sec ASC, created_at ASC, id ASC';
  }
  return 'escaped DESC, score DESC, elapsed_sec ASC, created_at ASC, id ASC';
}

function formatEntryRow(row, position, myTokenHash) {
  return {
    position,
    id: row.id,
    shareCode: row.share_code || '',
    dailyKey: row.daily_key || '',
    seed: row.seed || '',
    nickname: row.nickname,
    country: row.country || '',
    rank: row.rank,
    score: row.score,
    destroyed: row.destroyed,
    escaped: row.escaped,
    overGEscaped: row.over_g_escaped,
    avgDistKm: row.avg_dist_km,
    elapsedSec: row.elapsed_sec,
    verifyStatus: row.verify_status,
    attempts: row.attempts,
    isMe: Boolean(myTokenHash && row.player_token_hash === myTokenHash),
    createdAt: row.created_at,
  };
}

async function computeAllTimeRankPosition(db, { engineVer, side, entry }) {
  if (side === 'droplet') {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS better_cnt
         FROM daily_verified
         WHERE engine_ver = ?1 AND player_side = 'droplet'
           AND verify_status = 'verified'
           AND (
             escaped < ?2
             OR (escaped = ?2 AND score > ?3)
             OR (escaped = ?2 AND score = ?3 AND avg_dist_km < ?4)
             OR (escaped = ?2 AND score = ?3 AND avg_dist_km = ?4 AND elapsed_sec < ?5)
             OR (escaped = ?2 AND score = ?3 AND avg_dist_km = ?4 AND elapsed_sec = ?5 AND (created_at, id) < (?6, ?7))
           )`
      )
      .bind(engineVer, entry.escaped, entry.score, entry.avg_dist_km, entry.elapsed_sec, entry.created_at, entry.id)
      .first();
    return Number(row?.better_cnt || 0) + 1;
  }

  const row = await db
    .prepare(
      `SELECT COUNT(*) AS better_cnt
       FROM daily_verified
       WHERE engine_ver = ?1 AND player_side = 'fleet'
         AND verify_status = 'verified'
         AND (
           escaped > ?2
           OR (escaped = ?2 AND score > ?3)
           OR (escaped = ?2 AND score = ?3 AND elapsed_sec < ?4)
           OR (escaped = ?2 AND score = ?3 AND elapsed_sec = ?4 AND (created_at, id) < (?5, ?6))
         )`
    )
    .bind(engineVer, entry.escaped, entry.score, entry.elapsed_sec, entry.created_at, entry.id)
    .first();
  return Number(row?.better_cnt || 0) + 1;
}

async function computeRankPosition(db, { engineVer, dailyKey, side, entry }) {
  if (side === 'droplet') {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS better_cnt
         FROM daily_entries
         WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = 'droplet'
           AND verify_status IN ('verified', 'pending', 'listed')
           AND (
             escaped < ?3
             OR (escaped = ?3 AND score > ?4)
             OR (escaped = ?3 AND score = ?4 AND avg_dist_km < ?5)
             OR (escaped = ?3 AND score = ?4 AND avg_dist_km = ?5 AND elapsed_sec < ?6)
             OR (escaped = ?3 AND score = ?4 AND avg_dist_km = ?5 AND elapsed_sec = ?6 AND (created_at, id) < (?7, ?8))
           )`
      )
      .bind(engineVer, dailyKey, entry.escaped, entry.score, entry.avg_dist_km, entry.elapsed_sec, entry.created_at, entry.id)
      .first();
    return Number(row?.better_cnt || 0) + 1;
  }

  const row = await db
    .prepare(
      `SELECT COUNT(*) AS better_cnt
       FROM daily_entries
       WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = 'fleet'
         AND verify_status IN ('verified', 'pending', 'listed')
         AND (
           escaped > ?3
           OR (escaped = ?3 AND score > ?4)
           OR (escaped = ?3 AND score = ?4 AND elapsed_sec < ?5)
           OR (escaped = ?3 AND score = ?4 AND elapsed_sec = ?5 AND (created_at, id) < (?6, ?7))
         )`
    )
    .bind(engineVer, dailyKey, entry.escaped, entry.score, entry.elapsed_sec, entry.created_at, entry.id)
    .first();
  return Number(row?.better_cnt || 0) + 1;
}

// GET /api/daily?day=YYYY-MM-DD&side=droplet|fleet&mode=day|alltime&token=<optional>
export async function handleGetDaily(request, env, url, nowMs = Date.now(), ctx = null) {
  const todayKey = utcDateKey(nowMs);
  const mode = url.searchParams.get('mode') === 'alltime' ? 'alltime' : 'day';
  const rawDay = url.searchParams.get('day') || todayKey;
  const side = url.searchParams.get('side') || 'droplet';
  const rawToken = url.searchParams.get('token') || '';
  const limitParam = Number(url.searchParams.get('limit') || 20);
  const limit = Math.max(1, Math.min(50, Number.isFinite(limitParam) ? Math.floor(limitParam) : 20));

  if (mode === 'day' && !isValidDayKey(rawDay)) {
    return jsonResponse({ error: 'Invalid day parameter (expected YYYY-MM-DD)' }, { status: 400 });
  }
  if (!isValidSide(side)) {
    return jsonResponse({ error: 'Invalid side parameter (expected droplet or fleet)' }, { status: 400 });
  }

  const validToken = rawToken ? validatePlayerToken(rawToken) : '';
  const myTokenHash = validToken ? await sha256Hex(validToken) : '';

  const honor = myTokenHash
    ? await env.DB.prepare('SELECT earned_at FROM arena_honors WHERE player_token_hash = ?1').bind(myTokenHash).first()
    : null;
  const arenaHonorAt = honor?.earned_at ?? null;
  if (url.searchParams.get('mode') === 'honor') {
    return jsonResponse({ arenaHonorAt }, { cacheControl: 'no-store' });
  }

  if (mode === 'alltime') {
    const [listRes, countRow, myRow] = await Promise.all([
      env.DB.prepare(
        `SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
                avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
         FROM daily_verified
         WHERE engine_ver = ?1 AND player_side = ?2 AND verify_status = 'verified'
         ORDER BY ${orderByClause(side)}
         LIMIT ?3`
      )
        .bind(ENGINE_VER, side, limit)
        .all(),

      env.DB.prepare(
        `SELECT COUNT(*) AS total_entries, COUNT(DISTINCT daily_key) AS total_days, AVG(escaped) AS avg_escaped
         FROM daily_verified
         WHERE engine_ver = ?1 AND player_side = ?2 AND verify_status = 'verified'`
      )
        .bind(ENGINE_VER, side)
        .first(),

      myTokenHash
        ? env.DB.prepare(
            `SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
                    avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
             FROM daily_verified
             WHERE engine_ver = ?1 AND player_side = ?2 AND verify_status = 'verified' AND player_token_hash = ?3
             ORDER BY ${orderByClause(side)}
             LIMIT 1`
          )
            .bind(ENGINE_VER, side, myTokenHash)
            .first()
        : Promise.resolve(null),
    ]);

    const rows = listRes?.results || [];
    const leaderboard = rows.map((row, idx) => formatEntryRow(row, idx + 1, myTokenHash));

    let myEntry = null;
    if (myRow) {
      const inTop = leaderboard.find((e) => e.id === myRow.id);
      if (inTop) {
        myEntry = inTop;
      } else {
        const pos = await computeAllTimeRankPosition(env.DB, {
          engineVer: ENGINE_VER,
          side,
          entry: myRow,
        });
        myEntry = formatEntryRow(myRow, pos, myTokenHash);
      }
    }

    const totalEntries = Number(countRow?.total_entries || 0);
    const totalDays = Number(countRow?.total_days || 0);
    const avgEscaped =
      countRow && countRow.avg_escaped !== null && countRow.avg_escaped !== undefined
        ? Math.round(Number(countRow.avg_escaped) * 10) / 10
        : null;

    recordBusinessEvent(env, 'daily_board_view', {
      ctx,
      nowMs,
      side,
      mode: 'alltime',
      country: getRequestCountry(request),
      detail: 'top20',
      score: totalEntries,
      rollupRows: [{ metric: 'daily_board_view', dim: `alltime:${side}` }],
      logFields: { totalEntries, totalDays },
    });

    return jsonResponse(
      {
        serverUtcNow: nowMs,
        todayKey,
        todaySeed: dailySeedFromKey(todayKey),
        nextResetUtcMs: nextUtcResetMs(nowMs),
        mode: 'alltime',
        arenaHonorAt,
        day: '',
        seed: '',
        side,
        engineVer: ENGINE_VER,
        stats: {
          entries: totalEntries,
          days: totalDays,
          avgEscaped,
        },
        leaderboard,
        myEntry,
      },
      {
        cacheControl: myTokenHash ? 'no-store' : 'public, max-age=30',
      }
    );
  }

  const [listRes, countRow, statRow, myRow] = await Promise.all([
    env.DB.prepare(
      `SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
              avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
       FROM daily_entries
       WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3
         AND verify_status IN ('verified', 'pending', 'listed')
       ORDER BY ${orderByClause(side)}
       LIMIT ?4`
    )
      .bind(ENGINE_VER, rawDay, side, limit)
      .all(),

    env.DB.prepare(
      `SELECT COUNT(*) AS total_entries, AVG(escaped) AS avg_escaped
       FROM daily_entries
       WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3
         AND verify_status IN ('verified', 'pending', 'listed')`
    )
      .bind(ENGINE_VER, rawDay, side)
      .first(),

    env.DB.prepare(
      `SELECT submissions, unique_players, sum_escaped, sum_score
       FROM daily_stats
       WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3`
    )
      .bind(ENGINE_VER, rawDay, side)
      .first(),

    myTokenHash
      ? env.DB.prepare(
          `SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
                  avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at,
                  (SELECT escaped FROM daily_reviews WHERE id = daily_entries.id) AS review_escaped,
                  (SELECT score FROM daily_reviews WHERE id = daily_entries.id) AS review_score
           FROM daily_entries
           WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3 AND player_token_hash = ?4`
        )
          .bind(ENGINE_VER, rawDay, side, myTokenHash)
          .first()
      : Promise.resolve(null),
  ]);

  const rows = listRes?.results || [];
  const leaderboard = rows.map((row, idx) => formatEntryRow(row, idx + 1, myTokenHash));

  let myEntry = null;
  if (myRow && !['rejected', 'review'].includes(myRow.verify_status)) {
    const inTop = leaderboard.find((e) => e.id === myRow.id);
    if (inTop) {
      myEntry = inTop;
    } else {
      const pos = await computeRankPosition(env.DB, {
        engineVer: ENGINE_VER,
        dailyKey: rawDay,
        side,
        entry: myRow,
      });
      myEntry = formatEntryRow(myRow, pos, myTokenHash);
    }
  }

  const totalEntries = Number(countRow?.total_entries || 0);
  const avgEscaped =
    countRow && countRow.avg_escaped !== null && countRow.avg_escaped !== undefined
      ? Math.round(Number(countRow.avg_escaped) * 10) / 10
      : null;

  recordBusinessEvent(env, 'daily_board_view', {
    ctx,
    nowMs,
    side,
    mode: 'day',
    country: getRequestCountry(request),
    detail: rawDay,
    score: totalEntries,
    rollupRows: [{ metric: 'daily_board_view', dim: `day:${side}` }],
    logFields: { day: rawDay, totalEntries },
  });

  return jsonResponse(
    {
      serverUtcNow: nowMs,
      todayKey,
      todaySeed: dailySeedFromKey(todayKey),
      nextResetUtcMs: nextUtcResetMs(nowMs),
      mode: 'day',
      arenaHonorAt,
      day: rawDay,
      myReview: myRow?.review_escaped != null
        ? { escaped: myRow.review_escaped, score: myRow.review_score } : null,
      seed: dailySeedFromKey(rawDay),
      side,
      engineVer: ENGINE_VER,
      stats: {
        entries: totalEntries,
        submissions: Number(statRow?.submissions || totalEntries),
        avgEscaped,
      },
      leaderboard,
      myEntry,
    },
    {
      cacheControl: myTokenHash ? 'no-store' : 'public, max-age=15',
    }
  );
}

async function claimUniqueCallsign(db, { nickname, playerTokenHash, autoNickname, nowMs }) {
  const tryClaim = async (candidate) => {
    const lower = candidate.toLowerCase();
    const existing = await db
      .prepare('SELECT nickname, player_token_hash FROM callsigns WHERE nickname_lower = ?1')
      .bind(lower)
      .first();

    if (existing) {
      if (existing.player_token_hash === playerTokenHash) {
        if (existing.nickname !== candidate) {
          await db
            .prepare('UPDATE callsigns SET nickname = ?1, updated_at = ?2 WHERE nickname_lower = ?3')
            .bind(candidate, nowMs, lower)
            .run();
        }
        return { ok: true, nickname: candidate };
      }
      return { ok: false, taken: true };
    }

    const res = await db
      .prepare(
        `INSERT INTO callsigns (nickname_lower, nickname, player_token_hash, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?4)
         ON CONFLICT(nickname_lower) DO NOTHING`
      )
      .bind(lower, candidate, playerTokenHash, nowMs)
      .run();

    if (res?.meta?.changes) {
      return { ok: true, nickname: candidate };
    }
    return { ok: false, taken: true };
  };

  const firstTry = await tryClaim(nickname);
  if (firstTry.ok) {
    return { ok: true, nickname: firstTry.nickname, reassigned: false };
  }

  if (!autoNickname) {
    return {
      ok: false,
      status: 409,
      code: 'CALLSIGN_TAKEN',
      error: 'Callsign already taken — choose another or add a number.',
    };
  }

  // Preserve zero padding for new callsigns and the original numbering of legacy aliases.
  const m = /^([A-Za-z0-9 _-]+?)-(\d{1,4})$/.exec(nickname);
  const rawBase = m ? m[1] : nickname;
  const startNum = m ? Number(m[2]) : 10;
  const padded = m?.[2].length === 3;
  const base = rawBase.slice(0, padded ? 12 : 11);

  for (let i = 1; i <= 16; i++) {
    let suffix;
    if (padded) {
      const next = i <= 6 ? (startNum + i - 1) % 999 + 1 : Math.floor(Math.random() * 999) + 1;
      suffix = String(next).padStart(3, '0');
    } else {
      suffix = i <= 6 ? (((startNum - 10 + i) % 990) + 990) % 990 + 10 : Math.floor(Math.random() * 8999) + 1000;
    }
    const candidate = `${base.slice(0, 15 - String(suffix).length)}-${suffix}`;
    const nextTry = await tryClaim(candidate);
    if (nextTry.ok) {
      return { ok: true, nickname: nextTry.nickname, reassigned: true };
    }
  }

  return {
    ok: false,
    status: 409,
    code: 'CALLSIGN_TAKEN',
    error: 'Callsign already taken — please roll a new callsign.',
  };
}

const TURNSTILE_ACTION = 'daily_submit';

export async function verifyTurnstileToken(token, request, env, { expectedAction = TURNSTILE_ACTION } = {}) {
  const secret = String(env.TURNSTILE_SECRET || '').trim();
  if (!secret) {
    return { ok: true };
  }

  const expectedHostnames = new Set(
    String(env.TURNSTILE_HOSTNAMES || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
  );

  if (typeof token !== 'string' || token.length === 0 || token.length > 2048 || expectedHostnames.size === 0) {
    return { ok: false, reason: token ? 'invalid_token_or_config' : 'missing_token' };
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '';

  const form = new URLSearchParams({
    secret,
    response: token,
  });
  if (clientIp) form.set('remoteip', clientIp);

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!res.ok) return { ok: false, reason: `siteverify_http_${res.status}` };
    const result = await res.json();
    const hostname = String(result?.hostname || '').toLowerCase();
    if (
      result?.success !== true ||
      result?.action !== expectedAction ||
      !expectedHostnames.has(hostname)
    ) {
      const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'].slice(0, 4).join(',') : '';
      const reason =
        result?.success !== true
          ? `siteverify_rejected${codes ? `:${codes}` : ''}`
          : result?.action !== expectedAction
            ? 'action_mismatch'
            : 'hostname_mismatch';
      return { ok: false, reason };
    }
    return { ok: true, reason: 'ok' };
  } catch (err) {
    return { ok: false, reason: `siteverify_exception:${String(err?.name || 'error')}` };
  }
}

async function triggerVerifyWorkflow(env, nowMs) {
  const token = String(env.GITHUB_DISPATCH_TOKEN || '').trim();
  const repo = String(env.GITHUB_REPO || '').trim();
  if (!token || !repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    return;
  }

  try {
    // Global 15-second edge dedup bucket in existing daily_rate_limits table (auto-pruned after 5 min).
    const bucket15s = Math.floor(nowMs / 15_000);
    const windowMin = Math.floor(nowMs / 60_000);
    const row = await env.DB.prepare(
      `INSERT INTO daily_rate_limits (key_hash, window_min, cnt)
       VALUES (?1, ?2, 1)
       ON CONFLICT(key_hash, window_min) DO UPDATE SET cnt = cnt + 1
       RETURNING cnt`
    )
      .bind(`gh_dispatch:${bucket15s}`, windowMin)
      .first();

    if (Number(row?.cnt || 0) > 1) return;

    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/verify-daily.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'droplet2000-worker',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({ ref: 'main' }),
      }
    );
    if (!ghRes.ok) {
      recordErrorEvent(env, {
        level: 'warn',
        event: 'verify_dispatch_failed',
        route: '/api/daily/submit',
        status: ghRes.status,
        reason: `github_http_${ghRes.status}`,
        detail: repo,
      });
    } else {
      emitStructuredLog('info', 'verify_dispatch_triggered', { repo });
    }
  } catch (err) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'verify_dispatch_failed',
      route: '/api/daily/submit',
      status: 500,
      reason: 'dispatch_exception',
      logFields: { error: String(err?.message || err) },
    });
  }
}

// POST /api/daily/submit
export async function handleSubmitDaily(request, env, ctx, nowMs = Date.now()) {
  const reqCountry = getRequestCountry(request);
  const rl = await checkRateLimit(env.DB, ctx, request, env, { limitPerMin: 6, nowMs });
  if (!rl.allowed) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'rate_limited',
      route: '/api/daily/submit',
      status: 429,
      reason: 'rate_limited',
      country: reqCountry,
      detail: 'submit_min',
      logFields: { count: rl.count, limit: rl.limit },
    });
    return jsonResponse(
      { error: 'Too many submissions, please wait a moment.' },
      { status: 429, extraHeaders: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const parsed = await readBoundedJson(request, MAX_SUBMIT_BYTES);
  if (!parsed.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/daily/submit',
      status: parsed.status,
      reason: 'validation_failed',
      country: reqCountry,
      detail: 'json_body',
      logFields: { error: parsed.error },
    });
    return jsonResponse({ error: parsed.error }, { status: parsed.status });
  }
  const body = parsed.data;
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Invalid JSON object' }, { status: 400 });
  }

  const turnstileCheck = await verifyTurnstileToken(body['cf-turnstile-response'], request, env);
  if (!turnstileCheck.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'turnstile_failed',
      route: '/api/daily/submit',
      status: 403,
      reason: turnstileCheck.reason || 'turnstile_failed',
      country: reqCountry,
      detail: TURNSTILE_ACTION,
    });
    return jsonResponse(
      { error: 'Verification check failed — please try again.', code: 'TURNSTILE_FAILED' },
      { status: 403 }
    );
  }

  const engineVer = String(body.engineVer || '');
  if (engineVer !== ENGINE_VER) {
    return jsonResponse({ error: `Engine version mismatch (expected ${ENGINE_VER})` }, { status: 400 });
  }

  const dailyKey = String(body.dailyKey || '');
  if (!isAllowedSubmitDay(dailyKey, nowMs)) {
    return jsonResponse({ error: 'Submission day is outside the active UTC daily window' }, { status: 400 });
  }

  const playerSide = String(body.playerSide || '');
  if (!isValidSide(playerSide)) {
    return jsonResponse({ error: 'Invalid playerSide' }, { status: 400 });
  }

  const rawNickname = sanitizeNickname(body.nickname);
  if (!rawNickname) {
    return jsonResponse({ error: 'Callsign must be 2 to 16 English characters (A-Z, 0-9, -, _)' }, { status: 400 });
  }
  const autoNickname = body.autoNickname === true;

  const playerToken = validatePlayerToken(body.playerToken);
  if (!playerToken) {
    return jsonResponse({ error: 'Invalid playerToken' }, { status: 400 });
  }

  const expectedSeed = dailySeedFromKey(dailyKey);
  const replayCheck = decodeAndValidateDdr1(body.replayDdr1, {
    expectedSeed,
    expectedSide: playerSide,
  });
  if (!replayCheck.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'validation_failed',
      route: '/api/daily/submit',
      status: 400,
      reason: 'validation_failed',
      country: reqCountry,
      side: playerSide,
      detail: 'ddr1_invalid',
      logFields: { error: replayCheck.error, dailyKey },
    });
    return jsonResponse({ error: replayCheck.error }, { status: 400 });
  }

  const sm = replayCheck.summary;
  const country = String(request.cf?.country || '').toUpperCase().slice(0, 2);
  const [playerTokenHash, replayHash] = await Promise.all([
    sha256Hex(playerToken),
    sha256Hex(body.replayDdr1),
  ]);

  // Idempotent duplicate replay check
  const dupRow = await env.DB.prepare(
    `SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
            avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
     FROM daily_entries
     WHERE replay_hash = ?1
     UNION ALL
     SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
            avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
     FROM daily_prior WHERE replay_hash = ?1
     UNION ALL
     SELECT id, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
            avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
     FROM daily_reviews WHERE replay_hash = ?1`
  )
    .bind(replayHash)
    .first();

  if (dupRow) {
    if (dupRow.verify_status === 'review' || dupRow.verify_status === 'rejected') {
      return jsonResponse({ code: dupRow.verify_status === 'review' ? 'UNDER_REVIEW' : 'INVALID_REPLAY',
        error: 'Replay is not ranked' }, { status: 400 });
    }
    const [pos, countRow] = await Promise.all([
      computeRankPosition(env.DB, { engineVer: ENGINE_VER, dailyKey, side: playerSide, entry: dupRow }),
      env.DB.prepare(
        `SELECT COUNT(*) AS total_entries FROM daily_entries
         WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3
           AND verify_status IN ('verified', 'pending', 'listed')`
      )
        .bind(ENGINE_VER, dailyKey, playerSide)
        .first(),
    ]);
    return jsonResponse({
      duplicate: true,
      improved: false,
      claimedNickname: dupRow.nickname,
      reassigned: false,
      totalEntries: Number(countRow?.total_entries || 1),
      entry: formatEntryRow(dupRow, pos, playerTokenHash),
    });
  }

  const claim = await claimUniqueCallsign(env.DB, {
    nickname: rawNickname,
    playerTokenHash,
    autoNickname,
    nowMs,
  });
  if (!claim.ok) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'callsign_taken',
      route: '/api/daily/submit',
      status: claim.status || 409,
      reason: 'callsign_taken',
      country: reqCountry,
      side: playerSide,
      detail: dailyKey,
    });
    return jsonResponse({ error: claim.error, code: claim.code }, { status: claim.status || 409 });
  }
  const nickname = claim.nickname;

  const existing = await env.DB.prepare(
    `SELECT id, replay_hash, share_code, daily_key, seed, nickname, country, rank, score, destroyed, escaped, over_g_escaped,
            avg_dist_km, elapsed_sec, verify_status, attempts, player_token_hash, created_at
     FROM daily_entries
     WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3 AND player_token_hash = ?4`
  )
    .bind(ENGINE_VER, dailyKey, playerSide, playerTokenHash)
    .first();

  let savedRow;
  let improved = false;
  let isNewPlayer = false;

  if (!existing) {
    isNewPlayer = true;
    improved = true;
    const id = crypto.randomUUID();
    const shareCode = generateShareCode(8);
    await env.DB.prepare(
      `INSERT INTO daily_entries (
         id, share_code, engine_ver, daily_key, seed, player_side, player_token_hash,
         nickname, country, rank, score, destroyed, escaped, over_g_escaped,
         avg_dist_km, elapsed_sec, exact_ticks, action_count,
         replay_ddr1, replay_hash, verify_status, verify_error, attempts, created_at, updated_at
       ) VALUES (
         ?1, ?2, ?3, ?4, ?5, ?6, ?7,
         ?8, ?9, ?10, ?11, ?12, ?13, ?14,
         ?15, ?16, ?17, ?18,
         ?19, ?20, 'pending', '', 1, ?21, ?21
       )`
    )
      .bind(
        id,
        shareCode,
        ENGINE_VER,
        dailyKey,
        expectedSeed,
        playerSide,
        playerTokenHash,
        nickname,
        country,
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

    savedRow = {
      id,
      share_code: shareCode,
      daily_key: dailyKey,
      seed: expectedSeed,
      nickname,
      country,
      rank: sm.rank,
      score: sm.score,
      destroyed: sm.destroyed,
      escaped: sm.escaped,
      over_g_escaped: sm.overGEscaped,
      avg_dist_km: sm.avgDistKm,
      elapsed_sec: sm.elapsedSec,
      verify_status: 'pending',
      attempts: 1,
      player_token_hash: playerTokenHash,
      created_at: nowMs,
    };
  } else {
    const existingComparable = {
      escaped: existing.escaped,
      score: existing.score,
      avgDistKm: existing.avg_dist_km,
      elapsedSec: existing.elapsed_sec,
    };
    const shouldReplace = ['review', 'rejected'].includes(existing.verify_status) || isBetterEntry(sm, existingComparable, playerSide);

    if (shouldReplace) {
      improved = true;
      const replaced = await env.DB.prepare(
        `UPDATE daily_entries
         SET nickname = ?1, country = ?2, rank = ?3, score = ?4, destroyed = ?5,
             escaped = ?6, over_g_escaped = ?7, avg_dist_km = ?8, elapsed_sec = ?9,
             exact_ticks = ?10, action_count = ?11, replay_ddr1 = ?12, replay_hash = ?13,
             verify_status = 'pending', verify_error = '', attempts = attempts + 1, updated_at = ?14
         WHERE id = ?15 AND replay_hash = ?16
           AND NOT EXISTS (SELECT 1 FROM daily_prior WHERE replay_hash = ?13)`
      )
        .bind(
          nickname,
          country,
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
          nowMs,
          existing.id,
          existing.replay_hash
        )
        .run();
      if (!replaced.meta.changes) return jsonResponse({ error: 'Best changed. Retry.' }, { status: 409 });

      savedRow = {
        ...existing,
        nickname,
        country,
        rank: sm.rank,
        score: sm.score,
        destroyed: sm.destroyed,
        escaped: sm.escaped,
        over_g_escaped: sm.overGEscaped,
        avg_dist_km: sm.avgDistKm,
        elapsed_sec: sm.elapsedSec,
        verify_status: 'pending',
        attempts: existing.attempts + 1,
      };
    } else {
      improved = false;
      await env.DB.prepare(
        // Pending updated_at is the enqueue time of this exact replay. A weaker run
        // changes the nickname/attempts but must not restart its verification clock.
        `UPDATE daily_entries SET nickname = ?1, attempts = attempts + 1,
          updated_at = CASE WHEN verify_status = 'pending' THEN updated_at ELSE ?2 END WHERE id = ?3`
      )
        .bind(nickname, nowMs, existing.id)
        .run();
      savedRow = {
        ...existing,
        nickname,
        attempts: existing.attempts + 1,
      };
    }
  }

  // Update daily macro stats
  await env.DB.prepare(
    `INSERT INTO daily_stats (engine_ver, daily_key, player_side, submissions, unique_players, sum_escaped, sum_score)
     VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6)
     ON CONFLICT(engine_ver, daily_key, player_side) DO UPDATE SET
       submissions = submissions + 1,
       unique_players = unique_players + ?4,
       sum_escaped = sum_escaped + ?5,
       sum_score = sum_score + ?6`
  )
    .bind(ENGINE_VER, dailyKey, playerSide, isNewPlayer ? 1 : 0, sm.escaped, sm.score)
    .run();

  const [pos, countRow] = await Promise.all([
    computeRankPosition(env.DB, { engineVer: ENGINE_VER, dailyKey, side: playerSide, entry: savedRow }),
    env.DB.prepare(
      `SELECT COUNT(*) AS total_entries FROM daily_entries
       WHERE engine_ver = ?1 AND daily_key = ?2 AND player_side = ?3
         AND verify_status IN ('verified', 'pending', 'listed')`
    )
      .bind(ENGINE_VER, dailyKey, playerSide)
      .first(),
  ]);

  // Ordinary runs stay on the daily board without a replay job. Compare
  // against certified history only, so provisional scores cannot block a candidate.
  if (improved && pos > 10 &&
      await computeAllTimeRankPosition(env.DB, { engineVer: ENGINE_VER, side: playerSide, entry: savedRow }) > 20) {
    // Recheck daily placement atomically in case a provisional leader just left.
    const listed = await env.DB.prepare(
      `UPDATE daily_entries SET verify_status = 'listed'
       WHERE id = ?1 AND replay_hash = ?2 AND verify_status = 'pending'
         AND id NOT IN (SELECT id FROM daily_entries
           WHERE engine_ver = ?3 AND daily_key = ?4 AND player_side = ?5
             AND verify_status IN ('verified', 'pending', 'listed')
           ORDER BY ${orderByClause(playerSide)} LIMIT 10)`
    ).bind(savedRow.id, replayHash, ENGINE_VER, dailyKey, playerSide).run();
    if (listed.meta.changes) savedRow.verify_status = 'listed';
  }

  if (improved && savedRow.verify_status === 'pending' && env.GITHUB_DISPATCH_TOKEN && ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(triggerVerifyWorkflow(env, nowMs));
  }

  const submitDetail = isNewPlayer ? 'new' : improved ? 'improved' : 'repeat';
  recordBusinessEvent(env, 'daily_submit', {
    ctx,
    nowMs,
    side: playerSide,
    mode: 'daily',
    rank: sm.rank,
    country: country || reqCountry,
    detail: submitDetail,
    score: sm.score,
    escaped: sm.escaped,
    destroyed: sm.destroyed,
    elapsedSec: sm.elapsedSec,
    avgDistKm: sm.avgDistKm,
    rollupRows: [
      { metric: 'daily_submit', dim: `${playerSide}:${submitDetail}`, cnt: 1, sum1: sm.score, sum2: sm.escaped },
    ],
    logFields: {
      dailyKey,
      position: pos,
      totalEntries: Number(countRow?.total_entries || 1),
      improved,
      isNewPlayer,
      shareCode: savedRow.share_code || '',
    },
  });

  return jsonResponse(
    {
      duplicate: false,
      improved,
      claimedNickname: nickname,
      reassigned: claim.reassigned,
      totalEntries: Number(countRow?.total_entries || 1),
      entry: formatEntryRow(savedRow, pos, playerTokenHash),
    },
    { status: isNewPlayer ? 201 : 200 }
  );
}

// GET /api/daily/replay/:id
export async function handleGetReplay(request, env, id) {
  const country = getRequestCountry(request);
  if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
    return jsonResponse({ error: 'Invalid replay id' }, { status: 400 });
  }
  const row = await env.DB.prepare(
    `SELECT id, engine_ver, share_code, daily_key, seed, player_side, nickname, verify_status, replay_ddr1
     FROM daily_entries
     WHERE id = ?1 AND verify_status IN ('verified', 'pending', 'listed')
     UNION ALL
     SELECT id, engine_ver, share_code, daily_key, seed, player_side, nickname, verify_status, replay_ddr1
     FROM daily_prior WHERE id = ?1`
  )
    .bind(id)
    .first();

  if (!row) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'daily_replay_not_found',
      route: '/api/daily/replay/:id',
      status: 404,
      reason: 'not_found',
      country,
    });
    return jsonResponse({ error: 'Replay not found' }, { status: 404 });
  }

  return jsonResponse(
    {
      id: row.id,
      engineVer: row.engine_ver || '',
      shareCode: row.share_code || '',
      dailyKey: row.daily_key,
      seed: row.seed,
      playerSide: row.player_side,
      nickname: row.nickname,
      verifyStatus: row.verify_status,
      replayDdr1: row.replay_ddr1,
    },
    { cacheControl: 'public, max-age=3600' }
  );
}

async function authorizeInternal(request, env) {
  const expected = env.VERIFY_ADMIN_TOKEN || '';
  if (!expected) return false;
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const provided = auth.slice(7).trim();
  return timingSafeEqualStrings(provided, expected);
}

// GET /api/internal/pending?limit=25
export async function handleInternalPending(request, env, url) {
  if (!(await authorizeInternal(request, env))) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'verify_auth_failed',
      route: '/api/internal/pending',
      status: 401,
      reason: 'unauthorized',
      country: getRequestCountry(request),
    });
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 });
  }
  const limitParam = Number(url.searchParams.get('limit') || 25);
  const limit = Math.max(1, Math.min(50, Number.isFinite(limitParam) ? Math.floor(limitParam) : 25));

  const res = await env.DB.prepare(
    `SELECT id, engine_ver, daily_key, seed, player_side, rank, score,
            destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
            exact_ticks, action_count, replay_ddr1, replay_hash, created_at, updated_at
     FROM daily_entries
     WHERE verify_status = 'pending' AND engine_ver = ?1
     ORDER BY updated_at ASC, id ASC
     LIMIT ?2`
  )
    .bind(ENGINE_VER, limit)
    .all();

  return jsonResponse({
    engineVer: ENGINE_VER,
    items: (res?.results || []).map((r) => ({
      id: r.id,
      dailyKey: r.daily_key,
      seed: r.seed,
      playerSide: r.player_side,
      replayDdr1: r.replay_ddr1,
      replayHash: r.replay_hash,
      queuedAt: r.updated_at,
      claimed: {
        rank: r.rank,
        score: r.score,
        destroyed: r.destroyed,
        escaped: r.escaped,
        overGEscaped: r.over_g_escaped,
        avgDistKm: r.avg_dist_km,
        elapsedSec: r.elapsed_sec,
        exactTicks: r.exact_ticks,
        actionCount: r.action_count,
      },
    })),
  });
}

// POST /api/internal/verify-results
export async function handleInternalVerifyResults(request, env, nowMs = Date.now(), ctx = null) {
  if (!(await authorizeInternal(request, env))) {
    recordErrorEvent(env, {
      level: 'warn',
      event: 'verify_auth_failed',
      route: '/api/internal/verify-results',
      status: 401,
      reason: 'unauthorized',
      country: getRequestCountry(request),
    });
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 });
  }
  const parsed = await readBoundedJson(request, 64 * 1024);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, { status: parsed.status });
  }
  const results = parsed.data?.results;
  if (!Array.isArray(results) || results.length === 0 || results.length > 50) {
    return jsonResponse({ error: 'results must be a non-empty array (max 50)' }, { status: 400 });
  }

  let updated = 0;
  let verifiedCount = 0;
  let rejectedCount = 0;
  let reviewCount = 0;
  const delays = [0, 0, 0];
  for (const item of results) {
    if (!item || typeof item.id !== 'string' || typeof item.replayHash !== 'string') continue;
    if (!['verified', 'rejected', 'review'].includes(item.status)) continue;
    const errText = typeof item.error === 'string' ? item.error.slice(0, 200) : '';
    const r = await env.DB.prepare(
      `UPDATE daily_entries
       SET verify_status = ?1, verify_error = ?2, updated_at = ?3
       WHERE id = ?4 AND verify_status = 'pending' AND replay_hash = ?5 AND engine_ver = ?6`
    )
      .bind(item.status, errText, nowMs, item.id, item.replayHash, ENGINE_VER)
      .run();
    if (r?.meta?.changes) {
      updated++; // One matched entry. D1 changes may also include the honor trigger.
      if (Number.isSafeInteger(item.queuedAt) && item.queuedAt > 0 && item.queuedAt <= nowMs) {
        const wait = nowMs - item.queuedAt;
        delays[wait < 60000 ? 0 : wait < 300000 ? 1 : 2]++;
      }
      if (item.status === 'verified') verifiedCount++;
      else if (item.status === 'review') reviewCount++;
      else rejectedCount++;
    }
  }

  if (!updated) return jsonResponse({ ok: true, updated });
  recordBusinessEvent(env, 'daily_verified', {
    ctx,
    nowMs,
    mode: 'verifier',
    detail: reviewCount ? 'has_review' : rejectedCount ? 'has_rejected' : 'all_clean',
    score: updated,
    escaped: verifiedCount,
    destroyed: rejectedCount,
    rollupRows: [
      { metric: 'daily_verified', dim: 'batch', cnt: updated, sum1: verifiedCount, sum2: rejectedCount },
      ...(reviewCount ? [{ metric: 'daily_review', dim: 'mismatch', cnt: reviewCount }] : []),
      ...delays.map((cnt, i) => ({ metric: 'journey', dim: 'verification:' + ['fast','normal','slow'][i], cnt }))
        .filter(r => r.cnt),
    ],
    logFields: { updated, verifiedCount, rejectedCount, reviewCount },
  });

  return jsonResponse({ ok: true, updated });
}
