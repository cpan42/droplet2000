// Real Local Chrome Headless Interactive Playtest & Visual Verification via CDP Pipe (Zero external packages!)
// Launches isolated Chrome, opens dist/index.html, plays both Droplet & Fleet with real mouse drags & keys,
// checks for ZERO runtime/console errors, and captures desktop + mobile screenshots for visual inspection!

import { rebuildBattleReport } from '../src/core/battleReport.js';
import { formatClock } from '../src/ui/settlement.js';
import { FEATURED_REPLAYS } from '../src/core/featuredReplays.js';
import { encodeReplayToShareCode, REPLAY_STORAGE_KEY } from '../src/core/replay.js';
import { CREDITS } from '../src/config/credits.js';
import { createServer } from 'node:http';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_BIN = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const DIST_URL = 'file://' + path.resolve('dist/index.html');
const OUT_DIR = process.argv[2] || '/tmp/doomsday-chrome-shots';
fs.mkdirSync(OUT_DIR, { recursive: true });

class PipeCDP {
  constructor(width = 1440, height = 900) {
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    this.buf = '';
    this.sessionId = null;

    // A completed first-order guide must not mask a later training regression.
    const profile = fs.mkdtempSync('/tmp/chrome-doomsday-playtest-');
    this.proc = spawn(
      CHROME_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--user-data-dir=' + profile,
        '--remote-debugging-pipe',
        `--window-size=${width},${height}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
    );

    // Chrome helpers may still write to Default after the main process exits.
    this.proc.once('close', () => {
      fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }, (err) => {
        if (err) console.warn('Temporary browser profile cleanup failed:', err.message);
      });
    });
    this.proc.stdio[4].on('data', (chunk) => {
      this.buf += chunk.toString('utf8');
      const parts = this.buf.split('\0');
      this.buf = parts.pop();
      for (const raw of parts) {
        if (!raw) continue;
        let msg;
        try { msg = JSON.parse(raw); } catch { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result || {});
        } else if (msg.method === 'Runtime.exceptionThrown') {
          this.errors.push('EXCEPTION: ' + JSON.stringify(msg.params?.exceptionDetails?.text || msg.params));
        } else if (msg.method === 'Console.messageAdded' && msg.params?.message?.level === 'error') {
          this.errors.push('CONSOLE_ERR: ' + msg.params.message.text);
        }
      }
    });
  }

  send(method, params = {}, useSession = true) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (useSession && this.sessionId) payload.sessionId = this.sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.proc.stdio[3].write(JSON.stringify(payload) + '\0');
    });
  }

  async init(width = 1440, height = 900, mobile = false) {
    const { targetInfos } = await this.send('Target.getTargets', {}, false);
    const page = targetInfos.find((t) => t.type === 'page') || targetInfos[0];
    const { sessionId } = await this.send('Target.attachToTarget', { targetId: page.targetId, flatten: true }, false);
    this.sessionId = sessionId;
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
  }

  async navigate(url) {
    await this.send('Page.navigate', { url });
    await sleep(900);
  }

  async evalJS(expression) {
    const res = await this.send('Runtime.evaluate', { expression, contextId: this.contextId, returnByValue: true });
    return res?.result?.value;
  }

  async waitForVisible(selector) {
    const query = 'document.querySelector(' + JSON.stringify(selector) + ')?.offsetWidth';
    for (let attempt = 0; attempt < 160; attempt++) {
      if (await this.evalJS(query)) return;
      await sleep(100);
    }
    const visible = await this.evalJS(`[...document.querySelectorAll('[id$="-overlay"]')]
      .filter(el => el.offsetWidth).map(el => el.id)`);
    throw new Error('Timed out waiting for ' + selector +
      '; overlays=' + JSON.stringify(visible) + '; errors=' + this.errors.join(', '));
  }

  async clickSelector(sel) {
    const pt = await this.evalJS(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    })()`);
    if (!pt) throw new Error(`Selector not found: ${sel}`);
    await this.clickAt(pt.x, pt.y);
  }

