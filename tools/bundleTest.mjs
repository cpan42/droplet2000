// Exercise the actual minified script, including the isolated Blob worker path.
// Source-only simulations cannot detect helpers hoisted out of dropletBundle.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURED_REPLAYS } from '../src/core/featuredReplays.js';

const itch = process.argv.includes('--itch');
const page = readFileSync(new URL(itch ? '../itch-dist/index.html' : '../dist/index.html', import.meta.url), 'utf8');
assert.equal(page.includes('Daily Practice'), itch);
assert.equal(page.includes('每日练习'), itch);
assert.ok(!page.includes('/api/metrics'), 'Standalone builds must omit the metrics transport');
if (itch) assert.ok(!page.includes('__DROPLET_ONLINE__'), 'Online services must be disabled');
// Runtime styles and the canvas renderer access these properties by name.
const css = page.match(/<style[^>]*>([\s\S]*?)<\/style>/)[1];
for (const key of ['--safe-top', '--droplet-ink', '--fleet-ink', '--bar', '--meter', '--cue', '--progress']) {
  assert.ok(css.includes(key), 'Missing shared CSS variable ' + key);
}

// Match each static class to the same element before and after packing.
// Scripted classes and IDs must retain their public names.
// Both standalone targets omit the website-only learning notice and storage.
assert.doesNotMatch(page, /player-choice|dd_link_|player_id|history-choice|dd_play_(?:auto|history)_v1/);
const template = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  .replace(/<section id="player-pref"[\s\S]*?<\/section>/, '')
  .replace(/<dialog id="player-choice"[\s\S]*?<\/dialog>/, '')
  .replace(/<aside id="history-choice"[\s\S]*?<\/aside>/, '');
const markup = page.split('<body>')[1].split('<script>')[0];
const tokens = html => [...html.matchAll(/ class="([^"]+)"/g)].flatMap(m => m[1].split(' '));
const original = tokens(template);
const packed = tokens(markup);
const aliases = new Map(original.map((name, i) => [name, packed[i]]));
assert.deepEqual(packed, original.map(name => aliases.get(name)));
assert.equal(new Set(packed).size, aliases.size, 'Two classes share one alias');
assert.deepEqual(markup.match(/ id="[^"]+"/g), template.match(/ id="[^"]+"/g));
const selectors = new Set(css.match(/\.[\w-]+/g));
for (const [name, alias] of aliases) {
  if (name !== alias) assert.ok(selectors.has('.' + alias), 'Missing selector for ' + name);
}
for (const name of ['side-grid', 'hidden', 'active']) assert.equal(aliases.get(name), name);

const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1);
const script = scripts[0][1].trim();
assert.match(script, /^\(function [a-zA-Z_$][\w$]*\(\)\{[\s\S]*\}\)\(\);$/, 'Worker must be a self-contained function');

// Load only what reportLoader sends to the worker, without the browser DOM.
const bootstrap = new Function('self', script);
const v57 = JSON.parse(readFileSync(new URL('./fixtures/masters-v57.json', import.meta.url), 'utf8'));
const v56 = JSON.parse(readFileSync(new URL('./fixtures/masters-v56.json', import.meta.url), 'utf8'));
const v55 = JSON.parse(readFileSync(new URL('./fixtures/masters-v55.json', import.meta.url), 'utf8'));
// V5.3 and V5.4 shipped identical inputs and results for these two seeds.
const v54 = JSON.parse(readFileSync(new URL('./fixtures/masters-v54.json', import.meta.url), 'utf8'));
const v53 = v54.map(record => ({ ...record, engineVer: 'V5.3' }));
const v52 = JSON.parse(readFileSync(new URL('./fixtures/ai-f547-v52.json', import.meta.url), 'utf8'));
const v51 = JSON.parse(readFileSync(new URL('./fixtures/ai-m03-v51.json', import.meta.url), 'utf8'));
const archive = structuredClone(v51);
archive.engineVer = 'V5.0';
archive.featured = false;
archive.summary.score = 19465;
delete archive.summary.scoreVersion;
for (const replay of itch ? FEATURED_REPLAYS : [...FEATURED_REPLAYS, ...v57, ...v56, ...v55, ...v54, ...v53, v52, v51, archive]) {
  let report;
  const self = {
    postMessage(message) {
      assert.ok(!message.unavailable, 'Packaged worker could not reproduce ' + replay.seed);
      if (message.report) report = message.report;
    },
  };
  bootstrap(self);
  await self.onmessage({ data: structuredClone(replay) });
  assert.ok(report, 'Missing report for ' + replay.seed);
  const { destroyed, escaped, overGEscaped } = report.summary;
  assert.equal(destroyed + escaped + overGEscaped, 2000);
  for (const key of ['destroyed', 'escaped', 'totalDistance', 'rank', 'score', 'maxChain', 'deepSeaKills', 'spearCuts']) {
    assert.equal(report.summary[key], replay.summary[key], replay.seed + ': ' + key);
  }
  const last = report.clips.at(-1);
  assert.ok(last && report.checkpoints.some(p => p.tick <= last.start && last.start - p.tick < 180),
    'Missing checkpoint for final highlight: ' + replay.seed);
  console.log('PASS packaged worker:', replay.engineVer, replay.seed, report.summary.score, report.clips.length, 'highlights');
}
