// Flatten the game and its offline worker into one self-contained page.
// --site additionally emits the production metadata and static assets.
// --itch uses the standalone runtime with local practice and public share URLs.
import assert from 'node:assert/strict';
import { ShipState } from '../src/core/world.js';
import { I18N as baseMessages } from '../src/core/i18n.js';
import { transformSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const isItchMode = process.argv.includes('--itch');
const distDir = path.join(root, isItchMode ? 'itch-dist' : 'dist');
const siteSrcDir = path.join(root, 'site');
const siteDistDir = path.join(root, 'site-dist');
const isSiteMode = process.argv.includes('--site');
assert.ok(!(isSiteMode && isItchMode), 'Choose either --site or --itch');
const siteOrigin = (process.env.SITE_ORIGIN || 'https://droplet2000.com').replace(/\/+$/, '');
const turnstileSitekey = (process.env.TURNSTILE_SITEKEY ?? '0x4AAAAAAGmKehJy5YpiJPFQ').trim();

const visited = new Set();
const orderedFiles = [];

const I18N = isItchMode ? structuredClone(baseMessages) : baseMessages;
if (isItchMode) {
  const practice = JSON.parse(fs.readFileSync(path.join(srcDir, 'itch.json'), 'utf8'));
  for (const [key, translations] of Object.entries(practice)) {
    for (const lang of ['zh', 'en']) {
      assert.equal(typeof I18N[lang][key], 'string', 'Unknown itch.io override: ' + key);
      assert.equal(typeof translations[lang], 'string', 'Missing ' + lang + ' for ' + key);
      I18N[lang][key] = translations[lang];
    }
  }
}

function collectDeps(filePath) {
  const abs = path.resolve(filePath);
  if (visited.has(abs)) return;
  visited.add(abs);

  const code = fs.readFileSync(abs, 'utf8');
  const importRegex = /^\s*import\s+[\s\S]*?from\s+['"](.+?)['"];?\s*$/gm;
  let m;
  while ((m = importRegex.exec(code)) !== null) {
    const depRel = m[1];
    const depAbs = path.resolve(path.dirname(abs), depRel);
    collectDeps(depAbs);
  }
  orderedFiles.push(abs);
}

// Put the DOM-free simulator first. The offline worker can reuse this bundle
// without embedding a second copy of the engine or fetching any resources.
collectDeps(path.join(srcDir, 'core/reportWorker.js'));
const workerEnd = orderedFiles.length;
collectDeps(path.join(srcDir, 'main.js'));

// Standalone mockups belong outside src. Reuse the real module graph here.
for (const file of fs.readdirSync(srcDir, { recursive: true })) {
  if (file.endsWith('.js') && !visited.has(path.resolve(srcDir, file))) {
    throw new Error('Unreachable game module: src/' + file);
  }
}

// Store each translation key once. Use the Chinese key order for both
// dictionaries, independent of how translators order the English source.
// Only alias keys whose references are all literal translator calls.
// Exclude dynamic families, markup, record fields and keys used as data.
const messages = path.join(srcDir, 'core/i18n.js');
const references = orderedFiles.filter(file => file !== messages)
  .map(file => fs.readFileSync(file, 'utf8')).join('\n') + fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
// Match literal keys, including either branch of a simple conditional.
// Leave conditions, argument lists and every non-translation use untouched.
const literalKey = /\.t\((['"])(\w+)\1(?=[,)])/g;
const choice = /(\.t\([\w.]+(?:\(\w+\)| (?:===|!==|<|>) (?:'\w+'|\d+))? \? )'(\w+)' : '(\w+)'(?=[,)])/g;
function mapLiteralKeys(code, map) {
  return code.replace(choice, (_, prefix, yes, no) => prefix + map(yes, "'") + ' : ' + map(no, "'"))
    .replace(literalKey, (_, quote, key) => '.t(' + map(key, quote));
}
assert.equal(mapLiteralKeys("t.t(side === 'fleet' ? 'leftKey' : 'rightKey', { n })", key => key === 'leftKey' ? '0' : '1'),
  "t.t(side === 'fleet' ? 0 : 1, { n })");
const dynamic = "t.t(prefix + side), t.t(flag ? 'leftKey' : variable), use('rightKey')";
assert.equal(mapLiteralKeys(dynamic, () => '0'), dynamic);
const literals = new Set();
const otherWords = new Set(mapLiteralKeys(references, key => {
  literals.add(key);
  return '';
}).match(/\w+/g));
const keys = new Map();
for (const key of literals) {
  if (key.length < 6 || otherWords.has(key) || /^(?:phase|breakoutGrade)|Short$/.test(key)) continue;
  const alias = String(keys.size);
  assert.ok(Object.hasOwn(I18N.zh, key) && !Object.hasOwn(I18N.zh, alias));
  keys.set(key, alias);
}
function packMessages(code) {
  const rename = dict => Object.fromEntries(Object.entries(dict).map(([k, v]) => [keys.get(k) || k, v]));
  const zh = rename(I18N.zh), en = rename(I18N.en);
  // Numeric aliases occupy a contiguous prefix. Emit just the remaining
  // names and keep nested grade dictionaries in their original structure.
  const pack = values => {
    assert.ok(values.every(v => !v.includes('^')));
    return JSON.stringify(values.join('^')) + '.split("^")';
  };
  const names = Object.keys(zh).filter(k => typeof zh[k] === 'string' && typeof en[k] === 'string');
  const extra = dict => JSON.stringify(Object.fromEntries(Object.entries(dict).filter(([k]) => !names.includes(k))));
  const language = dict => `{...dict(${pack(names.map(k => dict[k]))}), ...${extra(dict)}}`;
  const expression = `(() => {
    const names = ${pack(names.slice(keys.size))};
    const dict = values => Object.fromEntries(values.map((v,i) => [names[i - ${keys.size}] ?? i,v]));
    return { zh: ${language(zh)}, en: ${language(en)} };
  })()`;
  // Also catch missing keys, changed types or property mangling in production.
  const check = compact('const I18N = ' + expression, 'js');
  const packed = new Function(check + '\nreturn I18N;')();
  for (const lang of ['zh', 'en']) {
    for (const [key, value] of Object.entries(I18N[lang])) {
      assert.deepEqual(packed[lang][keys.get(key) || key], value);
    }
  }
  const result = code.replace(/^export const I18N = \{[\s\S]*?^\};/m, () => 'const I18N = ' + expression + ';');
  assert.notEqual(result, code, 'Missing translation dictionary');
  return result;
}

// Only private UI, platform adapter, camera and effects properties. Never include names
// from browser APIs, the simulator, saved records or message payloads.
const privateProperties = new RegExp('^(?:' + [
  'ob(?:Active|Open|Step|Battle|Mode|Pause|Hint|Anchor|Skipped|SkipTour)|uiState|replayPlayer',
  'archivedReport|battlesReturnScreen|activeSnapshot|simTimeScale|dailyModal|challengeInfo',
  'modalPrevScreen|urlSeedLocked|lastSavedRecord|replayAnimTime|activeTouches|fleetOpening|previewBox',
  'trainingTargets|trainingOverview|fleetBreakoutPreview|pipOpen|minimapOpen|pipBoost|tutOpen|tutOpener',
  'guideCountdown|slowMoAlpha|userPanX|userPanY|targetZoom|portraitRotated|lowPerfMode',
  'trainingHideAutoBox|fpsSamples|clipRecorder|dailySubmitted|pendingSharedReplay|pendingDailyHash',
  'spawnShockwave|spawnCallout|spawnTracer|spawnFireball|triggerFlash|addShake|consumeWorldEvents',
  'resetForWorld|shockwaves|callouts|fireballs|flashAlpha|flashColor|shakeAmp|minimapPings',
  'addMinimapPing|shipSprites|pipCamX|pipCamY|getPipRect|getMinimapRect|strokeBracketFrame|worldToScreen',
  'screenToWorld|panToWorld|panByScreenDelta|followDroplet|hudTopPad|hudBottomPad|minZoom',
  'lastPinchCenter|lastPinchDist|keysDown|minimapPan|previewIsQueue|pipInit|coachRecorder|coachTipAge',
  'getStorage|setStorage|getViewport|parseUrlHash|gameShareBase|buildChallengeUrl|detectLanguage|downloadBlob',
  'dailyMatchKey|obRetry|liveCoach|shipHover|careerResult|skillError|fleetDrag|departureSeen',
  'orderMode|worldStart|worldCurr|nextScan|coachOrigin|coachState|coachSaved|fleetMobileMode|fromLesson',
  'anchorTopSy|anchorSx|usedSkill|reminded|groupBounds|signalTick|firstAction|skipTour|unlockedAt',
  'coachTipKey|lastActionAge|lastActionText|unsavedReplay',
  'impacts|cues|lastPrep|recorder|rewarded|tapHint|notice|fleetCoach|fleetAccent',
  'selection|shareAttempt|shareOrDownloadImage|createAudioContext|applyTransform',
  'obView|tutTab|tutSide|syncAudio|hudBottomPad|fullFleet|lastDropletAngle|pipPitch|isTouch|panning',
  'lockedDrag|noiseBuffer|lastX|lastY|returnScreen|reqSeq|errorMsg|serverOffsetMs|toastTimer|explainFull|skillFailed',
  'lastActionText|reducedFx|refreshFates|showSignal|acquisition|setLang|startX|startY|nextBox|dragKey|zoomBy|copyText|centerY|shakeX|shakeY|tracers|embers',
  '_draw(?:BreakoutBox|BreakoutSpacing|KillBox|MacroMirrorDroplet|Minimap|OpticalPiP|PipRealWorld|QueuedKillBox|ThreatPointers)',
  '_getShipSprite|_initShipSprites|skyTile|edgeTile|skyRadius|edgeRadius|cloudTiles|_recomputeBounds|_prevSkillReady',
  // Private callbacks passed directly between the UI factories and main.
  'onLessonCameraMove|learnCamera|guideFeedback|tapSelection|dragBox|updateArrivalClock|trySkill',
  'buildActionDock|updateHudDom|formatTelemetryText|copyShareShortUrl|shareReplayRecord|exportReplayFile',
  'showToast|announceMilestone|getReplayActionLabel|inferReplayCoachTip|startReplayPlayback|startLiveAiCoachDemo',
  'playMoment|prepareMoment|focusMoment|updateReplayDockDom|setFirstGuide|syncPipControlsUI|currentReport',
  'cancelReportLoad|exitChallenge|resetClock|getDailyNowMs|syncDailyModalChrome|renderCurrentDailyBoard',
  'openDailyModal|closeDailyModal|trackUiAction|startNewMatch|syncArenaHonor',
  'hitTestMinimap|minimapScreenToWorld|getActiveFireballCount|spawnHaloRing|risingArpeggio|updateZoom',
].join('|') + ')$');

// HTML data attributes keep their public names after JavaScript minification.
for (const [, key] of references.matchAll(/\.dataset\??\.(\w+)/g)) {
  assert.ok(!privateProperties.test(key), 'Cannot rename dataset.' + key);
}

const bundledChunks = orderedFiles.map((abs, index) => {
  const rel = path.relative(srcDir, abs);
  // No history storage or reporting in standalone and itch.io bundles.
  if (!isSiteMode && rel === 'core/playerHistory.js') return 'const bindPlayerHistory = () => null;';
  if (!isSiteMode && rel === 'core/playHistory.js') return 'const createPlayHistory = () => null, bindPlayHistory = () => {};';
  if (!isSiteMode && rel === 'core/timeline.js') return `
    function createTimeline() {
      const noop = () => {};
      return { record:noop, start:noop, selection:noop, skillFailed:noop, enable:noop,
        take:noop, stop:noop, discardExperience:noop };
    }`;
  let code = fs.readFileSync(abs, 'utf8');
  if (!isSiteMode && rel === 'core/dailyApi.js') {
    code = code.replace(/\/\/ BEGIN site metrics transport[\s\S]*?\/\/ END site metrics transport/,
      'const timeline = createTimeline(), discardExperience = () => {}, flushMetrics = () => {}, sendGameplayMetric = () => {};');
    assert.ok(!code.includes('/api/metrics'));
  }
  // Keep gradient receivers bound and evaluate each stop in the original order.
  if (index >= workerEnd && rel.startsWith('render/')) {
    code = code.replace(/^(\s*)(\w+)\.addColorStop\(/gm, '$1addGradientStop($2,');
  }
  // Share the same DOM lookup across the flattened UI modules. Keep the
  // receiver and defer document access until the UI actually runs.
  if (rel.startsWith('ui/')) code = code.replaceAll('document.getElementById(', 'lookupUiNode(');
  if (index >= workerEnd) code = code.replaceAll('document.createElement(', 'createUiNode(');
  // Factor the repeated literal-ID click bindings without moving the handlers
  // or their listener options out of the original scope.
  if (rel === 'main.js') code = code.replace(/\$\(('[\w-]+')\)\.addEventListener\('click',/g, 'onUiClick($1,');
  if (abs === messages) code = packMessages(code);
  else code = mapLiteralKeys(code, (key, quote) => keys.get(key) ?? quote + key + quote);
  // In the flat bundle, ship states are integer constants everywhere.
  code = code.replace(/\bShipState\.(\w+)/g, (_, name) => {
    assert.ok(Number.isInteger(ShipState[name]));
    return String(ShipState[name]);
  });
  // Strip ES module import statements
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"].+?['"];?\s*$/gm, '');
  // Strip leading export keywords while keeping declarations intact
  code = code.replace(/^\s*export\s+(?=(const|let|var|function|class|async\s+function)\b)/gm, '');
  return `// === ${rel} ===\n${code.trim()}`;
});

bundledChunks.splice(workerEnd, 0, "if (typeof document === 'undefined') return;",
  'const lookupUiNode = id => document.getElementById(id);',
  'const addGradientStop = (gradient, offset, color) => gradient.addColorStop(offset, color);',
  'const createUiNode = tag => document.createElement(tag);',
  "const onUiClick = (id, handler, options) => $(id).addEventListener('click', handler, options);");
const source = `(function dropletBundle() {\n'use strict';\n\n${bundledChunks.join('\n\n')}\n\n})();`;
// reportLoader serializes this function into a Blob. Lowering class fields can
// hoist helpers outside it, leaving the worker without those definitions.
function compact(code, loader, treeShaking = false) {
  return transformSync(code, {
    define: loader === 'js' ? {
      __ITCH__: String(isItchMode),
      ...(isItchMode && { 'window.__DROPLET_ONLINE__': 'false' }),
    } : undefined,
    mangleProps: loader === 'js' ? privateProperties : undefined,
    loader, treeShaking, target: 'esnext', minify: true, charset: 'utf8', legalComments: 'inline',
  }).code.trim();
}

function reportSize(page) {
  const bytes = Buffer.byteLength(page);
  const gzip = gzipSync(page, { level: 9 }).length;
  const kib = n => (n / 1024).toFixed(1);
  const label = isSiteMode ? 'Site' : isItchMode ? 'itch.io' : 'Offline';
  const line = label + ': ' + kib(bytes) + ' KiB raw, ' + kib(gzip) + ' KiB gzip (' + orderedFiles.length + ' modules)';
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '- ' + line + '\n');
  // The optional film must also play offline. Count only its two modules
  // against a dedicated allowance, plus up to 4 KiB for markup, CSS and hooks.
  const film = compact(bundledChunks.filter(chunk =>
    /^\/\/ === (render\/survivors|ui\/flightLog)\.js ===/.test(chunk)).join('\n'), 'js');
  const filmBytes = Buffer.byteLength(film);
  const filmGzip = gzipSync(film, { level: 9 }).length;
  console.log('Flight log JS: ' + kib(filmBytes) + ' KiB raw, ' + kib(filmGzip) + ' KiB gzip');
  if (filmBytes > 33 * 1024 || filmGzip > 16 * 1024) {
    throw new Error('Flight log exceeds 33 KiB raw / 16 KiB gzip.');
  }
  // Move the former hunt canvas allowance into the shared report budget.
  // Overall limits stay unchanged. Shared engine
  // and UI changes (highlight selection, cache upgrade, markup) stay capped.
  const debrief = compact(bundledChunks.filter(chunk =>
    /^\/\/ === (render\/reportChart|core\/fleetReport|ui\/debrief)\.js ===/.test(chunk)).join('\n'), 'js')
    + compact(stylesheet.split('/* BEGIN Battle debrief */')[1].split('/* END Battle debrief */')[0], 'css');
  const reportBytes = Buffer.byteLength(debrief);
  const reportGzip = gzipSync(debrief, { level: 9 }).length;
  console.log('Battle report: ' + kib(reportBytes) + ' KiB raw, ' + kib(reportGzip) + ' KiB gzip');
  if (reportBytes > 24 * 1024 || reportGzip > 10 * 1024) {
    throw new Error('Battle report exceeds 24 KiB raw / 10 KiB gzip.');
  }
  // The distant formation and its synthesized cues share one offline allowance.
  const signals = compact(bundledChunks.filter(chunk =>
    /^\/\/ === (audio|render)\/fiveLights\.js ===/.test(chunk)).join('\n'), 'js');
  const signalBytes = Buffer.byteLength(signals);
  const signalGzip = gzipSync(signals, { level: 9 }).length;
  console.log('Five lights: ' + kib(signalBytes) + ' KiB raw, ' + kib(signalGzip) + ' KiB gzip');
  if (signalBytes > 8 * 1024 || signalGzip > 4 * 1024) {
    throw new Error('Five lights exceeds 8 KiB raw / 4 KiB gzip.');
  }
  // Bound the red warning, interruption and rescue feedback separately.
  // Core targeting, training and bilingual copy still share the base budget.
  const cue = compact(bundledChunks.find(chunk => chunk.startsWith('// === ui/brakeCue.js ===')), 'js');
  const cueBytes = Buffer.byteLength(cue);
  const cueGzip = gzipSync(cue, { level: 9 }).length;
  console.log('Brake cue: ' + kib(cueBytes) + ' KiB raw, ' + kib(cueGzip) + ' KiB gzip');
  if (cueBytes > 4 * 1024 || cueGzip > 2 * 1024) {
    throw new Error('Brake cue exceeds 4 KiB raw / 2 KiB gzip.');
  }
  // Isolate the fleet coach. Cap its code at 2.5 KiB and allow 1.5 KiB for
  // the bilingual hints and HUD hooks without relaxing the other module caps.
  const coach = compact(bundledChunks.find(chunk => chunk.startsWith('// === ui/fleetCoach.js ===')), 'js');
  const coachBytes = Buffer.byteLength(coach);
  const coachGzip = gzipSync(coach, { level: 9 }).length;
  console.log('Fleet coach: ' + kib(coachBytes) + ' KiB raw, ' + kib(coachGzip) + ' KiB gzip');
  if (coachBytes > 2560 || coachGzip > 1280) throw new Error('Fleet coach exceeds its build size budget.');
  // Account for optical effects independently, including up to 3 KiB of
  // renderer, highlight, audio and control integration. Keep existing caps.
  const optical = compact(bundledChunks.find(chunk => chunk.startsWith('// === render/opticalAction.js ===')), 'js');
  const opticalBytes = Buffer.byteLength(optical);
  const opticalGzip = gzipSync(optical, { level: 9 }).length;
  console.log('Optical action: ' + kib(opticalBytes) + ' KiB raw, ' + kib(opticalGzip) + ' KiB gzip');
  if (opticalBytes > 6144 || opticalGzip > 3072) throw new Error('Optical action exceeds its build size budget.');
  // Website only: at most 6 KiB raw / 2.5 KiB gzip for the optional history
  // module, its controls and disclosure. Standalone budgets stay unchanged.
  // Website-only cross-visit settings, localized notice and lifecycle hooks.
  const extra = opticalBytes + 3072 + coachBytes + 1536 + (isSiteMode ? 6144 + 6144 : 0);
  const compressed = opticalGzip + 1280 + coachGzip + 512 + (isSiteMode ? 2560 + 3072 : 0);
  if (bytes - filmBytes - reportBytes - signalBytes - cueBytes > 675 * 1024 + extra ||
      gzip - filmGzip - reportGzip - signalGzip - cueGzip > 250 * 1024 + compressed) {
    throw new Error('Base page exceeds its build size budget.');
  }
  if (bytes > 736 * 1024 + extra || gzip > 279 * 1024 + compressed) {
    throw new Error('Total page exceeds its build size budget.');
  }
}

new Function(source);
const jsBundle = compact(source, 'js', true);
new Function(jsBundle);
const stylesheet = fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8') +
  (isSiteMode ? '\n' + fs.readFileSync(path.join(srcDir, 'site.css'), 'utf8') : '') +
  (isItchMode ? '\n' + fs.readFileSync(path.join(srcDir, 'itch.css'), 'utf8') : '');
const gameScript = '\n' + jsBundle + '\n';
// Drop standalone section labels and indentation, preserving inline spacing.
let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8')
  .replace(/^ +<!-- [^<>\n]+ -->\n/gm, '')
  .replace(/^ +(?=<)/gm, '')
  .replace(/\n+(?=<\/div>)/g, '');

if (!isSiteMode) html = html
  .replace(/<section id="player-pref"[\s\S]*?<\/section>\n/, '')
  .replace(/<dialog id="player-choice"[\s\S]*?<\/dialog>\n/, '')
  .replace(/<aside id="history-choice"[\s\S]*?<\/aside>\n/, '');

// Shorten only private CSS variables. Keep the names used by JS or inline
// style attributes, and never reuse a name that occurs in the source.
const variable = /--[a-zA-Z0-9_-]+/g;
const shared = new Set((source + '\n' + html).match(variable));
const defined = new Set([...stylesheet.matchAll(/(?:^|[;{])\s*(--[a-zA-Z0-9_-]+)\s*:/gm)].map(m => m[1]));
const used = new Set([...shared, ...stylesheet.match(variable)]);
const aliases = new Map();
let next = 0;
// Only static, hyphenated class names shared by HTML and CSS. Preserve
// all IDs and anything referenced by scripts, even in string literals.
const classes = new Map();
const classAttr = / class="([\w -]+)"/g;
const reserved = new Set((source + html + stylesheet).match(/[\w-]+/g));
let index = 0;
html = html.replace(classAttr, (_, names) => {
  const compactNames = names.split(' ').map(name => {
    if (!name.includes('-') || source.includes(name)) return name;
    if (!classes.has(name)) {
      let alias;
      do { alias = '_' + (index++).toString(36); } while (reserved.has(alias));
      classes.set(name, alias);
    }
    return classes.get(name);
  });
  return ` class="${compactNames.join(' ')}"`;
});
const styled = stylesheet.replace(/\.([\w-]+)/g, (match, name) =>
  classes.has(name) ? '.' + classes.get(name) : match);
const css = compact(styled.replace(variable, name => {
  if (!defined.has(name) || shared.has(name) || name.length <= 4) return name;
  if (!aliases.has(name)) {
    let alias;
    do { alias = '--' + (next++).toString(36); } while (used.has(alias));
    aliases.set(name, alias);
  }
  return aliases.get(name);
}), 'css');

html = html.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/style\.css"\s*\/>/,
  () => `<style>\n${css}\n</style>`
);
html = html.replace(
  /<script\s+type="module"\s+src="\.\/main\.js"><\/script>/,
  () => `<script>${gameScript}</script>`
);

if (!isSiteMode) {
  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'index.html');
  // Self-contained hygiene check
  if (/<script[^>]+src=|<link[^>]+href=|https?:\/\//i.test(html)) {
    console.error('ERROR: External asset/link reference detected in ' + outPath);
    process.exit(1);
  }
  reportSize(html);
  fs.writeFileSync(outPath, html, 'utf8');
  console.log('Self-contained zero-external-asset verification PASSED!');
} else {
  const buildTag = createHash('sha256').update(gameScript).digest('hex').slice(0, 8);
  const configScript = `window.__DROPLET_BUILD__ = "${buildTag}"; window.__DROPLET_ONLINE__ = true; window.__DROPLET_REPO_URL__ = "https://github.com/cpan42/droplet2000"; window.__DROPLET_TURNSTILE_SITEKEY__ = ${JSON.stringify(turnstileSitekey)}; window.__TURNSTILE_URL__ = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";`;
  // Hash the two known scripts including their exact wrapper whitespace.
  // Unexpected inline code must never become trusted by scanning the page.
  const scriptHashes = [configScript, gameScript].map(script =>
    "'sha256-" + createHash('sha256').update(script).digest('base64') + "'"
  ).join(' ');
  const metaTags = [
    '  <meta name="description" content="末日之战：水滴（DOOMSDAY: THE DROPLET）——一枚水滴，面对两千艘战舰。改编自刘慈欣《三体II：黑暗森林》，60Hz 确定性 2,000 舰实时模拟网页策略游戏。" />',
    `  <link rel="canonical" href="${siteOrigin}/" />`,
    '  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
    '  <meta property="og:type" content="website" />',
    `  <meta property="og:url" content="${siteOrigin}/" />`,
    '  <meta property="og:title" content="末日之战：水滴 | DOOMSDAY: THE DROPLET" />',
    '  <meta property="og:description" content="一枚水滴，面对两千艘战舰。One probe against 2,000 warships — pure HTML/JS 60Hz deterministic strategy game." />',
    `  <meta property="og:image" content="${siteOrigin}/og-card.png" />`,
    '  <meta property="og:image:width" content="1200" />',
    '  <meta property="og:image:height" content="630" />',
    '  <meta name="twitter:card" content="summary_large_image" />',
    '  <meta name="twitter:title" content="末日之战：水滴 | DOOMSDAY: THE DROPLET" />',
    '  <meta name="twitter:description" content="一枚水滴，面对两千艘战舰。One probe against 2,000 warships." />',
    `  <meta name="twitter:image" content="${siteOrigin}/og-card.png" />`,
    `  <script>${configScript}</script>`,
  ].join('\n');

  if (turnstileSitekey) {
    html = html.replace('id="t-turnstile-privacy"',
      'id="t-turnstile-privacy" href="https://www.cloudflare.com/turnstile-privacy-policy/"');
  }
  const siteHtml = html.replace('</head>', () => `${metaTags}\n</head>`);
  fs.rmSync(siteDistDir, { recursive: true, force: true });
  fs.mkdirSync(siteDistDir, { recursive: true });
  const outPath = path.join(siteDistDir, 'index.html');
  fs.writeFileSync(outPath, siteHtml, 'utf8');

  // Copy static site config & assets (_headers, robots.txt, sitemap.xml, favicon.svg, og-card.png)
  if (!fs.existsSync(siteSrcDir)) {
    console.error('ERROR: Missing site/ directory for --site build!');
    process.exit(1);
  }
  for (const entry of fs.readdirSync(siteSrcDir)) {
    const src = path.join(siteSrcDir, entry);
    const dst = path.join(siteDistDir, entry);
    if (entry === '_headers') {
      const template = fs.readFileSync(src, 'utf8');
      if (!template.includes('__SCRIPT_HASHES__')) throw new Error('Missing CSP script hashes');
      fs.writeFileSync(dst, template.replace('__SCRIPT_HASHES__', scriptHashes));
    } else if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
    }
  }

  // Verify zero unauthorized external runtime scripts/stylesheets in production HTML
  if (/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(siteHtml)) {
    console.error('ERROR: External script or stylesheet detected in site-dist/index.html!');
    process.exit(1);
  }
  for (const reqFile of ['index.html', '_headers', 'robots.txt', 'sitemap.xml', 'favicon.svg', 'og-card.png']) {
    if (!fs.existsSync(path.join(siteDistDir, reqFile))) {
      console.error(`ERROR: Missing required production file: site-dist/${reqFile}`);
      process.exit(1);
    }
  }
  const headers = fs.readFileSync(path.join(siteDistDir, '_headers'), 'utf8');
  const policy = headers.split(/\r?\n/).find(line => line.trimStart().startsWith('Content-Security-Policy:'));
  const scripts = [...siteHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  if (!policy?.includes(`script-src ${scriptHashes} https://challenges.cloudflare.com https://static.cloudflareinsights.com;`) ||
      policy.length > 2000 || scripts.length !== 2 ||
      scripts[0][1] !== configScript || scripts[1][1] !== gameScript) {
    throw new Error('Site scripts and Content-Security-Policy are out of sync');
  }
  reportSize(siteHtml);
  console.log('Production static site verification PASSED!');
}
