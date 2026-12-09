// Stateless D1-backed per-minute rate limiter using salted IP hashes (no plaintext IPs stored).

import { sha256Hex } from './validate.js';

export async function checkRateLimit(db, ctx, request, env, { limitPerMin = 6, scope = 'submit', nowMs = Date.now() } = {}) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local-dev';
  const salt = env.IP_HASH_SALT || 'droplet2000-local-salt';
  const windowMin = Math.floor(nowMs / 60_000);
  const keyHash = await sha256Hex(`${salt}:${scope}:${ip}`);

  const row = await db
    .prepare(
      `INSERT INTO daily_rate_limits (key_hash, window_min, cnt)
       VALUES (?1, ?2, 1)
       ON CONFLICT(key_hash, window_min) DO UPDATE SET cnt = cnt + 1
       RETURNING cnt`
    )
    .bind(keyHash, windowMin)
    .first();

  // Opportunistically prune stale minute buckets off the critical response path.
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(
      db
        .prepare('DELETE FROM daily_rate_limits WHERE window_min < ?1')
        .bind(windowMin - 5)
        .run()
        .catch(() => {})
    );
  }

  const count = Number(row?.cnt || 0);
  return {
    allowed: count <= limitPerMin,
    count,
    limit: limitPerMin,
    retryAfterSec: 60 - Math.floor((nowMs / 1000) % 60),
  };
}

export async function checkDailyQuota(db, ctx, request, env, { limitPerDay = 50, scope = 'share_day', nowMs = Date.now() } = {}) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local-dev';
  const salt = env.IP_HASH_SALT || 'droplet2000-local-salt';
  // Store UTC end-of-day minute so per-minute pruner keeps today's bucket intact and auto-purges after UTC 00:05.
  const endOfUtcDayMin = (Math.floor(nowMs / 86_400_000) + 1) * 1440;
  const keyHash = await sha256Hex(`${salt}:${scope}:${ip}`);

  const row = await db
    .prepare(
      `INSERT INTO daily_rate_limits (key_hash, window_min, cnt)
       VALUES (?1, ?2, 1)
       ON CONFLICT(key_hash, window_min) DO UPDATE SET cnt = cnt + 1
       RETURNING cnt`
    )
    .bind(keyHash, endOfUtcDayMin)
    .first();

  const count = Number(row?.cnt || 0);
  const retryAfterSec = Math.max(60, endOfUtcDayMin * 60 - Math.floor(nowMs / 1000));
  return {
    allowed: count <= limitPerDay,
    count,
    limit: limitPerDay,
    retryAfterSec,
  };
}
