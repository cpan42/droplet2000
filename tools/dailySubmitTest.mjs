// Drive the real daily form handlers without writing scores to a leaderboard.
import assert from 'node:assert/strict';
import { createTranslator } from '../src/core/i18n.js';
import { createDailyArena } from '../src/ui/dailyArena.js';

const elements = {};
function el(id) {
  return elements[id] ??= {
    addEventListener(event, handler) { this[event] = handler; },
    classList: { add() {}, remove() {} },
    setAttribute() {},
    appendChild(node) { this.child = node; node.remove = () => { this.child = null; }; },
  };
}
globalThis.document = { getElementById: el, querySelectorAll: () => [], createElement: () => ({}) };
const challenges = [], removed = [], sent = [];
globalThis.window = {
  __DROPLET_ONLINE__: true,
  __DROPLET_TURNSTILE_SITEKEY__: 'test-key',
  turnstile: {
    render(node, options) { return challenges.push(options); },
    remove(id) { removed.push(id); },
  },
};
let enabled = true, switchOn = false;
globalThis.fetch = async (url, options) => {
  if (url === '/api/daily/config') return Response.json({ turnstileEnabled: enabled });
  assert.equal(url, '/api/daily/submit');
  sent.push(JSON.parse(options.body)['cf-turnstile-response']);
  if (switchOn && !sent.at(-1)) return Response.json({ code: 'TURNSTILE_REQUIRED' }, { status: 403 });
  if (sent.length === 1) return Response.json({ code: 'TURNSTILE_FAILED' }, { status: 403 });
  return Response.json({ improved: true, entry: { verifyStatus: 'pending' }, position: 2, totalEntries: 5 }, { status: 201 });
};

const settle = () => new Promise(resolve => setImmediate(resolve));
const app = { dailyMatchKey: '2026-12-20', summary: { playerSide: 'fleet' }, lastSavedRecord: {} };
const t = createTranslator('zh');
createDailyArena({ app, t, journey: { signal() {} } });
const button = el('btn-daily-submit');
const nick = el('inp-daily-nick');
const status = el('daily-submit-status');
nick.value = 'Pilot-9';
assert.equal(challenges.length, 0);
let attempt = button.click();
await settle();
nick.keydown({ key: 'Enter' });
assert.equal(challenges.length, 1);
assert.equal(challenges[0].action, 'daily_submit');
challenges[0]['error-callback']();
await attempt;
assert.equal(button.disabled, false);
assert.equal(status.textContent, t.t('dailySubmitTurnstileErr'));
assert.equal(el('daily-turnstile-slot').child, null);
assert.equal(sent.length, 0);

attempt = button.click();
await settle();
challenges[1].callback('rejected');
await attempt;
assert.equal(button.disabled, false);
assert.equal(status.textContent, t.t('dailySubmitTurnstileErr'));

attempt = button.click();
await settle();
app.lastSavedRecord = {};
challenges[2].callback('obsolete');
await attempt;
assert.deepEqual(sent, ['rejected']);

attempt = button.click();
await settle();
challenges[3].callback('fresh');
await attempt;
assert.deepEqual(sent, ['rejected', 'fresh']);
assert.deepEqual(removed, [1, 2, 3, 4]);
assert.equal(el('daily-turnstile-slot').child, null);
assert.equal(app.dailySubmitted, true);
assert.equal(status.textContent, 'Pilot-9 已上榜 · 今日第 2 / 5 名 · 待验算');
app.dailySubmitted = false;
enabled = false;
const api = window.turnstile;
delete window.turnstile;
await button.click();
assert.equal(app.dailySubmitted, true);
assert.deepEqual(sent, ['rejected','fresh','']);
assert.equal(challenges.length, 4);

// Verification toggled on while the first POST was in flight. Load the script once.
app.dailySubmitted = false;
switchOn = true;
let loaded = 0;
document.head = { appendChild(node) {
  loaded++;
  window.turnstile = api;
  node.remove = () => {};
  node.onload();
} };
attempt = button.click();
await settle();
challenges[4].callback('new');
await attempt;
assert.equal(loaded, 1);
assert.deepEqual(sent.slice(-2), ['', 'new']);
assert.equal(app.dailySubmitted, true);
console.log('Daily submit verification, retry, stale record and cleanup passed');
