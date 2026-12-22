import { normalizeSource } from '../src/core/attribution.js';

// Only the trusted edge country can enable a page. Empty configuration,
// missing geolocation, bots and privacy signals always fail closed.
export function timelineCountry(request, env) {
  const country = request.cf?.country;
  if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) || country === 'XX' ||
      request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1' ||
      /bot|crawler|spider|preview/i.test(request.headers.get('User-Agent') || '')) return '';
  return String(env.TIMELINE_COUNTRIES || '').split(',').some(c => c.trim() === country) ? country : '';
}

export function timelinePage(request, env, response) {
  if (request.method !== 'GET' || response.status !== 200 ||
      !response.headers.get('Content-Type')?.startsWith('text/html') ||
      !timelineCountry(request, env)) return response;
  // Stream the flag into this response only, leaving the CSP-hashed script intact.
  const page = new HTMLRewriter().on('html', {
    element(node) { node.setAttribute('data-timeline', ''); },
  }).transform(response);
  page.headers.set('Cache-Control', 'private, no-store');
  page.headers.delete('ETag');
  return page;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const uuid = id => typeof id === 'string' && UUID.test(id);
const bounded = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const orders = new Set(['tap','drag','S','D','F','H','R','Z','restart','quit']);
const modes = new Set(['custom','daily','practice','challenge']);
const ranks = new Set(['SSS','S','A','B','C','D']);

function validRow(row, ui) {
  if (!Array.isArray(row)) return false;
  const [time, match, kind, tick, a, b, c, d] = row;
  if (!bounded(time, 2 ** 31) || !bounded(tick, 216000) || (match !== null && !uuid(match))) return false;
  if (kind === 'start') return match && row.length === 6 && tick === 0 &&
    (a === 'droplet' || a === 'fleet') && modes.has(b);
  if (kind === 'finish') return match && row.length === 8 && ranks.has(a) &&
    bounded(b, 200000) && bounded(c, 2000) && bounded(d, 2000);
  if (row.length !== 4) return false;
  if (orders.has(kind)) return !!match;
  return tick === 0 && (kind === 'visit' || kind === 'report' || kind === 'replay' || ui.has(kind));
}

// Do not copy unvalidated client fields into storage or print IDs in logs.
export function timelineStatement(db, trace, country, now, ui) {
  if (!trace || !db || !uuid(trace.sid) || !bounded(trace.seq, 2 ** 31) || !trace.seq ||
      typeof trace.client !== 'string' || !/^[ze][md]$/.test(trace.client) ||
      !Array.isArray(trace.rows) || !trace.rows.length || trace.rows.length > 24 ||
      !trace.rows.every((row, i) => validRow(row, ui) && (!i || row[0] >= trace.rows[i-1][0]))) return null;
  return db.prepare(`INSERT INTO visit_timeline (sid,seq,received,source,client,country,events)
    VALUES (?,?,?,?,?,?,?) ON CONFLICT(sid,seq) DO NOTHING`)
    .bind(trace.sid, trace.seq, now, normalizeSource(trace), trace.client,
      /^[A-Z]{2}$/.test(country) ? country : 'XX', JSON.stringify(trace.rows));
}

export function purgeTimeline(db, now) {
  return db.prepare('DELETE FROM visit_timeline WHERE received < ?')
    .bind(now - 7 * 86400000).run();
}