  async clickAt(x, y, button = 'left') {
    const buttons = button === 'right' ? 2 : button === 'middle' ? 4 : 1;
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1 });
    await sleep(40);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
  }

  async drag(x0, y0, x1, y1, button = 'left', steps = 8) {
    const buttons = button === 'right' ? 2 : button === 'middle' ? 4 : 1;
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button, buttons, clickCount: 1 });
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t,
        button,
        buttons,
      });
      await sleep(25);
    }
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button, buttons: 0, clickCount: 1 });
  }

  async wheel(x, y, deltaY) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  }

  async pressKey(key, code) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
    await sleep(45);
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
  }

  async screenshot(filename) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const out = path.join(OUT_DIR, filename);
    fs.writeFileSync(out, Buffer.from(data, 'base64'));
    return out;
  }

  close() {
    try { this.proc.kill('SIGKILL'); } catch {}
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function assertNoBattleGuide(cdp) {
  if (await cdp.evalJS(`document.querySelector('#first-guide').offsetWidth ||
    document.querySelector('#first-guide-demo').offsetWidth || document.querySelector('#hud.guiding') !== null`)) {
    throw new Error('Control tips appeared without a player request');
  }
}

// In this isolated profile, stop issuing commands after the first ten inputs
// to get a different personal result on the coach's exact map.
async function checkCoachReport(cdp) {
  const sample = FEATURED_REPLAYS[0];
  const local = { id: 'personal', engineVer: sample.engineVer, seed: sample.seed, playerSide: sample.playerSide, difficulty: sample.difficulty,
    createdAt: Date.now(), actions: sample.actions.slice(0, 10) };
  await cdp.evalJS(`localStorage.setItem('${REPLAY_STORAGE_KEY}', ${JSON.stringify(JSON.stringify([local]))})`);
  await cdp.navigate(DIST_URL);
  const career = await cdp.evalJS("localStorage.getItem('dd_career_v1')");
  await cdp.clickSelector('#btn-my-battles');
  await cdp.waitForVisible('.btn-rep-details');
  await cdp.clickSelector('.btn-rep-details');
  await cdp.waitForVisible('#btn-coach-same-seed');
  const score = await cdp.evalJS("document.querySelector('#settle-score').innerText");
  await cdp.clickSelector('#btn-coach-same-seed');
  await cdp.waitForVisible('#replay-dock .rep-spd-btn.active[data-spd="1"]');
  await cdp.clickSelector('.rep-spd-btn[data-spd="8"]');
  for (let i = 0; i < 120 && !await cdp.evalJS("document.querySelector('#fleet-chart').offsetWidth"); i++) await sleep(1000);
  if (!await cdp.evalJS(`document.querySelector('#t-settle-title').innerText.includes('AI') &&
      document.querySelector('#coach-card').innerText.includes(${JSON.stringify(score)}) &&
      document.querySelector('#settle-score').innerText !== ${JSON.stringify(score)} &&
      !document.querySelector('#btn-coach-same-seed').offsetWidth &&
      !document.querySelector('#daily-submit-bar').offsetWidth`)) throw new Error('Missing same-seed comparison');
  if (career !== await cdp.evalJS("localStorage.getItem('dd_career_v1')")) throw new Error('Coach changed career');
  await cdp.pressKey('Escape', 'Escape');
  await cdp.waitForVisible('#btn-coach-same-seed');
  if (score !== await cdp.evalJS("document.querySelector('#settle-score').innerText")) throw new Error('Lost original report');
  await cdp.pressKey('Escape', 'Escape');
  await cdp.waitForVisible('.btn-rep-details');
  if (!await cdp.evalJS("document.activeElement.dataset.id === 'personal' && document.querySelectorAll('.battle-item').length === 4"))
    throw new Error('Stale replay vault or lost focus after coach');
}

async function assertHuntNotice(cdp, device) {
  await cdp.waitForVisible('#hunt-notice');
  await sleep(320);
  const result = await cdp.evalJS(`(() => {
    const el = document.getElementById('hunt-notice'), r = el.getBoundingClientRect();
    const pip = document.getElementById('pip-controls').getBoundingClientRect();
    return { grade: el.dataset.grade, text: el.innerText, clear: r.left >= 0 && r.right <= innerWidth &&
      (pip.bottom <= r.top || pip.top >= r.bottom || pip.right <= r.left || pip.left >= r.right) &&
      getComputedStyle(el).pointerEvents === 'none' && !document.getElementById('camera-hint').offsetWidth };
  })()`);
  if (!result.clear || !/^[SABC]$/.test(result.grade) || !/锁定|Locked|清空|cleared/.test(result.text)) {
    throw new Error('First drag confirmation: ' + JSON.stringify(result));
  }
  await assertNoBattleGuide(cdp);
  await cdp.screenshot('00-first-drag-' + device + '.png');
}

async function runOrderGuidePlaytest() {
  const cdp = new PipeCDP(1440, 900);
  try {
    await cdp.init();
    for (const side of ['droplet', 'fleet']) {
      await cdp.navigate(DIST_URL + '?seed=DF-2201');
      await cdp.clickSelector('#btn-start-' + side);
      await cdp.waitForVisible('#btn-skip-intro');
      await cdp.clickSelector('#btn-skip-intro');
      await cdp.waitForVisible('#first-guide-demo');
      const text = await cdp.evalJS("document.getElementById('first-guide-text').textContent");
      if (!/左键单击.*左键拉框|Left-click.*Left-drag/.test(text)) throw new Error('Order guide: ' + text);
      const benefit = side === 'fleet' ? /自行疏散.*分组突围|scatter on their own.*groups/ : /自动猎杀.*提速|Auto-hunt.*speed/;
      if (!benefit.test(text)) throw new Error('Missing automatic battle hint for ' + side);
      await cdp.screenshot('00-order-' + side + '.png');
      await cdp.drag(730, 440, 752, 480, 'right', 4);
      await cdp.drag(752, 480, 730, 440, 'right', 4);
      await sleep(120);
      const correction = await cdp.evalJS("document.getElementById('first-guide-text').textContent");
      if (!/右键.*左键|Right-drag.*Left-drag/.test(correction)) throw new Error('Pan hint: ' + correction);
      if (side === 'droplet') {
        const target = await cdp.evalJS("document.getElementById('first-guide-demo').getBoundingClientRect().toJSON()");
        for (let i = 0; i < 5; i++) await cdp.clickAt(target.left + target.width / 2, target.top + target.height / 2);
        for (let n = 0; n < 180 && !await cdp.evalJS("document.getElementById('first-guide-text').innerText.includes('30%')"); n++) await sleep(100);
        if (!await cdp.evalJS(`document.getElementById('first-guide-text').innerText.includes('30%') &&
          !document.getElementById('camera-hint').offsetWidth && !document.getElementById('hunt-notice').offsetWidth`)) {
          throw new Error('Expected exclusive tap follow-up');
        }
        await cdp.screenshot('00-tap-followup.png');
      }
      const r = await cdp.evalJS("document.getElementById('first-guide-demo').getBoundingClientRect().toJSON()");
      await cdp.drag(r.left, r.top, r.right, r.bottom, 'left');
      if (side === 'droplet') await assertHuntNotice(cdp, 'desktop');
      if (!await cdp.evalJS("localStorage.getItem('dd_box_" + side + "')?.includes('done')")) {
        throw new Error('Left drag did not complete ' + side + ' guide');
      }
    }
    if (cdp.errors.length) throw new Error(cdp.errors.join('\n'));
    console.log('PASS desktop first orders and right-drag correction for both sides');
  } finally {
    cdp.close();
  }
}

async function checkReleaseNotes(cdp) {
  await cdp.clickSelector('#about-updates-btn');
  await cdp.waitForVisible('#about-updates');
  for (let i = 0; i < 2; i++) {
    const valid = await cdp.evalJS(`(() => {
      const tab = document.getElementById('about-updates-btn');
      const notes = document.getElementById('about-updates');
      const titles = [...notes.querySelectorAll('h3')];
      const versions = titles.map(h => h.firstChild.nodeValue);
      const en = document.documentElement.lang === 'en';
      return tab.getAttribute('aria-pressed') === 'true' &&
        tab.innerText === (en ? 'Updates' : '发布记录') &&
        !document.getElementById('about-credits').offsetWidth &&
        versions[0] === '${FEATURED_REPLAYS[0].engineVer}' &&
        titles.length >= 3 && new Set(versions).size === titles.length &&
        titles.every((title, i) => {
          const items = title.parentElement.querySelectorAll('ul > li');
          if (!items.length || [...items].some(item => !item.textContent.trim())) return false;
          const stamp = title.querySelector('time');
          if (!stamp) return i === 0 && title.querySelector('span')?.textContent === (en ? 'Unreleased' : '待发布');
          const previous = titles[i - 1]?.querySelector('time');
          return Number.isFinite(Date.parse(stamp.textContent)) &&
            (!previous || stamp.textContent <= previous.textContent);
        }) &&
        notes.innerText.includes(en ? 'blue ring' : '蓝圈') &&
        notes.scrollWidth <= notes.clientWidth + 1;
    })()`);
    if (!valid) throw new Error('Release notes missing, stale or overflowing');
    await cdp.clickSelector('#btn-about-lang');
  }
}

async function runDesktopPlaytest() {
  // Compare the packaged UI with the source replay, even when the selected seed changes.
  const [huntDemo, fleetDemo] = FEATURED_REPLAYS;
  const huntReport = await rebuildBattleReport(huntDemo, () => {});
  const chainTime = formatClock(huntReport.summary.replay.pivotalMaxChain.tick / 60);
  const lastCue = formatClock(huntReport.clips.at(-1).start / 60);
  const cdp = new PipeCDP(1440, 900);
  try {
    await cdp.init(1440, 900, false);
    await cdp.navigate(DIST_URL);

    // 1. Capture Title Screen first (first-time visitors land directly on Title Screen)
    const s1 = await cdp.screenshot('01-title-desktop.png');
    console.log('Shot:', s1);

    // Regression guard: OS prefers-reduced-motion must NOT freeze the title battle; only in-game Settings controls it.
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    const snapTitle = () => cdp.evalJS("document.getElementById('game-canvas').toDataURL()");
    const titleBefore = await snapTitle();
    await sleep(450);
    const titleAfter = await snapTitle();
    if (titleBefore === titleAfter) {
      throw new Error('Title battle froze under OS prefers-reduced-motion: reduce');
    }
    await cdp.clickSelector('#btn-mix');
    await cdp.waitForVisible('#mix-dialog[open] #chk-flash');
    await cdp.clickSelector('#chk-flash');
    if (!await cdp.evalJS("document.documentElement.classList.contains('reduce-motion') && localStorage.getItem('dd_flash') === 'true'")) {
      throw new Error('In-game Reduce flashing toggle did not enable reduce-motion');
    }
    await sleep(120);
    const frozen1 = await snapTitle();
    await sleep(260);
    const frozen2 = await snapTitle();
    if (frozen1 !== frozen2) {
      throw new Error('Title battle did not pause when in-game Reduce flashing was enabled');
    }
    await cdp.clickSelector('#chk-flash');
    if (await cdp.evalJS("document.documentElement.classList.contains('reduce-motion')")) {
      throw new Error('Unchecking Reduce flashing did not clear reduce-motion');
    }
    await cdp.clickSelector('#mix-dismiss');
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });

    // The closing sequence owns the title canvas and sound until dismissed.
    await cdp.clickSelector('#btn-about');
    await cdp.waitForVisible('#about-credits');
    await sleep(800);
    const aboutReady = await cdp.evalJS(`document.getElementById('about-scene').width >= 1000 &&
      document.querySelectorAll('.credit-block').length === ${CREDITS.groups.length} &&
      [...document.querySelectorAll('.credit-block p')].filter(p => p.textContent === 'cpan42').length === 3 &&
      !document.querySelector('.credit-block a, #about-repo-val a') &&
      document.getElementById('title-overlay').inert &&
      !document.getElementById('about-feedback-btn').offsetWidth`);
    if (!aboutReady) throw new Error('Incomplete offline About scene');
    await cdp.screenshot('01-about-desktop.png');
    const initialLang = await cdp.evalJS('document.documentElement.lang');
    await cdp.clickSelector('#btn-about-lang');
    const alternate = initialLang === 'en' ? 'zh' : 'en';
    const role = CREDITS.groups[0].role;
    if (await cdp.evalJS("document.querySelector('.credit-block h3').textContent") !== (role[alternate] || role)) {
      throw new Error('About did not translate the first credit');
    }
    await cdp.clickSelector('#btn-about-lang');
    if (await cdp.evalJS('document.documentElement.lang') !== initialLang) throw new Error('Language did not reset');
    await cdp.clickSelector('#btn-about-audio');
    if (await cdp.evalJS("document.getElementById('btn-about-audio').getAttribute('aria-pressed')") !== 'true') {
      throw new Error('About did not mute game audio');
    }
    await cdp.clickSelector('#btn-about-audio');
    await checkReleaseNotes(cdp);
    await cdp.clickSelector('#about-info-btn');
    await cdp.waitForVisible('#about-email-link');
    await cdp.pressKey('Escape', 'Escape');
    if (!await cdp.evalJS("document.activeElement.id === 'btn-about' && !document.getElementById('about-scene').width")) {
      throw new Error('About did not release the canvas and restore focus');
    }

    // Arena controls and the practice seed work without an API connection.
    await cdp.clickSelector('#btn-daily-battle');
    await cdp.waitForVisible('#btn-daily-tab-fleet');
    await cdp.clickSelector('#arena-rules');
    await cdp.waitForVisible('#arena-dialog[open]');
    await cdp.pressKey('Escape', 'Escape');
    await cdp.waitForVisible('#daily-callsign-val');
    await cdp.clickSelector('#daily-callsign-val');
    await cdp.waitForVisible('#arena-dialog[open] .directory');
    if (!await cdp.evalJS("document.querySelector('.directory').textContent.includes('YangDong')")) {
      throw new Error('Missing arena callsign directory');
    }
    await cdp.clickSelector('#arena-close-info');
    await cdp.clickSelector('#btn-daily-tab-fleet');
    await cdp.clickSelector('#btn-daily-day-yesterday');
    await cdp.waitForVisible('#btn-daily-tab-fleet[aria-pressed="true"]');
    await cdp.waitForVisible('#btn-daily-day-yesterday[aria-pressed="true"]');
    if (!await cdp.evalJS("document.getElementById('daily-seed-pill').textContent.startsWith('#D-')")) {
      throw new Error('Missing practice seed');
    }
    await cdp.pressKey('Escape', 'Escape');
    if (await cdp.evalJS("document.getElementById('daily-overlay').offsetWidth")) throw new Error('Arena did not close');

    // 1b. Verify Immersive In-Battle Live Onboarding launches cleanly from Title Screen!
    await cdp.clickSelector('#btn-onboarding');
    await sleep(300);
    const s0a = await cdp.screenshot('00-live-onboarding-beat1.png');
    console.log('Shot:', s0a);
    const cameraHint = await cdp.evalJS('document.getElementById("ob-view").innerText');
    if (!/滚轮.*右键|Scroll.*Right-drag/.test(cameraHint)) throw new Error('Missing camera controls in briefing');
    await cdp.clickSelector('#btn-ob-cta');
    const read = id => cdp.evalJS('document.getElementById("' + id + '").innerText');
    for (const scene of ['status', 'skills', 'optics', 'map', 'zoom', 'pan']) {
      await cdp.waitForVisible('#hud[data-lesson="' + scene + '"] #btn-live-guide-next');
      if (await read('h-time-val') !== '00:00') throw new Error('The tour advanced the battle');
      if (scene === 'zoom' || scene === 'pan') {
        await sleep(800);
        await cdp.screenshot('00-tour-' + scene + '.png');
        if (scene === 'zoom') await cdp.wheel(720, 450, -100);
        else await cdp.drag(520, 450, 630, 475, 'middle');
        await sleep(200);
        if (!(await read('lesson-pace')).includes('✓')) throw new Error('No feedback for ' + scene);
      } else {
        await cdp.waitForVisible('#lesson-spot');
        if (scene === 'optics') {
          const before = await read('btn-pip-mode');
          await cdp.pressKey('v', 'KeyV');
          if (await read('btn-pip-mode') === before) throw new Error('Camera mode did not change');
        }
        if (scene === 'map') {
          await cdp.clickSelector('#lesson-spot');
          await cdp.waitForVisible('#btn-lesson-reset');
        }
      }
      await cdp.clickSelector('#btn-live-guide-next');
    }
    await cdp.waitForVisible('#first-guide-demo');
    await cdp.waitForVisible('#lesson-view');
    if (await cdp.evalJS('document.getElementById("lesson-view").innerText') !== cameraHint) {
      throw new Error('Camera controls changed during first selection');
    }
    const guideBounds = () => cdp.evalJS('document.getElementById("first-guide-demo").getBoundingClientRect().toJSON()');
    const kills = () => cdp.evalJS('parseInt(document.getElementById("h-kills-val").innerText, 10)');
    const row = await guideBounds();
    await cdp.screenshot('00-live-onboarding-beat2.png');
    await cdp.wheel(720, 450, 100);
    await sleep(500);
    if ((await guideBounds()).width >= row.width) throw new Error('Cannot zoom out before first selection');
    await cdp.clickSelector('#btn-lesson-reset');
    await sleep(200);
    await cdp.drag(row.left, row.top, row.right, row.bottom, 'left', 8);
    await cdp.waitForVisible('#act-dragon.lesson-focus');
    const afterRow = await kills();
    await cdp.screenshot('00-live-onboarding-beat3.png');
    await cdp.pressKey(' ', 'Space');
    await cdp.waitForVisible('#act-flare.lesson-focus');
    if (!afterRow || await kills() <= afterRow) throw new Error('Expected cumulative destruction after Silver Dragon');

    // The flank is already in view, and the player can move the camera while deciding.
    await cdp.waitForVisible('#first-guide-demo.priority');
    const initial = await guideBounds();
    await cdp.drag(400, 460, 490, 500, 'right');
    await cdp.wheel(720, 450, -100);
    await sleep(650);
    const moved = await guideBounds();
    if (moved.left <= initial.left || moved.width <= initial.width) throw new Error('Lesson camera did not pan and zoom');
    await cdp.clickSelector('#btn-lesson-reset');
    await sleep(200);
    const reset = await guideBounds();
    if (Math.abs(reset.left - initial.left) > 10 || reset.width !== initial.width) throw new Error('Lesson camera reset failed');
    await cdp.screenshot('00-live-onboarding-beat4.png');
    await cdp.pressKey('e', 'KeyE');
    const boxWing = async id => {
      await cdp.waitForVisible('#hud[data-lesson="' + id + '"] #btn-live-guide-next');
      await cdp.waitForVisible('#first-guide-demo');
      const r = await guideBounds();
      const expected = id === 'chase' ? '2/5' : '3/5';
      if (!(await read('lesson-pace')).includes(expected)) throw new Error('Missing hunt progress ' + expected);
      await cdp.screenshot('00-droplet-' + id + '.png');
      await cdp.drag(r.left, r.top, r.right, r.bottom, 'left', 8);
    };
    await boxWing('chase');
    await cdp.waitForVisible('#act-snap.lesson-focus');
    await cdp.screenshot('00-droplet-ahead.png');
    await cdp.pressKey('q', 'KeyQ');
    await boxWing('return');
    await cdp.waitForVisible('#live-guide-bar.review #btn-live-guide-next');
    await sleep(1200);
    if (await cdp.evalJS('document.getElementById("btn-ob-play-fleet").offsetWidth')) {
      throw new Error('The result obscured the final intercept before confirmation');
    }
    await cdp.clickSelector('#btn-live-guide-next');
    await cdp.waitForVisible('#btn-ob-play-fleet');
    const result = await cdp.evalJS('document.getElementById("ob-title").innerText');
    if (!result.startsWith('5 / 5')) throw new Error('Unexpected training result: ' + result);
    await cdp.clickSelector('#btn-ob-play-fleet');
    await cdp.waitForVisible('#btn-ob-tour');
    if (await read('h-time-val') !== '00:00') throw new Error('Fleet drill skipped the opening');
    await cdp.clickSelector('#btn-ob-cta');
    await cdp.waitForVisible('#hud[data-lesson="arrival"] #lesson-pace');
    await cdp.pressKey('e', 'KeyE');
    await cdp.drag(430, 325, 715, 440, 'left');
    await cdp.screenshot('00-fleet-arrival.png');
    // Completing the Droplet tour takes Fleet straight from contact to the two orders.
    for (const id of ['diversion', 'breakout']) {
      await cdp.waitForVisible('#hud[data-lesson="' + id + '"] #btn-live-guide-next');
      await cdp.waitForVisible('#first-guide-demo');
      if (id === 'diversion' && (await read('h-time-val') !== '00:15' || !(await kills()))) {
        throw new Error('Unexpected fleet unlock');
      }
      const slots = id === 'diversion' ? '3/3' : '2/3';
      if (!await cdp.evalJS(`document.querySelector('#breakout-slots b').textContent === '${slots}' &&
          /突围槽|slots?/i.test(document.getElementById('live-guide-bar').innerText)`)) throw new Error('Missing slot coaching at ' + id);
      const r = await guideBounds();
      await cdp.screenshot('00-fleet-' + id + '.png');
      await cdp.drag(r.left, r.top, r.right, r.bottom, 'left', 8);
    }
    await cdp.waitForVisible('#act-fleet-overpress.lesson-focus');
    if (!await cdp.evalJS(`document.querySelector('#breakout-slots b').textContent === '1/3' &&
        document.querySelectorAll('#breakout-slots .lit').length === 1`)) throw new Error('Expected a spare slot after two boxes');
    await cdp.screenshot('00-fleet-two-boxes.png');
    await cdp.pressKey('e', 'KeyE');
    await cdp.waitForVisible('#act-fleet-pin.lesson-focus');
    if (!/减速|slow/i.test(await read('live-guide-txt'))) throw new Error('Missing EM Brake slowdown guidance');
    await cdp.pressKey('q', 'KeyQ');
    await cdp.waitForVisible('#act-fleet-cage.lesson-focus');
    if (!(await read('live-guide-txt')).includes('+50')) throw new Error('Training grant not disclosed');
    await cdp.pressKey(' ', 'Space');
    if (!/首次撞击|first impact/i.test(await read('live-guide-txt'))) throw new Error('Expected inbound ships');
    await sleep(2100);
    if (!/撞击成功|Impact!/i.test(await read('live-guide-txt'))) throw new Error('Expected first impact');
    await sleep(2800);
    await cdp.screenshot('00-fleet-escape.png');
    await cdp.waitForVisible('#hud[data-lesson="rescue"] #act-fleet-pin.brake-alert.lesson-focus');
    const rescue = await read('live-guide-txt');
    if (!/红框|red brackets/i.test(rescue) || !/暂停|paused/i.test(rescue) || !rescue.includes('0.7')) {
      throw new Error('Missing paused rescue cue or live timing');
    }
    await cdp.screenshot('00-fleet-rescue.png');
    const beforeDemo = await read('h-time-val');
    await cdp.clickSelector('#btn-live-guide-next');
    await cdp.waitForVisible('#live-guide-bar.review #btn-lesson-retry');
    await cdp.clickSelector('#btn-lesson-retry');
    await cdp.waitForVisible('#hud[data-lesson="rescue"] #act-fleet-pin.brake-alert.lesson-focus');
    if (await read('h-time-val') !== beforeDemo) throw new Error('Retry did not restore warning time');
    await cdp.pressKey('q', 'KeyQ');
    await cdp.waitForVisible('#live-guide-bar.review #btn-live-guide-next');
    await cdp.clickSelector('#btn-live-guide-next');
    await cdp.waitForVisible('#btn-ob-play-fleet');
    if (!(await read('ob-title')).startsWith('5 / 5')) throw new Error('Fleet rescue incomplete');
    await cdp.clickSelector('#btn-ob-play-fleet');
    await cdp.clickSelector('#btn-ob-tour');
    await cdp.clickSelector('#btn-ob-cta');
    await cdp.waitForVisible('#hud[data-lesson="status"] #btn-tour-skip');
    await cdp.clickSelector('#btn-tour-skip');
    await cdp.waitForVisible('#first-guide-demo');
    await cdp.clickSelector('#btn-live-guide-skip');
    await sleep(300);

    // 1c. Test Illustrated Tutorial Modal (tabs)
    await cdp.clickSelector('#btn-tutorial');
    await sleep(250);
    const s1b = await cdp.screenshot('01b-tutorial-overview.png');
    console.log('Shot:', s1b);
    const overview = await cdp.evalJS("document.querySelector('.tut-sides').innerText");
    if (!overview.includes('0.78×') || !overview.includes('1.30×') || !/自行疏散|on their own/.test(overview)) {
      throw new Error('Missing automatic vs manual tactics in the field manual');
    }
    await cdp.clickSelector('.tut-tab-btn[data-tab="controls"]');
    await cdp.clickSelector('[data-input="touch"]');
    if (!await cdp.evalJS(`document.querySelector('.tut-controls') && !document.querySelector('.tut-controls kbd')`)) {
      throw new Error('Unexpected keyboard bindings in touch controls');
    }
    await cdp.clickSelector('[data-input="mouse"]');
    if (!await cdp.evalJS(`document.querySelector('.tut-controls').textContent.includes('Shift')`)) {
      throw new Error('Missing desktop queue shortcut');
    }
    await cdp.clickSelector('[data-input="trackpad"]');
    if (!await cdp.evalJS(`(() => {
      const controls = document.querySelector('.tut-controls').textContent;
      return /左键拖动|Left-drag/.test(controls) && controls.includes('Option/Alt') &&
        !document.querySelector('#chk-trackpad, .tut-settings-link');
    })()`)) throw new Error('Trackpad commands must work without changing settings');
    await cdp.clickSelector('.tut-tab-btn[data-tab="glossary"]');
    await cdp.waitForVisible('#tut-tip-list canvas:not([width="0"])');
    await cdp.screenshot('01d-glossary.png');
    const glossaryOk = await cdp.evalJS(`(() => {
      const list = document.getElementById('tut-tip-list');
      const input = document.querySelector('#tut-body input[type="search"]');
      // Filtering rebuilds the pills, so click the current buttons each time.
      const pills = () => document.querySelectorAll('.tut-topic-pill');
      const count = () => list.querySelectorAll('article').length;
      const find = term => {
        input.value = term;
        input.dispatchEvent(new Event('input'));
        return count();
      };
      const allCount = count();
      if (pills().length !== 5 || list.querySelectorAll('section').length !== 4 || allCount !== 25) return false;
      let sum = 0;
      for (let i = 1; i < pills().length; i++) {
        pills()[i].click();
        if (list.querySelectorAll('section').length !== 1 || !count()) return false;
        sum += count();
      }
      if (sum !== allCount) return false;
      pills()[3].click();
      const abilitiesCount = count();
      if (find('突围槽') !== 1 || !list.textContent.includes('22%')) return false;
      if (find('死舰') !== 1 || !list.querySelector('h4').textContent.includes('†')) return false;
      if (find('Silver Dragon') !== 1 || find('E') !== 2 || find('Space') !== 2) return false;
      return find('zzzz') === 0 && list.textContent.trim().length > 0 && find('') === abilitiesCount;
    })()`);
    if (!glossaryOk) throw new Error('Glossary flat filters or global search failed');
    await cdp.waitForVisible('#tut-tip-list canvas:not([width="0"])');
    await cdp.clickSelector('.tut-tab-btn[data-tab="skills"]');
    await sleep(200);
    const s1c = await cdp.screenshot('01c-tutorial-skills.png');
    console.log('Shot:', s1c);
    const skillName = await cdp.evalJS(`document.querySelector('.tut-fleet .tut-skill').dataset.term`);
    await cdp.clickSelector('.tut-fleet .tut-skill');
    await cdp.waitForVisible('#tut-tip-list canvas:not([width="0"])');
    const definition = await cdp.evalJS(`document.querySelector('#tut-tip-list h4').textContent`);
    if (!definition.includes(skillName)) throw new Error('Skill opened the wrong glossary entry');
    await cdp.clickSelector('#btn-close-tut');
    await sleep(200);

    // 2. Wait past the former automatic start and verify the clock only starts on confirmation.
    await cdp.clickSelector('#btn-start-droplet');
    await cdp.waitForVisible('#btn-skip-intro');
    await sleep(4100);
    if (!await cdp.evalJS(`document.querySelector('#btn-skip-intro').offsetWidth > 0 &&
      document.querySelector('#hud').offsetWidth === 0`)) throw new Error('Intro auto-started');
    await cdp.pressKey(' ', 'Space');
    await cdp.waitForVisible('#btn-hud-pause');
    if (await read('h-time-val') !== '00:00') throw new Error('Battle time advanced during intro');
    await sleep(600);

    await assertNoBattleGuide(cdp);
    if (await cdp.evalJS("document.getElementById('breakout-slots').offsetWidth")) throw new Error('Fleet slots in Droplet HUD');
    // 3. Play as Droplet (Scheme 3A): LEFT-DRAG an S-grade narrow Kill-Box + RIGHT-DRAG pan map + Q / E!
    await cdp.drag(520, 350, 960, 410, 'left', 10);
    await sleep(500);
    await cdp.pressKey('q', 'KeyQ');
    await sleep(700);
    await cdp.pressKey('e', 'KeyE');
    await sleep(900);

    // Zoom out to minimum zoom to verify full unobstructed Escape Circle + Left Synchronized Follow PiP!
    for (let i = 0; i < 16; i++) {
      await cdp.wheel(720, 450, 220);
      await sleep(30);
    }
    await sleep(900);
    const s2 = await cdp.screenshot('02-droplet-minzoom-tactical-pip.png');
    console.log('Shot:', s2);

    // 4. Zoom IN deep + test RIGHT-DRAG pan + toggle PiP 2x Macro boost (V) + LEFT-DRAG box to verify Real-World Macro Attack PiP!
    for (let i = 0; i < 14; i++) {
      await cdp.wheel(720, 450, -220);
      await sleep(30);
    }
    await cdp.drag(740, 460, 680, 430, 'right', 6); // Scheme 3A right-drag map pan!
    await cdp.pressKey('v', 'KeyV'); // enable 2x Macro boost on synchronized real-world PiP
    await cdp.drag(560, 380, 920, 490, 'left', 8); // Scheme 3A left-drag Kill-Box!
    await sleep(1600);
    await cdp.pressKey(' ', 'Space');
    await sleep(800);
    const s3 = await cdp.screenshot('03-droplet-closeup-pip.png');
    console.log('Shot:', s3);

    const hudSnap = await cdp.evalJS(`({
      time: document.getElementById('h-time-val')?.textContent,
      kills: document.getElementById('h-kills-val')?.textContent,
      esc: document.getElementById('h-esc-val')?.textContent,
      energy: document.getElementById('h-res-val')?.textContent,
      spd: document.getElementById('h-spd-val')?.textContent,
    })`);
    console.log('Droplet Live HUD:', JSON.stringify(hudSnap));

    // Both pause entry points should page through the correct deck without advancing battle time.
    async function checkPauseTips(side) {
      await cdp.waitForVisible('#pause-tip-next');
      const time = await read('h-time-val');
      const opener = await read('pause-tip-title');
      const label = await read('pause-tip-label');
      if (!(side === 'fleet' ? /舰队|fleet/i : /水滴|droplet/i).test(label)) throw new Error('Wrong tips for ' + side);
      // The game caps frame deltas at 50 ms. On slow runners three seconds
      // of animation can take longer than three seconds of wall time.
      const deadline = Date.now() + 16000;
      while (await read('pause-tip-title') === opener) {
        if (Date.now() >= deadline) throw new Error('Pause tips did not advance for ' + side);
        await sleep(100);
      }
      await cdp.clickSelector('#pause-tip-toggle');
      await cdp.waitForVisible('#pause-tip-toggle.is-stopped');
      const first = await read('pause-tip-title');
      if (first === opener) throw new Error('Pause tips did not advance');
      const titles = new Set();
      for (let i = 0; i < 60; i++) {
        const cur = await read('pause-tip-title');
        if (i > 0 && cur === first) break;
        titles.add(cur);
        await cdp.clickSelector('#pause-tip-next');
      }
      if (titles.size < 40 || await read('pause-tip-title') !== first) throw new Error('Pause tips did not wrap');
      await cdp.clickSelector('#pause-tip-prev');
      const last = await read('pause-tip-title');
      if (!last || last === first) throw new Error('Previous tip failed');
      await sleep(3200);
      if (await read('pause-tip-title') !== last) throw new Error('Stopped tips advanced');
      await cdp.screenshot('pause-' + side + '.png');
      await cdp.clickSelector('#btn-pause-tips');
      await cdp.waitForVisible('#tut-tip-list canvas:not([width="0"])');
      const library = await cdp.evalJS(`({
        side: document.querySelector('.tut-tip-sides [aria-pressed="true"]').dataset.side,
        topics: document.querySelectorAll('#tut-tip-list section').length,
        cards: document.querySelectorAll('#tut-tip-list article').length,
      })`);
      if (library.side !== side || library.topics !== 3 || library.cards !== 12) throw new Error('Incomplete manual tips');
      await cdp.clickSelector('.tut-tip-sides [aria-pressed="false"]');
      await cdp.evalJS(`(() => {
        const select = document.querySelector('.tut-tip-toolbar select');
        select.value = 'scoring';
        select.dispatchEvent(new Event('change'));
        select.focus();
      })()`);
      const filtered = await cdp.evalJS(`document.querySelectorAll('#tut-tip-list section').length === 1 &&
        document.querySelector('.tut-tip-sides [aria-pressed="true"]').dataset.side !== '${side}' &&
        document.querySelector('#tut-tip-list article p').textContent.length > 0`);
      if (!filtered) throw new Error('Manual side switch or filter failed');
      await cdp.pressKey('Escape', 'Escape');
      await cdp.waitForVisible('#pause-tip-next');
      if (await read('pause-tip-title') !== last || await read('h-time-val') !== time) {
        throw new Error('Manual changed the paused battle or lost the current tip');
      }
      await cdp.clickSelector('#btn-resume');
      await cdp.pressKey('Escape', 'Escape');
      await cdp.waitForVisible('#pause-tip-next');
      if (await read('pause-tip-title') === opener) throw new Error('Repeated pause opener');
    }

    // 5. Return to Title, switch to Fleet Side, play real box-select + scatter + Deep-Sea (D)!
    await cdp.pressKey('Escape', 'Escape');
    await checkPauseTips('droplet');
    await cdp.clickSelector('#btn-guide-again');
    await cdp.waitForVisible('#btn-guide-skip');
    await cdp.clickSelector('#btn-guide-skip');
    await assertNoBattleGuide(cdp);
    await cdp.pressKey('Escape', 'Escape');
    await cdp.waitForVisible('#btn-pause-title');
    await cdp.clickSelector('#btn-pause-title');
    await sleep(400);
    await cdp.clickSelector('#btn-start-fleet');
    await cdp.waitForVisible('#btn-skip-intro');
    await sleep(4100);
    if (!await cdp.evalJS(`document.querySelector('#intro-overlay').offsetWidth > 0`)) throw new Error('Fleet intro auto-started');
    await cdp.clickSelector('#btn-skip-intro');
    await cdp.waitForVisible('#btn-hud-pause');
    await sleep(600);
    await assertNoBattleGuide(cdp);
    await cdp.waitForVisible('#act-fleet-pin.blocked');
    if (!await cdp.evalJS(`document.querySelector('#breakout-slots b').textContent.endsWith('s') &&
        document.querySelectorAll('#breakout-slots em').length === 3 &&
        document.getElementById('breakout-slots').offsetWidth && !document.getElementById('h-res-val').offsetWidth`)) {
      throw new Error('Missing locked fleet slots or duplicate top counter');
    }
    await cdp.screenshot('04-fleet-countdown.png');
    await cdp.waitForVisible('#act-fleet-pin:not(.blocked)');
    if (!/^00:1[5-9]$/.test(await read('h-time-val'))) throw new Error('Fleet controls unlocked off the battle clock');
    if (!await cdp.evalJS(`document.querySelector('#breakout-slots b').textContent === '3/3'`)) {
      throw new Error('Fleet slots did not unlock with the controls');
    }
    await cdp.drag(480, 320, 760, 520, 'left', 8); // Left-drag Breakout Box!
    await sleep(250);
    await cdp.drag(620, 420, 520, 340, 'right', 6); // Right-drag Pan!
    await sleep(900);
    const s4 = await cdp.screenshot('04-fleet-battle.png');
    console.log('Shot:', s4);

    // 6. Test "My Battles" Replay Vault + Built-in AI Masterclass Replay Playback (4x speed)!
    await cdp.clickSelector('#btn-hud-pause');
    await checkPauseTips('fleet');
    await cdp.clickSelector('#btn-pause-title');
    await sleep(350);
    await cdp.clickSelector('#btn-my-battles');
    await sleep(350);
    const rowsOk = await cdp.evalJS(`document.querySelectorAll('.battle-item.featured').length === 2 && [...document.querySelectorAll('.battle-item.featured')].every(row =>
      row.querySelector('.battle-seed').textContent.startsWith('#') &&
      row.querySelectorAll('.battle-stats dd').length === 3 &&
      !row.querySelector('.battle-legacy') &&
      !row.querySelector('.battle-name').textContent.includes('km'))`);
    if (!rowsOk) throw new Error('Inconsistent masterclass listing');
    const s6 = await cdp.screenshot('06-my-battles-modal.png');
    console.log('Shot:', s6);
    // Capture the copy in this profile without touching the system clipboard.
    await cdp.evalJS(`Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async text => { window.copiedReplay = text; } },
    })`);
    await cdp.clickSelector('.battle-item.featured .btn-rep-more');
    await cdp.waitForVisible('.btn-rep-share');
    await cdp.clickSelector('.battle-item.featured .btn-rep-share');
    const copied = await cdp.evalJS('window.copiedReplay');
    if (copied !== encodeReplayToShareCode(FEATURED_REPLAYS[0])) throw new Error('Wrong offline replay code');
    await cdp.evalJS('delete navigator.clipboard; delete window.copiedReplay');
    await cdp.pressKey('Escape', 'Escape');
    if (await cdp.evalJS("document.querySelector('.btn-rep-share').offsetWidth || !document.activeElement.matches('.btn-rep-more')")) throw new Error('Replay actions did not close');

    // The fleet report must use crewed ships from the real, packaged replay.
    await cdp.evalJS("document.querySelectorAll('.battle-item.featured .btn-rep-details')[1].click()");
    await cdp.waitForVisible('#fleet-chart');
    const fleetReportOk = await cdp.evalJS(`document.querySelectorAll('.fleet-entry').length === ${fleetDemo.summary.escaped} &&
      (document.documentElement.lang.startsWith('zh') ? ['量子号', '青铜时代号'] : ['Quantum', 'Bronze Age']).every(name => [...document.querySelectorAll('.fleet-entry.flagship .fleet-choose')]
        .some(el => el.title.startsWith(name + ' · '))) &&
      !document.querySelector('#btn-snap-chain') &&
      document.querySelector('#survivor-link').offsetWidth === 0 &&
      document.querySelector('#fleet-list').scrollHeight > document.querySelector('#fleet-list').clientHeight`);
    if (!fleetReportOk) throw new Error('Missing fleet roster or incorrect report side');
    const allTitle = await cdp.evalJS("document.querySelector('#fleet-chart-title').innerText");
    const europe = await cdp.evalJS("document.querySelectorAll('.fleet-entry.region-1').length");
    await cdp.clickSelector('#fleet-filters .region-1');
    if (!await cdp.evalJS(`${europe} > 0 && document.querySelectorAll('.fleet-entry').length === ${europe} &&
        !document.querySelector('.fleet-entry:not(.region-1)') &&
        !document.querySelector('#fleet-snap .active') &&
        document.querySelector('#fleet-chart-title').innerText !== ${JSON.stringify(allTitle)}`))
      throw new Error('Fleet filter does not match the chart');
    await cdp.clickSelector('#fleet-snap button:first-child');
    if (!await cdp.evalJS(`document.querySelectorAll('.fleet-entry').length === ${fleetDemo.summary.escaped}`)) throw new Error('Full map did not reset filter');
    await cdp.clickSelector('#fleet-snap button:last-child');
    if (!await cdp.evalJS("document.querySelector('.fleet-entry:last-child').matches('.selected')")) {
      throw new Error('Last breakout did not select the final ship');
    }
    await cdp.clickSelector('#fleet-tabs button:nth-child(2)');
    if (!await cdp.evalJS("document.querySelectorAll('.fleet-entry.flagship .fleet-choose small').length === 6")) {
      throw new Error('Incomplete flagship report');
    }
    await cdp.clickSelector('#fleet-tabs button:last-child');
    await cdp.waitForVisible('#event-log-list .event-log-row');
    await cdp.pressKey('Escape', 'Escape');
    await cdp.waitForVisible('.btn-rep-details');

    // Reconstruct the bundled hunt report without launching the player.
    await cdp.clickSelector('.btn-rep-details');
    await cdp.waitForVisible('#settlement-overlay.archived #btn-watch-this-replay');
    const reportOk = await cdp.evalJS(`document.querySelector('#settle-seed-badge').textContent.includes('${huntDemo.seed}') &&
      document.querySelectorAll('#event-log-list > *').length > 0 &&
      document.querySelector('#btn-snap-chain').offsetWidth > 0 &&
      document.querySelector('#daily-submit-bar').offsetWidth === 0 &&
      document.querySelector('#hud').offsetWidth === 0`);
    if (!reportOk) throw new Error('Incomplete saved battle report');
    // The route should grow automatically, even when opened from My Battles.
    const chartLights = () => cdp.evalJS(`(() => {
      const chart = document.getElementById('fleet-chart');
      const { data } = chart.getContext('2d').getImageData(0, 0, chart.width, chart.height);
      let lights = 0;
      for (let i = 2; i < data.length; i += 4) if (data[i] > 160) lights++;
      return lights;
    })()`);
    const firstLights = await chartLights();
    await sleep(1300);
    if (await chartLights() <= firstLights) throw new Error('Hunt chart did not trace the route automatically');
    await cdp.clickSelector('#btn-snap-chain');
    if (!await cdp.evalJS(`document.querySelector('#fleet-caption').textContent.includes('${chainTime}') &&
        document.querySelector('#fleet-tabs .active').dataset.tab === '2' &&
        document.querySelector('#fleet-export #btn-export-png').offsetWidth > 0`)) {
      throw new Error('Hunt chart snapshot or shared report actions missing');
    }
    await cdp.clickSelector('#fleet-tabs button:last-child');
    if (!await cdp.evalJS("document.querySelectorAll('.flagship .fleet-play').length === 6 && document.querySelectorAll('.flagship .fleet-choose small').length === 6"))
      throw new Error('Hunt flagship replays missing');
    await cdp.clickSelector('.fleet-choose');
    if (!await cdp.evalJS("document.querySelector('.fleet-entry.selected') && !!document.querySelector('#btn-snap-full.active')"))
      throw new Error('Could not locate a flagship on the full hunt chart');
    if (!await cdp.evalJS(`!document.querySelector('#btn-coach-same-seed').offsetWidth &&
        document.querySelector('#t-settle-title').innerText.includes('AI') &&
        document.querySelector('[data-ev-filter="key"].active') !== null`))
      throw new Error('AI report offers recursive coaching or misses key events');
    await cdp.clickSelector('#btn-watch-this-replay');
    await cdp.waitForVisible('#replay-dock .rep-spd-btn.active[data-spd="1"]');
    await cdp.clickSelector('.rep-spd-btn[data-spd="2"]');
    await cdp.waitForVisible('.rep-spd-btn.active[data-spd="2"]');
    await cdp.clickSelector('#btn-rep-exit');
    await cdp.waitForVisible('#settlement-overlay.archived #btn-watch-this-replay');
    const lead = await cdp.evalJS(`(() => {
      [...document.querySelectorAll('.moment')].at(-1).click();
      return document.querySelector('#rep-time-txt').innerText;
    })()`);
    if (!lead?.startsWith(lastCue)) throw new Error('Late highlight did not open at its cue: ' + lead);
    await cdp.waitForVisible('#clip-progress:not(.seeking)');
    await cdp.pressKey('Escape', 'Escape');
    await cdp.waitForVisible('#settlement-overlay.archived #btn-watch-this-replay');
    await cdp.pressKey('Escape', 'Escape');
    await cdp.waitForVisible('.btn-rep-details');
    if (!await cdp.evalJS("document.activeElement.matches('.btn-rep-details')")) throw new Error('Lost the selected replay');
    await cdp.clickSelector('.btn-rep-watch');
    await sleep(400);
    await cdp.clickSelector('.rep-spd-btn[data-spd="4"]');
    await sleep(2400);
    const repSnap = await cdp.evalJS(`({
      title: document.getElementById('rep-title')?.textContent,
      time: document.getElementById('rep-time-txt')?.textContent,
      kills: document.getElementById('h-kills-val')?.textContent,
      asian: document.getElementById('f-val-0')?.textContent,
      amer: document.getElementById('f-val-2')?.textContent,
      euro: document.getElementById('f-val-1')?.textContent,
    })`);
    console.log('Masterclass Replay Live:', JSON.stringify(repSnap));
    const s7 = await cdp.screenshot('07-replay-masterclass.png');
    console.log('Shot:', s7);

    // Import an existing recording with its original long title. It should be
    // listed above the built-in demos and retain its own replay controls.
    await cdp.clickSelector('#btn-rep-exit');
    await cdp.waitForVisible('#btn-my-battles');
    await cdp.clickSelector('#btn-my-battles');
    await cdp.waitForVisible('#btn-toggle-import');
    await cdp.clickSelector('#btn-toggle-import');
    await cdp.waitForVisible('#inp-import-code');
    const code = encodeReplayToShareCode(FEATURED_REPLAYS[1]);
    await cdp.evalJS(`document.getElementById('inp-import-code').value = ${JSON.stringify(code)}`);
    await cdp.clickSelector('#btn-import-code');
    await cdp.waitForVisible('#btn-rep-exit');
    // AUD-218 fills all four slots, has one free at 94.5%, then rewinds to three occupied slots.
    for (const [position, slots, free] of [[965, 4, 0], [945, 4, 1], [160, 3, 0]]) {
      if (!await cdp.evalJS(`(() => {
        const scrubber = document.getElementById('rep-scrubber');
        scrubber.value = ${position};
        scrubber.dispatchEvent(new Event('change'));
        const bar = document.getElementById('breakout-slots');
        return bar.offsetWidth > 0 && bar.classList.contains('full') === (${free} === 0)
          && bar.querySelectorAll('em').length === ${slots}
          && bar.querySelector('b').textContent === '${free}/${slots}' && bar.querySelectorAll('.lit').length === ${free};
      })()`)) throw new Error('Incorrect fleet breakout slots at ' + position);
    }
    await cdp.clickSelector('#btn-rep-exit');
    await cdp.waitForVisible('#btn-my-battles');
    await cdp.clickSelector('#btn-my-battles');
    await cdp.waitForVisible('.btn-rep-more');
    await cdp.clickSelector('.btn-rep-more');
    await cdp.waitForVisible('.btn-rep-del');
    if (!await cdp.evalJS(`document.querySelector('.battle-item .battle-seed').textContent === '#${fleetDemo.seed}' &&
        document.querySelectorAll('.battle-item .battle-stats dd')[0].textContent === '${fleetDemo.summary.escaped}' &&
        document.querySelectorAll('.battle-item .battle-stats dd')[1].textContent === '${fleetDemo.summary.score.toLocaleString('en-US')}' &&
        !document.querySelector('.battle-item .battle-legacy') &&
        !document.getElementById('replay-import').offsetWidth`)) throw new Error('Imported recording misplaced');
    await cdp.clickSelector('.btn-rep-del');
    if (await cdp.evalJS("!!document.querySelector('.btn-rep-del')")) throw new Error('Delete failed');
    // Verify legacy (pre-V5.0) saved replay badge and graceful uncached details notice.
    await cdp.evalJS(`localStorage.setItem('dd_my_battles_v1', JSON.stringify([{
      v: 1, id: 'legacy_v48_demo', seed: 'D-20261215', playerSide: 'droplet', difficulty: 'normal',
      createdAt: Date.now() - 86400000, exactTicks: 18000,
      summary: { rank: 'A', score: 17601, destroyed: 1970, escaped: 29, elapsedSec: 390 },
      actions: [[0, 'S']],
    }]))`);
    await cdp.clickSelector('#btn-close-battles');
    await cdp.waitForVisible('#btn-my-battles');
    await cdp.clickSelector('#btn-my-battles');
    await cdp.waitForVisible('.battle-item.legacy .battle-legacy');
    if (!await cdp.evalJS(`document.querySelectorAll('.battle-item.legacy .battle-stats dd')[0].textContent === '29' &&
        document.querySelectorAll('.battle-item.legacy .battle-stats dd')[1].textContent === '17,601'`)) {
      throw new Error('Legacy replay row missing expected 3-column stats');
    }
    await cdp.clickSelector('.battle-item.legacy .btn-rep-details');
    await sleep(250);
    if (!await cdp.evalJS("document.getElementById('toast').textContent.includes('旧版') || document.getElementById('toast').textContent.includes('older engine')")) {
      throw new Error('Legacy uncached report did not show legacy toast');
    }
    await cdp.clickSelector('.battle-item.legacy .btn-rep-more');
    await cdp.waitForVisible('.battle-item.legacy .btn-rep-del');
    await cdp.clickSelector('.battle-item.legacy .btn-rep-del');
    await checkCoachReport(cdp);

    if (cdp.errors.length > 0) {
      throw new Error('Desktop browser errors:\n' + cdp.errors.join('\n'));
    }
    console.log('DESKTOP CHROME PLAYTEST: 0 RUNTIME ERRORS, PASS!');
  } finally {
    cdp.close();
  }
}

