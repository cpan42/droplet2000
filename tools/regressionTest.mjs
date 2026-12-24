// Deterministic Balance, Replay Bit-Exactness & UI Contract Regression Guard
// Guarantees non-balance code changes NEVER accidentally alter physics, AI, scoring, or balance!
// Usage:
//   node tools/regressionTest.mjs              # Strict verification against tools/balance-baseline.json
//   UPDATE_BASELINE=1 node tools/regressionTest.mjs  # Explicitly update baseline after intentional balance tuning

import { BattleRenderer } from '../src/render/renderer.js';
import { bindBattlePointer } from '../src/ui/battlePointer.js';
import { isDeepStrictEqual } from 'node:util';
import { ClipCheckpoints, restoreClipPoint } from '../src/core/clipCheckpoints.js';
import { battleClips, collectMoments } from '../src/core/highlights.js';
import { createReplayWorldInstance } from '../src/core/battleReport.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BATTLE_CFG,
  ShipState,
  evaluateBreakoutBox,
  ENGINE_VER,
  MATCH_TICKS,
  createWorld,
  stepWorld,
  computeMatchSummary,
} from '../src/core/world.js';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import {
  createCoachState,
  stepDropletMasterCoach,
  stepFleetMasterCoach,
} from '../src/ai/masterCoach.js';
import { FEATURED_REPLAYS } from '../src/core/featuredReplays.js';
import {
  applyReplayAction,
  encodeReplayToShareCode,
  decodeReplayInput,
  sanitizeActionArgs,
} from '../src/core/replay.js';
import { CREDITS } from '../src/config/credits.js';
import { openingQuotes, closingQuotes, quoteSource } from '../src/config/quotes.js';
import { createQuotePicker } from '../src/ui/openingQuote.js';
import { I18N, createTranslator } from '../src/core/i18n.js';
import { CANONICAL_SHIPS, HERO_SHIP_DEFS } from '../src/core/names.js';
import { reportComparison, reportEvents, reportStats, formatClock } from '../src/ui/settlement.js';
import { buildShareCopy } from '../src/ui/shareCard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const baselinePath = path.join(__dirname, 'balance-baseline.json');
const updateMode = process.env.UPDATE_BASELINE === '1';

