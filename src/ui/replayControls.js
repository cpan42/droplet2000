import { advanceFleetOpening } from '../render/fleetOpening.js';
import { ENGINE_VER, cloudDuration, stepWorld } from '../core/world.js';
import { updateDropletAI } from '../ai/dropletAI.js';
import { updateFleetAI } from '../ai/fleetAI.js';
import { createCoachState } from '../ai/masterCoach.js';
import { clipSpeed } from '../core/highlights.js';
import { momentTitle } from './career.js';
import { formatClock } from './settlement.js';
import { createReplayRecorder, applyReplayAction, isLegacyReplay } from '../core/replay.js';
import { ClipCheckpoints, restoreClipPoint } from '../core/clipCheckpoints.js';
import { createReplayWorldInstance } from '../core/battleReport.js';
import { sendGameplayMetric, timeline } from '../core/dailyApi.js';
import { $ } from './dom.js';

// Own playback and seeking. The main loop advances frames and restores the screen on exit.
export function createReplayControls({
  app,
  t,
  camera,
  fx,
  renderer,
  audio,
  settings,
  setFirstGuide,
  syncPipControlsUI,
  updateHudDom,
  currentReport,
  cancelReportLoad,
  exitChallenge,
  showToast,
  acquisition,
  resetClock,
}) {
  function getReplayActionLabel(code) {
    if (code === 'B') return t.t('repActBox');
    if (code === 'N') return t.t('repActQueue');
    if (code === 'Q') return t.t('repActQuick');
    if (code === 'S') return t.t('repActSnap');
    if (code === 'D') return t.t('repActDragon');
    if (code === 'F') return t.t('repActFlare');
    if (code === 'O') return t.t('repActBreakoutBox');
    if (code === 'H') return t.t('repActFleetPin');
    if (code === 'R' || code === 'Y') return t.t('repActFleetFeint');
    if (code === 'Z') return t.t('repActFleetCage');
    if (code === 'V') return t.t('repActFleetEvade');
    if (code === 'M') return t.t('repActFleetBarrage');
    if (code === 'J') return t.t('repActFleetForceA4');
    return t.t('repActFleet');
  }

  function inferReplayCoachTip(act, side) {
    const code = act[1];
    if (side === 'droplet') {
      if (code === 'S') return 'coachTipSnap';
      if (code === 'D') return 'coachTipDragon';
      if (code === 'F') return 'coachTipFlare';
      if (code === 'Q') return 'coachTipSpearBox';
      if (code === 'B') {
        const w = Math.abs(act[4] - act[2]);
        const h = Math.abs(act[5] - act[3]);
        if (Math.max(w / Math.max(1, h), h / Math.max(1, w)) >= 2.8) return 'coachTipSStrip';
        return 'coachTipDeepSeaSnipe';
      }
    } else {
      if (code === 'O' || code === 'P' || code === 'U') return 'coachTipFleetDeepSea';
      if (code === 'Z' || code === 'J' || code === 'A') return 'coachTipFleetAheadFour';
      if (code === 'H' || code === 'M' || code === 'I' || code === 'K') return 'coachTipFleetRailgun';
      if (code === 'R' || code === 'Y') return 'coachTipFleetFeint';
      if (code === 'X') return 'coachTipFleetDecoy';
      if (code === 'V' || code === 'C' || code === 'G' || code === 'W') return 'coachTipFleetScatter';
    }
    return '';
  }

  function resetReplayOpening() {
    app.uiState.fleetOpening = app.playerSide === 'fleet' && !app.replayPlayer.clip
      ? { unlockedAt: null, settings } : null;
  }

  function enterReplayVisualChrome(titleText, isLiveCoach) {
    cancelReportLoad();
    resetReplayOpening();
    resetClock();
    setFirstGuide(null);
    $('btn-guide-again').classList.add('hidden');
    app.screen = 'playing';
    $('title-overlay').classList.add('hidden');
    $('intro-overlay').classList.add('hidden');
    $('pause-overlay').classList.add('hidden');
    $('settlement-overlay').classList.add('hidden');
    $('battles-overlay').classList.add('hidden');
    $('hud').dataset.side = app.playerSide;
    $('hud').classList.remove('hidden');

    $('action-dock').classList.add('hidden');
    $('energy-bar-wrap').classList.remove('hidden');
    $('replay-dock').classList.remove('hidden');
    $('replay-dock').classList.remove('clip-mode');
    $('btn-rep-full').classList.add('hidden');
    $('rep-scrubber').classList.toggle('hidden', isLiveCoach);
    $('btn-rep-save').classList.toggle('hidden', isLiveCoach || app.unsavedReplay !== app.replayPlayer.record);
    $('btn-rep-share').classList.toggle('hidden', isLiveCoach);
    $('rep-title').textContent = titleText;
    $('rep-action-badge').textContent = '';

    syncPipControlsUI();
    updateReplayDockDom();
    updateHudDom();
  }

  function startReplayPlayback(rec) {
    if (!rec || !rec.seed) return;
    if (app.screen === 'title') exitChallenge();
    if (!app.archivedReport && rec === app.lastSavedRecord) acquisition.first.watch();
    audio.unlock();
    app.playerSide = rec.playerSide || 'droplet';
    app.difficulty = rec.difficulty || 'normal';
    app.seed = rec.seed;
    app.recorder = null;
    app.uiState.shipHover = null;
    app.uiState.previewBox = null;
    app.uiState.fleetDrag = null;
    app.uiState.fleetBreakoutPreview = null;

    app.replayPlayer = {
      active: true,
      liveCoach: false,
      record: rec,
      actionIdx: 0,
      speed: 1,
      paused: false,
      followDroplet: false,
      lastActionText: '',
      lastActionAge: 0,
      coachState: null,
      coachRecorder: null,
      coachTipKey: rec.featured ? (app.playerSide === 'droplet' ? 'coachTipSStrip' : 'coachTipFleetDeepSea') : '',
      coachTipAge: rec.featured ? 5.0 : 0,
      coachSaved: false,
    };

    app.world = createReplayWorldInstance(rec);
    fx.clear();
    camera.resetForWorld(app.world);
    renderer.pipInit = false;

    const rTitle = t.lang === 'en'
      ? (rec.titleEn || rec.title || `#${rec.seed}`)
      : (rec.title || `#${rec.seed}`);
    enterReplayVisualChrome(`${t.t('repBanner')} · ${rTitle}`, false);
    if (isLegacyReplay(rec)) showToast?.(t.t('repLegacyNotice', { ver: ENGINE_VER }));

    const replayMode = rec.featured
      ? 'featured'
      : rec._source === 'daily'
        ? 'daily'
        : rec._source === 'shared'
          ? 'shared'
          : 'local';
    timeline.record('replay');
    sendGameplayMetric({
      event: 'replay_watch',
      side: app.playerSide,
      mode: replayMode,
      lang: t.lang,
      mobile: window.innerWidth <= 680,
    });
  }

  // Watch the Grandmaster AI play the player's EXACT same seed & difficulty LIVE with tactical commentary!
  function startLiveAiCoachDemo({ seed, engineVer = ENGINE_VER, playerSide, difficulty, returnScreen = 'settlement' }) {
    audio.unlock();
    app.battlesReturnScreen = returnScreen;
    app.playerSide = playerSide || 'droplet';
    app.difficulty = difficulty || 'normal';
    app.seed = seed || app.seed;
    app.recorder = null;
    app.uiState.shipHover = null;
    app.uiState.previewBox = null;
    app.uiState.fleetDrag = null;

    const stub = { seed: app.seed, engineVer, playerSide: app.playerSide, difficulty: app.difficulty };
    app.world = createReplayWorldInstance(stub);
    fx.clear();
    camera.resetForWorld(app.world);
    renderer.pipInit = false;

    app.replayPlayer = {
      active: true,
      liveCoach: true,
      record: stub,
      actionIdx: 0,
      speed: 1,
      paused: false,
      followDroplet: false,
      lastActionText: '',
      lastActionAge: 0,
      coachState: createCoachState(),
      coachRecorder: createReplayRecorder(stub),
      moments: {},
      clipRecorder: new ClipCheckpoints(),
      coachTipKey: app.playerSide === 'droplet' ? 'coachTipSStrip' : 'coachTipFleetDeepSea',
      coachTipAge: 6.0,
      coachSaved: false,
    };

    enterReplayVisualChrome(`${t.t('coachLiveBanner')} · #${app.seed}`, true);

    timeline.record('replay');
    sendGameplayMetric({
      event: 'replay_watch',
      side: app.playerSide,
      mode: 'coach',
      lang: t.lang,
      mobile: window.innerWidth <= 680,
    });
  }

  function playMoment(clip) {
    const record = currentReport().lastSavedRecord;
    if (!record) return;
    app.battlesReturnScreen = 'settlement';
    startReplayPlayback(record);
    const rp = app.replayPlayer;
    rp.clip = clip;
    resetReplayOpening();
    rp.actionIdx = restoreClipPoint(app.world, currentReport().checkpoints, clip.start);
    $('clip-progress').style.setProperty('--cue', 100 * (clip.tick - clip.start) / Math.max(1, clip.end - clip.start) + '%');
    rp.seeking = true;
    rp.seekStarted = performance.now();
    rp.paused = true;
    prepareMoment(rp);
    updateReplayDockDom();
    $('rep-title').textContent = momentTitle(clip, t);
    $('btn-rep-full').textContent = t.lang === 'en' ? 'Full replay' : '完整回放';
    $('btn-rep-full').classList.remove('hidden');
    $('replay-dock').classList.add('clip-mode');
    $('btn-rep-exit').focus({ preventScroll: true });
    resetClock();
  }

  $('btn-rep-full').onclick = () => {
    const rp = app.replayPlayer;
    if (rp.active && rp.clip) startReplayPlayback(rp.record);
  };

  // Seek in short batches so even the last escape can be cancelled on slow devices.
  function prepareMoment(rp) {
    const goal = rp.clip.start;
    seekReplayToTick(goal, performance.now() + 18);
    if (app.world.tick < goal && !app.world.finished) return;
    rp.seeking = false;
    rp.paused = false;
    camera.zoom = camera.targetZoom = Math.max(camera.minZoom, Math.min(0.72, Math.min(camera.width, camera.height) / 1000));
    focusMoment(rp.clip, true);
  }

  function focusMoment(clip, snap = false) {
    const target = app.world.ships[clip.shipId] || app.world.droplet;
    camera.panToWorld(target.x, target.y, snap);
  }

  function seekReplayToTick(targetTick, deadline = Infinity) {
    const rp = app.replayPlayer;
    if (!rp.active || rp.liveCoach || !rp.record) return;
    const rec = rp.record;
    const clamped = Math.max(0, Math.min(rec.exactTicks || rec.totalTicks || 18000, Math.round(targetTick)));

    if (clamped < app.world.tick) {
      app.world = createReplayWorldInstance(rec);
      resetReplayOpening();
      rp.actionIdx = 0;
    }
    fx.clear();
    const actions = rec.actions || [];
    while (!app.world.finished && app.world.tick < clamped && performance.now() < deadline) {
      while (rp.actionIdx < actions.length && actions[rp.actionIdx][0] <= app.world.tick) {
        applyReplayAction(app.world, actions[rp.actionIdx]);
        rp.actionIdx++;
      }
      stepWorld(app.world, updateDropletAI, updateFleetAI);
      advanceFleetOpening(app.uiState, app.world);
      app.world.events.length = 0;
    }
    renderer.pipInit = false;
    updateHudDom();
    updateReplayDockDom();
  }

  function updateReplayDockDom() {
    const rp = app.replayPlayer;
    if (!rp.active || !app.world) return;
    $('btn-rep-play').textContent = rp.paused || app.world.finished ? '▶' : 'II';
    if (rp.clip) {
      const { start, end } = rp.clip;
      const done = app.world.tick >= end || app.world.finished;
      const showSeek = rp.seeking && performance.now() - rp.seekStarted > 150;
      const progress = showSeek ? app.world.tick / Math.max(1, start) : Math.max(0, app.world.tick - start) / Math.max(1, end - start);
      $('clip-progress').style.setProperty('--progress', (100 * progress).toFixed(2) + '%');
      $('clip-progress').classList.toggle('seeking', rp.seeking);
      $('btn-rep-play').disabled = rp.seeking;
      $('btn-rep-play').textContent = done ? (t.lang === 'en' ? 'Replay' : '重看') : rp.paused ? '▶' : 'II';
      $('rep-time-txt').textContent = showSeek ? (t.lang === 'en' ? 'Seeking ' : '定位中 ') + Math.floor(100 * app.world.tick / Math.max(1, start)) + '%'
        : formatClock(Math.max(start, app.world.tick) / 60) + ' / ' + formatClock(end / 60);
      $('rep-action-badge').textContent = done ? (t.lang === 'en' ? 'End of clip' : '片段结束')
        : rp.seeking ? '' : clipSpeed(rp.clip, app.world.tick) + '×';
      return;
    }
    $('btn-rep-play').disabled = false;
    if (rp.liveCoach) {
      $('rep-time-txt').textContent = `${formatClock(app.world.tick / 60)} · LIVE`;
    } else if (rp.record) {
      const totalTicks = Math.max(1, rp.record.exactTicks || rp.record.totalTicks || 18000);
      const curTicks = Math.min(totalTicks, app.world.tick);
      $('rep-scrubber').value = String(Math.round((curTicks / totalTicks) * 1000));
      $('rep-time-txt').textContent = `${formatClock(curTicks / 60)} / ${formatClock(totalTicks / 60)}`;
    }
    $('btn-rep-follow').classList.toggle('active', rp.followDroplet);
    $('rep-action-badge').textContent = rp.lastActionAge > 0 ? rp.lastActionText : '';

    const tipEl = $('rep-coach-tip');
    if (tipEl) {
      const showTip = Boolean(rp.coachTipKey) && rp.coachTipAge > 0;
      tipEl.classList.toggle('hidden', !showTip);
      if (showTip) tipEl.textContent = t.t(rp.coachTipKey, rp.coachTipKey === 'coachTipFleetAheadFour' ? { dur: cloudDuration(app.world) } : null);
    }

    document.querySelectorAll('.rep-spd-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.spd) === rp.speed);
    });
  }

  $('btn-rep-play').addEventListener('click', () => {
    const rp = app.replayPlayer;
    if (!rp.active) return;
    if (rp.clip && (app.world.finished || app.world.tick >= rp.clip.end)) return playMoment(rp.clip);
    if (app.world && app.world.finished) {
      if (rp.liveCoach) {
        startLiveAiCoachDemo({
          seed: rp.record.seed,
          engineVer: rp.record.engineVer,
          playerSide: rp.record.playerSide,
          difficulty: rp.record.difficulty,
          returnScreen: app.battlesReturnScreen,
        });
        return;
      }
      seekReplayToTick(0);
      rp.paused = false;
    } else {
      rp.paused = !rp.paused;
    }
    updateReplayDockDom();
  });
  document.querySelectorAll('.rep-spd-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.replayPlayer.speed = Number(btn.dataset.spd) || 1;
      updateReplayDockDom();
    });
  });
  $('rep-scrubber').addEventListener('change', (e) => {
    if (!app.replayPlayer.active || app.replayPlayer.liveCoach || !app.replayPlayer.record) return;
    const totalTicks = app.replayPlayer.record.exactTicks || app.replayPlayer.record.totalTicks || 18000;
    const frac = Number(e.target.value) / 1000;
    resetClock();
    seekReplayToTick(frac * totalTicks);
  });
  $('btn-rep-follow').addEventListener('click', () => {
    app.replayPlayer.followDroplet = !app.replayPlayer.followDroplet;
    updateReplayDockDom();
  });

  return {
    getReplayActionLabel,
    inferReplayCoachTip,
    startReplayPlayback,
    startLiveAiCoachDemo,
    playMoment,
    prepareMoment,
    focusMoment,
    updateReplayDockDom,
  };
}
