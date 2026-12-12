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
      async run() { return { results: stmt.all(...this.args) }; },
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
  const res = await post({ token, metrics: true, lang: 'zh', country: 'FR' }, { 'CF-IPCountry': 'jp' });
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

Date.now = realNow;
sql.close();
console.log('PASS site likes: 6 likes, 3 measured by country, no duplicate writes or events');
