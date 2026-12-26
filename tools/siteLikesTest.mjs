// Run the Worker against the real migration SQL without a local HTTP server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';

const sql = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(f => f.endsWith('.sql')).sort()) {
  sql.exec(fs.readFileSync('migrations/' + file, 'utf8'));
}
const DB = {
  prepare(query) {
    const stmt = sql.prepare(query.replace(/\?(\d+)/g, '?'));
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async first() { return stmt.get(...this.args); },
      async run() {
        const results = stmt.all(...this.args);
        return { results, meta:{ changes:sql.prepare('SELECT changes() AS n').get().n } };
      },
    };
  },
  async batch(stmts) { return Promise.all(stmts.map(s => s.run())); },
};
// Keep the rate-limit assertions within one minute even on a minute boundary.
const realNow = Date.now;
Date.now = () => 1800000000000;
const pending = [];
const ctx = { waitUntil(task) { pending.push(task); } };
const origin = 'https://droplet2000.com';
const token = 'a'.repeat(32);
const get = () => worker.fetch(new Request(origin + '/api/likes'), { DB }, ctx);
function post(data, headers = {}, path = '/api/likes') {
  return worker.fetch(new Request(origin + path, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  }), { DB }, ctx);
}
assert.deepEqual(await (await get()).json(), { total: 0 });
assert.equal((await post({ token }, { Origin: 'https://example.org' })).status, 403);
assert.equal((await post({ token: 'short' })).status, 400);
assert.equal((await post({ token: 'a'.repeat(600) })).status, 413);
assert.equal((await post({ event: 'ui_action', action: 'site_like' }, {}, '/api/metrics')).status, 400);

const attempts = await Promise.all([1, 2, 3].map(async () => {
  const res = await post({ token, metrics: true, lang: 'zh', country: 'FR', visit: { source: 'direct' } }, { 'CF-IPCountry': 'jp' });
  assert.equal(res.status, 200);
  return res.json();
}));
assert.equal(attempts.filter(x => x.added).length, 1);
assert.ok(attempts.every(x => x.total === 1));
assert.notEqual(sql.prepare('SELECT token_hash FROM site_likes').get().token_hash, token);

for (const [key, headers, metrics] of [
  ['b', { DNT: '1' }, true], ['c', { 'Sec-GPC': '1' }, true], ['d', {}, false],
]) {
  const result = await post({ token: key.repeat(32), metrics }, headers);
  assert.equal((await result.json()).added, true);
}
for (const [key, headers] of [['e', { 'CF-IPCountry': 'US' }], ['f', {}]]) {
  const res = await post({ token: key.repeat(32), metrics: true }, headers);
  assert.equal((await res.json()).added, true);
}
for (let n = 8; n < 10; n++) assert.equal((await post({ token })).status, 200);
assert.equal((await post({ token: '0'.repeat(32) })).status, 429);
assert.deepEqual(await (await get()).json(), { total: 6 });
await Promise.all(pending);
assert.equal(sql.prepare("SELECT SUM(cnt) AS n FROM metrics_daily WHERE metric='ui_action' AND dim='site_like'").get().n, 3);
assert.equal(sql.prepare("SELECT SUM(cnt) AS n FROM metrics_minute WHERE metric='ui:site_like'").get().n, 3);
const daily = sql.prepare("SELECT dim, cnt FROM metrics_daily WHERE metric='site_like_country' ORDER BY dim").all();
const hot = sql.prepare("SELECT metric, cnt FROM metrics_minute WHERE metric LIKE 'like:%' ORDER BY metric").all();
assert.deepEqual(daily.map(r => [r.dim, r.cnt]), [['JP', 1], ['US', 1], ['XX', 1]]);
assert.deepEqual(hot.map(r => [r.metric, r.cnt]), [['like:JP', 1], ['like:US', 1], ['like:XX', 1]]);
assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM metrics_daily WHERE metric='geo'").get().n, 0);
// Test the new acquisition rows against both real SQLite rollup schemas.
const metric = (data, headers = {}) => post(data, headers, '/api/metrics');
const visit = { source: 'bilibili',
  minute: Math.floor(Date.now() / 60000) - 1400, mobile: true, lang: 'zh' };