async function runMobilePlaytest() {
  const cdp = new PipeCDP(390, 844);
  try {
    await cdp.init(390, 844, true);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('dd_lang', JSON.stringify('en'))`,
    });
    await cdp.navigate(DIST_URL + '?seed=DF-2201');
    await cdp.clickSelector('#btn-about');
    await checkReleaseNotes(cdp);
    await cdp.clickSelector('#btn-close-about');
    // Saved matches can precede the demos. Fleet opens on its roster, Droplet on the log.
    await cdp.clickSelector('#btn-my-battles');
    for (const side of ['droplet', 'fleet']) {
      const details = '.battle-item.featured[data-side="' + side + '"] .btn-rep-details';
      await cdp.waitForVisible(details);
      await cdp.evalJS(`document.querySelector(${JSON.stringify(details)}).click()`);
      const logTab = '#fleet-tabs [data-tab="2"]';
      if (side === 'fleet') {
        await cdp.waitForVisible('#fleet-tabs [data-tab="0"].active');
        await cdp.evalJS(`document.querySelector('${logTab}').click()`);
      }
      await cdp.waitForVisible(logTab + '.active');
      const logMetrics = await cdp.evalJS(`(() => {
        const panel = document.getElementById('settle-event-panel');
        const list = document.getElementById('event-log-list');
        const rows = list.querySelectorAll('.event-log-row');
        return {
          panelH: panel.getBoundingClientRect().height,
          listH: list.clientHeight,
          rows: rows.length,
          firstRowH: rows[0] ? rows[0].getBoundingClientRect().height : 0,
        };
      })()`);
      if (logMetrics.panelH < 280 || logMetrics.listH < 180 || logMetrics.rows === 0 || logMetrics.firstRowH <= 0) {
        throw new Error('Mobile ' + side + ' settlement event log collapsed: ' + JSON.stringify(logMetrics));
      }
      await cdp.clickSelector('#btn-settle-title');
      await cdp.waitForVisible('#btn-battles-title');
    }
    await cdp.clickSelector('#btn-battles-title');
    for (const side of ['droplet', 'fleet']) {
      if (side === 'fleet') {
        // Exercise first contact in a fresh camera profile, after the
        // Droplet case above retired both gestures in this browser.
        await cdp.evalJS("localStorage.removeItem('dd_camera_zoom'); localStorage.removeItem('dd_camera_pan')");
        await cdp.navigate(DIST_URL + '?seed=DF-2201');
      }
      await cdp.waitForVisible('#btn-start-' + side);
      await cdp.clickSelector('#btn-start-' + side);
      await cdp.waitForVisible('#btn-skip-intro');
      await sleep(350);
      await cdp.clickSelector('#btn-skip-intro');
      await cdp.waitForVisible('#btn-hud-pause');
      if (side === 'fleet') {
        await assertNoBattleGuide(cdp);
        for (const key of ['zoom', 'pan']) {
          await cdp.waitForVisible('#camera-hint.' + key + ':not(.hidden)');
          await assertNoBattleGuide(cdp);
          if (!await cdp.evalJS("document.querySelector('#act-fleet-pin').classList.contains('blocked')")) {
            throw new Error('Fleet camera hint after unlock: ' + key);
          }
        }
        await cdp.waitForVisible('#act-fleet-pin:not(.blocked)');
      }
      await cdp.waitForVisible('#first-guide-demo');
      if (await cdp.evalJS("document.querySelector('#camera-hint').offsetWidth")) {
        throw new Error('Camera hint overlaps drag guide');
      }
      const tipText = await cdp.evalJS("document.querySelector('#first-guide-text').textContent");
      if (!tipText.includes('finger') || (side === 'fleet' && !tipText.includes('scatter on their own'))) {
        throw new Error('Missing touch instruction or breakout tip: ' + tipText);
      }
      await cdp.screenshot('05-guide-' + side + '.png');
      // A third match must still offer the example if no drag has succeeded.
      if (side === 'droplet') {
        for (let i = 0; i < 2; i++) {
          await cdp.clickSelector('#btn-hud-restart');
          await sleep(300);
          await cdp.waitForVisible('#first-guide-demo');
        }
      }
      // Observe recorded commands and rendered label bounds in the packaged app.
      await cdp.evalJS(`(() => {
        const push = Array.prototype.push, ctx = CanvasRenderingContext2D.prototype, fill = ctx.fillText;
        window.order = window.label = null;
        Array.prototype.push = function(...args) {
          const a = args[0];
          if (Array.isArray(a) && a.length >= 6 && (a[1] === 'O' || a[1] === 'B')) window.order = a[1];
          return push.apply(this, args);
        };
        ctx.fillText = function(text, ...args) {
          if (String(text).includes('SHIPS') && text.endsWith('×')) {
            const { a, e } = this.getTransform(), half = a * this.measureText(text).width / 2;
            window.label = { text, left: e - half, right: e + half };
          }
          return fill.call(this, text, ...args);
        };
        window.restoreProbes = () => { Array.prototype.push = push; ctx.fillText = fill; };
      })()`);
      const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await touch('touchStart', [{ x: 110, y: 320 }]);
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', [{ x: 110 + 180 * i / 8, y: 320 + 20 * i }]);
        await sleep(32);
      }
      await sleep(150);
      await cdp.screenshot('05-touch-' + side + '.png');
      if (await cdp.evalJS("document.querySelector('#first-guide-demo').offsetWidth")) {
        throw new Error('Example overlaps the player selection');
      }
      await touch('touchEnd', []);
      await sleep(250);
      if (side === 'droplet') await assertHuntNotice(cdp, 'phone');
      const { order, label } = await cdp.evalJS('restoreProbes(); ({order, label})');
      if (order !== (side === 'fleet' ? 'O' : 'B') || !label || label.left < 0 || label.right > 390) {
        throw new Error('Touch order or label bounds: ' + JSON.stringify({ side, order, label }));
      }
      if (side === 'fleet') {
        for (const n of [2, 3]) {
          await cdp.waitForVisible('#first-guide-demo');
          const tip = await cdp.evalJS("document.querySelector('#first-guide-text').innerText");
          if (!tip.includes(n + ' groups')) throw new Error('Missing follow-up: ' + tip);
          await cdp.screenshot('05-fleet-group-' + n + '.png');
          const r = await cdp.evalJS("document.querySelector('#first-guide-demo').getBoundingClientRect().toJSON()");
          await touch('touchStart', [{ x: r.left, y: r.top }]);
          await touch('touchMove', [{ x: r.right, y: r.bottom }]);
          await sleep(80);
          await touch('touchEnd', []);
          await sleep(200);
        }
        if (!await cdp.evalJS("document.querySelector('#breakout-slots.full b')?.textContent === '0/3'")) {
          throw new Error('Expected three simultaneous breakout groups');
        }
      }
      await assertNoBattleGuide(cdp);
      if (side === 'droplet') {
        await cdp.clickSelector('#btn-hud-restart');
        await sleep(300);
        await assertNoBattleGuide(cdp);
        for (const key of ['zoom', 'pan']) {
          await cdp.waitForVisible('#camera-hint.' + key + ':not(.hidden)');
          await assertNoBattleGuide(cdp);
          const hint = await cdp.evalJS("document.querySelector('#camera-hint').innerText");
          if (!hint.includes(key)) throw new Error('Wrong touch hint: ' + hint);
          await touch('touchStart', [{ x: 140, y: 340 }, { x: 250, y: 340 }]);
          await touch('touchMove', key === 'zoom'
            ? [{ x: 110, y: 340 }, { x: 280, y: 340 }]
            : [{ x: 140, y: 390 }, { x: 250, y: 390 }]);
          await touch('touchEnd', []);
          await sleep(150);
          if (!await cdp.evalJS(`localStorage.getItem('dd_camera_${key}') === '2' && !document.querySelector('#camera-hint').offsetWidth`)) {
            throw new Error('Camera gesture not recognized: ' + key);
          }
        }
      }
      console.log('Touch', side, order, label);
    }
    if (cdp.errors.length > 0) {
      throw new Error('Mobile browser errors:\n' + cdp.errors.join('\n'));
    }
    console.log('MOBILE IPHONE PLAYTEST: 0 RUNTIME ERRORS, PASS!');
  } finally {
    cdp.close();
  }
}

// Only loopback requests. Hold the short-link response until after a real
// navigation, including a round trip that ends back at the title screen.
async function runSharePlaytest() {
  const page = fs.readFileSync('dist/index.html');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const cdp = new PipeCDP();
  try {
    await cdp.init();
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__DROPLET_ONLINE__ = window.__DROPLET_NO_METRICS__ = true;
      window.__DROPLET_REPO_URL__ = 'https://github.com/cpan42/droplet2000';
      window.fetch = url => String(url).startsWith('/api/replays/') ? new Promise((resolve, reject) => {
        window.reply = ok => ok ? resolve(Response.json({
          nickname: 'Probe', seed: ${JSON.stringify(FEATURED_REPLAYS[0].seed)}, replayDdr1: ${JSON.stringify(encodeReplayToShareCode(FEATURED_REPLAYS[0]))}
        })) : reject(new TypeError('Offline'));
      }) : Promise.resolve(Response.json({}));
    ` });
    const open = async () => {
      await cdp.navigate(origin + '/r/test1234');
      if (!await cdp.evalJS('!!window.reply')) throw new Error('Share request never started');
    };
    const check = async (condition, message) => {
      await sleep(250);
      if (!await cdp.evalJS(condition)) throw new Error(message);
    };
    await cdp.navigate(origin);
    await cdp.clickSelector('#btn-about');
    for (let i = 0; i < 2; i++) {
      await check(`(() => {
        const links = [...document.querySelectorAll('.credit-block a')];
        return links.length === 3 && links.every(a => a.textContent === 'cpan42' &&
          a.href === 'https://github.com/cpan42' && a.target === '_blank' && a.relList.contains('noopener')) &&
          document.querySelector('#about-repo-val a').href === window.__DROPLET_REPO_URL__ &&
          document.querySelector('#about-email-link').href === 'mailto:pchuan42@gmail.com';
      })()`, 'Incorrect creator, repository or contact link');
      await cdp.clickSelector('#btn-about-lang');
    }
    await open();
    await cdp.evalJS('reply(true)');
    await cdp.waitForVisible('#btn-rep-exit');
    await cdp.clickSelector('#btn-rep-exit');
    await open();
    await cdp.clickSelector('#btn-start-fleet');
    await cdp.waitForVisible('#btn-skip-intro');
    await cdp.clickSelector('#btn-skip-intro');
    await cdp.waitForVisible('#btn-hud-pause');
    await cdp.evalJS('reply(true)');
    await check("document.querySelector('#act-fleet-pin').offsetWidth && !document.querySelector('#replay-dock').offsetWidth",
      'A late replay replaced a live match');
    for (const ok of [true, false]) {
      await open();
      await cdp.clickSelector('#btn-my-battles');
      await cdp.waitForVisible('#btn-battles-title');
      await cdp.clickSelector('#btn-battles-title');
      await cdp.evalJS(`document.querySelector('#toast').textContent = 'test'; reply(${ok})`);
      await check("document.querySelector('#btn-start-fleet').offsetWidth && document.querySelector('#toast').textContent === 'test'",
        'An abandoned request changed the title');
    }
    for (const play of [false, true]) {
      await cdp.navigate(origin + '/?play=' + play + '#seed=DF-2201&side=fleet&target=16500');
      await cdp.waitForVisible('#challenge-banner button');
      if (play) {
        await cdp.clickSelector('#btn-start-fleet');
        await cdp.waitForVisible('#btn-skip-intro');
        await cdp.clickSelector('#btn-skip-intro');
        await cdp.waitForVisible('#btn-hud-pause');
        await cdp.clickSelector('#btn-hud-pause');
        await cdp.waitForVisible('#btn-pause-title');
        await cdp.clickSelector('#btn-pause-title');
      } else await cdp.clickSelector('#challenge-banner button');
      await check("!location.hash && !document.querySelector('#challenge-banner').offsetWidth", 'Stale challenge');
    }
    await cdp.clickSelector('#btn-my-battles');
    await cdp.waitForVisible('#btn-toggle-import');
    await cdp.clickSelector('#btn-toggle-import');
    await cdp.evalJS(`Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') };
      document.querySelector('#inp-import-code').value = 'https://droplet2000.com/r/test1234';
      document.querySelector('#replay-import').requestSubmit(); reply(true)`);
    await cdp.waitForVisible('#btn-rep-save');
    await check("/未能保存|not saved/i.test(document.querySelector('#toast').textContent)", 'Missing export warning');
    if (cdp.errors.length) throw new Error(cdp.errors.join('\n'));
    console.log('PASS shared landing, stale responses, challenge exit and unavailable storage');
  } finally {
    cdp.close();
    server.close();
  }
}

