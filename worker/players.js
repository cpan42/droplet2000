import { playerPolicy, timelineCountry } from './timeline.js';

const uuid = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
const bounded = (v,max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const encoder = new TextEncoder();

// This dedicated key must not be reused for rate limits, public profiles or the arena.
async function playerKey(secret, token, born) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode('browser-v1/' + born + '/' + token));
  return Array.from(new Uint8Array(mac), n => n.toString(16).padStart(2,'0')).join('');
}

// Independent of visit_timeline. Never log the payload or feed IDs into rollups.
export async function recordPlayer(request, env, b, now) {
  const policy = playerPolicy(request, env);
  // Re-evaluate at receipt. Never treat the automatic default as EU consent.
  if (!policy) return;
  if (b.automatic === true) {
    if (policy !== 'auto' || b.consent !== undefined) return;
  } else if (b.consent !== true) return;
  const { player_id, born, page, ordinal, seconds, side, mode, outcome, rank, score, escaped, sid } = b;
  if (!uuid(player_id) || !uuid(page) || page === player_id || !bounded(ordinal,10000) ||
      !bounded(born, now + 300000) || born + 90 * 86400000 <= now ||
      typeof b.build !== 'string' || !/^[a-f0-9]{8}$/.test(b.build)) return;
  const finished = outcome === 'finish';
  if (ordinal && (!['fleet','droplet'].includes(side) || !['custom','daily','practice','challenge'].includes(mode) ||
      !bounded(seconds,86400) || !['playing','restart','quit','finish'].includes(outcome) ||
      (finished && (!['SSS','S','A','B','C','D'].includes(rank) || !bounded(score,200000) || !bounded(escaped,2000))))) return;
  const key = await playerKey(env.PLAYER_ID_KEY, player_id, born);
  // Idempotent under duplicates and out-of-order beacons. Terminal results win.
  await env.DB.prepare(`INSERT INTO player_activity
    (player_key,page_key,ordinal,expires,first_ms,last_ms,side,mode,seconds,outcome,rank,score,escaped,build,sid)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(player_key,page_key,ordinal) DO UPDATE SET
      last_ms=excluded.last_ms,seconds=excluded.seconds,outcome=excluded.outcome,
      rank=excluded.rank,score=excluded.score,escaped=excluded.escaped
    WHERE player_activity.outcome='playing' AND player_activity.side=excluded.side
      AND player_activity.mode=excluded.mode AND
      (excluded.outcome!='playing' OR excluded.seconds>player_activity.seconds)`)
    .bind(key,page,ordinal,Math.min(born,now)+90*86400000,now-(ordinal ? seconds*1000 : 0),now,
      ordinal ? side : null,ordinal ? mode : null,ordinal ? seconds : 0,ordinal ? outcome : null,
      ordinal && finished ? rank : null,ordinal && finished ? score : null,ordinal && finished ? escaped : null,
      b.build,!ordinal && timelineCountry(request,env) && uuid(sid) && sid !== player_id && sid !== page ? sid : null).run();
}

export async function purgePlayers(db, now) {
  await db.batch([
    db.prepare('DELETE FROM player_activity WHERE expires <= ?').bind(now),
    db.prepare('UPDATE player_activity SET sid=NULL WHERE sid IS NOT NULL AND first_ms < ?').bind(now-7*86400000),
  ]);
}