for (const data of [
  { event: 'title_view', visit: { source: 'direct' } },
  { event: 'title_view', visit: { source: 'bilibili', method: 'utm', campaign: 'playtest', content: 'comment99' } },
  { event: 'title_view', visit: { source: 'constructor' } },
  { event: 'title_view', visit: { ...visit, method: 'ref' } },
  { event: 'title_view', visit },
  { event: 'match_start', side: 'droplet', visit: { ...visit, order: 1 } },
  { event: 'match_end', side: 'droplet', visit },
  { event: 'match_start', side: 'fleet', visit: { ...visit, order: 2 } },
  { event: 'match_start', side: 'fleet', visit: { ...visit, order: 3 } },
  { event: 'share_success', visit },
]) assert.equal((await metric(data, { 'CF-IPCountry': 'US', 'User-Agent': 'MicroMessenger' })).status, 204);
for (const headers of [{DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}]) {
  await metric({ event:'title_view', visit }, headers);
}
await Promise.all(pending);
const aq = sql.prepare("SELECT day, dim, cnt FROM metrics_daily WHERE metric='acquisition'").all();
assert.equal(aq.length, 8);
assert.equal(aq.find(r => r.dim.startsWith('like:direct:')).cnt, 1);
assert.equal(aq.find(r => r.dim === 'visit:direct:US:ed').cnt, 3);
for (const stage of ['visit','droplet','finish','second','more','share']) {
  const dim = stage + ':bilibili:US:zm';
  assert.equal(aq.find(r => r.dim === dim).day, new Date(visit.minute * 60000).toISOString().slice(0,10));
  assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute, 'aq:' + dim).cnt, stage === 'visit' ? 2 : 1);
}
const first = { event: 'first_match', visit, side: 'fleet', cohort: 'new', stage: 'minute' };
for (const bad of [{ stage: 'bogus' }, { cohort: 'private' }, { side: 'other' }]) {
  assert.equal((await metric({ ...first, ...bad })).status, 400);
}
for (const headers of [{}, {DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}]) {
  await metric(first, { ...headers, 'CF-IPCountry': 'US' });
}
await Promise.all(pending);
const fullDim = 'fnfm:bilibili:US:zm';
assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE metric='acquisition' AND dim=?").get(fullDim).cnt, 1);
assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute, 'aq:' + fullDim).cnt, 1);
for (const [stage, suffix] of Object.entries({late:'l',span:'g',multi:'j',overlap:'z'})) {
  assert.equal((await metric({ ...first, stage }, { 'CF-IPCountry': 'US' })).status, 204);
  await Promise.all(pending);
  const dim = 'fnf' + suffix + ':bilibili:US:zm';
  assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE metric='acquisition' AND dim=?").get(dim).cnt, 1);
  assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute, 'aq:' + dim).cnt, 1);
}

for (const source of ['youtube', 'x']) {
  const referral = { ...visit, source };
  for (const data of [
    { event: 'title_view', visit: referral },
    { ...first, visit: referral, stage: 'active' },
  ]) assert.equal((await metric(data, { 'CF-IPCountry': 'GB' })).status, 204);
  await Promise.all(pending);
  for (const stage of ['visit', 'fnfv']) {
    const dim = [stage, source, 'GB', 'zm'].join(':');
    assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE metric='acquisition' AND dim=?").get(dim).cnt, 1);
    assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute, 'aq:' + dim).cnt, 1);
  }
}
// Keep the category even when a site is invalid, missing or over quota.
const fromSite = (site,stage='home',source='external') =>
  ({ ...first, visit:{...visit,source}, stage, site });