// Different loopback ports give the game its own origin. A non-default host and
// versioned path catch share links that accidentally point at the embedded file.
async function runItchPlaytest() {
  const page = fs.readFileSync('itch-dist/index.html');
  const game = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page);
  });
  const parent = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{display:block;border:0;width:100vw;height:100vh}</style>
      <iframe sandbox="allow-scripts allow-same-origin allow-popups" allowfullscreen
        src="http://itch.localhost:${game.address().port}/uploads/42/index.html"></iframe>`);
  });
  try {
    for (const server of [game, parent]) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    for (const [width, height, mobile] of [[1280, 720, false], [390, 844, true]]) {
      const cdp = new PipeCDP(width, height);
      try {
        await cdp.init(width, height, mobile);
        if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await cdp.navigate('http://itch.localhost:' + parent.address().port + '/');
        const { frameTree } = await cdp.send('Page.getFrameTree');
        const { executionContextId } = await cdp.send('Page.createIsolatedWorld', {
          frameId: frameTree.childFrames[0].frame.id,
        });
        cdp.contextId = executionContextId;
        await cdp.waitForVisible('#btn-daily-battle');
        if (await cdp.evalJS('innerWidth') !== width) throw new Error('Incorrect iframe viewport');
        const title = mobile ? '每日练习' : 'Daily Practice';
        const label = () => cdp.evalJS("document.querySelector('#btn-daily-battle').textContent");
        if (await label() !== title) await cdp.clickSelector('#btn-lang');
        if (await label() !== title) throw new Error('Expected ' + title);
        await cdp.clickSelector('#btn-daily-battle');
        await cdp.waitForVisible('#daily-board-wrap a');
        if (!await cdp.evalJS(`document.querySelector('#daily-board-wrap a').href === 'https://droplet2000.com/#daily' &&
          ['btn-daily-day-alltime', 'daily-callsign-val', 'btn-daily-roll-modal', 'arena-rules']
            .every(id => !document.getElementById(id).offsetWidth)`)) throw new Error('Incorrect itch.io practice controls');
        await sleep(450);
        await cdp.screenshot('itch-practice-' + width + '.png');
        await cdp.clickSelector(mobile ? '#btn-daily-tab-fleet' : '#btn-daily-tab-droplet');
        await cdp.clickSelector('#btn-daily-play');
        const side = mobile ? 'fleet' : 'droplet';
        await cdp.waitForVisible('#intro-overlay[data-side="' + side + '"] #btn-skip-intro');
        await cdp.clickSelector('#btn-skip-intro');
        await cdp.waitForVisible('#hud');
        await sleep(500);
        await cdp.screenshot('itch-start-' + width + '.png');
        if (!await cdp.evalJS("!performance.getEntriesByType('resource').some(e => /^https?:/.test(e.name))")) {
          throw new Error('Unexpected request in the itch.io game');
        }
        if (cdp.errors.length) throw new Error(cdp.errors.join('\n'));
      } finally {
        cdp.close();
      }
    }
    console.log('PASS itch.io embedded desktop and mobile practice without network requests');
  } finally {
    parent.close();
    game.close();
  }
}

// Drive the real packaged loop at 10 Hz. Hold RAF callbacks during a pause.
// No synthetic input enters the simulator directly.
async function checkSlowClock() {
  const cdp = new PipeCDP(1200, 750);
  try {
    await cdp.init(1200, 750);
    await cdp.navigate(DIST_URL + '?seed=AUD-015');
    await cdp.clickSelector('#btn-start-droplet');
    await cdp.waitForVisible('#btn-skip-intro');
    await cdp.clickSelector('#btn-skip-intro');
    await cdp.waitForVisible('#hud');
    await cdp.evalJS(`{
      let now = performance.now(), queue = [];
      window.requestAnimationFrame = fn => queue.push(fn);
      window.framesAt = (n, ms) => {
        while (n--) {
          now += ms;
          const pending = queue;
          queue = [];
          for (const fn of pending) fn(now);
        }
        const [m,s] = document.querySelector('#h-time-val').textContent.split(':');
        return m * 60 + Number(s);
      };
    }`);
    await sleep(200);
    const start = await cdp.evalJS('framesAt(8, 100)');
    const end = await cdp.evalJS('framesAt(80, 100)');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end-start < 7 || end-start > 8)
      throw new Error('Slow clock drift: ' + JSON.stringify({ start, end, errors: cdp.errors }));
    await cdp.evalJS("document.querySelector('#btn-hud-pause').click()");
    await cdp.waitForVisible('#pause-overlay');
    await cdp.evalJS("document.querySelector('#btn-resume').click()");
    const resumed = await cdp.evalJS('framesAt(1, 60000); framesAt(12, 100)');
    if (!Number.isFinite(resumed) || resumed-end < 0 || resumed-end > 2 || cdp.errors.length)
      throw new Error('Resume jumped: ' + JSON.stringify({ end, resumed, errors: cdp.errors }));
    console.log('PASS packaged foreground clock at 10 FPS and pause recovery', { start, end, resumed });
  } finally { cdp.close(); }
}

// Use the packaged page and real animation frames, including HUD, input and browser paint.
// BENCH_HTML=/path/to/index.html BENCH_CPU=6 node tools/chromePlaytest.mjs
async function benchmarkBattle() {
  const width = 1200, height = 750;
  const cpu = Number(process.env.BENCH_CPU || 1);
  const cdp = new PipeCDP(width, height);
  try {
    await cdp.init(width, height);
    for (const side of ['droplet', 'fleet']) {
      await cdp.navigate('file://' + path.resolve(process.env.BENCH_HTML) + '?seed=AUD-015');
      await cdp.clickSelector('#btn-start-' + side);
      await cdp.waitForVisible('#btn-skip-intro');
      await cdp.clickSelector('#btn-skip-intro');
      await cdp.waitForVisible('#hud');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      const result = await cdp.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true,
        expression: `new Promise(resolve => {
          const samples = [];
          const clock = () => document.getElementById('h-time-val').textContent;
          const start = performance.now(), before = clock();
          let last = start;
          function measure() {
            const now = performance.now();
            samples.push(now - last);
            last = now;
            if (now - start < 12000) return requestAnimationFrame(measure);
            const end = samples.slice(Math.floor(samples.length / 2)).sort((a,b) => a-b);
            resolve({before, after: clock(), frames: samples.length, fps: +(samples.length*1000/(now-start)).toFixed(1),
              p95LastHalfMs: Math.round(end[Math.floor(end.length*.95)])});
          }
          requestAnimationFrame(measure);
        })` });
      if (!result.result.value || cdp.errors.length) throw new Error(JSON.stringify([result,cdp.errors]));
      console.log(JSON.stringify({side, cpu, ...result.result.value}));
      await cdp.screenshot('bench-' + side + '.png');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
  } finally { cdp.close(); }
}

if (process.env.BENCH_HTML) {
  await benchmarkBattle();
} else {
  await checkSlowClock();
  await runItchPlaytest();
  await runOrderGuidePlaytest();
  await runSharePlaytest();
  await runDesktopPlaytest();
  await runMobilePlaytest();
  console.log('ALL CHROME INTERACTIVE WEB PLAYTESTS PASSED!');
}