const failures = [];
function fail(msg) {
  failures.push(msg);
  console.error(`  FAIL: ${msg}`);
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function diffScenario(id, expected, actual) {
  if (!expected) {
    fail(`scenario.${id}: missing from baseline`);
    return;
  }
  // With src/core/detMath.js (pure IEEE-754 + - * / sqrt), simulation is 100% bit-exact
  // across Chrome, Safari, Firefox, and Node (macOS ARM64 & Linux x64) — ZERO tolerance!
  diffFlatObject(`scenario.${id}`, expected, actual);
}

function diffFlatObject(prefix, expected, actual) {
  const keys = new Set([...Object.keys(expected || {}), ...Object.keys(actual || {})]);
  for (const k of keys) {
    const e = expected?.[k];
    const a = actual?.[k];
    if (JSON.stringify(e) !== JSON.stringify(a)) {
      fail(`${prefix}.${k}: expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`);
    }
  }
}

function verifyWorldInvariants(label, world, summary) {
  if (!Number.isFinite(world.droplet.x) || !Number.isFinite(world.droplet.y)) {
    fail(`${label}: non-finite droplet coordinates (${world.droplet.x}, ${world.droplet.y})`);
  }
  if (world.finishReason !== 'all_resolved') {
    fail(`${label}: expected finishReason='all_resolved', got '${world.finishReason}' at tick ${world.tick}`);
  }
  const sum = summary.destroyed + summary.escaped + (summary.overGEscaped || 0);
  if (sum !== summary.totalShips) {
    fail(`${label}: ship conservation broken (${summary.destroyed} + ${summary.escaped} + ${summary.overGEscaped || 0} !== ${summary.totalShips})`);
  }
}

function snapshotMatch(world, summary) {
  return {
    ticks: world.tick,
    finishReason: world.finishReason,
    rank: summary.rank,
    score: summary.score,
    destroyed: summary.destroyed,
    escaped: summary.escaped,
    overGEscaped: summary.overGEscaped || 0,
    spearCuts: summary.spearCuts,
    deepSeaKills: summary.deepSeaKills,
    maxChain: summary.maxChain,
    totalDistance: summary.totalDistance,
    avgDistPerKill: summary.avgDistPerKill,
    panicCollisions: world.stats.panicCollisions,
    dropletX: round4(world.droplet.x),
    dropletY: round4(world.droplet.y),
  };
}

// =========================================================================
// 1. Built-In Featured Masterclass Replays (100% Bit-Exact + DDR1 Codec)
// =========================================================================
console.log('[1/5] Verifying built-in Featured Masterclass Replays & DDR1 share codec...');
if (!isDeepStrictEqual(FEATURED_REPLAYS.map(r => r.playerSide), ['droplet', 'fleet'])) {
  fail('Expected one Droplet and one Fleet master replay');
}
for (const rec of FEATURED_REPLAYS) {
  if (rec.engineVer !== ENGINE_VER) fail(`${rec.seed} needs re-recording for ${ENGINE_VER}`);
  // Share-code round-trip
  const code = encodeReplayToShareCode(rec);
  const decoded = decodeReplayInput(code);
  if (!decoded || decoded.seed !== rec.seed || decoded.playerSide !== rec.playerSide || decoded.engineVer !== ENGINE_VER || !isDeepStrictEqual(decoded.actions, rec.actions)) {
    fail(`DDR1 round-trip mismatch for ${rec.id}`);
  }

  const w = createReplayWorldInstance(decoded);

  let idx = 0;
  const actions = rec.actions;
  const moments = {};
  const recorder = new ClipCheckpoints();
  while (!w.finished && w.tick < MATCH_TICKS + 10) {
    while (idx < actions.length && actions[idx][0] <= w.tick) {
      applyReplayAction(w, actions[idx]);
      idx++;
    }
    stepWorld(w, updateDropletAI, updateFleetAI);
    collectMoments(moments, w);
    recorder.observe(w, moments, idx);
    w.events.length = 0;
  }

  const s = computeMatchSummary(w);
  verifyWorldInvariants(`featured:${rec.id}`, w, s);

  const clips = battleClips(moments, s, w.tick);
  const points = recorder.forClips(clips);
  for (const clip of clips) {
    const start = points.find(p => p.tick <= clip.start)?.tick || 0;
    if (clip.start - start >= 180) fail(`Missing checkpoint for ${rec.id}/${clip.kind}`);
  }
  const resumed = createReplayWorldInstance(rec);
  let cursor = restoreClipPoint(resumed, points, clips.at(-1).start);
  while (!resumed.finished && resumed.tick <= MATCH_TICKS) {
    while (cursor < actions.length && actions[cursor][0] <= resumed.tick) applyReplayAction(resumed, actions[cursor++]);
    stepWorld(resumed, updateDropletAI, updateFleetAI);
    resumed.events.length = 0;
  }
  for (const field of ['tick', 'ships', 'droplet', 'stats', 'fleetState', 'squads', 'telemetryLog']) {
    if (!isDeepStrictEqual(resumed[field], w[field])) fail(`Restored ${rec.id} differs in ${field}`);
  }
  if (resumed.rng.logic.next.state() !== w.rng.logic.next.state()) fail('Restored RNG diverged');

  const events = reportEvents(s);
  const actualEvents = w.telemetryHistory.filter(e => !e.key.startsWith('evHistory'));
  if (events.length !== actualEvents.length || events.some((e, i) => e !== actualEvents[i])) {
    fail(`Report lost battle events or included historical banners for ${rec.id}`);
  }
  for (const lang of ['zh', 'en']) {
    const t = createTranslator(lang);
    const copy = buildShareCopy(s, t);
    const link = new URL(copy.split('\n').at(-1));
    const params = new URLSearchParams(link.hash.slice(1));
    if (/[🟥🟦⬛]/u.test(copy) || !copy.includes(s.score.toLocaleString()) ||
        link.hostname !== 'droplet2000.com' || params.get('seed') !== rec.seed ||
        params.get('side') !== (s.playerSide === 'fleet' ? 'droplet' : 'fleet') ||
        params.get('target') !== String(s.score)) {
      fail(`Incorrect ${lang} challenge text or link for ${rec.id}`);
    }
    const stats = reportStats(s, t);
    const expected = s.playerSide === 'fleet'
      ? [s.escaped, s.rescuedCrew.toLocaleString(), w.stats.heroEscaped + ' / 6', formatClock(s.elapsedSec)]
      : [s.destroyed, s.escaped, '×' + s.maxChain, s.spearCuts];
    if (stats.length !== (s.playerSide === 'fleet' ? 4 : 6) || expected.some((value, i) => stats[i].value !== String(value))) {
      fail(`Incorrect ${lang} report figures for ${rec.id}`);
    }
    if (s.playerSide === 'fleet') {
      for (const escaped of [0, 1, 2, s.escaped]) {
        const text = reportComparison({ ...s, escaped }, t);
        const expectedText = escaped === 0
          ? t.t('historyCompareFleetZero')
          : escaped === 1
            ? t.t('historyCompareFleetOne')
            : escaped === 2
              ? t.t('historyCompareEqual')
              : t.t('historyCompareFleetMore', { e: escaped, n: escaped - 2 });
        if (text !== expectedText) fail(`Incorrect ${lang} comparison for ${escaped} ships`);
      }
    } else {
      for (const escaped of [0, 1, 2, 5]) {
        const text = reportComparison({ ...s, escaped, elapsedSec: 309.8 }, t);
        const expectedText = escaped === 0
          ? t.t('historyCompareDropletZero')
          : escaped === 1
            ? t.t('historyCompareDropletOne')
            : escaped === 2
              ? t.t('historyCompareDropletEqual')
              : t.t('historyCompareDropletOver', { e: escaped, n: escaped - 2 });
        if (text !== t.t('statTime') + ' 05:09 · ' + expectedText || text.split('05:09').length !== 2) {
          fail(`Incorrect ${lang} droplet duration or comparison for ${escaped} ships`);
        }
      }
    }
  }

  if (s.rank !== 'SSS' || (rec.playerSide === 'droplet'
      ? s.destroyed !== 2000 || s.escaped !== 0
      : s.escaped < 200 || !s.survivorPair)) {
    fail(`${rec.seed} no longer demonstrates a clean sweep or the Twin Lights rescue`);
  }
  if (s.fleetBreakdown.reduce((sum, f) => sum + f.overGEscaped, 0) !== s.overGEscaped) {
    fail(`${rec.seed} counted an over-G exit more than once`);
  }
  const checks = [
    ['scoreVersion', rec.summary.scoreVersion, s.scoreVersion],
    ['overGEscaped', rec.summary.overGEscaped, s.overGEscaped],
    ['exactTicks', rec.exactTicks, w.tick],
    ['rank', rec.summary.rank, s.rank],
    ['score', rec.summary.score, s.score],
    ['destroyed', rec.summary.destroyed, s.destroyed],
    ['escaped', rec.summary.escaped, s.escaped],
    ['spearCuts', rec.summary.spearCuts, s.spearCuts],
    ['deepSeaKills', rec.summary.deepSeaKills, s.deepSeaKills],
    ['maxChain', rec.summary.maxChain, s.maxChain],
    ['totalDistance', rec.summary.totalDistance, s.totalDistance],
    ['avgDistPerKill', rec.summary.avgDistPerKill, s.avgDistPerKill],
  ];
  let ok = true;
  for (const [field, exp, act] of checks) {
    if (exp !== act) {
      fail(`featured:${rec.id}.${field}: expected ${exp}, got ${act}`);
      ok = false;
    }
  }
  if (ok) {
    console.log(
      `  PASS ${rec.id.padEnd(28)} ticks=${w.tick} K=${s.destroyed} E=${s.escaped} rank=${s.rank} score=${s.score}`
    );
  }
}

// =========================================================================
// 2. Multi-Profile Dual-Faction Balance Scenarios (Golden Baseline)
// =========================================================================
console.log('[2/5] Running dual-faction multi-profile balance scenarios...');

function runScenario({ id, seed, playerSide, difficulty = 'normal', mode }) {
  const world = createWorld({ seed, playerSide, difficulty });
  const coachState = mode === 'master' ? createCoachState() : null;

  if (playerSide === 'fleet') {
    const qId = world.heroMap.quantum;
    const sqId = qId !== undefined ? world.ships[qId].squadId : 0;
    world.fleetState.selectedSquadIds = [sqId];
    world.fleetState.selectedShipCount = world.squads[sqId]?.aliveCount || 50;
  }

  const dispatch = (code, ...rawArgs) => {
    const clean = sanitizeActionArgs(code, rawArgs);
    return applyReplayAction(world, [world.tick, code, ...clean]);
  };

  while (!world.finished && world.tick < MATCH_TICKS + 10) {
    if (mode === 'master') {
      if (playerSide === 'droplet') stepDropletMasterCoach(world, coachState, dispatch);
      else if (playerSide === 'fleet') stepFleetMasterCoach(world, coachState, dispatch);
    }
    stepWorld(world, updateDropletAI, updateFleetAI);
    world.events.length = 0;
  }

  const summary = computeMatchSummary(world);
  verifyWorldInvariants(`scenario:${id}`, world, summary);
  return snapshotMatch(world, summary);
}

const SCENARIO_DEFS = [
  { id: 'droplet_afk', seed: 'REG-D-AFK', playerSide: 'droplet', mode: 'afk' },
  { id: 'droplet_master', seed: 'REG-D-PRO', playerSide: 'droplet', mode: 'master' },
  { id: 'fleet_afk', seed: 'REG-F-AFK', playerSide: 'fleet', mode: 'afk' },
  { id: 'fleet_master', seed: 'REG-F-PRO', playerSide: 'fleet', mode: 'master' },
  { id: 'spectator_normal', seed: 'DF-2208', playerSide: 'spectator', mode: 'spectator' },
];

// Compare the worst and best possible tactics on either side of every
// escape-count boundary, including 0, 2, 20, 440 and the old 25-ship cap.
{
  const w = createWorld({ seed: 'REG-SCORE', playerSide: 'droplet' });
  const total = w.stats.totalShips;
  let previousMin = Infinity;
  for (let escaped = 0; escaped <= total; escaped++) {
    Object.assign(w.stats, { escaped, destroyed: total - escaped, spearCuts: 0, deepSeaKills: 0, sBoxesCreated: 0 });
    Object.assign(w.droplet, { maxChainCount: 0, totalDistance: total * 300 });
    w.tick = 300 * 60;
    const low = computeMatchSummary(w).score;
    Object.assign(w.stats, { spearCuts: 25, sBoxesCreated: 10 });
    Object.assign(w.droplet, { maxChainCount: 120, totalDistance: 0 });
    w.tick = 180 * 60;
    const high = computeMatchSummary(w).score;
    if (low < 0 || high < low || high >= previousMin) fail('Overlapping scores at E=' + escaped);
    previousMin = low;
    Object.assign(w.stats, { spearCuts: 0, deepSeaKills: 25 });
    if (computeMatchSummary(w).score !== high) fail('Penalty for early interception at E=' + escaped);
  }
}

const currentScenarios = {};
for (const def of SCENARIO_DEFS) {
  const res = runScenario(def);
  currentScenarios[def.id] = res;
  console.log(
    `  RUN  ${def.id.padEnd(18)} ${(res.ticks / 60).toFixed(0).padStart(3)}s | K=${res.destroyed} E=${String(res.escaped).padStart(3)} (+${res.overGEscaped}☠) | rank=${res.rank.padEnd(3)} score=${res.score}`
  );
}

// =========================================================================
// 3. Compare / Update BATTLE_CFG & Balance Baseline
// =========================================================================
console.log('[3/5] Checking BATTLE_CFG & balance baseline lock...');
const currentBaseline = {
  schemaVersion: 1,
  battleCfg: BATTLE_CFG,
  scenarios: currentScenarios,
};

if (updateMode) {
  fs.writeFileSync(baselinePath, JSON.stringify(currentBaseline, null, 2) + '\n', 'utf8');
  console.log(`  UPDATED baseline snapshot: ${path.relative(root, baselinePath)}`);
} else if (!fs.existsSync(baselinePath)) {
  fail(`Missing baseline file: ${path.relative(root, baselinePath)} (run 'make test-update' to create)`);
} else {
  const expected = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  diffFlatObject('BATTLE_CFG', expected.battleCfg, currentBaseline.battleCfg);
  const scenarioIds = new Set([...Object.keys(expected.scenarios || {}), ...Object.keys(currentScenarios)]);
  for (const sid of scenarioIds) {
    diffScenario(sid, expected.scenarios?.[sid], currentScenarios[sid]);
  }
  if (failures.length === 0) {
    console.log('  PASS BATTLE_CFG and all 5 dual-faction balance scenarios match baseline!');
  }
}

// =========================================================================
// 4. UI DOM & i18n Integrity Contract (Zero broken IDs or missing keys)
// =========================================================================
console.log('[4/5] Checking HTML DOM IDs & i18n zh/en key parity...');
// A release outside the canvas must not leave a pending order blocking ship names.
{
  const canvas = Object.assign(new EventTarget(), { style: {} });
  const app = {
    screen: 'playing', world: {}, pointer: { down: true, orderMode: true },
    uiState: { fleetBreakoutPreview: {} },
  };
  bindBattlePointer({ app, canvas });
  const move = Object.assign(new Event('pointermove'), { pointerType: 'mouse', buttons: 0, clientX: 57, clientY: 83 });
  canvas.dispatchEvent(move);
  if (app.pointer.down || app.pointer.orderMode || app.uiState.fleetBreakoutPreview ||
      !isDeepStrictEqual(app.uiState.shipHover, { x: 57, y: 83 })) {
    fail('Ship hover did not recover after releasing an order over the HUD');
  }
  canvas.dispatchEvent(new Event('pointerleave'));
  if (app.uiState.shipHover) fail('Ship hover persisted outside the canvas');
}
// Use the real grading function and capture the two localized HUD labels.
for (const lang of ['en', 'zh']) {
  const t = createTranslator(lang);
  if (!t.t('coachTipSStrip').includes('1.30×')) fail('Stale strip coaching');
  for (const lastStand of [false, true]) {
    for (const count of [6, 10, 15, 20, 28]) {
      const ships = Array.from({ length: count }, (_, id) => ({ id, x: 10, y: 10, state: ShipState.MANEUVER }));
      const box = evaluateBreakoutBox({
        playerSide: 'fleet', fleetState: { endgameClimaxTriggered: lastStand },
        grid: { queryAABB: () => ships.map(s => s.id) }, ships,
      }, 0, 0, 100, 100);
      let label;
      const ctx = { save() {}, restore() {}, translate() {}, fillRect() {}, fillText(text) { label = text; } };
      BattleRenderer.prototype._drawBreakoutBox.call({ strokeBracketFrame() {} }, ctx, box, { zoom: 1 }, 0, t, true);
      if (!label.includes(box.speedMult.toFixed(2) + '×')) fail('Wrong breakout speed ' + label);
      Object.assign(ctx, {
        canvas: { width: 320 }, setTransform() {}, scale() {}, setLineDash() {}, strokeRect() {},
        measureText(text) { return { width: text.length * 7 }; },
      });
      for (const portraitRotated of [false, true]) {
        const camera = { width: 320, height: 568, hudTopPad: 60, hudBottomPad: 80, zoom: 1,
          portraitRotated, worldToScreen: () => ({ x: 8, y: 120 }) };
        for (const key of ['slotsRelease', 'slotsFull']) {
          label = '';
          BattleRenderer.prototype._drawBreakoutBox.call({}, ctx, box, camera, 0, t, true, false, t.t(key));
          if (!label.startsWith(t.t(key) + ' · ' + box.grade) || !label.includes(t.t('boxShips', { n: box.count }))
              || !label.includes(box.speedMult.toFixed(2) + '×')) fail('Incomplete full-slot preview ' + label);
        }
      }
    }
  }
}
// Capture the actual canvas labels and strokes without requiring a browser.
{
  const auto = { cx: 0, cy: 50, createdTick: 200, isAuto: true };
  const first = { cx: 0, cy: 0, createdTick: 0 };
  const second = { cx: 3500, cy: 0, createdTick: 200 };
  const preview = { cx: 3520, cy: 100, shipIds: [0, 1] };
  const ships = [{ x: 3480, y: 60 }, { x: 3520, y: 90 }];
  function checkSpacing(boxes, drag, tick, expected, alpha = 1) {
    const labels = [];
    let strokes = 0;
    const ctx = {
      globalAlpha: 1, save() {}, restore() {}, translate() {}, setLineDash() {},
      measureText() { return { width: 40 }; }, fillRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, stroke() { strokes++; },
      fillText(text) { labels.push([text, this.globalAlpha]); },
    };
    BattleRenderer.prototype._drawBreakoutSpacing(ctx, boxes, drag, tick, { zoom: 0.25 }, ships);
    if (strokes !== expected.length || !isDeepStrictEqual(labels, expected.map(s => [s, alpha]))) {
      fail(`Breakout spacing at tick ${tick}: ${strokes} lines, ${JSON.stringify(labels)}`);
    }
  }
  checkSpacing([auto, { ...auto }], null, 200, []);
  checkSpacing([first, auto], null, 200, []);
  checkSpacing([first, second, auto], preview, 500, ['3,501 km', '75 km']);
  checkSpacing([first, second, auto], null, 320, ['3,500 km']);
  checkSpacing([first, second, auto], null, 335, ['3,500 km'], 0.5);
  checkSpacing([first, second, auto], null, 350, []);
}

const htmlSrc = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const srcDir = path.join(root, 'src');
const modules = fs.readdirSync(srcDir, { recursive: true })
  .filter(file => file.endsWith('.js'))
  .map(file => ({ file, code: fs.readFileSync(path.join(srcDir, file), 'utf8') }));

const htmlIds = new Set();
for (const m of htmlSrc.matchAll(/\bid="([^"]+)"/g)) htmlIds.add(m[1]);
// The skill dock creates buttons at runtime. Collect declarations before
// checking references, including references from other UI controllers.
for (const { code } of modules) {
  for (const m of code.matchAll(/\baddBtn\(\s*['"]([^'"]+)['"]/g)) htmlIds.add(m[1]);
}
for (const { file, code } of modules) {
  const ids = new Set([...code.matchAll(/\$\(['"]([^'"]+)['"]\)/g)].map(m => m[1]));
  for (const id of ids) {
    if (!htmlIds.has(id)) fail(`src/${file} references $('${id}') which does not exist in src/index.html`);
  }
}

const zhKeys = new Set(Object.keys(I18N.zh));
const enKeys = new Set(Object.keys(I18N.en));
for (const k of zhKeys) {
  if (!enKeys.has(k)) fail(`I18N key '${k}' exists in zh but missing in en`);
}
for (const k of enKeys) {
  if (!zhKeys.has(k)) fail(`I18N key '${k}' exists in en but missing in zh`);
}
for (const [k, v] of Object.entries(I18N.zh)) {
  if (typeof v === 'string' && v.includes('」号')) {
    fail(`I18N.zh.${k} contains duplicate '」号' suffix (ship.nameZh already ends with '号')`);
  }
}

// Verify 2,000-ship roster uniqueness, zero digits, hero presence, and canonical fleet dispersion across seeds
let referenceRoster;
for (const testSeed of ['DF-2208', 'REG-D-PRO', 'REG-F-PRO', 'SEED-FLIP-A', 'SEED-FLIP-B']) {
  const w = createWorld({ seed: testSeed, playerSide: 'droplet', difficulty: 'normal' });
  const zhSet = new Set();
  const enSet = new Set();
  const enNormalizedSet = new Set();
  const shipByZh = new Map();
  for (const s of w.ships) {
    if (!s.nameZh || !s.nameEn) fail(`ship-names(${testSeed}): empty name on ship #${s.id}`);
    if (/\d/.test(s.nameZh) || /\d/.test(s.nameEn)) {
      fail(`ship-names(${testSeed}): digit found in '${s.nameZh}' / '${s.nameEn}'`);
    }
    if (zhSet.has(s.nameZh)) fail(`ship-names(${testSeed}): duplicate nameZh '${s.nameZh}'`);
    zhSet.add(s.nameZh);
    const enKey = s.nameEn.toLowerCase();
    if (enSet.has(enKey)) fail(`ship-names(${testSeed}): duplicate nameEn '${s.nameEn}'`);
    enSet.add(enKey);
    const enNormalizedKey = enKey.replace(/[^a-z0-9]/g, '');
    if (enNormalizedSet.has(enNormalizedKey)) {
      fail(`ship-names(${testSeed}): duplicate normalized nameEn '${s.nameEn}'`);
    }
    enNormalizedSet.add(enNormalizedKey);
    shipByZh.set(s.nameZh, s);
  }
  if (zhSet.size !== w.ships.length || enSet.size !== w.ships.length || enNormalizedSet.size !== w.ships.length) {
    fail(`ship-names(${testSeed}): expected ${w.ships.length} unique names, got zh=${zhSet.size} en=${enSet.size} enNormalized=${enNormalizedSet.size}`);
  }
  const roster = new Map(w.ships.map(s => [s.nameZh, s.nameEn]));
  if (roster.size !== 2000) fail(`ship-names(${testSeed}): expected 2,000 ships`);
  if (!referenceRoster) referenceRoster = roster;
  else if (!isDeepStrictEqual(roster, referenceRoster)) {
    fail(`ship-names(${testSeed}): bilingual roster differs across openings`);
  }
  for (const name of ['自然选择号', '蓝色空间号', '深空号', '企业号', '终极规律号', '万有引力号']) {
    if (shipByZh.has(name)) fail(`ship-names(${testSeed}): unexpected ship '${name}' in active fleet`);
  }
  for (const h of HERO_SHIP_DEFS) {
    if (!shipByZh.has(`${h.zh}号`)) fail(`ship-names(${testSeed}): missing hero ship '${h.zh}号'`);
  }
  for (const c of CANONICAL_SHIPS) {
    const found = shipByZh.get(`${c.zh}号`);
    if (!found) fail(`ship-names(${testSeed}): missing canonical ship '${c.zh}号'`);
    else if (found.fleet !== c.fleet) {
      fail(`ship-names(${testSeed}): canonical ship '${c.zh}号' in fleet ${found.fleet}, expected ${c.fleet}`);
    }
  }
}
function checkCredit(value, field) {
  for (const lang of ['zh', 'en']) {
    const text = typeof value === 'string' ? value : value?.[lang];
    if (typeof text !== 'string' || !text.trim()) fail('Missing ' + lang + ' credit in ' + field);
  }
}
if (!CREDITS.groups.length) fail('Missing credits');
CREDITS.groups.forEach(({ role, names, detail }, i) => {
  const group = 'CREDITS.groups[' + i + ']';
  checkCredit(role, group + '.role');
  if (!Array.isArray(names) || !names.length) fail('Missing names in ' + group);
  else names.forEach((name, j) => checkCredit(name, group + '.names[' + j + ']'));
  if (detail !== undefined) checkCredit(detail, group + '.detail');
});
checkCredit(CREDITS.dedication, 'CREDITS.dedication');
checkCredit(quoteSource, 'quoteSource');
for (const [key, quote] of Object.entries(closingQuotes)) checkCredit(quote, key);
const savedQuotes = new Map();
const quoteStorage = {
  getStorage: key => savedQuotes.get(key),
  setStorage: (key, value) => savedQuotes.set(key, value),
};
for (const [side, first] of [['droplet', 'D01'], ['fleet', 'F01']]) {
  const pool = openingQuotes[side];
  for (const q of pool) {
    checkCredit(q, q.id);
    if (q.by) checkCredit(q.by, q.id + '.by');
    if (q.id === 'D07' || I18N.zh.quoteTeardrop.includes(q.zh)) fail('Title quote repeated in intro');
  }
  let last;
  for (let round = 0; round < 3; round++) {
    // Recreate the picker between games to exercise reloads.
    const ids = pool.map(() => createQuotePicker(quoteStorage)(side).id);
    if (!round && ids[0] !== first) fail('Incorrect first quote for ' + side);
    if (new Set(ids).size !== pool.length || ids[0] === last) fail('Repeated quote for ' + side);
    last = ids.at(-1);
  }
}
if (failures.length === 0) {
  console.log(`  PASS ${htmlIds.size} HTML IDs verified; I18N zh/en parity exact (${zhKeys.size} keys)!`);
}

// =========================================================================
// 5. Cross-Engine Determinism Static Guard (No non-exact Math.* in sim/AI)
// =========================================================================
console.log('[5/5] Checking simulation & AI for non-exact native Math.* calls...');
const NON_EXACT_MATH_RE = /\bMath\.(sin|cos|tan|asin|acos|atan|atan2|hypot|exp|expm1|log|log1p|log10|log2|pow|cbrt|sinh|cosh|tanh|asinh|acosh|atanh)\s*\(/g;
const SIM_FILES = [
  'src/core/detMath.js',
  'src/core/world.js',
  'src/core/spatial.js',
  'src/ai/fleetAI.js',
  'src/ai/dropletAI.js',
  'src/ai/masterCoach.js',
];
let mathViolations = 0;
for (const rel of SIM_FILES) {
  const code = fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  for (const m of code.matchAll(NON_EXACT_MATH_RE)) {
    fail(`${rel} uses non-exact native Math.${m[1]}() — use src/core/detMath.js instead!`);
    mathViolations++;
  }
}
if (mathViolations === 0) {
  console.log(`  PASS ${SIM_FILES.length} simulation/AI modules contain zero implementation-approximated Math.* calls!`);
}

// =========================================================================
// Final Verdict
// =========================================================================
if (failures.length > 0) {
  console.error(`\nREGRESSION GUARD FAILED with ${failures.length} error(s)!`);
  console.error('If this was an unintentional change to physics/AI/balance/UI contracts, fix the regression.');
  console.error("If you INTENTIONALLY tuned game balance, run 'make test-update' and inspect git diff tools/balance-baseline.json.");
  process.exit(1);
}
console.log('\nALL REGRESSION, BALANCE LOCK & UI CONTRACT CHECKS PASSED!');