for (const site of [undefined,'foo.com/?q','local','127.0.0.1','droplet2000.com','t.co','tenant.some.org','a'.repeat(40)+'.org']) {
  await metric(fromSite(site));
}
for (const headers of [{DNT:'1'},{'Sec-GPC':'1'},{'User-Agent':'redditbot'}]) await metric(fromSite('hidden.org'), headers);
await metric(fromSite('hidden.org','home','reddit'));
await metric(fromSite('hidden.org','finish'));
await metric({ event:'batch',items:[fromSite('hidden.org'), {event:'bad'}] });
await Promise.all(pending);
const sites = () => sql.prepare("SELECT dim,cnt,sum1,sum2 FROM metrics_daily WHERE metric='ref_domain' ORDER BY dim").all();
assert.equal(sites().length,0);
const homeCount = () => sql.prepare("SELECT SUM(cnt) AS n FROM metrics_daily WHERE metric='acquisition' AND dim LIKE 'fnxh:external:%'").get().n;
const base = homeCount();
for (let i=0; i<33; i+=6) {
  await metric({ event:'batch',items:Array.from({length:Math.min(6,33-i)},(_,k)=>fromSite('blog'+(k+i)+'.org')) });
}
await metric({ event:'batch', items:['engaged','start','home'].map(stage=>fromSite('blog0.org',stage)) });
await Promise.all(pending);
assert.equal(homeCount(),base+34);
assert.equal(sites().length,32);
assert.deepEqual({...sites()[0]},{dim:'blog0.org',cnt:2,sum1:1,sum2:1});
const domainRows = sql.prepare("SELECT metric,cnt FROM metrics_minute WHERE bucket_min=? AND metric GLOB 'rd:*'").all(visit.minute);
assert.equal(domainRows.length,34);
assert.ok(!domainRows.some(r=>r.metric.endsWith('blog32.org')));
for (const key of ['h','s','e']) assert.equal(domainRows.find(r=>r.metric==='rd:'+key+':blog0.org').cnt,key==='h'?2:1);
console.log('PASS Worker acquisition: both tiers, X and YouTube visits and commands, cohort day, direct counts, confirmed likes and opt-outs');

const youtube = { ...visit, source: 'youtube' };
// New first-game counters use the arrival minute in both tiers.
const depth = { event: 'depth', cohort: 'new', side: 'fleet', visit: youtube,
  delta: 2, flags: ['drag2', 'pair'], sample: { end: 60, orders: 3, gap: 4, minute: 8 } };
for (const bad of [{ flags: ['pair','pair'] }, { flags: ['strip'] }, { flags: ['coords'] },
  { sample: { end: 60, orders: 9, minute: 8, gap: 0 } }, { sample: { end: 90, orders: 1, gap: 2 } },
  { sample: { end: 30, orders: 1, gap: null } }, { delta: -1 }, { delta: 1e8 }, { cohort: 'x' }]) {
  assert.equal((await metric({ ...depth, ...bad })).status, 400);
}
for (const headers of [{}, {DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}]) {
  assert.equal((await metric(depth, { ...headers, 'CF-IPCountry':'GB' })).status, 204);
}
await Promise.all(pending);
for (const [key,n] of Object.entries({ drag2:1, pair:1, orders:2, '60n':1, '60orders':3,
  '60live':1, '60acted':1, '60gap':4, minute:8 })) {
  const dim = 'fnfx' + key + ':youtube:GB:zm';
  const day = new Date(visit.minute * 60000).toISOString().slice(0,10);
  assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE day=? AND metric='acquisition' AND dim=?").get(day,dim).cnt, n);
  assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute,'aq:'+dim).cnt, n);
}
console.log('PASS first-game depth: bounded checkpoint fields, privacy, arrival minute and UTC daily parity');

// The same homepage contributes once to Source, with an optional separate promotion row.
const promoPost = (items, headers={}) => metric({ event:'batch', items },
  { 'CF-Connecting-IP':'192.0.2.8', 'CF-IPCountry':'CA', ...headers });
