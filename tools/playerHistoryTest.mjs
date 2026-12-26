// Exercise real Worker validation and D1 SQL without sending any external requests.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { playerPolicy } from '../worker/timeline.js';
import { purgePlayers } from '../worker/players.js';
import { createPlayerHistory } from '../src/core/playerHistory.js';

const map = new Map(), sent = [];
let allow = true, now = Date.now(), writable = true;
const store = {
  getStorage:key=>map.get(key) ?? null,
  setStorage(k,v) { if (writable) map.set(k,v); return writable; },
  removeStorage(k) {map.delete(k);},
};
let unlinked = 0;
const page = policy => createPlayerHistory(store,policy,()=>allow,v=>sent.push(v),()=>now,()=>unlinked++);
const one = page('ask');
assert.equal(one.ask(), true);
one.open(); one.start('fleet','custom');
assert.equal(sent.length,0);
assert.equal(map.size,0);
one.set(false);
assert.equal(page('ask').ask(),false);
const two = page('settings');
assert.equal(two.ask(),false);
two.open(); assert.equal(sent.length,0);
two.set(true);
two.start('fleet','custom');
now += 30000;
two.sample();
two.end('finish',{rank:'A',score:2345,escaped:14});
assert.deepEqual(sent.map(x=>x.ordinal),[0,1,1,1]);
const other = page('settings');
other.open(crypto.randomUUID());
assert.equal(sent[0].player_id,sent[4].player_id);
assert.notEqual(sent[0].page,sent[4].page);
other.start('droplet','custom');
two.set(false);
other.end('quit');
other.sync();
assert.equal(unlinked,1);
assert.equal(sent.length,6);
assert.ok(!JSON.stringify([...map]).includes(sent[0].player_id));
two.set(true);
assert.notEqual(sent[6].player_id,sent[0].player_id);
allow = false;
two.start('droplet','custom');
assert.equal(sent.length,7);
allow = true;
now += 90*86400000;
page('ask').open();
assert.notEqual(sent[7].player_id,sent[6].player_id);
writable = false;
page('ask').set(true);
assert.equal(sent.length,8);
writable = true;

const sql = new DatabaseSync(':memory:');
for (const file of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort()) sql.exec(readFileSync('migrations/'+file,'utf8'));
const DB = {
  prepare(q) {
    const stmt=sql.prepare(q);
    return { bind(...args) {return {run:async()=>stmt.run(...args),first:async()=>stmt.get(...args)};} };
  },
  batch:arr=>Promise.all(arr.map(stmt=>stmt.run())),
};
const env = {DB, PLAYER_ID_KEY:crypto.randomUUID(), TIMELINE_COUNTRIES:'FR,US'};
const origin='https://droplet2000.com';
for (const country of 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE US CN CA XX'.split(' ')) {
  const request = new Request(origin);
  request.cf = {country};
  assert.equal(playerPolicy(request,env),['US','CN','CA','XX'].includes(country)?'settings':'ask');
}
const flagged = new Request(origin);
flagged.cf = {isEUCountry:'1'};
assert.equal(playerPolicy(flagged,env),'ask');
assert.equal(playerPolicy(flagged,{PLAYER_ID_KEY:'short'}),'');
assert.equal(playerPolicy(new Request(origin),env),'settings');
const send = async (data,headers={},cfg=env) => {
  const req = new Request(origin+'/api/metrics',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},
    body:JSON.stringify({...data,build:'abc12345'})});
  req.cf={country:'FR'};
  const jobs=[];
  const res=await worker.fetch(req,cfg,{waitUntil(p){jobs.push(p)}});
  await Promise.all(jobs);
  return res.status;
};
const rows=()=>sql.prepare('SELECT * FROM player_activity ORDER BY ordinal').all();
for (const data of [{consent:false},{player_id:'bad'},{born:0},{ordinal:1,seconds:1,side:'invalid'}]) {
  assert.equal(await send({...sent[0],...data}),204);
}
await send(sent[0],{DNT:'1'});
await send(sent[0],{'Sec-GPC':'1'});
await send(sent[0],{}, {DB});
assert.equal(rows().length,0);
for (const i of [0,3,2,1,3,4]) assert.equal(await send({...sent[i],born:sent[0].born}),204);
assert.equal(rows().length,3);
assert.ok(!JSON.stringify(rows()).includes(sent[0].player_id));
assert.equal(new Set(rows().map(r=>r.player_key)).size,1);
assert.equal(rows()[2].outcome,'finish');
assert.equal(rows()[2].seconds,30);
assert.equal(rows()[2].escaped,14);
assert.equal(rows().filter(r=>r.sid).length,1);
await send({...sent[4],page:crypto.randomUUID()}, {}, {...env,TIMELINE_COUNTRIES:'US'});
assert.equal(rows().filter(r=>r.sid).length,1);
await purgePlayers(DB,Date.now()+8*86400000);
assert.equal(rows().filter(r=>r.sid).length,0);
await purgePlayers(DB,Date.now()+91*86400000);
assert.equal(rows().length,0);
console.log('PASS browser choice, cross-tab opt-out, rotation, HMAC, snapshots, expiry');
