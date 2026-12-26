import { normalizeSource } from '../src/core/attribution.js';

// Only trusted edge signals can identify EU visits. Unknown locations use
// the same learning default as non-EU visits, independently of timelines.
const euCountries = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));

function privacyBlocked(request) {
  return request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1' ||
    /bot|crawler|spider|preview/i.test(request.headers.get('User-Agent') || '');
}

export function timelineCountry(request, env) {
  const country = request.cf?.country;
  if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) || country === 'XX' ||
      privacyBlocked(request)) return '';
  return String(env.TIMELINE_COUNTRIES || '').split(',').some(c => c.trim() === country) ? country : '';
}

function isEU(request) {
  const { country, isEUCountry } = request.cf || {};
  return euCountries.has(country) || ['1',1,true].includes(isEUCountry);
}

export function playerPolicy(request, env) {
  if (privacyBlocked(request) || typeof env.PLAYER_ID_KEY !== 'string' || env.PLAYER_ID_KEY.length < 32) return '';
  return isEU(request) ? 'ask' : 'settings';
}

export function timelinePage(request, env, response, includeTimeline = true) {
  if (request.method !== 'GET' || response.status !== 200 ||
      !response.headers.get('Content-Type')?.startsWith('text/html')) return response;
  const timeline = includeTimeline && timelineCountry(request, env);
  const ask = isEU(request);
  const policy = privacyBlocked(request) ? 'off' : ask ? 'ask' : 'auto';
  // Only expose the policy, never the country. Do not cache a regional decision.
  const page = new HTMLRewriter().on('html', {
    element(node) {
      if (timeline) node.setAttribute('data-timeline', '');
      node.setAttribute('data-learning', policy);
      const player = includeTimeline && playerPolicy(request, env);
      if (player) node.setAttribute('data-player', player);
    },
  }).transform(response);
  page.headers.set('Cache-Control', 'private, no-store');
  page.headers.delete('ETag');
  return page;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const uuid = id => typeof id === 'string' && UUID.test(id);
const bounded = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const orders = new Set(['tap','drag','S','D','F','H','R','Z','restart','quit']);
const skills = new Set(['S','F','D','H','R','Z']);
const inputs = new Set(['keyboard','repeat','pointer']);
const reasons = new Set(['guideCooldown','guideLocked','guideActive','guideEnergy','guideNoBox','guideNoTarget']);

function validFailures(time, group) {
  if (!Array.isArray(group) || group.length !== 2) return false;
  const [count, mask] = group;
  // Bit zero is the first attempt. A group cannot straddle a page second.
  if (!bounded(count, 255) || !bounded(mask, (1 << (10 - time % 10)) - 1) || !(mask & 1)) return false;
  let occupied = 0;
  for (let bits = mask; bits; bits &= bits - 1) occupied++;
  return occupied <= count;
}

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
  // The original four-field visits and selections are still readable.
  if (kind === 'visit' && (row.length === 6 || (row.length === 7 && bounded(c, 4)))) return !match && !tick &&
    ['new','returning','unknown'].includes(a) && (b === '' || (typeof b === 'string' && /^[a-f0-9]{8}$/.test(b)));
  if (kind === 'hidden' || kind === 'visible') return !tick && row.length === 4;
  if (kind === 'fault') return !tick && row.length === 5 && ['script','promise','replay'].includes(a);
  if (!match) return row.length === 4 && tick === 0 && (kind === 'visit' || kind === 'replay' || ui.has(kind));
  if ((kind === 'drag' || kind === 'tap') && row.length === 7) return ['S','A','B','C','T'].includes(a) &&
    bounded(c,4) && (c || (kind === 'drag' && a !== 'T')) && bounded(b,c ? 24 : 2000) && b > 0;
  if (kind === 'drag_failed') return row.length === 5 && ['empty','busy','locked'].includes(a);
  // Older clients omit the input source and send one row per failure.
  if (skills.has(kind) && row.length === 5) return inputs.has(a);
  if (kind === 'skill_failed') return skills.has(a) && reasons.has(b) &&
    (row.length === 6 || (row.length === 8 && inputs.has(c) && validFailures(time, d)));
  if (kind === 'guide') return row.length === 5 && ['shown','skip','pan','tapHint','tapBox','under10','under30','later'].includes(a);
  if (kind === 'fps') return row.length === 5 && bounded(a,4);
  if (kind === 'downscale') return row.length === 6 && bounded(a,3) && bounded(b,4);
  if (row.length !== 4) return false;
  return orders.has(kind) || (tick === 0 && (kind === 'report' || kind === 'replay' || ui.has(kind)));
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