const promo = { ...first, visit:{...visit,source:'direct'}, promotion:'youtube', stage:'home' };
assert.equal(sql.prepare("SELECT count(*) AS n FROM metrics_daily WHERE metric='promotion'").get().n,0);
for (const headers of [{}, {DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}]) {
  assert.equal((await promoPost([promo, {...promo,stage:'start'},
    {...depth,promotion:'itch', flags:['drag2','drag5','pair']}],headers)).status,204);
}
await promoPost(['secret.url','constructor',{},['x'],'direct',null].map(promotion=>({...promo,promotion})));
await Promise.all(pending);
const expectedPromo = ['youtube:fnxh:direct:CA:zm','youtube:fnfs:direct:CA:zm',
  'itch:fnfxdrag2:youtube:CA:zm','itch:fnfxdrag5:youtube:CA:zm'].sort();
const promoDay = new Date(visit.minute * 60000).toISOString().slice(0,10);
assert.deepEqual(sql.prepare("SELECT dim,day,cnt FROM metrics_daily WHERE metric='promotion' ORDER BY dim").all()
  .map(r=>[r.dim,r.day,r.cnt]), expectedPromo.map(d=>[d,promoDay,1]));
assert.deepEqual(sql.prepare("SELECT metric,bucket_min,cnt FROM metrics_minute WHERE metric LIKE 'pm:%' ORDER BY metric").all()
  .map(r=>[r.metric,r.bucket_min,r.cnt]), expectedPromo.map(d=>['pm:'+d,visit.minute,1]));
assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE metric='acquisition' AND dim='fnxh:direct:CA:zm'").get().cnt,7);
console.log('PASS optional promotion rollups, privacy, invalid tags and unchanged direct counts');

const xpPost = (data,headers) => metric(data, {'CF-Connecting-IP':'192.0.2.5',...headers});
const xp = { event:'experience', minute:visit.minute };
for (const key of ['v:5:0','v:0:6','m:d:1:triple','first:name:2','days:7','gap:6','streak:5','private']) {
  assert.equal((await xpPost({...xp,key})).status,400);
}
for (const key of ['m:d:2:order','m:f:2:triple','first:both:4','v:0:0','days:4','gap:5','streak:0']) {
  for (const headers of [{},{DNT:'1'},{'Sec-GPC':'1'}]) assert.equal((await xpPost({...xp,key},headers)).status,204);
  await Promise.all(pending);
  assert.equal(sql.prepare("SELECT cnt FROM metrics_daily WHERE metric='journey' AND dim=?").get('xp:'+key).cnt,1);
  assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE bucket_min=? AND metric=?").get(visit.minute,'j:xp:'+key).cnt,1);
}

// The public feedback route accepts a single private message, never a read.
const submit = (message, id = token, headers = {}) =>
  post({ submissionId: id, message }, headers, '/api/feedback');
const read = await worker.fetch(new Request(origin + '/api/feedback'), { DB }, ctx);
assert.equal(read.status, 404);
assert.equal((await submit('hello', token, { Origin: 'https://example.org' })).status, 403);
for (const invalid of [null, '   ', 'a\0b', '你'.repeat(301), '🚀'.repeat(301)]) {
  assert.equal((await submit(invalid)).status, 400);
}
assert.equal((await submit('x'.repeat(5000))).status, 413);
const email = 'player+feedback@example.org';
for (const invalid of [1, {}, 'not an address', 'a@example.org,b@example.org', 'a@example.org\nBcc:b@example.org', 'a'.repeat(256)]) {
  assert.equal((await post({ email: invalid, submissionId: token, message: 'Note' }, {}, '/api/feedback')).status, 400);
}
const full = '你'.repeat(299) + '🚀';
assert.deepEqual(await (await post({ submissionId: token, message: full, email: ' ' + email + ' ' }, {}, '/api/feedback')).json(), { ok: true });
assert.equal((await submit(full)).status, 200);
const another = 'A note\nwith <tags>';
assert.equal((await submit(another, '1'.repeat(32))).status, 200);
assert.deepEqual(sql.prepare('SELECT message FROM site_feedback ORDER BY id').all().map(r => r.message), [full, another]);
assert.deepEqual(sql.prepare('SELECT email FROM site_feedback ORDER BY id').all().map(r => r.email), [email, null]);
for (let n = 3; n < 5; n++) await submit(full);
assert.equal((await submit(full)).status, 429);
await Promise.all(pending);
console.log('PASS private feedback: input validation, deduplication, no public reads, rate limit');

