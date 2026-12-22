import assert from 'node:assert/strict';
import { timeline, flushMetrics, sendGameplayMetric } from '../src/core/dailyApi.js';

const sent = [];
globalThis.window = { __DROPLET_ONLINE__: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
  sendBeacon(path, blob) {
    assert.equal(path, '/api/metrics');
    assert.ok(blob.size <= 4096);
    sent.push(blob.text().then(JSON.parse));
    return true;
  },
}});
const visit = { source:'youtube', lang:'en', mobile:false, minute:123, token:'private' };
timeline.start('droplet', 'custom');
timeline.record('drag', 4);
flushMetrics();
assert.equal(sent.length, 0);
for (const key of ['globalPrivacyControl','doNotTrack']) {
  navigator[key] = key === 'doNotTrack' ? '1' : true;
  assert.equal(timeline.enable(visit), false);
  delete navigator[key];
}
window.__DROPLET_ONLINE__ = false;
assert.equal(timeline.enable(visit), false);
window.__DROPLET_ONLINE__ = true;
assert.equal(timeline.enable(visit), true);
timeline.start('droplet', 'custom');
for (let i = 0; i < 100; i++) timeline.record('drag', i);
timeline.record('restart', 101);
timeline.start('fleet', 'daily');
timeline.record('Z', 980);
timeline.record('finish', 11200, 'S', 10901, 70, 1930);
timeline.record('report');
for (let i = 0; i < 4; i++) sendGameplayMetric({ event:'journey', key:'visible' });
flushMetrics();
const batches = await Promise.all(sent.splice(0));
assert.equal(batches.length, 5);
assert.equal(batches.at(-1).items.length, 4);
assert.ok(!JSON.stringify(batches).includes('private'));
const rows = [];
const sid = batches[0].trace.sid;
for (const {trace} of batches) {
  assert.equal(trace.sid, sid);
  assert.equal(trace.seq, rows.length + 1);
  rows.push(...trace.rows);
}
assert.equal(rows.length, 107);
assert.notEqual(rows[1][1], rows[103][1]);
assert.equal(rows[102][1], rows[1][1]);
assert.equal(rows[106][1], rows[103][1]);
timeline.stop();
timeline.enable(visit);
flushMetrics();
assert.notEqual((await sent.pop()).trace.sid, sid);
timeline.start('droplet','custom');
timeline.stop();
flushMetrics();
assert.equal(sent.length, 0);
timeline.enable(visit);
navigator.globalPrivacyControl = true;
flushMetrics();
delete navigator.globalPrivacyControl;
flushMetrics();
assert.equal(sent.length, 0);
console.log('PASS timeline: regional activation, UUID rotation, 107 events in 5 requests, withdrawal and privacy');

// Normal page load, including a hidden tab, with and without the edge marker.
const { createAcquisition } = await import('../src/core/acquisition.js');
window.location = { href: 'https://droplet2000.com/' };
let reveal;
globalThis.document = { visibilityState:'visible', referrer:'https://youtu.be/abc',
  addEventListener: (_, cb) => { reveal = cb; } };
createAcquisition().open('en', false);
flushMetrics();
assert.ok(!(await sent.pop()).trace);
document.documentElement = { hasAttribute: name => name === 'data-timeline' };
document.visibilityState = 'hidden';
createAcquisition().open('en', false);
flushMetrics();
assert.equal(sent.length, 0);
document.visibilityState = 'visible';
reveal();
flushMetrics();
const page = await sent.pop();
assert.equal(page.trace.source, 'youtube');
assert.equal(page.trace.rows[0][2], 'visit');
assert.equal(page.event, 'title_view');
timeline.stop();
console.log('PASS edge marker, delayed first visibility and aggregate fallback');
