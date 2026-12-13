import { jsonResponse } from './daily.js';
import { checkRateLimit } from './rateLimit.js';
import { getRequestCountry, recordBusinessEvent, recordAcquisition } from './telemetry.js';
import { readBoundedJson, sha256Hex } from './validate.js';

export async function handleSiteLikes(request, env, ctx) {
  const readTotal = env.DB.prepare('SELECT total FROM site_like_total WHERE id = 1');
  if (request.method === 'GET') {
    const { total } = await readTotal.first();
    return jsonResponse({ total });
  }

  const headers = request.headers;
  if (headers.get('Origin') !== new URL(request.url).origin || headers.get('Sec-Fetch-Site') === 'cross-site') {
    return jsonResponse({ error: 'Invalid origin' }, { status: 403 });
  }
  const body = await readBoundedJson(request, 512);
  if (!body.ok) return jsonResponse({ error: body.error }, { status: body.status });
  const { token, metrics, lang, mobile } = body.data || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) {
    return jsonResponse({ error: 'Invalid token' }, { status: 400 });
  }

  const limit = await checkRateLimit(env.DB, ctx, request, env, { scope: 'site_like', limitPerMin: 10 });
  if (!limit.allowed) {
    return jsonResponse({ error: 'Try again later' }, {
      status: 429, extraHeaders: { 'Retry-After': String(limit.retryAfterSec) },
    });
  }

  const hash = await sha256Hex('site_like:' + token);
  const [insert, count] = await env.DB.batch([
    env.DB.prepare('INSERT INTO site_likes (token_hash) VALUES (?1) ON CONFLICT DO NOTHING RETURNING 1 AS added').bind(hash),
    readTotal,
  ]);
  const added = insert.results.length > 0;
  // Only the Worker can emit this action. Never accept it through the client beacon.
  if (added && metrics === true && headers.get('DNT') !== '1' && headers.get('Sec-GPC') !== '1') {
    recordAcquisition(request, env, ctx, 'like', body.data.visit);
    const action = 'site_like';
    const country = getRequestCountry(request);
    const language = lang === 'zh' ? 'zh' : 'en';
    const device = mobile === true ? 'mobile' : 'desktop';
    recordBusinessEvent(env, 'ui_action', {
      ctx, mode: action, country, detail: language + ':' + device,
      rollupRows: [
        { metric: 'ui_action', dim: action },
        { metric: 'site_like_country', dim: country || 'XX' },
      ],
      logFields: { action, lang: language, device },
    });
  }
  return jsonResponse({ total: count.results[0].total, added });
}