console.log('PASS site likes: 6 likes, 3 measured by country, no duplicate writes or events');

// New client envelopes go through the actual Worker and both SQLite schemas.
const minute = Math.floor(Date.now() / 60000);
const postBatch = items => metric({ event: 'batch', build: 'ae9ea821', items });
assert.equal((await postBatch([{event:'journey', key:'lesson:f:start'}, {event:'journey',key:'private'}])).status,400);
assert.equal((await postBatch([
  {event:'journey',key:'lesson:f:start'},
  {event:'dwell',minute,next:'browse:1'},
  {event:'dwell',minute,last:'browse:1',next:'play:10'},
  {event:'retention',start:minute-1440,day:1},
  {event:'match_end',active:true,side:'fleet',score:1350,escaped:17,elapsedSec:300,rank:'A',skills:['R','R','bad']},
  {...first,stage:'active'},
  {...first,stage:'start'},
])).status,204);
assert.equal((await postBatch([{ event:'dwell',next:'browse:25' }])).status,400);
assert.equal((await postBatch([{ event:'retention',start:0,day:7 }])).status,400);
await Promise.all(pending);
for (const name of ['lesson:f:start','move:browse:1','stay:play:10','cohort:d1','skill:R','active:f:other','build:ae9ea821:start']) {
  assert.equal(sql.prepare("SELECT SUM(cnt) AS n FROM metrics_daily WHERE metric='journey' AND dim=?").get(name).n,1,name);
  assert.equal(sql.prepare('SELECT SUM(cnt) AS n FROM metrics_minute WHERE metric=?').get('j:'+name).n,1,name);
}
assert.equal(sql.prepare("SELECT cnt FROM metrics_minute WHERE metric='total:f:1'").get().cnt,1350);
console.log('PASS bounded envelopes, cohorts, milestones and minute sums');
Date.now = realNow;

// A timed-out block can arrive after a newer block. Store it once and sort by sequence.
const sid = crypto.randomUUID(), mid = crypto.randomUUID();
const trace = { sid, seq:3, source:'youtube', client:'ed', rows:[[10,mid,'drag',60],[11,mid,'F',62]] };
function timelinePost(body, headers = {}, country = 'US', regions = 'US') {
  const req = new Request(origin + '/api/metrics', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  req.cf = { country };
  return worker.fetch(req, { DB, TIMELINE_COUNTRIES:regions }, ctx);
}
const detail = data => ({ event:'timeline', trace:data });
for (const headers of [{DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}]) {
  await timelinePost(detail(trace), headers);
}
for (const country of ['DE', 'GB', 'XX', '']) {
  await timelinePost(detail(trace), {'CF-IPCountry':'US'}, country);
}
await timelinePost(detail(trace), {}, 'US', '');
const visibleBefore = sql.prepare("SELECT SUM(cnt) AS n FROM metrics_minute WHERE metric='j:visible'").get().n || 0;
await timelinePost({ event:'journey', key:'visible', trace }, {}, 'DE');
await Promise.all(pending);
assert.equal(sql.prepare("SELECT SUM(cnt) AS n FROM metrics_minute WHERE metric='j:visible'").get().n, visibleBefore + 1);
for (const bad of [{sid:'name'}, {seq:0}, {client:'raw'}, {rows:[]}, {rows:Array(25).fill(trace.rows[0])},
    {rows:[[0,'nickname','drag',10]]}, {rows:[[1,mid,'typed text',1]]},
    {rows:[[1,mid,'tap',1,123,456]]}, {rows:[[1,mid,'finish',10,'S',12,2001,0]]}]) {
  assert.equal((await timelinePost(detail({...trace,...bad}))).status, 400);
}
for (const fields of [
  ['visit',0,'new','email'], ['visit',0,'typed text','11223344'], ['drag',5,'A',25,1],
  ['drag',5,'S',0,0],['drag',10,'S',1,5],['guide',5,'raw'],['drag_failed',45,'secret'],
  ['H',5,'text'], ['tap',5,'keyboard'], ['R',5,'repeat',4],
  ['skill_failed',5,'H','guideEnergy','foo',[1,1]],
  ...[null,[],[0,1],[2,0],[2,2],[1,3],[256,1],[2,1025],[2,1,1],[1,'1']].map(
    group => ['skill_failed',5,'Z','guideEnergy','keyboard',group]),
  ['skill_failed',5,'S','raw'],['fps',60,5],['downscale',80,1,-1],['fault',0,'stack'],['hidden',0,'url'],
]) {
  const rows = [[0,fields[0] === 'visit' ? null : mid,...fields]];
  assert.equal((await timelinePost(detail({...trace,rows}))).status,400);
}
const traces = () => sql.prepare('SELECT * FROM visit_timeline ORDER BY seq').all();
assert.equal(traces().length, 0);
const now = Date.now();
for (const block of [trace, trace, {...trace,seq:1,rows:[[0,null,'visit',0],[1,mid,'start',0,'fleet','custom']]}]) {
  assert.equal((await timelinePost(detail(block))).status, 204);
}
const other = {...trace, source:'x', sid:crypto.randomUUID(), rows:[[500,mid,'finish',3000,'B',12000,78,1922]]};
assert.equal((await timelinePost({event:'journey',key:'visible',trace:other})).status,204);
await Promise.all(pending);
assert.deepEqual(traces().map(b=>b.seq), [1,3,3]);
assert.equal(traces().find(b => b.sid === other.sid).source, 'x');
assert.equal(new Set(traces().map(b=>b.sid)).size,2);
worker.scheduled({scheduledTime:now+8*86400000},{DB},ctx);
await Promise.all(pending);
assert.equal(traces().length,0);
for (const bad of [5,-1,'E2',null]) {
  assert.equal((await timelinePost(detail({...trace,rows:[[0,null,'visit',0,'new','11223344',bad]]}))).status,400);
}
const extended = [[0,null,'visit',0,'new','11223344',0], ...[
  ['H',1,'keyboard'], ['R',1,'repeat'], ['Z',1,'pointer'],
  ['skill_failed',1,'H','guideCooldown','repeat',[12,33]],
  ['guide',1,'shown'], ['drag_failed',12,'empty'], ['guide',14,'pan'], ['guide',15,'tapHint'], ['guide',20,'tapBox'], ['drag',20,'S',132,0],
  ['tap',21,'T',2,2], ['guide',21,'under10'], ['skill_failed',22,'Z','guideEnergy'],
  ['fps',90,1], ['downscale',180,1,4], ['hidden',0], ['visible',0], ['fault',0,'script']
].map((entry,i)=>[i+1,mid,...entry])];
assert.equal((await timelinePost(detail({...trace,rows:extended}))).status,204);
assert.deepEqual(JSON.parse(traces()[0].events),extended);
assert.ok(sql.prepare('SELECT count(*) n FROM metrics_daily').get().n>0);
console.log('PASS timeline validation, privacy, duplicates, order and scheduled purge');
// Count one observed opening per eligible new page. Suppression, legacy
// clients, duplicate inserts and later batches must not inflate coverage.
Date.now = () => now + 120000;
const health = name => sql.prepare("SELECT COALESCE(SUM(cnt),0) AS n FROM metrics_minute WHERE metric=?").get('j:session:'+name).n;
const head = () => ({...trace, sid:crypto.randomUUID(), seq:1, rows:[[0,null,'visit',0,'new','11223344']]});
const title = (detail, trace) => ({event:'title_view',visit:{source:'direct'},detail,trace});
const fresh = head();
const filtered = health('filtered');
for (const headers of [{DNT:'1'}, {'Sec-GPC':'1'}, {'User-Agent':'redditbot'}])
  await timelinePost(title('native',head()),headers);
await timelinePost(title('native',head()),{'CF-IPCountry':'US'},'XX');
await timelinePost(title('unmarked'),{},'XX');
await timelinePost(title(undefined,head()));
await timelinePost(title('private',head()));
await timelinePost(title('native',fresh));
await timelinePost(title('native',fresh));
await timelinePost({event:'batch',items:[title('fallback'),{event:'journey',key:'visible'}], trace:head()});
await timelinePost(title('unavailable'));
await timelinePost(title('unmarked'));
await timelinePost(title('native'));
await timelinePost(title('native',{...head(),sid:'bad'}));
await timelinePost({event:'journey',key:'session:match_id'});
assert.equal((await timelinePost({event:'journey',key:'session:stored'})).status,400);
await Promise.all(pending);
const saved = DB.prepare;
DB.prepare = query => query.includes('INSERT INTO visit_timeline')
  ? {bind(){return this;},async run(){throw Error('simulated detail failure');}} : saved(query);
assert.equal((await timelinePost(title('native',head()))).status,204);
assert.equal((await timelinePost(detail(trace))).status,204);
await Promise.all(pending);
DB.prepare = saved;
assert.equal(health('filtered'),filtered+1);
assert.ok(health('batch_invalid')>0);
for (const key of ['stored','fallback','no_id','unmarked','missing','invalid','write','duplicate','batch_write','match_id']) {
  assert.equal(health(key),1,key);
  assert.equal(sql.prepare("SELECT SUM(cnt) n FROM metrics_daily WHERE metric='journey' AND dim=?").get('session:'+key).n,1,key);
}
assert.equal(health('private'),0);
console.log('PASS session outcomes, duplicate suppression, privacy, failed writes and both tiers');
// Only a homepage arrival can contribute to the independent regional histogram.
const regionMinute = Math.floor(Date.now() / 60000) - 2;
async function regionPost(cf, headers = {}, event = 'title_view') {
  const req = new Request(origin + '/api/metrics', {
    method:'POST', headers:{Origin:origin,'Content-Type':'application/json',...headers},
    body:JSON.stringify({event,visit:{minute:regionMinute,region:'Injected',regionCode:'ZZ'},side:'fleet'}),
  });
  req.cf = cf;
  assert.equal((await worker.fetch(req,{DB},ctx)).status,204);
  await Promise.all(pending);
}
const ca = {country:'US',regionCode:'CA',region:'California',city:'Berkeley'};
await regionPost(ca);
await regionPost(ca);
await regionPost({country:'CN',regionCode:'44',region:'Guangdong'});
await regionPost({country:'BR',regionCode:'SP',region:'São Paulo'});
await regionPost({country:'US',regionCode:'NY',region:'<script>'});
await regionPost({country:'US',regionCode:'xx:ca'});
await regionPost(undefined,{'CF-IPCountry':'US','cf-region-code':'CA'});
await regionPost(ca,{'CF-IPCountry':'CN'});
await regionPost(ca,{DNT:'1'});
await regionPost(ca,{'Sec-GPC':'1'});
await regionPost(ca,{'User-Agent':'crawler'});
await regionPost(ca,{},'match_start');
const regions = [['BR:SP:São Paulo',1],['CN:44:Guangdong',1],['US:CA:California',2],['US:NY:',1]];
assert.deepEqual(sql.prepare("SELECT dim,cnt FROM metrics_daily WHERE metric='visit_region' ORDER BY dim").all()
  .map(r=>[r.dim,r.cnt]),regions);
assert.deepEqual(sql.prepare("SELECT metric,cnt,bucket_min FROM metrics_minute WHERE metric LIKE 'vr:%' ORDER BY metric").all()
  .map(r=>[r.metric,r.cnt,r.bucket_min]),regions.map(([dim,n])=>['vr:'+dim,n,regionMinute]));
console.log('PASS edge-only subdivision counts, both tiers, no double-counting and privacy exclusions');
Date.now = realNow;
sql.close();
