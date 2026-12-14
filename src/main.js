// V2.0 Main Application Controller — Single Focused Mode: Kill-Box Postman Hunt vs Deep-Sea Fleet Escape

import { platform } from './core/platform.js';
import { createTranslator } from './core/i18n.js';
import { randomSeedCode, dailySeedCode, utcDateKey, prevUtcDateKey, nextUtcResetMs } from './core/rng.js';
import {
  DT,
  MATCH_TICKS,
  ShipState,
  createWorld,
  stepWorld,
  computeMatchSummary,
  getActiveSyncSlotCount,
  getActiveBreakoutBoxes,
  evaluateKillBox,
  evaluateBreakoutBox,
  setDropletKillBox,
  quickInterceptAt,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
  selectFleetByBox,
  commandFleetScatter,
  commandFleetDeepSea,
  commandFleetAheadFour,
  commandFleetIntercept,
  commandFleetAbandonDecoy,
} from './core/world.js';
import { updateDropletAI } from './ai/dropletAI.js';
import { updateFleetAI } from './ai/fleetAI.js';
import { createCoachState, stepDropletMasterCoach, stepFleetMasterCoach } from './ai/masterCoach.js';
import { DepartureScene, DEPARTURE_SECONDS } from './render/departure.js';
import { drawTitleProbe } from './render/titlePlate.js';
import { Camera2D } from './render/camera.js';
import { FXSystem } from './render/fx.js';
import { BattleRenderer } from './render/renderer.js';
import { createMixer } from './ui/mixer.js';
import { ProceduralAudio } from './audio/audio.js';
import { medals, readCareer, recordCareer, recordMilestone } from './core/career.js';
import { collectMoments, battleClips, clipSpeed } from './core/highlights.js';
import { renderBestLines, renderCareerResult, renderArchive, renderMoments, momentTitle } from './ui/career.js';
import { formatClock, reportComparison, reportEvents, reportStats } from './ui/settlement.js';
import { drawCalligraphyArt, buildSharePosterCanvas, buildShareCopy } from './ui/shareCard.js';
import { drawManualBackdrop } from './render/manualBackdrop.js';
import { renderTutorialModalContent, clearManualLibrary } from './ui/fieldManual.js';
import { renderLiveOnboardingBeat, lessonCopy, renderLessonKeys } from './ui/tutorial.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  applyReplayAction,
  finalizeReplayRecord,
  encodeReplayToShareCode,
  decodeReplayInput,
  REPLAY_MAX_SAVED,
  loadSavedBattles,
  saveBattleRecord,
  deleteBattleRecord,
} from './core/replay.js';
import { loadBattleReport, queueReports, warmNextReport, forgetQueuedReport } from './core/reportLoader.js';
import { ClipCheckpoints, restoreClipPoint } from './core/clipCheckpoints.js';
import { createReplayWorldInstance } from './core/battleReport.js';
import { FEATURED_REPLAYS } from './core/featuredReplays.js';
import {
  DAILY_ENGINE_VER,
  isDailyOnlineEnabled,
  getTurnstileSitekey,
  sanitizeClientCallsign,
  getOrCreateDailyNickname,
  rollNewDailyNickname,
  isAutoDailyNickname,
  fetchDailyBoard,
  fetchArenaHonor,
  submitDailyScore,
  fetchDailyReplay,
  shareReplayOnline,
  fetchSharedReplayByCode,
  buildShareShortUrl,
  sendGameplayMetric,
} from './core/dailyApi.js';
import {
  LESSON_PAUSE_SECONDS, LESSON_RESULT_SECONDS, trainingStep, trainingResult, frameTrainingOverview, createTrainingBattle, advanceTraining, issueTrainingOrder,
  trainingBoxSelection, trainingGroupRect, frameTrainingBattle, snapTrainingDrag,
} from './ui/training.js';
import { FirstGuide, guideRect, skillFailure } from './ui/firstGuide.js';
import { closingQuotes, quoteSource } from './config/quotes.js';
import { createQuotePicker } from './ui/openingQuote.js';
import { createPauseTips } from './ui/pauseTips.js';
import { createAboutPage } from './ui/about.js';
import { initFeedback } from './ui/feedback.js';
import { createAcquisition } from './core/acquisition.js';
import { initSiteLike } from './ui/siteLike.js';
import { paintArenaScene } from './render/arena.js';
import { drawVaultBackdrop } from './render/vaultBackdrop.js';
import { formatUtcCountdown, renderDailyBoardModal } from './ui/dailyModal.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');
const replayCanvas = $('replay-canvas');
const replayCtx = replayCanvas.getContext('2d');

const t = createTranslator(platform.detectLanguage());
const camera = new Camera2D();
const fx = new FXSystem();
const renderer = new BattleRenderer();
const pauseTips = createPauseTips(renderer);
const nextOpeningQuote = createQuotePicker();
const audio = new ProceduralAudio();

const settings = {
  muted: Boolean(platform.getStorage('dd_muted', false)),
  reduceFlash: Boolean(platform.getStorage('dd_flash', false)),
  reduceShake: Boolean(platform.getStorage('dd_shake', false)),
};
audio.setMuted(settings.muted);

const app = {
  screen: 'title', // 'title' | 'intro' | 'playing' | 'paused' | 'departure' | 'settlement'
  departure: null,
  departureSeen: false,
  playerSide: 'droplet',
  difficulty: 'normal',
  seed: randomSeedCode(),
  challengeInfo: null,
  world: null,
  summary: null,
  archivedReport: null,
  recorder: null,
  lastSavedRecord: null,
  careerResult: null,
  moments: {},
  clips: [],
  pendingSharedReplay: null,
  pendingDailyHash: null,
  dailyMatchKey: null,
  dailySubmitted: false,
  dailyModal: {
    open: false,
    side: 'droplet',
    dayMode: 'today',
    data: null,
    loading: false,
    errorMsg: '',
    timer: null,
    returnScreen: 'title',
    serverOffsetMs: 0,
    reqSeq: 0,
  },
  battlesReturnScreen: 'title',
  replayPlayer: {
    active: false,
    liveCoach: false,
    record: null,
    actionIdx: 0,
    speed: 1,
    paused: false,
    followDroplet: false,
    lastActionText: '',
    lastActionAge: 0,
    coachState: null,
    coachRecorder: null,
    coachTipKey: '',
    coachTipAge: 0,
    coachSaved: false,
  },
  replayAnimTime: 0,
  activeSnapshot: null,
  fleetMobileMode: 'select', // 'select' | 'scatter'
  pointer: {
    down: false,
    button: 0,
    isTouch: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    worldStart: null,
    worldCurr: null,
    panning: false,
    minimapPan: false,
    shiftKey: false,
  },
  activeTouches: new Map(),
  lastPinchDist: 0,
  lastPinchCenter: null,
  keysDown: new Set(),
  simTimeScale: 1.0,
  uiState: {
    previewBox: null,
    previewIsQueue: false,
    fleetDrag: null,
    fleetBreakoutPreview: null,
    pipOpen: window.innerWidth >= 780,
    pipBoost: false, // false = Zoom Sync, true = Macro 2x Boost
    minimapOpen: window.innerWidth >= 820,
    slowMoAlpha: 0,
  },
  fpsSamples: [],
  toastTimer: null,
  tutOpen: false,
  tutTab: 'overview',
  tutSide: 'droplet',
  tutOpener: null,
  obActive: false,
  obOpen: false,
  obStep: null,
  obBattle: null,
  obView: null,
  obMode: 'idle', // idle, briefing, arrival, tour, practice, payoff, review
  obPause: 0,
  obSkipped: false,
  obHint: null,
  obAnchor: null,
  guide: null,
  modalPrevScreen: null,
};

function trackUiAction(action) {
  sendGameplayMetric({
    event: 'ui_action',
    action,
    side: app.playerSide || '',
    lang: t.lang,
    mobile: window.innerWidth <= 680,
  });
}

function openPauseMenu(manual = true) {
  app.screen = 'paused';
  pauseTips.open(app.playerSide, t.lang, platform.getViewport().isTouch);
  $('pause-overlay').classList.remove('hidden');
  $('pause-overlay').scrollTop = 0;
  if (manual) trackUiAction('pause_open');
}

function renderManualPage(term = '') {
  renderTutorialModalContent(app.tutTab, t.lang, renderer, app.tutSide, (side) => { app.tutSide = side; }, term);
}

function openTutorialModal(tab = 'overview') {
  trackUiAction('manual_open');
  if (!app.tutOpen && !app.obOpen && app.screen === 'playing') {
    app.modalPrevScreen = 'playing';
    app.screen = 'paused';
  }
  app.tutOpen = true;
  app.tutTab = tab || 'overview';
  app.tutSide = app.playerSide === 'fleet' ? 'fleet' : 'droplet';
  renderManualPage();
  $('tutorial-overlay').classList.remove('hidden');
  drawManualBackdrop($('manual-backdrop'), renderer.shipSprites, $('title-art'));
  $('tut-tabs').querySelector('.active').focus({ preventScroll: true });
}

function closeTutorialModal(keepPaused = false) {
  app.tutOpen = false;
  $('tutorial-overlay').classList.add('hidden');
  clearManualLibrary();
  if (!keepPaused && app.modalPrevScreen === 'playing') {
    app.screen = 'playing';
    app.modalPrevScreen = null;
  } else if (app.modalPrevScreen === 'pauseMenu') {
    app.modalPrevScreen = null;
    if (!keepPaused && app.screen === 'paused') {
      $('pause-overlay').classList.remove('hidden');
      $(app.tutOpener).focus({ preventScroll: true });
    }
  }
}

function startLiveOnboarding(side = 'droplet') {
  app.archivedReport = null;
  acquisition.first.quit();
  if (app.obActive && app.obStep.id !== 'intro') exitTraining();
  if (!app.obActive) {
    const { pipOpen, pipBoost, minimapOpen } = app.uiState;
    app.obView = { pipOpen, pipBoost, minimapOpen };
  }
  audio.unlock();
  setFirstGuide(null);
  app.obActive = true;
  app.obSkipped = false;
  app.playerSide = side;
  app.modalPrevScreen = null;
  app.dailyMatchKey = null;
  app.recorder = null;
  app.replayPlayer.active = false;
  app.replayPlayer.record = null;
  $('action-dock').classList.remove('hidden');
  $('replay-dock').classList.add('hidden');
  app.uiState.pipBoost = false;
  $('title-overlay').classList.add('hidden');
  $('pause-overlay').classList.add('hidden');
  $('btn-guide-again').classList.add('hidden');
  $('hud').classList.add('in-training');
  $('hud').classList.remove('hidden');
  app.obBattle = createTrainingBattle(side);
  app.world = app.obBattle.world;
  app.uiState.trainingTargets = null;
  fx.clear();
  buildActionDock();
  showLiveOnboardingBeat(0);
}

function onLessonCameraMove(gesture = '') {
  if (!app.obActive) return;
  $('btn-lesson-reset').classList.remove('hidden');
  if (app.obStep.id === gesture) {
    const zoom = gesture === 'zoom';
    $('lesson-pace').textContent = t.lang === 'en' ? (zoom ? '✓ Zoomed' : '✓ Panned') : (zoom ? '✓ 已缩放' : '✓ 已移动');
  }
}

function frameLesson(smooth = false) {
  const { x, y, zoom } = camera;
  const scene = app.obStep.id;
  $('btn-lesson-reset').classList.toggle('hidden', scene !== 'pan' && scene !== 'zoom');
  frameTrainingBattle(camera, app.world);
  if (scene === 'zoom') {
    const top = $('live-guide-bar').getBoundingClientRect().bottom;
    const dock = $('energy-bar-wrap').getBoundingClientRect();
    frameTrainingOverview(camera, top, dock.top || camera.height);
  }
  if (smooth && !titleMotion.matches) Object.assign(camera, { x, y, zoom });
  else Object.assign(camera, { x: camera.userPanX, y: camera.userPanY, zoom: camera.targetZoom });
}

// The two corner cameras are drawn on the canvas. Frame their actual hit areas
// and the measured HUD elements, including after a resize or a panel toggle.
function syncLessonSpot() {
  const spot = $('lesson-spot');
  spot.classList.add('hidden');
  if (app.obMode !== 'tour') return;
  const id = app.obStep.id;
  let rect;
  if (id === 'status') rect = document.querySelector('.hud-top').getBoundingClientRect();
  if (id === 'skills') rect = document.querySelector('.hud-bottom').getBoundingClientRect();
  if (id === 'optics') rect = app.uiState.pipOpen ? renderer.getPipRect(camera) : $('pip-controls').getBoundingClientRect();
  if (id === 'map') rect = app.uiState.minimapOpen ? renderer.getMinimapRect(camera) : $('minimap-controls').getBoundingClientRect();
  if (!rect) return;
  const { x, y, w = rect.width, h = rect.height } = rect;
  const pad = 4;
  Object.assign(spot.style, {
    left: (x - pad) + 'px', top: (y - pad) + 'px',
    width: (w + 2 * pad) + 'px', height: (h + 2 * pad) + 'px',
  });
  spot.classList.remove('hidden');
}

function showLiveOnboardingBeat(index) {
  const step = trainingStep(app.playerSide, index);
  app.obStep = step;
  app.obHint = app.obAnchor = null;
  app.obOpen = step.id === 'intro' || step.id === 'finish';
  app.obPause = 0;
  app.obMode = app.obOpen ? 'briefing' : step.tour ? 'tour' : step.id === 'arrival' ? 'arrival' : 'practice';
  $('hud').dataset.lesson = step.id;
  $('hud').classList.toggle('tour', step.tour);
  $('hud').classList.toggle('drill', Boolean(step.code));
  app.uiState.guideCountdown = step.id === 'arrival';
  app.uiState.trainingOverview = step.id === 'zoom';
  if (!step.code || step.box) {
    app.uiState.pipOpen = step.id === 'optics';
    app.uiState.minimapOpen = step.id === 'map';
  }
  app.screen = app.obOpen ? 'paused' : 'playing';
  // A changing instruction must not interrupt a pan or a two-finger gesture.
  if (app.obOpen) {
    app.pointer.down = app.pointer.panning = app.pointer.minimapPan = false;
    app.activeTouches.clear();
  }
  app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
  app.uiState.slowMoAlpha = 0;
  app.simTimeScale = 1;
  accumulator = 0;
  updateHudDom();
  $('first-guide-demo').classList.add('hidden');
  $('guide-end').textContent = t.t(app.playerSide === 'fleet' ? 'trainRelease' : 'guideRelease');
  $('onboarding-overlay').classList.toggle('hidden', !app.obOpen);
  if (app.obOpen) renderLiveOnboardingBeat(step, app.obBattle, t.lang, app.obSkipped);
  if (step.id === 'finish') {
    trackUiAction(app.obSkipped ? 'onboarding_skip' : 'onboarding_done');
    if (!app.obSkipped) platform.setStorage('dd_onboarding_done_' + app.playerSide, true);
  }
  updateLiveGuideDom();
  if (step.id === 'zoom' || step.id === 'pan') frameLesson(true);
  else if (step.id === 'intro' || step.box) frameLesson();
  syncPipControlsUI();
}

function beginOnboardingPractice() {
  trackUiAction('onboarding_start');
  showLiveOnboardingBeat(1);
}

function exitTraining() {
  if (app.obStep.index && app.obStep.id !== 'finish') trackUiAction('onboarding_skip');
  app.obActive = app.obOpen = false;
  app.obMode = 'idle';
  app.pointer.down = app.pointer.panning = app.pointer.minimapPan = false;
  app.activeTouches.clear();
  app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
  canvas.style.cursor = 'default';
  app.uiState.trainingTargets = null;
  app.obBattle = app.obAnchor = app.obHint = app.obStep = null;
  app.modalPrevScreen = null;
  app.world = null;
  app.screen = 'title';
  Object.assign(app.uiState, app.obView);
  app.uiState.trainingOverview = app.uiState.guideCountdown = false;
  delete $('hud').dataset.lesson;
  $('hud').classList.remove('tour', 'drill');
  $('lesson-spot').classList.add('hidden');
  app.uiState.slowMoAlpha = 0;
  app.simTimeScale = 1;
  accumulator = 0;
  fx.clear();
  $('hud').classList.remove('in-training');
  for (const id of ['hud', 'onboarding-overlay', 'first-guide-demo', 'live-guide-bar', 'pause-overlay']) {
    $(id).classList.add('hidden');
  }
  $('title-overlay').classList.remove('hidden');
  lastTitleFrame = -Infinity;
}

function playAfterTraining() {
  const side = app.playerSide;
  if (!app.obStep.index) trackUiAction('onboarding_skip');
  exitTraining();
  const roll = !app.urlSeedLocked;
  app.urlSeedLocked = false;
  startNewMatch(side, false, roll, true);
}

function updateLiveGuideDom() {
  const step = app.obStep;
  const active = app.obActive && app.screen === 'playing' && !app.obOpen;
  const done = app.obMode === 'payoff';
  const review = app.obMode === 'review';
  const arrival = app.obMode === 'arrival';
  const en = t.lang === 'en';
  for (const button of $('action-dock').children) {
    button.classList.toggle('lesson-focus', active && app.obMode === 'practice' && button.id === step.button);
  }
  $('live-guide-bar').classList.toggle('hidden', !active);
  if (!active) return;
  const copy = lessonCopy(step, app.playerSide, t.lang);
  $('lesson-stage').textContent = (step.index + 1) + ' / ' + step.total + '　' + copy.title;
  $('lesson-view').textContent = step.box && !done ? copy.view : '';
  $('live-guide-bar').classList.toggle('done', done);
  $('live-guide-bar').classList.toggle('review', review);
  $('live-guide-bar').classList.toggle('mouse', step.tour && !platform.getViewport().isTouch);
  const message = $('live-guide-txt');
  if (review) {
    const { count, total } = trainingResult(app.obBattle);
    const fleet = app.playerSide === 'fleet';
    message.textContent = count + ' / ' + total + (en
      ? (fleet ? ' ships launched into Ahead Four.' : ' ships intercepted.')
      : (fleet ? ' 艘已点火进入前进四。' : ' 艘注液舰已被拦截。'));
  } else if ((step.tour || arrival) && !copy.action) {
    renderLessonKeys(message, copy.task);
  } else if (done || app.obHint) {
    message.textContent = done ? copy.done : t.t(app.obHint.key, app.obHint.vars);
  } else {
    const [before, after] = copy.task.split(copy.action);
    const action = document.createElement('strong');
    renderLessonKeys(action, copy.action);
    message.replaceChildren(before, action, after);
  }
  $('lesson-pace').textContent = done ? (step.pace < 1 ? t.t('trainSlow') : '')
    : step.tour || review || arrival ? '' : t.t('trainWaiting');
  if (arrival) updateArrivalClock();
  $('btn-lesson-reset').textContent = t.lang === 'en' ? 'Reset view' : '复位视角';
  $('btn-live-guide-next').textContent = review ? (en ? 'View results' : '查看战果')
    : step.id === 'pan' ? (en ? 'Start drill' : '开始实操')
    : step.tour ? (en ? 'Next' : '下一步') : t.t('guideNext');
  $('btn-live-guide-next').classList.toggle('hidden', done || arrival);
  $('btn-tour-skip').textContent = en ? 'Skip tour' : '跳过导览';
  $('btn-tour-skip').classList.toggle('hidden', !step.tour || step.id === 'pan');
  $('btn-live-guide-skip').textContent = t.lang === 'en' ? 'Exit' : '退出教学';
}

function updateArrivalClock() {
  const { fleetState, tick } = app.world;
  const seconds = Math.max(0, Math.ceil((fleetState.awakeTick - tick) / 60));
  const en = t.lang === 'en';
  const text = fleetState.phase ? (en ? 'Command unlocked' : '指挥权已解锁')
    : (en ? 'Command in ' + seconds + 's' : seconds + ' 秒后解锁') + ' · 2×';
  if ($('lesson-pace').textContent === text) return;
  $('lesson-pace').textContent = text;
  if (fleetState.phase) $('live-guide-txt').textContent = en
    ? 'The Droplet is visible. Follow its white trail.' : '水滴已现身。沿着白色航迹找到它。';
}

function playLessonOrder(coords, demonstrate = false) {
  if (app.screen !== 'playing' || app.obMode !== 'practice') return;
  if (!issueTrainingOrder(app.obBattle, app.obStep, coords)) {
    guideFeedback(app.obStep.box ? { key: 'guideEmpty' } : skillFailure(app.world, app.obStep.code));
    return;
  }
  if (demonstrate) app.obSkipped = true;
  app.obMode = 'payoff';
  app.obHint = null;
  accumulator = 0;
  updateLiveGuideDom();
}

function setFirstGuide(guide) {
  app.guide = guide;
  $('first-guide').classList.add('hidden');
  $('first-guide-demo').classList.add('hidden');
  $('hud').classList.remove('guiding');
  app.uiState.guideCountdown = false;
}

function updateFirstGuide() {
  const { guide, world } = app;
  const playing = app.screen === 'playing' && !app.replayPlayer.active;
  const tip = playing ? guide.message(world) : null;
  const locked = playing && guide.side === 'fleet' && !world.fleetState.phase;
  app.uiState.guideCountdown = locked;
  $('hud').classList.toggle('guiding', Boolean(tip));
  $('first-guide').classList.toggle('hidden', !tip);
  if (tip) {
    const clock = locked ? Math.max(1, Math.ceil((world.fleetState.awakeTick - world.tick) / 60)) + 's' : '';
    const message = t.t(tip.key, tip.vars);
    if ($('first-guide-clock').textContent !== clock) $('first-guide-clock').textContent = clock;
    if ($('first-guide-text').textContent !== message) $('first-guide-text').textContent = message;
  }

  const rect = playing && !locked && !guide.boxed && guideRect(world, camera, guide.anchor);
  if (rect) guide.anchor = rect.anchor;
  drawGuideDemo(rect, false);
}

function drawGuideDemo(rect, training) {
  const demo = $('first-guide-demo');
  demo.classList.toggle('hidden', !rect);
  if (!rect) return;
  demo.classList.toggle('aiming', app.pointer.down && !app.pointer.panning);
  demo.classList.toggle('training', training);
  const signal = training && app.playerSide === 'droplet' && !!app.uiState.trainingTargets;
  demo.classList.toggle('end-below', training && !signal && rect.left + rect.width + 105 > camera.width);
  demo.classList.toggle('label-below', signal && (camera.portraitRotated
    ? app.obBattle.targets[0].col !== 0 : app.obBattle.targets[0].row !== 0));
  demo.classList.toggle('priority', signal);
  if (signal && $('guide-targets').textContent !== t.t('trainTargets')) $('guide-targets').textContent = t.t('trainTargets');
  for (const prop of ['left', 'top', 'width', 'height']) demo.style[prop] = Math.round(rect[prop]) + 'px';
}

function guideFeedback({ key, vars }) {
  if (app.guide) app.guide.hint(key, app.world.tick, vars);
  else if (app.obMode === 'practice') {
    app.obHint = { key, vars, until: performance.now() + 2100 };
    updateLiveGuideDom();
  } else showToast(t.t(key, vars));
}

function trySkill(code) {
  if (app.screen !== 'playing' || app.replayPlayer.active) return;
  if (app.obActive) {
    if (app.obMode !== 'practice') return;
    if (code === app.obStep.code) playLessonOrder();
    else guideFeedback({ key: app.obStep.box ? 'trainDrag' : 'trainSkill' });
    return;
  }
  if (dispatchPlayerAction(app.world, app.recorder, code)) {
    acquisition.first.skill();
    if (app.guide?.skillError) {
      app.guide.until = 0;
      app.guide.skillError = false;
    }
  } else {
    audio.rejected();
    guideFeedback(skillFailure(app.world, code));
    if (app.guide) app.guide.skillError = true;
  }
}

// Empty move orders can be legal. Count only targets actually selected by the engine.
function issueSelection(code, ...coords) {
  if (!dispatchPlayerAction(app.world, app.recorder, code, ...coords)) {
    audio.rejected();
    return false;
  }
  if (code === 'O') return true;
  const { activeBox, queuedBox } = app.world.droplet;
  return (code === 'N' && queuedBox ? queuedBox.count : activeBox?.remainingCount) > 0;
}

function tapSelection(code, ...coords) {
  if (issueSelection(code, ...coords)) acquisition.first.tap();
}

function dragBox(code, start, end) {
  const coords = [start.x, start.y, end.x, end.y].map(Math.round);
  if (app.obActive) {
    if (app.obMode !== 'practice' || !app.obStep.box) return;
    const drag = code === 'O' ? snapTrainingDrag(app.obBattle.targets, camera.zoom, coords) : coords;
    const selection = trainingBoxSelection(app.obBattle, app.obStep, drag);
    if (selection.error) return guideFeedback({ key: selection.error });
    playLessonOrder(selection.coords);
    return;
  }
  const hit = issueSelection(code, ...coords);
  if (hit) acquisition.first.box(app.world.tick);
  if (!app.guide || app.guide.boxed) return;
  if (hit) {
    app.guide.onBox(app.world.tick);
  } else {
    const busy = code === 'O' && evaluateBreakoutBox(app.world, ...coords).count > 0;
    guideFeedback({ key: busy ? 'guideBusy' : 'guideEmpty' });
  }
}

function updateGuides() {
  if (app.guide) updateFirstGuide();
  if (!app.obActive) return;
  const { targets } = app.obBattle;
  const highlight = app.playerSide === 'droplet' && targets.length > 0;
  app.uiState.trainingTargets = targets.length ? targets : null;
  const practice = app.obMode === 'practice';
  const boxing = practice && app.obStep.box;
  const signal = highlight && (app.obStep.id === 'dragon' || (practice && app.obStep.id === 'flare'));
  const visible = app.screen === 'playing' && (boxing || signal);
  const rect = visible && (app.obStep.id === 'row'
    ? guideRect(app.world, camera, app.obAnchor, true)
    : trainingGroupRect(targets, camera, boxing));
  if (rect?.anchor) app.obAnchor = rect.anchor;
  drawGuideDemo(rect, true);
  if (app.screen === 'playing' && app.obHint && performance.now() >= app.obHint.until) {
    app.obHint = null;
    updateLiveGuideDom();
  }
}

function hydrateFromUrl() {
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  if (hash && hash.includes('replay=')) {
    const rec = decodeReplayInput(hash);
    if (rec) {
      app.pendingSharedReplay = rec;
      saveBattleRecord(platform, rec);
      return;
    }
  }
  const params = platform.parseUrlHash();
  if (hash && (hash === '#daily' || params.daily !== undefined)) {
    app.pendingDailyHash = String(params.daily || 'today');
  }
  const searchSeed = typeof window !== 'undefined' && window.location?.search
    ? new URLSearchParams(window.location.search).get('seed')
    : '';
  const urlSeed = params.seed || searchSeed;
  if (urlSeed) {
    app.seed = urlSeed.trim().toUpperCase().slice(0, 12);
    app.urlSeedLocked = true;
  }
  if (params.side === 'droplet' || params.side === 'fleet') app.playerSide = params.side;
  if (params.target) app.challengeInfo = { seed: app.seed, score: params.target, side: app.playerSide };
}

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function syncPipControlsUI() {
  const wrap = $('pip-controls');
  const bMode = $('btn-pip-mode');
  const bToggle = $('btn-pip-toggle');
  if (!wrap || !bMode || !bToggle) return;

  const rect = renderer.getPipRect(camera);
  if (app.uiState.pipOpen) {
    wrap.style.left = `${rect.x}px`;
    wrap.style.top = `${rect.y + rect.h + 5}px`;
    bMode.classList.remove('hidden');
    bMode.textContent = t.t(app.uiState.pipBoost ? 'pipBoost' : 'pipSync');
    bToggle.textContent = t.t('pipHide');
  } else {
    wrap.style.left = `${rect.x}px`;
    wrap.style.top = `${rect.y}px`;
    bMode.classList.add('hidden');
    bToggle.textContent = t.t('pipShow');
  }
  syncMinimapControlsUI();
}

function syncMinimapControlsUI() {
  const wrap = $('minimap-controls');
  const bToggle = $('btn-minimap-toggle');
  if (!wrap || !bToggle) return;

  const rect = renderer.getMinimapRect(camera);
  wrap.classList.toggle('collapsed', !app.uiState.minimapOpen);
  if (app.uiState.minimapOpen) {
    wrap.style.left = `${rect.x}px`;
    const toggleY = rect.compact ? rect.y - 26 : rect.y + rect.h + 5;
    wrap.style.top = `${toggleY}px`;
    wrap.style.right = 'auto';
    bToggle.textContent = t.t('minimapHide');
  } else {
    wrap.style.left = 'auto';
    wrap.style.right = '12px';
    wrap.style.top = `${Math.max(camera.hudTopPad + 8, camera.height - (rect.compact ? camera.hudBottomPad + 60 : 36))}px`;
    bToggle.textContent = t.t('minimapShow');
  }
  if (app.obActive) syncLessonSpot();
}

function resizeCanvas() {
  lastTitleFrame = -Infinity;
  const vp = platform.getViewport();
  canvas.width = Math.floor(vp.width * vp.dpr);
  canvas.height = Math.floor(vp.height * vp.dpr);
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
  camera.resize(vp.width, vp.height);
  if (!$('battles-overlay').classList.contains('hidden')) drawVaultBackdrop($('vault-backdrop'), renderer.shipSprites);
  if (app.dailyModal.open) paintArenaScene($('arena-scene'), renderer.shipSprites);
  if (app.tutOpen) drawManualBackdrop($('manual-backdrop'), renderer.shipSprites, $('title-art'));
  app.obAnchor = null;
  if (app.obActive) frameLesson();
  else if (app.screen === 'title') fitTitleCamera();
  else if (app.world) camera.resetForWorld(app.world);
  syncPipControlsUI();
}

function syncAudioButtonsUI() {
  aboutPage.syncAudio();
  mixer.sync();
  const label = settings.muted ? t.t('soundOff') : t.t('soundOn');
  $('btn-audio').textContent = label;
  $('btn-pause-audio').textContent = label;
  for (const id of ['btn-audio', 'btn-pause-audio']) $(id).setAttribute('aria-pressed', String(settings.muted));
  const hudAudio = $('btn-hud-audio');
  $('btn-audio').append(hudAudio.querySelector('svg').cloneNode(true));
  $('btn-audio').setAttribute('aria-label', label);
  hudAudio.classList.toggle('is-muted', settings.muted);
  hudAudio.title = label;
  hudAudio.setAttribute('aria-label', label);
  hudAudio.setAttribute('aria-pressed', settings.muted ? 'true' : 'false');
}

function toggleAudioMute() {
  audio.unlock();
  settings.muted = !settings.muted;
  audio.setMuted(settings.muted);
  platform.setStorage('dd_muted', settings.muted);
  syncAudioButtonsUI();
  trackUiAction('audio_toggle');
}

function applyI18n() {
  renderBestLines(platform, t);
  renderSiteLike();
  renderFeedback();
  document.documentElement.lang = t.lang === 'en' ? 'en' : 'zh-CN';
  document.querySelector('.side-grid').setAttribute('aria-label', t.t('chooseSide'));
  $('t-teardrop-quote').textContent = t.t('quoteTeardrop');
  for (const label of document.querySelectorAll('.page-back span')) label.textContent = t.t('backTitle');
  $('btn-close-tut').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-close-battles').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-close-daily').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-daily-battle').textContent = t.t('btnDailyBattle');
  $('t-daily-title').textContent = t.t('dailyModalTitle');
  $('arena-droplet').textContent = t.t('playDroplet');
  $('arena-fleet').textContent = t.t('playFleet');
  $('arena-goal-droplet').textContent = t.t('arenaGoalDroplet');
  $('arena-goal-fleet').textContent = t.t('arenaGoalFleet');
  $('btn-daily-day-today').textContent = t.t('dailyTabToday');
  $('btn-daily-day-yesterday').textContent = t.t('dailyTabYesterday');
  $('btn-daily-day-alltime').textContent = t.t('dailyTabAllTime');
  $('t-daily-callsign-lbl').textContent = t.t('dailyCallsignLbl');
  $('btn-daily-roll-modal').title = t.t('dailyRollNickTip');
  $('btn-daily-roll-modal').setAttribute('aria-label', t.t('dailyRollNickTip'));
  $('btn-daily-roll-nick').title = t.t('dailyRollNickTip');
  $('btn-daily-roll-nick').setAttribute('aria-label', t.t('dailyRollNickTip'));
  $('t-daily-submit-title').textContent = t.t('dailySubmitTitle');
  $('inp-daily-nick').placeholder = t.t('dailyNickPlaceholder');
  $('btn-daily-submit').textContent = t.t('dailySubmitBtn');
  $('btn-daily-open-board').textContent = t.t('dailyViewBoardBtn');
  $('t-settle-breakdown').textContent = t.t('lossDetails');
  $('t-settle-share').textContent = t.t('shareOptions');
  $('t-title').innerHTML = `<span class="t-pre">${escapeHtml(t.t('titlePre'))}</span><span class="t-main">${escapeHtml(t.t('titleMain'))}</span>`;
  $('t-title').setAttribute('aria-label', t.t('title'));
  $('t-kicker-droplet').textContent = t.t('kickerDroplet');
  $('t-kicker-fleet').textContent = t.t('kickerFleet');
  $('t-subtitle').textContent = t.t('subtitle');
  for (const button of [$('btn-lang'), $('btn-about-lang')]) {
    button.textContent = t.lang === 'en' ? '中文' : 'EN';
    button.lang = t.lang === 'en' ? 'zh-CN' : 'en';
    button.setAttribute('aria-label', t.lang === 'en' ? '切换到中文' : 'Switch to English');
  }
  syncAudioButtonsUI();
  $('t-play-droplet').textContent = t.t('playDroplet');
  $('t-play-droplet-desc').textContent = t.t('playDropletDesc');
  $('t-play-fleet').textContent = t.t('playFleet');
  $('t-play-fleet-desc').textContent = t.t('playFleetDesc');
  $('t-tribute').textContent = t.t('disclaimer');
  $('t-disclaimer').textContent = isDailyOnlineEnabled() ? t.t('privacyNote') : '';
  $('btn-about').textContent = t.t('btnAbout');
  aboutPage.localize();
  $('t-about-sub').textContent = t.t('aboutSub');
  $('t-about-intro-title').textContent = t.t('aboutIntroTitle');
  $('t-about-intro-body').textContent = t.t('aboutIntroBody');
  $('t-about-links-title').textContent = t.t('aboutLinksTitle');
  $('t-about-repo-lbl').textContent = t.t('aboutRepoLbl');
  $('t-about-contact-lbl').textContent = t.t('aboutContactLbl');
  $('t-about-copy-title').textContent = t.t('aboutCopyrightTitle');
  $('t-about-copy-body').textContent = t.t('aboutCopyrightBody');
  $('t-about-priv-title').textContent = t.t('aboutPrivacyTitle');
  $('t-about-priv-body').textContent = t.t('aboutPrivacyBody');
  const repoEl = $('about-repo-val');
  const ghBtn = $('btn-github');
  const repoUrl = typeof window !== 'undefined' && typeof window.__DROPLET_REPO_URL__ === 'string' ? window.__DROPLET_REPO_URL__ : '';
  if (repoUrl) {
    repoEl.innerHTML = `<a class="about-link" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">github.com/cpan42/droplet2000 ↗</a>`;
    ghBtn.href = repoUrl;
    ghBtn.classList.remove('hidden');
  } else {
    repoEl.textContent = 'github.com/cpan42/droplet2000';
    ghBtn.classList.add('hidden');
  }

  $('t-paused').textContent = t.t('paused');
  $('btn-resume').textContent = t.t('resume');
  $('btn-pause-restart').textContent = t.t('restart');
  $('btn-pause-title').textContent = t.t('backTitle');
  $('t-reduce-flash').textContent = t.t('reduceFlash');
  $('t-reduce-shake').textContent = t.t('reduceShake');

  $('t-settle-title').textContent = t.t('settlementTitle');
  $('btn-settle-replay').textContent = t.t('btnReplaySame');
  $('btn-settle-swap').textContent = t.t('btnSwapSide');
  $('btn-export-png').textContent = t.t('btnExportPng');
  $('btn-copy-text').textContent = t.t('btnCopyText');
  $('btn-share-replay').textContent = t.t(location.protocol === 'file:' ? 'btnCopyReplayCode' : 'btnShareReplay');
  $('btn-export-replay').textContent = t.t('btnExportReplay');
  $('btn-copy-event-log').textContent = t.t('btnCopyEventLog');
  $('t-battles-title').textContent = t.t('battlesTitle');
  $('t-battles-sub').textContent = t.t('battlesSub', { n: REPLAY_MAX_SAVED });
  $('btn-toggle-import').querySelector('span').textContent = t.t('vaultImport');
  $('inp-import-code').setAttribute('aria-label', t.t('importPlaceholder'));
  $('btn-import-file').textContent = t.t('btnImportFile');
  $('inp-import-code').placeholder = t.t('importPlaceholder');
  $('btn-import-code').textContent = t.t('btnImportPlay');
  $('btn-tutorial').textContent = t.t('btnTutorial');
  $('btn-onboarding').textContent = t.t('btnOnboarding');
  $('btn-pause-tutorial').textContent = t.t('btnPauseTutorial');
  const touch = platform.getViewport().isTouch;
  $('guide-start').classList.toggle('mouse', !touch);
  $('guide-start').textContent = t.t(touch ? 'guideFinger' : 'guideHold');
  $('guide-end').textContent = t.t('guideRelease');
  $('btn-guide-again').textContent = t.t('guideAgain');
  $('btn-guide-skip').textContent = t.t('guideSkip');
  $('btn-pause-onboarding').textContent = t.t('btnPauseOnboarding');
  if (app.tutOpen) renderManualPage();
  if (app.obOpen) renderLiveOnboardingBeat(app.obStep, app.obBattle, t.lang, app.obSkipped);
  updateLiveGuideDom();
  $('btn-coach-same-seed').textContent = t.t('btnCoachSameSeed');
  $('btn-rep-challenge').textContent = t.t('btnRepChallenge');
  $('btn-rep-share').textContent = t.t('btnRepShare');
  $('btn-rep-follow').textContent = t.t('repFollow');
  $('btn-rep-exit').textContent = t.t('repExit');
  updateMyBattlesBadge();
  $('btn-snap-full').textContent = t.t('pivotalFull');
  $('btn-snap-esc').textContent = t.t('pivotalFirstEscape');
  $('btn-snap-chain').textContent = t.t('pivotalMaxKill');

  if (app.challengeInfo) {
    const b = $('challenge-banner');
    const { seed, score, side } = app.challengeInfo;
    b.textContent = t.t('challengeBanner', { seed, score, side: t.t(side === 'fleet' ? 'playFleet' : 'playDroplet') });
    b.classList.remove('hidden');
  }
  if (app.screen === 'playing' || app.screen === 'paused') buildActionDock();
  if (app.screen === 'settlement' && currentReport().summary) populateSettlementUI();
  if (app.dailyModal.open) {
    syncDailyModalChrome();
    renderCurrentDailyBoard();
  }
  syncPipControlsUI();
}

function startNewMatch(side = app.playerSide, skipIntro = false, rollFreshSeed = false, fromTitle = false) {
  if (app.obActive) return startLiveOnboarding(app.playerSide);
  if (app.archivedReport) app.dailyMatchKey = null;
  app.archivedReport = null;
  audio.unlock();
  closeDailyModal();
  app.replayPlayer.active = false;
  app.replayPlayer.record = null;
  app.dailySubmitted = false;
  app.playerSide = side;
  if (rollFreshSeed && !app.challengeInfo) {
    if (app.dailyMatchKey) {
      app.seed = dailySeedCode(app.dailyMatchKey);
    } else {
      app.seed = randomSeedCode();
    }
  } else {
    app.seed = (app.seed || randomSeedCode()).trim().toUpperCase();
    const todayKey = utcDateKey(getDailyNowMs());
    if (app.seed === dailySeedCode(todayKey)) {
      app.dailyMatchKey = todayKey;
    } else if (app.dailyMatchKey && app.seed !== dailySeedCode(app.dailyMatchKey)) {
      app.dailyMatchKey = null;
    }
  }
  const ordinary = !app.dailyMatchKey && !app.challengeInfo && app.seed !== 'TUT-01' && (!fromTitle || rollFreshSeed);
  $('btn-guide-again').classList.toggle('hidden', !ordinary);
  setFirstGuide(null);
  app.difficulty = 'normal'; // V2.9 One True Standard Mode (unified global leaderboard & comparison scale!)
  app.fleetMobileMode = 'select';
  app.uiState.previewBox = null;
  app.uiState.fleetDrag = null;
  app.uiState.fleetBreakoutPreview = null;
  app.summary = null;
  app.careerResult = null;
  app.moments = {};
  app.clipRecorder = new ClipCheckpoints();
  app.checkpoints = [];
  app.clips = [];
  app.lastSavedRecord = null;
  app.activeSnapshot = null;

  app.world = createWorld({
    seed: app.seed,
    playerSide: app.playerSide,
    difficulty: app.difficulty,
  });
  app.recorder = createReplayRecorder({
    seed: app.seed,
    playerSide: app.playerSide,
    difficulty: app.difficulty,
  });

  if (app.playerSide === 'fleet') {
    const qId = app.world.heroMap.quantum;
    const sqId = qId !== undefined ? app.world.ships[qId].squadId : 0;
    app.world.fleetState.selectedSquadIds = [sqId];
    app.world.fleetState.selectedShipCount = app.world.squads[sqId]?.aliveCount || 50;
  }

  fx.clear();
  camera.resetForWorld(app.world);

  $('title-overlay').classList.add('hidden');
  $('pause-overlay').classList.add('hidden');
  $('settlement-overlay').classList.add('hidden');
  $('battles-overlay').classList.add('hidden');
  $('replay-dock').classList.add('hidden');
  $('action-dock').classList.remove('hidden');

  if (skipIntro) {
    enterPlayingState();
  } else {
    app.screen = 'intro';
    const quote = nextOpeningQuote(side);
    $('intro-quote').textContent = '“' + quote[t.lang].replaceAll('“', '‘').replaceAll('”', '’') + '”';
    $('intro-author').textContent = (t.lang === 'zh' ? '—— ' : '— ') + (quote.by || quoteSource)[t.lang];
    const touch = platform.getViewport().isTouch;
    $('btn-skip-intro').textContent = t.t(touch ? 'tapIntro' : 'skipIntro');
    $('intro-overlay').classList.remove('hidden');
    $('hud').classList.add('hidden');
    $('btn-skip-intro').focus({ preventScroll: true });
  }
}

function enterPlayingState() {
  app.screen = 'playing';
  if (!app.obOpen && app.seed !== 'TUT-01') {
    const mode = app.dailyMatchKey ? 'daily' : app.challengeInfo ? 'challenge' : 'custom';
    sendGameplayMetric({
      event: 'match_start',
      visit: acquisition.start(app.playerSide),
      side: app.playerSide,
      mode,
      lang: t.lang,
      mobile: window.innerWidth <= 680,
    });
  }

  $('intro-overlay').classList.add('hidden');
  $('hud').classList.remove('hidden');
  renderer.pipInit = false;
  buildActionDock();
  syncPipControlsUI();
  updateHudDom();
  updateLiveGuideDom();
}

function getTargetSquadIds() {
  const sel = app.world.fleetState.selectedSquadIds.filter((id) => app.world.squads[id]?.aliveCount > 0);
  if (sel.length > 0) return sel;
  let bestId = -1;
  let maxD = -1;
  for (const sq of app.world.squads) {
    if (sq.aliveCount === 0 || sq.deepSeaSyncing || sq.readyCount > 0) continue;
    const d = Math.hypot(sq.cx - app.world.droplet.x, sq.cy - app.world.droplet.y);
    if (d > maxD) { maxD = d; bestId = sq.id; }
  }
  return bestId >= 0 ? [bestId] : [];
}

function buildActionDock() {
  const dock = $('action-dock');
  dock.innerHTML = '';
  if (!app.world) return;
  $('energy-bar-wrap').classList.remove('hidden');

  const addBtn = (id, text, sub, code) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = 'act-btn';
    const keyMatch = /\s*\(([^)]+)\)\s*$/.exec(text);
    const key = keyMatch ? keyMatch[1] : '';
    const name = keyMatch ? text.slice(0, keyMatch.index) : text;
    const isSpace = key === 'Space';
    const keyLabel = isSpace ? (t.lang === 'en' ? 'SPACE' : '空格') : key;
    b.innerHTML = `<span class="${isSpace ? 'k k-space' : 'k'}">${escapeHtml(keyLabel)}</span><span class="n">${escapeHtml(name)}</span><span class="sub">${sub}</span>`;
    b.title = text;
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audio.unlock();
      trySkill(code);
    });
    dock.appendChild(b);
  };

  let tickCosts;
  if (app.playerSide === 'droplet') {
    const cfg = app.world.cfg;
    addBtn('act-snap', t.t('btnSnap'), `${cfg.skillCostSnap} ϟ`, 'S');
    addBtn('act-dragon', t.t('btnDragon'), `${cfg.skillCostDragon} ϟ`, 'D');
    addBtn('act-flare', t.t('btnFlare'), `${cfg.skillCostFlare} ϟ`, 'F');
    tickCosts = [cfg.skillCostFlare, cfg.skillCostSnap, cfg.skillCostDragon];
  } else {
    // V4.4 Zero-Overlap 3-Skill Triangle: Q EM Brake (30ϟ) | E Overpressure (35ϟ) | Space Kamikaze Cloud (50ϟ · 14s CD)!
    addBtn('act-fleet-pin', t.t('btnFleetFocusPin'), '30 ϟ', 'H');
    addBtn('act-fleet-overpress', t.t('btnFleetOverpress'), '35 ϟ', 'R');
    addBtn('act-fleet-cage', t.t('btnFleetCloudCage'), '50 ϟ', 'Z');
    tickCosts = [30, 35, 50];
  }
  document.querySelectorAll('#energy-bar-wrap .energy-tick').forEach((tick, i) => {
    const cost = tickCosts[i] ?? 0;
    tick.style.left = `${cost}%`;
    tick.dataset.cost = String(cost);
  });
}

function setSkillBtnState(el, state, subText, meterPct = 0, barPct = 0) {
  if (!el) return;
  const isReady = state === 'ready';
  const prevReady = el._prevSkillReady;
  el.classList.toggle('active', state === 'active');
  el.classList.toggle('ready', isReady);
  el.classList.toggle('cooling', state === 'cooling');
  el.classList.toggle('no-energy', state === 'no-energy');
  el.classList.toggle('blocked', state === 'blocked');
  el.classList.toggle('insufficient', state !== 'ready' && state !== 'active');
  el.style.setProperty('--meter', `${Math.max(0, Math.min(100, meterPct)).toFixed(1)}%`);
  el.style.setProperty('--bar', `${Math.max(0, Math.min(100, barPct)).toFixed(1)}%`);
  const subEl = el.querySelector('.sub');
  if (subEl && subEl.textContent !== subText) subEl.textContent = subText;
  if (prevReady === false && isReady && !settings.reducedFx) {
    el.classList.remove('ready-flash');
    void el.offsetWidth;
    el.classList.add('ready-flash');
  } else if (!isReady) {
    el.classList.remove('ready-flash');
  }
  el._prevSkillReady = isReady;
}

function updateEnergyTicks(currentEnergy) {
  document.querySelectorAll('#energy-bar-wrap .energy-tick').forEach((tick) => {
    tick.classList.toggle('reached', currentEnergy >= Number(tick.dataset.cost || 0));
  });
}

function updateHudDom() {
  const w = app.world;
  if (!w || (app.screen !== 'playing' && !app.obOpen)) return;
  const { stats, droplet, fleetState, cfg, playerSide } = w;

  if (app.obMode === 'arrival') updateArrivalClock();
  const elapsedSec = Math.floor(w.tick / 60);
  $('h-time-lbl').textContent = t.t('timeLeft');
  $('h-time-val').textContent = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

  $('h-kills-lbl').textContent = t.t('destroyed');
  $('h-kills-val').innerHTML = `${stats.destroyed}<small>/ ${stats.totalShips}</small>`;
  $('h-esc-lbl').textContent = t.t('escaped');
  $('h-esc-val').textContent = String(stats.escaped);

  if (playerSide === 'droplet') {
    const eNow = Math.floor(droplet.energy);
    $('h-res-lbl').textContent = t.t('energy');
    $('h-res-val').innerHTML = `${eNow}<small>ϟ</small>`;
    $('h-spd-lbl').textContent = t.t('speed');
    const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
    const kmSpd = isSnapping ? 165 : droplet.tier === 2 ? 120 : droplet.tier === 1 ? 65 : 32;
    const mult = isSnapping ? 1.0 : (droplet.activeBox ? droplet.activeBox.speedMult : 1.0) * (droplet.dragonTimer > 0 ? cfg.dragonSpeedMult : 1.0);
    $('h-spd-val').innerHTML = `${Math.round(kmSpd * mult * (droplet.dragonTimer > 0 || isSnapping ? 1.0 : droplet.slowFactor))}<small>km/s</small>`;

    $('energy-bar-lbl').textContent = t.t('energy');
    $('energy-bar-val').textContent = `${eNow} / ${cfg.energyMax} ϟ`;
    $('energy-bar-fill').style.width = `${Math.min(100, (droplet.energy / cfg.energyMax) * 100).toFixed(1)}%`;
    updateEnergyTicks(droplet.energy);

    const bSnap = $('act-snap');
    if (bSnap) {
      if (isSnapping) {
        setSkillBtnState(bSnap, 'active', t.lang === 'en' ? 'PIERCING' : '贯穿中', 0, 100);
      } else if (droplet.energy < cfg.skillCostSnap) {
        setSkillBtnState(bSnap, 'no-energy', `${cfg.skillCostSnap} ϟ`, 0, (droplet.energy / cfg.skillCostSnap) * 100);
      } else {
        setSkillBtnState(bSnap, 'ready', `${cfg.skillCostSnap} ϟ`, 0, 100);
      }
    }
    const bDragon = $('act-dragon');
    if (bDragon) {
      if (droplet.dragonTimer > 0) {
        setSkillBtnState(bDragon, 'active', `${droplet.dragonTimer.toFixed(1)}s`, 0, (droplet.dragonTimer / cfg.dragonDuration) * 100);
      } else if (droplet.dragonCd > 0) {
        const pct = (1 - droplet.dragonCd / cfg.dragonCd) * 100;
        setSkillBtnState(bDragon, 'cooling', `CD ${Math.ceil(droplet.dragonCd)}s`, pct, pct);
      } else if (droplet.energy < cfg.skillCostDragon) {
        setSkillBtnState(bDragon, 'no-energy', `${cfg.skillCostDragon} ϟ`, 0, (droplet.energy / cfg.skillCostDragon) * 100);
      } else {
        setSkillBtnState(bDragon, 'ready', `${cfg.skillCostDragon} ϟ`, 0, 100);
      }
    }
    const bFlare = $('act-flare');
    if (bFlare) {
      if (droplet.flareTimer > 0) {
        setSkillBtnState(bFlare, 'active', `${droplet.flareTimer.toFixed(1)}s`, 0, (droplet.flareTimer / cfg.flareDuration) * 100);
      } else if (droplet.flareCd > 0) {
        const pct = (1 - droplet.flareCd / cfg.flareCd) * 100;
        setSkillBtnState(bFlare, 'cooling', `CD ${Math.ceil(droplet.flareCd)}s`, pct, pct);
      } else if (droplet.energy < cfg.skillCostFlare) {
        setSkillBtnState(bFlare, 'no-energy', `${cfg.skillCostFlare} ϟ`, 0, (droplet.energy / cfg.skillCostFlare) * 100);
      } else {
        setSkillBtnState(bFlare, 'ready', `${cfg.skillCostFlare} ϟ`, 0, 100);
      }
    }
  } else {
    const activeBoxes = getActiveBreakoutBoxes(w);
    const maxSlots = fleetState.endgameClimaxTriggered ? cfg.deepSeaSlots + 1 : cfg.deepSeaSlots;
    const freeSlots = Math.max(0, maxSlots - activeBoxes.length);
    const locked = fleetState.phase === 0;
    const lockRem = Math.max(1, Math.ceil((fleetState.awakeTick - w.tick) / 60));
    const lockPct = locked ? (w.tick / Math.max(1, fleetState.awakeTick)) * 100 : 100;
    const lockTxt = t.lang === 'en' ? `${lockRem}s LOCK` : `${lockRem}s 解锁`;
    const eNow = Math.floor(fleetState.energy || 0);
    const eMax = fleetState.energyMax || 100;

    $('h-res-lbl').textContent = t.t('deepSeaSlots');
    $('h-res-val').textContent = locked ? `${lockRem}s` : `${freeSlots}/${maxSlots}`;
    $('h-spd-lbl').textContent = t.t('commandPower');
    $('h-spd-val').innerHTML = `${eNow}<small>ϟ</small>`;

    $('energy-bar-lbl').textContent = fleetState.endgameClimaxTriggered
      ? (t.lang === 'en' ? `${t.t('commandPower')} · OVERDRIVE` : `${t.t('commandPower')} · 绝境超频`)
      : t.t('commandPower');
    $('energy-bar-val').textContent = `${eNow} / ${eMax} ϟ`;
    $('energy-bar-fill').style.width = `${Math.min(100, (eNow / eMax) * 100).toFixed(1)}%`;
    updateEnergyTicks(fleetState.energy || 0);

    const bPin = $('act-fleet-pin');
    if (bPin) {
      if (locked) {
        setSkillBtnState(bPin, 'blocked', lockTxt, lockPct, 0);
      } else if (droplet.slowTimer > 0.2) {
        setSkillBtnState(bPin, 'active', `${droplet.slowTimer.toFixed(1)}s`, 0, Math.min(100, (droplet.slowTimer / 2.6) * 100));
      } else if (fleetState.pinSkillCd > 0) {
        const pct = (1 - fleetState.pinSkillCd / 8.0) * 100;
        setSkillBtnState(bPin, 'cooling', `CD ${Math.ceil(fleetState.pinSkillCd)}s`, pct, pct);
      } else if (fleetState.energy < 30) {
        setSkillBtnState(bPin, 'no-energy', '30 ϟ', 0, (fleetState.energy / 30) * 100);
      } else {
        setSkillBtnState(bPin, 'ready', '30 ϟ', 0, 100);
      }
    }
    const bOver = $('act-fleet-overpress');
    if (bOver) {
      const hasDS = activeBoxes.length > 0;
      if (locked) {
        setSkillBtnState(bOver, 'blocked', lockTxt, lockPct, 0);
      } else if (fleetState.overpressSkillCd > 0) {
        const pct = (1 - fleetState.overpressSkillCd / 10.0) * 100;
        setSkillBtnState(bOver, 'cooling', `CD ${Math.ceil(fleetState.overpressSkillCd)}s`, pct, pct);
      } else if (fleetState.energy < 35) {
        setSkillBtnState(bOver, 'no-energy', '35 ϟ', 0, (fleetState.energy / 35) * 100);
      } else if (!hasDS) {
        setSkillBtnState(bOver, 'blocked', t.lang === 'en' ? 'NEED BOX' : '需先拉突围框', 0, 0);
      } else {
        setSkillBtnState(bOver, 'ready', '35 ϟ', 0, 100);
      }
    }
    const bCage = $('act-fleet-cage');
    if (bCage) {
      const isActive = Boolean(fleetState.cloudCage);
      if (locked) {
        setSkillBtnState(bCage, 'blocked', lockTxt, lockPct, 0);
      } else if (isActive) {
        const maxT = fleetState.cloudCage.maxTimer || 4.5;
        setSkillBtnState(bCage, 'active', `${fleetState.cloudCage.timer.toFixed(1)}s`, 0, (fleetState.cloudCage.timer / maxT) * 100);
      } else if (fleetState.cageSkillCd > 0) {
        const pct = (1 - fleetState.cageSkillCd / 14.0) * 100;
        setSkillBtnState(bCage, 'cooling', `CD ${Math.ceil(fleetState.cageSkillCd)}s`, pct, pct);
      } else if (fleetState.energy < 50) {
        setSkillBtnState(bCage, 'no-energy', '50 ϟ', 0, (fleetState.energy / 50) * 100);
      } else {
        setSkillBtnState(bCage, 'ready', '50 ϟ', 0, 100);
      }
    }
  }

  const phase = t.t(`phase${fleetState.phase}`);
  $('h-phase').textContent = camera.width < 960 ? phase.split(/\s/, 1)[0] : phase;

  // Real-time Three-Fleet Status Strip (Asian 800 | North American 650 | European 550)
  if (stats.fleets) {
    const compact = camera.width < 1200;
    const fKeys = [
      compact ? 'fleetAsianShort' : 'fleetAsian',
      compact ? 'fleetEuropeanShort' : 'fleetEuropean',
      compact ? 'fleetAmericanShort' : 'fleetAmerican',
    ];
    for (let f = 0; f < 3; f++) {
      const fl = stats.fleets[f];
      const pct = fl.total > 0 ? (fl.alive / fl.total) * 100 : 0;
      const bar = $(`f-bar-${f}`);
      const lbl = $(`f-lbl-${f}`);
      const val = $(`f-val-${f}`);
      const esc = $(`f-esc-${f}`);
      if (bar) bar.style.width = `${pct.toFixed(1)}%`;
      if (lbl) lbl.textContent = t.t(fKeys[f]);
      if (val) val.textContent = camera.width < 1120 ? `${fl.alive}` : `${fl.alive}/${fl.total}`;
      if (esc) esc.textContent = fl.escaped > 0 ? t.t('fleetEscTag', { n: fl.escaped }) : '';
    }
  }

  // Telemetry feed
  const teleEl = $('hud-telemetry');
  const recent = w.telemetryLog.slice(0, 4);
  teleEl.innerHTML = recent.map((item) => {
    return `<div class="tele-item ${item.tone}">${escapeHtml(formatTelemetryText(item))}</div>`;
  }).join('');
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatTelemetryText(item) {
  const vars = item.vars
    ? {
        ...item.vars,
        name: t.lang === 'en' && item.vars.nameEn ? item.vars.nameEn : item.vars.name,
        a: t.lang === 'en' && item.vars.aEn ? item.vars.aEn : item.vars.a,
        b: t.lang === 'en' && item.vars.bEn ? item.vars.bEn : item.vars.b,
      }
    : null;
  return t.t(item.key, vars);
}

function finishMatch(showDeparture) {
  if (app.obActive) return exitTraining();
  setFirstGuide(null);
  app.summary = computeMatchSummary(app.world);
  app.replayAnimTime = 0;
  app.activeSnapshot = null;

  // Auto-save completed battle to local "My Battles" vault!
  if (app.recorder && !app.replayPlayer.active) {
    const rec = finalizeReplayRecord(app.recorder, app.summary, {
      exactTicks: app.world.tick,
      author: t.lang === 'en' ? 'You' : '我',
    });
    app.lastSavedRecord = rec;

    if (app.summary.seedCode !== 'TUT-01') {
      app.clips = battleClips(app.moments, app.summary, rec.exactTicks);
      const mode = app.dailyMatchKey && app.summary.seedCode === dailySeedCode(app.dailyMatchKey)
        ? 'daily'
        : app.challengeInfo
          ? 'challenge'
          : 'custom';
      app.careerResult = recordCareer(platform, app.summary, rec, mode, app.moments);
      renderBestLines(platform, t);
      sendGameplayMetric({
        event: 'match_end',
        visit: acquisition.finish(),
        side: app.summary.playerSide,
        mode,
        rank: app.summary.rank,
        score: app.summary.score,
        destroyed: app.summary.destroyed,
        escaped: app.summary.escaped,
        elapsedSec: app.summary.elapsedSec,
        avgDistKm: app.summary.avgDistPerKill || 0,
        lang: t.lang,
        mobile: window.innerWidth <= 680,
      });
    }
    app.checkpoints = app.clipRecorder.forClips(app.clips);
    app.clipRecorder = null;
    saveBattleRecord(platform, rec, {
      summary: app.summary, clips: app.clips, checkpoints: app.checkpoints, careerResult: app.careerResult, dailyMatchKey: app.dailyMatchKey,
    });
    updateMyBattlesBadge();
  }

  $('hud').classList.add('hidden');
  if (!showDeparture) return enterSettlement();

  app.screen = 'departure';
  app.departure = new DepartureScene(renderer.shipSprites, $('title-art'));
  $('departure-quote').textContent = '“' + closingQuotes.departure[t.lang] + '”';
  $('btn-skip-departure').textContent = t.t('viewReport');
  $('departure-overlay').classList.remove('hidden');
  $('btn-skip-departure').focus({ preventScroll: true });
  drawDeparture(0);
  // Count a skipped scene too, even when persistent storage is unavailable.
  app.departureSeen = true;
  platform.setStorage('dd_departure_seen', true);
}

function drawDeparture(dt) {
  const scene = app.departure;
  scene.elapsed += dt;
  if (scene.elapsed >= DEPARTURE_SECONDS) return finishDeparture();
  scene.draw($('departure-scene'), camera.width, camera.height, titleMotion.matches);
}

function finishDeparture() {
  if (app.screen !== 'departure') return;
  // Dissolve the report over the last shot, without redrawing the frozen battle.
  const layer = $('departure-scene');
  ctx.drawImage(layer, 0, 0, camera.width, camera.height);
  layer.width = layer.height = 0;
  app.departure = null;
  $('departure-overlay').classList.add('hidden');
  enterSettlement();
}

function enterSettlement() {
  app.screen = 'settlement';
  if (!app.archivedReport && app.lastSavedRecord && !app.lastSavedRecord.featured) {
    const saved = loadSavedBattles(platform).some(rec => rec?.id === app.lastSavedRecord.id);
    showToast(saved ? t.t('replaySavedToast') : t.lang === 'en' ? 'Replay not saved. Export it before leaving.' : '录像未能保存，离开前可手动导出。');
  }
  document.querySelectorAll('#settlement-overlay details').forEach((d) => {
    d.open = false;
  });
  setActiveSnapBtn('btn-snap-full');
  $('settlement-overlay').classList.remove('hidden');
  activeEventLogFilter = 'all';
  populateSettlementUI();
  $('settlement-overlay').querySelector('.settlement-card').scrollTop = 0;
  $('event-log-list').scrollTop = 0;
}

function populateSettlementUI() {
  const { summary: s, lastSavedRecord, careerResult, clips, dailyMatchKey } = currentReport();
  $('settlement-overlay').classList.toggle('archived', Boolean(app.archivedReport));
  $('btn-settle-title').textContent = '← ' + t.t(app.archivedReport ? 'btnMyBattles' : 'backTitle');
  $('btn-settle-battles').textContent = t.t(app.archivedReport ? 'backTitle' : 'btnMyBattles');
  const rankMap = s.playerSide === 'droplet' ? t.dict().ranksDroplet : t.dict().ranksFleet;
  const rankInfo = rankMap[s.rank] || rankMap.D;

  const isDailyMatch = Boolean(dailyMatchKey && s.seedCode === dailySeedCode(dailyMatchKey));
  $('settle-seed-badge').textContent = isDailyMatch
    ? `${t.t('dailyBadgePrefix')} · #${s.seedCode}`
    : `#${s.seedCode}`;
  const rankEl = $('settle-rank');
  rankEl.textContent = s.rank;
  rankEl.classList.toggle('r-top', s.rank === 'SSS' || s.rank === 'S');
  rankEl.classList.toggle('r-low', s.rank === 'C' || s.rank === 'D');
  $('settle-rank-title').textContent = rankInfo.title;
  $('settle-score-label').textContent = t.t('statScore');
  $('settle-score').textContent = s.score.toLocaleString();
  renderCareerResult(careerResult, s.playerSide, t, () => app.archivedReport ? returnToBattles(true) : openBattlesModal('settlement', true));
  renderMoments(clips, t, playMoment);
  $('settle-quote').textContent = rankInfo.quote;
  // Empty hulls that crossed the ring cannot carry on the fleet.
  const fleetLost = s.escaped === 0 && s.destroyed + s.overGEscaped === s.totalShips;
  $('settle-fleet-lost').textContent = fleetLost ? closingQuotes.fleetLost[t.lang] : '';
  $('settle-silence').textContent = closingQuotes.silence[t.lang];

  $('settle-history').textContent = reportComparison(s, t);
  $('settle-stats').innerHTML = reportStats(s, t).map(({ label, value }) =>
    `<div class="stat-box"><div class="k">${escapeHtml(label)}</div><div class="v mono">${escapeHtml(value)}</div></div>`
  ).join('');
  $('settle-enemy-line').textContent = s.playerSide === 'fleet'
    ? t.t('statEnemy', { chain: s.maxChain, cuts: s.spearCuts }) : '';

  $('settle-casualty').textContent = s.playerSide === 'droplet'
    ? t.t('casualtyNoteDroplet', { n: s.vaporizedCrew.toLocaleString() })
    : t.t('casualtyNoteFleet', { n: s.rescuedCrew.toLocaleString() });

  const overGEl = $('settle-overg-line');
  if (overGEl) {
    if (s.overGEscaped > 0) {
      overGEl.textContent = t.t('overGSettlementNote', {
        n: s.overGEscaped,
        crew: (s.overGEscaped * 500).toLocaleString(),
      });
      overGEl.classList.remove('hidden');
    } else {
      overGEl.classList.add('hidden');
    }
  }

  const distEl = $('settle-dist-line');
  distEl.textContent = '';
  if (s.totalDistance) {
    distEl.textContent = s.playerSide === 'droplet'
      ? t.t('distLineDroplet', { d: s.totalDistance.toLocaleString(), avg: s.avgDistPerKill, bonus: s.distanceBonus || 0 })
      : t.t('distLineFleet', { d: s.totalDistance.toLocaleString(), avg: s.avgDistPerKill });
  }

  const flEl = $('settle-fleets-line');
  if (flEl && s.fleetBreakdown) {
    const a = s.fleetBreakdown[0];
    const e = s.fleetBreakdown[1];
    const na = s.fleetBreakdown[2];
    flEl.textContent = `${t.t('fleetAsian')} ${a.destroyed}/${a.total}(${t.t('fleetEscTag', { n: a.escaped })}) · ${t.t('fleetAmerican')} ${na.destroyed}/${na.total}(${t.t('fleetEscTag', { n: na.escaped })}) · ${t.t('fleetEuropean')} ${e.destroyed}/${e.total}(${t.t('fleetEscTag', { n: e.escaped })})`;
  }
  const hasRec = Boolean(lastSavedRecord);
  const replayButton = $('btn-watch-this-replay');
  replayButton.disabled = !hasRec;
  replayButton.textContent = t.t(hasRec ? 'btnWatchReplay' : 'noMatchReplay');
  $('btn-share-replay').classList.toggle('hidden', !hasRec);
  $('btn-export-replay').classList.toggle('hidden', !hasRec);
  renderEventLogPanel();

  // Personalized Post-Match AI Coach Diagnosis & Learning Prompts!
  const coachCard = $('coach-card');
  if (coachCard) {
    const needsHelp = s.rank === 'B' || s.rank === 'C' || s.rank === 'D';
    coachCard.classList.toggle('highlight', needsHelp);
    $('coach-card-title').textContent = t.t(needsHelp ? 'coachTitleHelp' : 'coachTitlePro');
    let diag = '';
    if (s.playerSide === 'droplet') {
      if (!needsHelp) {
        diag = t.t('coachDiagDropletPro');
      } else if (s.spearCuts < 3 && s.escaped > 40) {
        diag = t.t('coachDiagDropletLowSpear', { sp: s.spearCuts, e: s.escaped });
      } else if (s.sBoxes < 5) {
        diag = t.t('coachDiagDropletLowS', { s: s.sBoxes, e: s.escaped });
      } else {
        diag = t.t('coachDiagDropletLowDS', { e: s.escaped });
      }
    } else {
      diag = needsHelp ? t.t('coachDiagFleetLow', { e: s.escaped }) : t.t('coachDiagFleetPro');
    }
    $('coach-card-diag').textContent = diag;
  }

  $('btn-snap-esc').classList.toggle('hidden', !s.replay.pivotalFirstEscape);
  $('btn-snap-chain').classList.toggle('hidden', !s.replay.pivotalMaxChain);

  const dailyBar = $('daily-submit-bar');
  const canSubmitDaily =
    !app.archivedReport &&
    isDailyOnlineEnabled() &&
    Boolean(dailyMatchKey) &&
    Boolean(lastSavedRecord) &&
    !app.replayPlayer.active &&
    s.seedCode === dailySeedCode(dailyMatchKey) &&
    (lastSavedRecord.actions?.length || 0) > 0;
  dailyBar.classList.toggle('hidden', !canSubmitDaily);
  if (canSubmitDaily) {
    $('daily-submit-seed').textContent = `${dailyMatchKey} UTC · #${s.seedCode}`;
    if (!app.dailySubmitted) {
      $('daily-submit-form').classList.remove('hidden');
      const statusEl = $('daily-submit-status');
      statusEl.classList.add('hidden');
      statusEl.classList.remove('ok', 'err');
      statusEl.textContent = '';
      $('btn-daily-open-board').classList.add('hidden');
      const nickInput = $('inp-daily-nick');
      if (!nickInput.value) nickInput.value = getOrCreateDailyNickname(platform);
      const subBtn = $('btn-daily-submit');
      subBtn.disabled = false;
      subBtn.textContent = t.t('dailySubmitBtn');
      ensureDailyTurnstileRendered();
    }
  }
}

// =========================================================================
// Unified 3A Input (100% Unified Across BOTH Droplet & Human Fleet!):
// PC: Right-Drag/Right-Click = Box / Quick Action (+0.28x Slow-Mo); Left-Drag / Middle-Drag / Arrows = Pan Map!
// Mobile: 1-Finger Drag/Tap = Box / Quick Action; 2-Finger Pinch/Pan = Zoom & Pan!
// =========================================================================
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (app.screen !== 'playing' || !app.world) return;

  if (e.pointerType === 'touch') {
    app.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (app.activeTouches.size >= 2) {
      // Switch smoothly into 2-finger pinch zoom & map pan (cancel any in-progress box drag)
      app.pointer.down = false;
      app.uiState.previewBox = null;
      app.uiState.fleetDrag = null;
      app.uiState.fleetBreakoutPreview = null;
      const pts = [...app.activeTouches.values()];
      app.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      app.lastPinchCenter = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      return;
    }
  }

  // Warcraft III-Style RTS Minimap Interaction (Left-Click/Drag Pan Camera; Right-Click Direct Strike/Scatter!)
  if (renderer.hitTestMinimap(e.clientX, e.clientY, camera, app.uiState)) {
    const mWorld = renderer.minimapScreenToWorld(e.clientX, e.clientY, camera, app.world);
    if (app.obActive && e.button === 2) return;
    if (e.button === 2 && !app.replayPlayer.active) {
      if (app.playerSide === 'droplet') {
        tapSelection('Q', mWorld.x, mWorld.y);
        renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
      } else if (app.world.fleetState.phase > 0) {
        tapSelection('O', mWorld.x - 135, mWorld.y - 115, mWorld.x + 135, mWorld.y + 115);
        renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
      }
      return;
    }
    app.pointer.down = true;
    app.pointer.minimapPan = true;
    if (app.obActive && e.buttons) canvas.setPointerCapture(e.pointerId);
    onLessonCameraMove();
    app.pointer.button = e.button;
    app.pointer.isTouch = e.pointerType === 'touch';
    camera.panToWorld(mWorld.x, mWorld.y, true);
    if (app.replayPlayer.active) app.replayPlayer.followDroplet = false;
    canvas.style.cursor = 'crosshair';
    return;
  }

  const wPos = camera.screenToWorld(e.clientX, e.clientY);
  const isTouch = e.pointerType === 'touch';
  // Camera controls remain live when the simulation is waiting for a lesson action.
  const pan = !isTouch && (e.button === 0 || e.button === 1);
  if (app.obActive && !pan && (app.obMode !== 'practice' || !app.obStep.box)) return;
  if (app.obActive && e.buttons) canvas.setPointerCapture(e.pointerId);
  app.pointer.down = true;
  app.pointer.minimapPan = false;
  app.pointer.button = e.button;
  app.pointer.isTouch = isTouch;
  app.pointer.startX = e.clientX;
  app.pointer.startY = e.clientY;
  app.pointer.lastX = e.clientX;
  app.pointer.lastY = e.clientY;
  app.pointer.worldStart = wPos;
  app.pointer.worldCurr = wPos;
  app.pointer.panning = false;
  app.pointer.shiftKey = Boolean(e.shiftKey);

  // During War Replay, dragging freely pans the cinema camera without altering recorded commands!
  if (app.replayPlayer.active) {
    app.pointer.panning = true;
    app.replayPlayer.followDroplet = false;
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (app.playerSide === 'droplet') {
    const isAttackAction = isTouch || e.button === 2;
    if (isAttackAction) {
      app.uiState.previewIsQueue = Boolean(e.shiftKey);
      app.uiState.previewBox = evaluateKillBox(app.world, wPos.x - 40, wPos.y - 40, wPos.x + 40, wPos.y + 40, 26);
    } else if (e.button === 0 || e.button === 1) {
      app.pointer.panning = true;
      canvas.style.cursor = 'grabbing';
    }
  } else {
    // V4.5 Unified 3A Controls (100% identical to Droplet!): Right-Drag / 1-Finger Drag = Deep-Sea Breakout Box; Left-Drag / Middle-Drag = Pan Map!
    const isBoxAction = isTouch || e.button === 2;
    if (isBoxAction) {
      if (app.world.fleetState.phase > 0) {
        app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, wPos.x - 45, wPos.y - 45, wPos.x + 45, wPos.y + 45);
      }
    } else if (e.button === 0 || e.button === 1) {
      app.pointer.panning = true;
      canvas.style.cursor = 'grabbing';
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (app.screen !== 'playing' || !app.world) return;

  if (e.pointerType === 'touch' && app.activeTouches.has(e.pointerId)) {
    app.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (app.activeTouches.size >= 2) {
      const pts = [...app.activeTouches.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      if (app.lastPinchDist > 10 && dist > 10) {
        const previous = camera.targetZoom;
        camera.zoomBy(dist / app.lastPinchDist);
        if (camera.targetZoom !== previous) onLessonCameraMove('zoom');
      }
      if (app.lastPinchCenter) {
        if (center.x !== app.lastPinchCenter.x || center.y !== app.lastPinchCenter.y) onLessonCameraMove('pan');
        camera.panByScreenDelta(center.x - app.lastPinchCenter.x, center.y - app.lastPinchCenter.y);
      }
      app.lastPinchDist = dist;
      app.lastPinchCenter = center;
      return;
    }
  }

  if (!app.pointer.down) return;
  if (app.pointer.minimapPan) {
    const mWorld = renderer.minimapScreenToWorld(e.clientX, e.clientY, camera, app.world);
    camera.panToWorld(mWorld.x, mWorld.y, true);
    return;
  }
  const dx = e.clientX - app.pointer.lastX;
  const dy = e.clientY - app.pointer.lastY;
  app.pointer.lastX = e.clientX;
  app.pointer.lastY = e.clientY;

  if (app.pointer.panning) {
    if (dx || dy) onLessonCameraMove('pan');
    camera.panByScreenDelta(dx, dy);
    return;
  }

  const wPos = camera.screenToWorld(e.clientX, e.clientY);
  app.pointer.worldCurr = wPos;

  if (app.playerSide === 'droplet' && (app.pointer.isTouch || app.pointer.button === 2)) {
    const ws = app.pointer.worldStart;
    app.pointer.shiftKey = Boolean(e.shiftKey);
    app.uiState.previewIsQueue = app.pointer.shiftKey;
    app.uiState.previewBox = evaluateKillBox(app.world, ws.x, ws.y, wPos.x, wPos.y, 28);
  } else if (app.playerSide === 'fleet' && app.uiState.fleetBreakoutPreview) {
    const ws = app.pointer.worldStart;
    const coords = [ws.x, ws.y, wPos.x, wPos.y];
    const drag = app.obActive ? snapTrainingDrag(app.obBattle.targets, camera.zoom, coords.map(Math.round)) : coords;
    app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, ...drag);
  }
});

function handlePointerEnd(e) {
  if (e.pointerType === 'touch') {
    app.activeTouches.delete(e.pointerId);
    if (app.activeTouches.size < 2) {
      app.lastPinchDist = 0;
      app.lastPinchCenter = null;
    }
  }
  if (!app.pointer.down) return;
  if (app.pointer.minimapPan) {
    app.pointer.down = false;
    app.pointer.minimapPan = false;
    canvas.style.cursor = 'default';
    return;
  }
  const screenDrag = Math.hypot(e.clientX - app.pointer.startX, e.clientY - app.pointer.startY);
  const ws = app.pointer.worldStart;
  const we = camera.screenToWorld(e.clientX, e.clientY);
  const btn = app.pointer.button;
  const isTouch = app.pointer.isTouch;
  const wasPanning = app.pointer.panning;
  const isQueue = Boolean(e.shiftKey || app.pointer.shiftKey);
  app.pointer.down = false;
  app.pointer.panning = false;
  app.pointer.shiftKey = false;
  canvas.style.cursor = 'default';

  if (e.type === 'pointercancel' || app.screen !== 'playing' || !app.world || app.replayPlayer.active) {
    app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
    return;
  }
  if (app.obActive && !wasPanning && screenDrag < 18) {
    app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
    guideFeedback({ key: 'trainDrag' });
    return;
  }
  if (wasPanning) {
    const guide = app.guide;
    if (guide && !guide.boxed && (guide.side === 'droplet' || app.world.fleetState.phase) && btn === 0 && screenDrag >= 18 && ++guide.pans === 2) {
      guide.touch = false;
      guide.hint('guidePan', app.world.tick);
    }
    return;
  }

  if (app.playerSide === 'droplet') {
    app.uiState.previewBox = null;
    app.uiState.previewIsQueue = false;
    if (isTouch || btn === 2) {
      if (screenDrag < 18) {
        // Right-click / tap -> surgical intercept attack command (or Shift+Click queue!)
        if (isQueue) tapSelection('N', we.x - 145, we.y - 145, we.x + 145, we.y + 145);
        else tapSelection('Q', we.x, we.y);
      } else {
        dragBox(isQueue ? 'N' : 'B', ws, we);
      }
    }
  } else if (app.uiState.fleetBreakoutPreview) {
    app.uiState.fleetBreakoutPreview = null;
    if (isTouch || btn === 2) {
      if (screenDrag < 18) {
        // Quick Right-Click / Tap = instant compact S-grade Breakout Box around cursor!
        tapSelection('O', we.x - 135, we.y - 115, we.x + 135, we.y + 115);
      } else {
        dragBox('O', ws, we);
      }
    }
  }
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);

function zoomWithWheel(e) {
  if (!e.deltaY) return;
  if (app.screen === 'title') {
    const menu = e.currentTarget;
    if (!app.world || e.ctrlKey || e.metaKey) return;
    // Short windows may need native scrolling to reach the menu controls.
    if (menu.scrollHeight > menu.clientHeight && e.target.closest('main, header, footer')) return;
  } else if (app.screen !== 'playing') {
    return;
  }
  e.preventDefault();
  const previous = camera.targetZoom;
  camera.zoomBy(e.deltaY > 0 ? 0.90 : 1.11);
  if (camera.targetZoom !== previous) onLessonCameraMove('zoom');
  if (app.screen === 'title' && titleMotion.matches) lastTitleFrame = -Infinity;
}

canvas.addEventListener('wheel', zoomWithWheel, { passive: false });
$('title-overlay').addEventListener('wheel', zoomWithWheel, { passive: false });

window.addEventListener('keydown', (e) => {
  if ($('mix-dialog').open) return;
  if (aboutPage.opened) {
    if (e.code === 'Escape' && !e.isComposing) aboutPage.close();
    return;
  }
  if (app.tutOpen) {
    if (e.code === 'Escape' && !e.isComposing) closeTutorialModal();
    return;
  }
  if (e.target?.tagName === 'TEXTAREA' && (e.code !== 'Escape' || e.isComposing)) return;
  if (e.target === $('inp-import-code') && e.code === 'Escape' && !e.isComposing) {
    setImportOpen(false);
    $('btn-toggle-import').focus();
    return;
  }
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (app.screen === 'departure') {
    if (['Space', 'Enter', 'Escape', 'KeyR'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat && !e.isComposing) {
        finishDeparture();
        if (e.code === 'KeyR') startNewMatch(app.playerSide, true, true);
      }
    }
    return;
  }
  if (app.screen === 'intro') {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat && !e.isComposing) {
        if (e.code === 'Space') app.keysDown.add('Space');
        enterPlayingState();
      }
    }
    return;
  }
  // A held confirmation key must not cast a skill before the player releases it.
  if (e.code === 'Space' && e.repeat && app.keysDown.has('Space')) {
    e.preventDefault();
    return;
  }
  if (app.dailyModal.open || !$('battles-overlay').classList.contains('hidden')) {
    if (e.code === 'Escape' && !e.repeat && !e.isComposing) {
      if (app.dailyModal.open) closeDailyModal();
      else closeBattlesModal();
    }
    return;
  }
  if (app.screen === 'settlement') {
    if (e.isComposing || e.repeat) return;
    if (e.code === 'Escape') backFromReport();
    else if (e.code === 'KeyR') startNewMatch(app.playerSide, true, true);
    return;
  }
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    app.keysDown.add(e.code);
    e.preventDefault();
  }
  if (e.code === 'KeyR' && !app.tutOpen && (app.screen === 'playing' || app.screen === 'paused')) {
    startNewMatch(app.playerSide, true, true);
    return;
  }
  if (e.code === 'Escape') {
    if (app.replayPlayer.active && app.replayPlayer.clip && app.screen === 'playing') return exitReplayPlayback();
    if (app.obActive && $('pause-overlay').classList.contains('hidden')) { exitTraining(); return; }
    if (app.screen === 'playing') openPauseMenu();
    else if (app.screen === 'paused') { app.screen = 'playing'; $('pause-overlay').classList.add('hidden'); }
    return;
  }
  if (app.screen !== 'playing' || !app.world) return;

  if (app.obActive && !app.obStep.code) {
    if (e.code === 'KeyV' && app.obStep.id !== 'optics') return;
    if (e.code === 'KeyM' && app.obStep.id !== 'map') return;
  }
  if (e.code === 'KeyV') {
    app.uiState.pipBoost = !app.uiState.pipBoost;
    if (!app.uiState.pipOpen) app.uiState.pipOpen = true;
    syncPipControlsUI();
    return;
  }
  if (e.code === 'KeyM') {
    app.uiState.minimapOpen = !app.uiState.minimapOpen;
    syncMinimapControlsUI();
    return;
  }

  if (app.replayPlayer.active) {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) $('btn-rep-play').click();
    }
    return;
  }

  const human = app.playerSide === 'fleet';
  if (e.code === 'KeyQ') trySkill(human ? 'H' : 'S');
  else if (e.code === 'KeyE') trySkill(human ? 'R' : 'F');
  else if (e.code === 'Space') {
    e.preventDefault();
    trySkill(human ? 'Z' : 'D');
  }
});

window.addEventListener('keyup', (e) => {
  app.keysDown.delete(e.code);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.suspend();
    if (app.screen === 'playing') openPauseMenu(false);
  } else {
    audio.resume();
  }
});
window.addEventListener('blur', () => {
  audio.suspend();
});
window.addEventListener('focus', () => {
  if (!document.hidden) audio.resume();
});

// Browsers may block the first sound until a physical gesture, especially on touch.
function enableSound() {
  if (!settings.muted) audio.unlock();
  if (audio.ctx?.state === 'running') {
    for (const type of ['pointerdown', 'pointerup', 'keydown']) document.removeEventListener(type, enableSound, true);
  }
}
for (const type of ['pointerdown', 'pointerup', 'keydown']) document.addEventListener(type, enableSound, true);

// UI Button Bindings
function toggleLanguage() {
  t.setLang(t.lang === 'zh' ? 'en' : 'zh');
  platform.setStorage('dd_lang', t.lang);
  applyI18n();
  trackUiAction('lang_toggle');
}
$('btn-lang').addEventListener('click', toggleLanguage);
$('btn-about-lang').addEventListener('click', toggleLanguage);
$('btn-audio').addEventListener('click', toggleAudioMute);
$('btn-hud-audio').addEventListener('click', toggleAudioMute);
$('btn-pause-audio').addEventListener('click', toggleAudioMute);
$('btn-about').addEventListener('click', () => {
  trackUiAction('about_open');
  aboutPage.open();
});
$('btn-about-audio').addEventListener('click', () => {
  if (audio.levels.music) toggleAudioMute();
  else mixer.open();
});
$('btn-github').addEventListener('click', () => trackUiAction('github_click'));

$('btn-start-droplet').addEventListener('click', () => {
  const roll = !app.urlSeedLocked;
  app.urlSeedLocked = false;
  app.dailyMatchKey = null;
  startNewMatch('droplet', false, roll, true);
});
$('btn-start-fleet').addEventListener('click', () => {
  const roll = !app.urlSeedLocked;
  app.urlSeedLocked = false;
  app.dailyMatchKey = null;
  startNewMatch('fleet', false, roll, true);
});
$('btn-skip-departure').addEventListener('click', finishDeparture);
$('intro-overlay').addEventListener('click', () => { if (app.screen === 'intro') enterPlayingState(); });
$('btn-hud-tutorial').addEventListener('click', () => openTutorialModal(app.playerSide === 'fleet' ? 'skills' : 'overview'));
$('btn-hud-restart').addEventListener('click', () => {
  trackUiAction('match_restart');
  startNewMatch(app.playerSide, true, true);
});
$('btn-hud-pause').addEventListener('click', () => openPauseMenu());
function openPausedManual(tab) {
  $('pause-overlay').classList.add('hidden');
  app.tutOpener = tab === 'tips' ? 'btn-pause-tips' : 'btn-pause-tutorial';
  app.modalPrevScreen = 'pauseMenu';
  openTutorialModal(tab);
}
$('btn-pause-tutorial').addEventListener('click', () => openPausedManual('overview'));
$('btn-pause-tips').addEventListener('click', () => openPausedManual('tips'));
$('btn-guide-skip').addEventListener('click', () => setFirstGuide(null));
$('btn-guide-again').addEventListener('click', () => {
  setFirstGuide(new FirstGuide(app.playerSide, platform.getViewport().isTouch));
  $('btn-resume').click();
});
$('btn-pause-onboarding').addEventListener('click', () => {
  $('pause-overlay').classList.add('hidden');
  startLiveOnboarding(app.playerSide);
});
$('btn-tutorial').addEventListener('click', () => openTutorialModal('overview'));
$('btn-onboarding').addEventListener('click', () => startLiveOnboarding('droplet'));
$('btn-close-tut').addEventListener('click', () => closeTutorialModal(false));
$('btn-tut-close-foot').addEventListener('click', () => closeTutorialModal(false));
$('btn-tut-launch-ob').addEventListener('click', () => {
  closeTutorialModal(true);
  startLiveOnboarding(app.tutTab === 'tips' ? app.tutSide : app.playerSide);
});
$('tutorial-overlay').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (!btn || !btn.dataset.tab) return;
  app.tutTab = btn.dataset.tab;
  renderManualPage(btn.dataset.term);
  if (btn.dataset.term) $('tut-tabs').querySelector('.active').focus({ preventScroll: true });
});
$('btn-ob-droplet').addEventListener('click', () => startLiveOnboarding('droplet'));
$('btn-ob-fleet').addEventListener('click', () => startLiveOnboarding('fleet'));
$('btn-ob-skip').addEventListener('click', playAfterTraining);
$('btn-ob-home').addEventListener('click', exitTraining);
$('btn-ob-cta').addEventListener('click', beginOnboardingPractice);
$('btn-ob-continue-match').addEventListener('click', playAfterTraining);
$('btn-ob-play-fleet').addEventListener('click', () => {
  const otherSide = app.playerSide === 'fleet' ? 'droplet' : 'fleet';
  startLiveOnboarding(app.obBattle.interrupted ? app.playerSide : otherSide);
});
$('btn-ob-open-tut').addEventListener('click', () => {
  exitTraining();
  openTutorialModal('overview');
});
$('btn-lesson-reset').addEventListener('click', () => {
  if (app.obActive && app.screen === 'playing') frameLesson();
});
$('btn-live-guide-next').addEventListener('click', () => {
  if (app.screen !== 'playing') return;
  if (app.obMode === 'tour' || app.obMode === 'review') showLiveOnboardingBeat(app.obStep.index + 1);
  else playLessonOrder(undefined, true);
});
$('btn-tour-skip').addEventListener('click', () => {
  if (app.screen === 'playing' && app.obMode === 'tour') showLiveOnboardingBeat(app.obStep.firstAction);
});
$('btn-live-guide-skip').addEventListener('click', exitTraining);
$('btn-pip-mode').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  app.uiState.pipBoost = !app.uiState.pipBoost;
  syncPipControlsUI();
});
$('btn-pip-toggle').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  app.uiState.pipOpen = !app.uiState.pipOpen;
  syncPipControlsUI();
});
$('btn-minimap-toggle').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  app.uiState.minimapOpen = !app.uiState.minimapOpen;
  syncMinimapControlsUI();
});
$('btn-resume').addEventListener('click', () => { app.screen = 'playing'; $('pause-overlay').classList.add('hidden'); });
$('btn-pause-restart').addEventListener('click', () => { trackUiAction('match_restart'); startNewMatch(app.playerSide, true, true); });
function quitToTitle() {
  app.archivedReport = null;
  app.clipRecorder = null;
  setFirstGuide(null);
  if (app.obActive) { exitTraining(); return; }
  trackUiAction('match_quit');
  acquisition.first.quit();
  app.dailyMatchKey = null;
  app.screen = 'title';
  $('pause-overlay').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('title-overlay').classList.remove('hidden');
  app.world = null;
}
$('btn-pause-title').addEventListener('click', quitToTitle);

$('chk-flash').checked = settings.reduceFlash;
$('chk-shake').checked = settings.reduceShake;
$('chk-flash').addEventListener('change', (e) => { settings.reduceFlash = e.target.checked; platform.setStorage('dd_flash', settings.reduceFlash); });
$('chk-shake').addEventListener('change', (e) => { settings.reduceShake = e.target.checked; platform.setStorage('dd_shake', settings.reduceShake); });

function leaveSettlement() {
  app.archivedReport = null;
  app.checkpoints = [];
  app.screen = 'title';
  app.dailyMatchKey = null;
  app.battlesReturnScreen = 'title';
  app.world = null;
  app.summary = null;
  app.activeSnapshot = null;
  app.recorder = null;
  app.lastSavedRecord = null;
  $('settlement-overlay').classList.add('hidden');
  $('title-overlay').classList.remove('hidden');
  $('btn-start-' + app.playerSide).focus({ preventScroll: true });
}

// Closing a page restores its caller. The top-left action always leaves for the title.
function returnPageToTitle(opener) {
  if (app.screen === 'settlement') leaveSettlement();
  else if (app.replayPlayer.active) {
    app.battlesReturnScreen = 'title';
    $('pause-overlay').classList.add('hidden');
    exitReplayPlayback();
  } else if (app.screen !== 'title') quitToTitle();
  $(opener).focus({ preventScroll: true });
}

$('btn-tut-title').addEventListener('click', () => {
  closeTutorialModal(true);
  app.modalPrevScreen = null;
  returnPageToTitle('btn-tutorial');
});
$('btn-battles-title').addEventListener('click', () => {
  closeBattlesModal();
  returnPageToTitle('btn-my-battles');
});
$('btn-daily-title').addEventListener('click', () => {
  closeDailyModal();
  if (/^#daily(?:=|$)/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  returnPageToTitle('btn-daily-battle');
});

$('btn-settle-title').addEventListener('click', backFromReport);
$('btn-settle-replay').addEventListener('click', () => startNewMatch(app.playerSide, true, true));
$('btn-settle-swap').addEventListener('click', () => startNewMatch(app.playerSide === 'droplet' ? 'fleet' : 'droplet', true, false));
$('btn-copy-event-log').addEventListener('click', async () => {
  const logs = reportEvents(currentReport().summary);
  if (logs.length === 0) return;
  const header = `${t.t('eventLogTitle')} #${currentReport().summary.seedCode}`;
  const lines = logs.map((item) => `[${formatClock(item.tick / 60)}] ${formatTelemetryText(item)}`);
  const ok = await platform.copyText(`${header}\n${lines.join('\n')}`);
  showToast(ok ? t.t('eventLogCopiedToast') : t.t('copyFailed'));
});

let activeEventLogFilter = 'all';

function getEventLogCategory(key) {
  if (key === 'evCollision' || key === 'evShipCollide' || key === 'evShipCollideCloud') return 'collision';
  if (
    key === 'evDeepSeaAlert' ||
    key === 'evAheadFourAlert' ||
    key === 'evEscaped' ||
    key === 'evDecoyLaunched' ||
    key === 'evOverGAheadFour' ||
    key === 'evOverGEscaped' ||
    key === 'evFleetCritEscape' ||
    key === 'evFleetCritDeepSea' ||
    key === 'evFleetOverpress' ||
    key === 'evFleetCritOverpress' ||
    key === 'evFleetForceLaunch'
  ) return 'breakout';
  return 'combat';
}

function renderEventLogPanel() {
  const logs = reportEvents(currentReport().summary);
  $('t-event-log-title').textContent = `${t.t('eventLogTitle')} (${logs.length})`;
  const counts = { all: logs.length, collision: 0, breakout: 0, combat: 0 };
  for (let i = 0; i < logs.length; i++) {
    const cat = getEventLogCategory(logs[i].key);
    if (counts[cat] !== undefined) counts[cat]++;
  }

  const tabs = [
    ['all', 'eventLogFilterAll'],
    ['breakout', 'eventLogFilterBreakout'],
    ['combat', 'eventLogFilterCombat'],
    ['collision', 'eventLogFilterCollide'],
  ];

  const filtersEl = $('event-log-filters');
  filtersEl.innerHTML = tabs
    .map(([id, lblKey]) => {
      const cls = id === activeEventLogFilter ? 'event-filter-btn active' : 'event-filter-btn';
      return `<button class="${cls}" data-ev-filter="${id}">${escapeHtml(t.t(lblKey))} (${counts[id]})</button>`;
    })
    .join('');

  filtersEl.querySelectorAll('[data-ev-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEventLogFilter = btn.getAttribute('data-ev-filter') || 'all';
      renderEventLogPanel();
      $('event-log-list').scrollTop = 0;
    });
  });

  const filtered = activeEventLogFilter === 'all'
    ? logs
    : logs.filter((item) => getEventLogCategory(item.key) === activeEventLogFilter);

  const listEl = $('event-log-list');
  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="battle-empty">${escapeHtml(t.t('eventLogEmpty'))}</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((item) => {
      const tone = item.tone === 'danger' || item.tone === 'warn' || item.tone === 'good' ? item.tone : 'info';
      const ts = formatClock(item.tick / 60);
      const msg = escapeHtml(formatTelemetryText(item));
      return `<div class="event-log-row ${tone}"><span class="event-log-time mono">${ts}</span><span class="event-log-msg">${msg}</span></div>`;
    })
    .join('');
}

function setActiveSnapBtn(activeId) {
  for (const id of ['btn-snap-full', 'btn-snap-esc', 'btn-snap-chain']) {
    const el = $(id);
    if (el) el.classList.toggle('active', id === activeId);
  }
}

$('btn-snap-full').addEventListener('click', () => { app.activeSnapshot = null; app.replayAnimTime = 0; setActiveSnapBtn('btn-snap-full'); });
$('btn-snap-esc').addEventListener('click', () => { app.activeSnapshot = currentReport().summary.replay.pivotalFirstEscape; setActiveSnapBtn('btn-snap-esc'); });
$('btn-snap-chain').addEventListener('click', () => { app.activeSnapshot = currentReport().summary.replay.pivotalMaxChain; setActiveSnapBtn('btn-snap-chain'); });

$('btn-export-png').addEventListener('click', async () => {
  if (!currentReport().summary) return;
  trackUiAction('export_png');
  try {
    const poster = buildSharePosterCanvas(currentReport().summary, t);
    const ok = await platform.shareOrDownloadImage(poster, `doomsday-${currentReport().summary.seedCode}.png`, t.t('title'));
    showToast(t.t(ok ? 'savedToast' : 'exportFailed'));
  } catch {
    showToast(t.t('exportFailed'));
  }
});
$('btn-copy-text').addEventListener('click', async () => {
  if (!currentReport().summary) return;
  trackUiAction('copy_summary');
  const copied = app.archivedReport ? null : acquisition.first.shareAttempt();
  const ok = await platform.copyText(buildShareCopy(currentReport().summary, t));
  if (ok) { acquisition.share(); copied?.(); }
  showToast(ok ? t.t('copiedToast') : t.t('copyFailed'));
});

// =========================================================================
// My Battles Vault ("我的战局") & Live Deterministic Cinema Replay Player
// =========================================================================
function getAllBattles() {
  // Sharing a recording can change its storage order, not its battle date.
  const saved = loadSavedBattles(platform).sort((a, b) => b.createdAt - a.createdAt);
  return [...saved, ...FEATURED_REPLAYS];
}

function updateMyBattlesBadge() {
  const btn = $('btn-my-battles');
  if (!btn) return;
  const total = getAllBattles().length;
  btn.textContent = `${t.t('btnMyBattles')} (${total})`;
}

function formatDateShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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

function announceMilestone(id, date) {
  if (!recordMilestone(platform, id, date)) return '';
  if (!$('battles-overlay').classList.contains('hidden')) {
    renderArchive(platform, t, app.battlesReturnScreen === 'settlement' ? app.careerResult?.earned : []);
  }
  const medal = medals.find(item => item[0] === id);
  return t.lang === 'en' ? 'Achievement unlocked · ' + medal[3] : '解锁成就 · ' + medal[2];
}

function syncArenaHonor(date) {
  const message = announceMilestone('hall', date);
  if (message) showToast(message);
}

function replayCopyResult(ok, success, failure = t.t('copyFailed')) {
  if (!ok) return showToast(failure);
  acquisition.share();
  const award = announceMilestone('signal', Date.now());
  showToast(award ? (t.lang === 'en' ? 'Copied · ' : '已复制 · ') + award : success);
}

async function copyShareShortUrl(shareCode) {
  const url = buildShareShortUrl(shareCode);
  const ok = await platform.copyText(url);
  replayCopyResult(ok, t.t('dailyShareLinkCopied', { url }));
  return ok;
}

async function shareReplayRecord(rec, triggerBtn = null) {
  if (!rec) return;
  // The short-link API requires at least one command. An idle match can still replay by seed.
  if (!isDailyOnlineEnabled() || !rec.actions?.length) {
    const code = encodeReplayToShareCode(rec);
    const isHttp = typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol);
    const text = isHttp ? `${platform.gameShareBase()}#replay=${code}` : code;
    const ok = await platform.copyText(text);
    replayCopyResult(ok, t.t(isHttp ? 'replaySharedToast' : 'replayCodeCopied'));
    return ok;
  }

  if (rec.shareCode) {
    return copyShareShortUrl(rec.shareCode);
  }

  const prevLabel = triggerBtn ? triggerBtn.textContent : '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = t.t('dailySharingLink');
  }
  try {
    const replayDdr1 = encodeReplayToShareCode(rec);
    const res = await shareReplayOnline(platform, {
      replayDdr1,
      nickname: getOrCreateDailyNickname(platform),
    });
    rec.shareCode = res.shareCode;
    if (!rec.featured) {
      saveBattleRecord(platform, rec);
    }
    const url = res.url || buildShareShortUrl(res.shareCode);
    const ok = await platform.copyText(url);
    replayCopyResult(ok, t.t('dailyShareLinkCopied', { url }), t.t('dailyShareLinkReady', { url }));
    return ok;
  } catch (err) {
    showToast(t.t('dailyShareErr', { err: err?.message || 'error' }));
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = prevLabel;
    }
  }
}

function exportReplayFile(rec) {
  try {
    const blob = new Blob([JSON.stringify(rec)], { type: 'application/json;charset=utf-8' });
    const ok = platform.downloadBlob(blob, `doomsday-replay-${rec.seed}-${rec.summary?.rank || 'S'}.json`);
    showToast(t.t(ok ? 'replayExportedToast' : 'exportFailed'));
  } catch {
    showToast(t.t('exportFailed'));
  }
}

// The live result stays intact behind the vault, including any pending daily submission.
function currentReport() {
  return app.archivedReport || app;
}

let reportLoad = null;
function cancelReportLoad() {
  reportLoad?.abort();
  reportLoad = null;
}

async function showBattleDetails(rec, button) {
  cancelReportLoad();
  const load = new AbortController();
  reportLoad = load;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const report = await loadBattleReport(rec, percent => {
      button.textContent = percent + '%';
    }, load.signal);
    if (!report || load.signal.aborted) return;
    const previous = {
      screen: app.screen, seed: app.seed, playerSide: app.playerSide, difficulty: app.difficulty,
      battlesReturnScreen: app.battlesReturnScreen, activeSnapshot: app.activeSnapshot,
      replayAnimTime: app.replayAnimTime, challengeInfo: app.challengeInfo,
    };
    app.archivedReport = {
      ...report, lastSavedRecord: rec, previous, filter: activeEventLogFilter,
      get checkpoints() { return report.checkpoints; }, // May arrive after an older report opens.
      scroll: $('battles-list').scrollTop, opener: button,
    };
    app.playerSide = rec.playerSide;
    app.seed = rec.seed;
    app.difficulty = rec.difficulty;
    app.challengeInfo = null;
    app.activeSnapshot = null;
    app.replayAnimTime = 3;
    $('title-overlay').classList.add('hidden');
    $('battles-overlay').classList.add('hidden');
    enterSettlement();
    $('btn-settle-title').focus({ preventScroll: true });
  } catch {
    if (app.archivedReport) returnToBattles();
    showToast(t.t('reportUnavailable'));
  } finally {
    button.textContent = t.t('btnDetails');
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (reportLoad === load) reportLoad = null;
  }
}

function returnToBattles(archive = false) {
  const { previous, filter, scroll, opener } = app.archivedReport;
  app.archivedReport = null;
  Object.assign(app, previous);
  activeEventLogFilter = filter;
  const live = app.screen === 'settlement';
  $('title-overlay').classList.toggle('hidden', live);
  $('settlement-overlay').classList.toggle('hidden', !live);
  if (live) {
    populateSettlementUI();
    setActiveSnapBtn(!app.activeSnapshot ? 'btn-snap-full' :
      app.activeSnapshot === app.summary.replay.pivotalFirstEscape ? 'btn-snap-esc' : 'btn-snap-chain');
  }
  if (archive) return openBattlesModal(app.screen, true);
  $('battles-overlay').classList.remove('hidden');
  $('battles-list').scrollTop = scroll;
  opener.focus({ preventScroll: true });
  drawVaultBackdrop($('vault-backdrop'), renderer.shipSprites);
}

function backFromReport() {
  if (app.archivedReport) returnToBattles();
  else leaveSettlement();
}

function selectVaultPage(archive) {
  cancelReportLoad();
  if (archive && !readCareer(platform).awards.hall) {
    fetchArenaHonor(platform).then(syncArenaHonor).catch(() => {}); // Retry on the next archive or arena visit.
  }
  $('tab-career').setAttribute('aria-pressed', String(archive));
  $('tab-replays').setAttribute('aria-pressed', String(!archive));
  $('career-archive').classList.toggle('hidden', !archive);
  $('t-battles-sub').classList.toggle('hidden', archive);
  $('battles-list').classList.toggle('hidden', archive);
  $('btn-toggle-import').classList.toggle('hidden', archive);
  setImportOpen(false);
}
$('tab-career').onclick = () => selectVaultPage(true);
$('tab-replays').onclick = () => selectVaultPage(false);

function openBattlesModal(returnScreen = app.screen, archive = false) {
  renderArchive(platform, t, returnScreen === 'settlement' ? app.careerResult?.earned : []);
  selectVaultPage(archive);
  $('career-archive').scrollTop = 0;
  trackUiAction('my_battles_open');
  app.battlesReturnScreen = returnScreen;
  renderBattlesList();
  $('battles-overlay').classList.remove('hidden');
  drawVaultBackdrop($('vault-backdrop'), renderer.shipSprites);
}

function closeBattlesModal() {
  cancelReportLoad();
  $('battles-overlay').classList.add('hidden');
}

let vaultScrollTimer;
function renderBattlesList() {
  cancelReportLoad();
  const listEl = $('battles-list');
  if (!listEl) return;
  const items = getAllBattles();
  $('tab-replays').textContent = (t.lang === 'en' ? 'Replays' : '战局录像') + ' ' + items.length;
  // Wait for scrolling to settle. Don't enqueue every row passed on a fast swipe.
  listEl.onscroll = () => {
    clearTimeout(vaultScrollTimer);
    vaultScrollTimer = setTimeout(() => {
      if (!listEl.offsetHeight) return;
      const bounds = listEl.getBoundingClientRect();
      const visible = items.filter((rec, i) => {
        const row = listEl.children[i]?.getBoundingClientRect();
        return row && row.bottom > bounds.top && row.top < bounds.bottom;
      });
      queueReports(visible, true);
    }, 250);
  };
  listEl.onscroll();
  if (items.length === 0) {
    listEl.innerHTML = `<div class="battle-empty">${escapeHtml(t.t('battlesEmpty'))}</div>`;
    return;
  }

  listEl.innerHTML = '';
  for (const rec of items) {
    const sm = rec.summary || {};
    const en = t.lang === 'en';
    const fleet = rec.playerSide === 'fleet';
    const side = fleet ? (en ? 'Fleet' : '人类舰队') : (en ? 'Droplet' : '三体水滴');
    const title = `${side} #${rec.seed}`;
    const tag = rec.featured ? 'badgeFeatured'
      : rec.author === 'AI Coach' ? 'vaultCoach'
      : rec._source === 'shared' || rec._source === 'import' || String(rec.id).startsWith('imp_') ? 'vaultImported'
      : /^D-\d{8}$/.test(rec.seed) ? 'vaultDaily' : '';
    const date = formatDateShort(rec.createdAt);
    const count = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
    const stats = [
      [en ? 'Score' : '战术总分', count(sm.score)],
      [en ? 'Destroyed' : '歼灭', count(sm.destroyed)],
      [en ? 'Escaped' : '逃逸', count(sm.escaped)],
      [en ? 'Time' : '用时', Number.isFinite(sm.elapsedSec) ? formatClock(sm.elapsedSec) : '—'],
    ];
    const rank = /^(SSS|SS|[SABCD])$/.test(sm.rank) ? sm.rank : '—';
    const row = document.createElement('div');
    row.className = `battle-item${rec.featured ? ' featured' : ''}`;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title + ' · ' + date);
    row.innerHTML = `
      <div class="battle-rank">${escapeHtml(rank)}</div>
      <div class="battle-info">
        <div class="battle-name">
          <strong class="battle-side ${fleet ? 'fleet' : 'droplet'}">
            <svg viewBox="0 0 24 20" aria-hidden="true">${fleet
              ? '<path d="M5 6 16 9 23 10 16 11 5 14 8 10Z M1 1 13 4 1 6 3 4Z M1 14 13 16 1 19 3 16Z"/>'
              : '<path d="M22 2C18 6 12 15 8 17A5.5 5.5 0 0 1 3 7C7 5 17 4 22 2ZM4 11Q3 14 7 15Q5 14 4 11Z" fill-rule="evenodd"/>'}</svg>
            ${side}
          </strong>
          <span class="battle-seed">#${escapeHtml(rec.seed)}</span>
          ${tag ? `<span class="battle-tag">${t.t(tag)}</span>` : ''}
          <time>${date}</time>
        </div>
        <dl class="battle-stats">${stats.map(([label, value]) =>
          `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      </div>
      <div class="battle-actions">
        <button class="pill-btn btn-rep-watch"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1L11 7 1 13Z"/></svg>${t.t('btnPlay')}</button>
        <button class="pill-btn btn-rep-details" title="${t.t('reportHint')}">${t.t('btnDetails')}</button>
        <button class="pill-btn btn-rep-share">${t.t('btnShare')}</button>
        <button class="pill-btn btn-rep-exp">${t.t('btnExport')}</button>
        ${rec.featured ? '' : `<button class="pill-btn btn-rep-del" title="${t.t('btnDelete')}" aria-label="${t.t('btnDelete')}">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h16M7 5V2h6v3M5 5l1 13h8l1-13M9 8v7m2-7v7"/></svg>
        </button>`}
      </div>
    `;
    const original = en ? rec.titleEn || rec.title : rec.title;
    if (original && tag === 'vaultImported') row.querySelector('.battle-seed').title = original;
    if (Number.isFinite(sm.totalDistance) && sm.totalDistance > 0) {
      const path = (en ? 'Flight path ' : '航程 ') + count(sm.totalDistance) + ' km';
      const avg = sm.destroyed && Number.isFinite(sm.avgDistPerKill)
        ? ' · ' + sm.avgDistPerKill + (en ? ' km per kill' : ' km/舰') : '';
      row.querySelector('.battle-stats').title = path + avg;
    }
    const details = row.querySelector('.btn-rep-details');
    const warm = () => queueReports([rec]);
    details.addEventListener('pointerenter', warm);
    details.addEventListener('focus', warm);
    details.setAttribute('aria-label', t.t('btnDetails') + ' · ' + title);
    details.onclick = () => showBattleDetails(rec, details);
    const shareBtn = row.querySelector('.btn-rep-share');
    row.querySelector('.btn-rep-watch').addEventListener('click', () => startReplayPlayback(rec));
    shareBtn.addEventListener('click', () => shareReplayRecord(rec, shareBtn));
    row.querySelector('.btn-rep-exp').addEventListener('click', () => exportReplayFile(rec));
    const delBtn = row.querySelector('.btn-rep-del');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        forgetQueuedReport(rec.id);
        deleteBattleRecord(platform, rec.id);
        updateMyBattlesBadge();
        renderBattlesList();
      });
    }
    listEl.appendChild(row);
  }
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

function enterReplayVisualChrome(titleText, isLiveCoach) {
  cancelReportLoad();
  setFirstGuide(null);
  $('btn-guide-again').classList.add('hidden');
  app.screen = 'playing';
  $('title-overlay').classList.add('hidden');
  $('intro-overlay').classList.add('hidden');
  $('pause-overlay').classList.add('hidden');
  $('settlement-overlay').classList.add('hidden');
  $('battles-overlay').classList.add('hidden');
  $('hud').classList.remove('hidden');

  $('action-dock').classList.add('hidden');
  $('energy-bar-wrap').classList.remove('hidden');
  $('replay-dock').classList.remove('hidden');
  $('replay-dock').classList.remove('clip-mode');
  $('btn-rep-full').classList.add('hidden');
  $('rep-scrubber').classList.toggle('hidden', isLiveCoach);
  $('btn-rep-share').classList.toggle('hidden', isLiveCoach);
  $('rep-title').textContent = titleText;
  $('rep-action-badge').textContent = '';

  syncPipControlsUI();
  updateReplayDockDom();
  updateHudDom();
}

function startReplayPlayback(rec) {
  if (!rec || !rec.seed) return;
  if (!app.archivedReport && rec === app.lastSavedRecord) acquisition.first.watch();
  audio.unlock();
  app.playerSide = rec.playerSide || 'droplet';
  app.difficulty = rec.difficulty || 'normal';
  app.seed = rec.seed;
  app.recorder = null;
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

  const replayMode = rec.featured
    ? 'featured'
    : rec._source === 'daily'
      ? 'daily'
      : rec._source === 'shared'
        ? 'shared'
        : 'local';
  sendGameplayMetric({
    event: 'replay_watch',
    side: app.playerSide,
    mode: replayMode,
    lang: t.lang,
    mobile: window.innerWidth <= 680,
  });
}

// Watch the Grandmaster AI play the player's EXACT same seed & difficulty LIVE with tactical commentary!
function startLiveAiCoachDemo({ seed, playerSide, difficulty, returnScreen = 'settlement' }) {
  audio.unlock();
  app.battlesReturnScreen = returnScreen;
  app.playerSide = playerSide || 'droplet';
  app.difficulty = difficulty || 'normal';
  app.seed = seed || app.seed;
  app.recorder = null;
  app.uiState.previewBox = null;
  app.uiState.fleetDrag = null;

  const stub = { seed: app.seed, playerSide: app.playerSide, difficulty: app.difficulty };
  app.world = createReplayWorldInstance(stub);
  fx.clear();
  camera.resetForWorld(app.world);
  renderer.pipInit = false;

  app.replayPlayer = {
    active: true,
    liveCoach: true,
    record: stub,
    actionIdx: 0,
    speed: 2, // Start at brisk 2x so the player learns fast!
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
  accumulator = 0;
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
  const target = clip.kind === 'escape' ? app.world.ships[clip.shipId] || clip : app.world.droplet;
  camera.panToWorld(target.x, target.y, snap);
}

function seekReplayToTick(targetTick, deadline = Infinity) {
  const rp = app.replayPlayer;
  if (!rp.active || rp.liveCoach || !rp.record) return;
  const rec = rp.record;
  const clamped = Math.max(0, Math.min(rec.exactTicks || rec.totalTicks || 18000, Math.round(targetTick)));

  if (clamped < app.world.tick) {
    app.world = createReplayWorldInstance(rec);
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
    app.world.events.length = 0;
  }
  renderer.pipInit = false;
  updateHudDom();
  updateReplayDockDom();
}

function exitReplayPlayback() {
  app.replayPlayer.active = false;
  app.replayPlayer.liveCoach = false;
  app.replayPlayer.record = null;
  $('replay-dock').classList.add('hidden');
  $('rep-coach-tip').classList.add('hidden');
  $('action-dock').classList.remove('hidden');
  $('hud').classList.add('hidden');

  // A demo or a saved replay may belong to a different map or side.
  const { summary } = currentReport();
  if (summary && ['settlement', 'daily-settlement'].includes(app.battlesReturnScreen)) {
    app.seed = summary.seedCode;
    app.playerSide = summary.playerSide;
    app.difficulty = summary.difficulty;
    app.world = null;
    app.screen = 'settlement';
    $('settlement-overlay').classList.remove('hidden');
    if (app.battlesReturnScreen === 'daily-settlement') openDailyModal('settlement', app.playerSide);
  } else if (app.battlesReturnScreen === 'daily-title') {
    app.screen = 'title';
    $('title-overlay').classList.remove('hidden');
    app.world = null;
    openDailyModal('title');
  } else {
    app.dailyMatchKey = null;
    app.screen = 'title';
    $('title-overlay').classList.remove('hidden');
    app.world = null;
    if (typeof window !== 'undefined' && window.location && /^\/r\//.test(window.location.pathname)) {
      window.history.replaceState(null, '', '/');
    }
  }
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
    if (showTip) tipEl.textContent = t.t(rp.coachTipKey);
  }

  document.querySelectorAll('.rep-spd-btn').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.spd) === rp.speed);
  });
}

function importReplayFromText(raw) {
  // Resolve short links through our own API only. DDR1 links are self-contained.
  const shortLink = raw.trim().match(/^https?:\/\/[^/]+\/r\/([A-Za-z0-9_-]{6,32})\/?(?:[?#].*)?$/);
  if (shortLink) {
    if (!isDailyOnlineEnabled()) return showToast(t.t('shortReplayOffline'));
    return openSharedReplayByCode(shortLink[1], true);
  }
  const rec = decodeReplayInput(raw);
  if (!rec) {
    showToast(t.t('replayImportErr'));
    return;
  }
  rec._source = 'import';
  saveBattleRecord(platform, rec);
  updateMyBattlesBadge();
  showToast(t.t('replayImportOk'));
  startReplayPlayback(rec);
}

$('btn-coach-same-seed').addEventListener('click', () => {
  const { summary } = currentReport();
  if (!summary) return;
  trackUiAction('ai_coach_same_seed');
  startLiveAiCoachDemo({
    seed: summary.seedCode,
    playerSide: summary.playerSide,
    difficulty: summary.difficulty,
    returnScreen: 'settlement',
  });
});
$('btn-rep-challenge').addEventListener('click', () => {
  trackUiAction('replay_challenge');
  const rp = app.replayPlayer;
  const seed = (rp.record && rp.record.seed) || app.seed;
  const side = (rp.record && rp.record.playerSide) || app.playerSide;
  app.seed = seed;
  app.dailyMatchKey = null;
  app.replayPlayer.active = false;
  app.replayPlayer.liveCoach = false;
  $('replay-dock').classList.add('hidden');
  $('rep-coach-tip').classList.add('hidden');
  startNewMatch(side, true, false);
});

$('btn-my-battles').addEventListener('click', () => openBattlesModal('title'));
$('btn-settle-battles').addEventListener('click', () => app.archivedReport ? leaveSettlement() : openBattlesModal('settlement'));
$('btn-close-battles').addEventListener('click', closeBattlesModal);

// =========================================================================
// Daily Battle (每日战局) Modal & Leaderboard Controller
// =========================================================================
function getDailyNowMs() {
  return Date.now() + (app.dailyModal.serverOffsetMs || 0);
}

function syncDailyCallsignUI(forceInput = false) {
  const nick = getOrCreateDailyNickname(platform);
  $('daily-callsign-val').textContent = nick;
  const nickInput = $('inp-daily-nick');
  if (forceInput || !nickInput.value) {
    nickInput.value = nick;
  }
}

function getDailyModalDayKey() {
  const nowMs = getDailyNowMs();
  return app.dailyModal.dayMode === 'yesterday' ? prevUtcDateKey(nowMs) : utcDateKey(nowMs);
}

function syncDailyModalChrome() {
  const nowMs = getDailyNowMs();
  const dayKey = getDailyModalDayKey();
  const isYesterday = app.dailyModal.dayMode === 'yesterday';
  const isAllTime = app.dailyModal.dayMode === 'alltime';

  const countdown = formatUtcCountdown(nextUtcResetMs(nowMs), nowMs);
  $('t-daily-sub').textContent = isAllTime ? t.t('dailyAllTimeSub')
    : isYesterday ? t.t('arenaPractice') : t.t('dailyModalSub', { t: countdown });
  const side = app.dailyModal.side;
  for (const name of ['droplet', 'fleet']) {
    $('btn-daily-tab-' + name).setAttribute('aria-pressed', String(side === name));
  }
  for (const mode of ['today', 'yesterday', 'alltime']) {
    $('btn-daily-day-' + mode).setAttribute('aria-pressed', String(app.dailyModal.dayMode === mode));
  }
  const faction = side === 'droplet' ? 'Droplet' : 'Fleet';
  $('btn-daily-play').textContent = t.t((isYesterday ? 'dailyPlayArchive' : 'dailyPlay') + faction);
  $('arena-day').textContent = isAllTime ? '' : dayKey + ' UTC';
  $('daily-seed-pill').textContent = isAllTime ? DAILY_ENGINE_VER : '#' + dailySeedCode(dayKey);
}

function renderCurrentDailyBoard() {
  renderDailyBoardModal({
    data: app.dailyModal.data,
    side: app.dailyModal.side,
    dayMode: app.dailyModal.dayMode,
    onRetry: refreshDailyModal,
    loading: app.dailyModal.loading,
    errorMsg: app.dailyModal.errorMsg,
    offline: !isDailyOnlineEnabled(),
    t,
    onWatchReplay: watchDailyLeaderboardReplay,
    onShareLink: (code) => copyShareShortUrl(code),
  });
}

async function refreshDailyModal() {
  app.dailyModal.day = getDailyModalDayKey();
  $('daily-board-wrap').scrollTop = 0;
  syncDailyCallsignUI();
  syncDailyModalChrome();
  if (!isDailyOnlineEnabled()) {
    app.dailyModal.loading = false;
    app.dailyModal.data = null;
    app.dailyModal.errorMsg = '';
    renderCurrentDailyBoard();
    return;
  }
  const reqSeq = ++app.dailyModal.reqSeq;
  app.dailyModal.loading = true;
  app.dailyModal.errorMsg = '';
  renderCurrentDailyBoard();
  try {
    const data = await fetchDailyBoard(platform, {
      day: getDailyModalDayKey(),
      side: app.dailyModal.side,
      mode: app.dailyModal.dayMode === 'alltime' ? 'alltime' : 'day',
    });
    if (reqSeq !== app.dailyModal.reqSeq) return;
    if (data && Number.isFinite(Number(data.serverUtcNow))) {
      app.dailyModal.serverOffsetMs = Number(data.serverUtcNow) - Date.now();
      if (data.mode === 'day' && app.dailyModal.day !== getDailyModalDayKey()) return refreshDailyModal();
    }
    syncArenaHonor(data.arenaHonorAt);
    app.dailyModal.data = data;
    app.dailyModal.loading = false;
    syncDailyModalChrome();
    renderCurrentDailyBoard();
  } catch (err) {
    if (reqSeq !== app.dailyModal.reqSeq) return;
    app.dailyModal.loading = false;
    app.dailyModal.errorMsg = String(err?.message || 'load_failed');
    renderCurrentDailyBoard();
  }
}

function openDailyModal(returnScreen = app.screen, initialSide = null) {
  trackUiAction('daily_modal_open');
  app.dailyModal.open = true;
  app.dailyModal.returnScreen = returnScreen;
  if (initialSide === 'droplet' || initialSide === 'fleet') {
    app.dailyModal.side = initialSide;
  }
  $('daily-overlay').classList.remove('hidden');
  paintArenaScene($('arena-scene'), renderer.shipSprites);
  clearInterval(app.dailyModal.timer);
  app.dailyModal.timer = setInterval(() => {
    if (!app.dailyModal.open) return;
    if (app.dailyModal.day !== getDailyModalDayKey()) refreshDailyModal();
    else syncDailyModalChrome();
  }, 1000);
  refreshDailyModal();
}

function closeDailyModal() {
  app.dailyModal.reqSeq++;
  app.dailyModal.open = false;
  clearInterval(app.dailyModal.timer);
  app.dailyModal.timer = null;
  $('daily-overlay').classList.add('hidden');
}

function startDailyMatch(side) {
  const isYesterday = app.dailyModal.dayMode === 'yesterday';
  const dayKey = isYesterday ? prevUtcDateKey(getDailyNowMs()) : utcDateKey(getDailyNowMs());
  app.challengeInfo = null;
  app.dailyMatchKey = isYesterday ? null : dayKey;
  app.seed = dailySeedCode(dayKey);
  closeDailyModal();
  startNewMatch(side, false, false);
}

async function watchDailyLeaderboardReplay(entryId, btn) {
  const request = app.dailyModal.reqSeq;
  if (btn) btn.disabled = true;
  try {
    const res = await fetchDailyReplay(entryId);
    if (request !== app.dailyModal.reqSeq) return;
    const rec = decodeReplayInput(res.replayDdr1);
    if (!rec) throw new Error('decode_failed');
    const rankTag = rec.summary?.rank || res.rank || '';
    const suffix = rankTag ? ` (${rankTag})` : '';
    rec.title = `${res.nickname} · ${res.dailyKey}${suffix}`;
    rec.titleEn = `${res.nickname} · ${res.dailyKey}${suffix}`;
    if (res.shareCode) rec.shareCode = res.shareCode;
    rec._source = 'daily';
    const ret = app.dailyModal.returnScreen === 'settlement' ? 'daily-settlement' : 'daily-title';
    closeDailyModal();
    app.battlesReturnScreen = ret;
    startReplayPlayback(rec);
  } catch {
    if (request === app.dailyModal.reqSeq) showToast(t.t('dailyReplayErr'));
  } finally {
    if (btn) btn.disabled = false;
  }
}

function createTurnstileController(slotId, action, { removeOnReset = false, onInteractiveChange = null } = {}) {
  const st = {
    widgetId: null,
    token: '',
    interactive: false,
    waiters: [],
    pollTimer: null,
  };

  const setInteractive = (flag) => {
    const next = Boolean(flag);
    if (st.interactive === next) return;
    st.interactive = next;
    if (onInteractiveChange) onInteractiveChange(next, st.waiters.length > 0);
  };

  const resolveWaiters = (result) => {
    const list = st.waiters.splice(0);
    for (const w of list) {
      clearTimeout(w.timer);
      w.resolve(result);
    }
  };

  const extendWaiters = (ms) => {
    for (const w of st.waiters) {
      clearTimeout(w.timer);
      w.timer = setTimeout(() => {
        const idx = st.waiters.indexOf(w);
        if (idx >= 0) st.waiters.splice(idx, 1);
        w.resolve({ token: '', cancelled: false });
      }, ms);
    }
  };

  const destroyWidget = () => {
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      try {
        window.turnstile.remove(st.widgetId);
      } catch {
        // ignore removal errors
      }
    }
    st.widgetId = null;
    const slot = $(slotId);
    if (slot) slot.innerHTML = '';
  };

  const ensureRendered = () => {
    const sitekey = getTurnstileSitekey();
    if (!sitekey || !isDailyOnlineEnabled()) return;
    const slot = $(slotId);
    if (!slot) return;

    if (st.widgetId !== null) {
      if (typeof window !== 'undefined' && window.turnstile && !st.token) {
        const existing = window.turnstile.getResponse(st.widgetId);
        if (existing) st.token = existing;
      }
      return;
    }

    const tryRender = () => {
      if (st.widgetId !== null) return true;
      if (typeof window === 'undefined' || !window.turnstile || typeof window.turnstile.render !== 'function') {
        return false;
      }
      st.widgetId = window.turnstile.render(slot, {
        sitekey,
        action,
        theme: 'dark',
        appearance: 'interaction-only',
        callback(tok) {
          st.token = String(tok || '');
          setInteractive(false);
          resolveWaiters({ token: st.token, cancelled: false });
        },
        'before-interactive-callback'() {
          setInteractive(true);
          extendWaiters(90000);
        },
        'after-interactive-callback'() {
          setInteractive(false);
        },
        'expired-callback'() {
          st.token = '';
        },
        'timeout-callback'() {
          st.token = '';
          setInteractive(false);
          resolveWaiters({ token: '', cancelled: false });
        },
        'error-callback'() {
          st.token = '';
          setInteractive(false);
          resolveWaiters({ token: '', cancelled: false });
        },
      });
      return true;
    };

    if (tryRender()) return;
    if (st.pollTimer) return;
    let attempts = 0;
    st.pollTimer = setInterval(() => {
      attempts++;
      if (tryRender() || attempts >= 60) {
        clearInterval(st.pollTimer);
        st.pollTimer = null;
        if (st.widgetId === null) resolveWaiters({ token: '', cancelled: false });
      }
    }, 150);
  };

  const consumeCleanup = () => {
    st.token = '';
    setInteractive(false);
    if (removeOnReset) {
      destroyWidget();
      return;
    }
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      try {
        window.turnstile.reset(st.widgetId);
      } catch {
        // ignore widget reset errors if DOM was detached
      }
    }
  };

  const cancel = () => {
    const hadWaiters = st.waiters.length > 0;
    const wasInteractive = st.interactive;
    st.token = '';
    setInteractive(false);
    if (hadWaiters) resolveWaiters({ token: '', cancelled: true });
    if (removeOnReset && (hadWaiters || wasInteractive)) {
      destroyWidget();
    }
  };

  const acquireToken = () => {
    const sitekey = getTurnstileSitekey();
    if (!sitekey || !isDailyOnlineEnabled()) return Promise.resolve({ token: '', cancelled: false });
    ensureRendered();
    if (st.widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
      const current = window.turnstile.getResponse(st.widgetId) || st.token;
      if (current) return Promise.resolve({ token: current, cancelled: false });
    }
    if (st.token) return Promise.resolve({ token: st.token, cancelled: false });
    if (st.interactive && onInteractiveChange) onInteractiveChange(true, true);
    return new Promise((resolve) => {
      const waitMs = st.interactive ? 90000 : 15000;
      const waiter = { resolve, timer: null };
      waiter.timer = setTimeout(() => {
        const idx = st.waiters.indexOf(waiter);
        if (idx >= 0) st.waiters.splice(idx, 1);
        resolve({ token: '', cancelled: false });
      }, waitMs);
      st.waiters.push(waiter);
    });
  };

  return { ensureRendered, consumeCleanup, cancel, acquireToken };
}

const dailyTurnstile = createTurnstileController('daily-turnstile-slot', 'daily_submit', {
  removeOnReset: false,
  onInteractiveChange(isInteractive, waiting) {
    if (isInteractive && waiting) {
      const statusEl = $('daily-submit-status');
      statusEl.textContent = t.t('dailySubmitVerifyPrompt');
      statusEl.classList.remove('hidden', 'err', 'ok');
    }
  },
});

function ensureDailyTurnstileRendered() {
  dailyTurnstile.ensureRendered();
}

async function openSharedReplayByCode(code, importing = false) {
  if (!code || !isDailyOnlineEnabled()) return;
  showToast(t.t('sharedReplayLoading'));
  try {
    const res = await fetchSharedReplayByCode(code);
    const rec = decodeReplayInput(res.replayDdr1);
    if (!rec) throw new Error('decode_failed');
    const rankTag = rec.summary?.rank || res.rank || '';
    const suffix = rankTag ? ` (${rankTag})` : '';
    const labelDate = res.dailyKey ? res.dailyKey : `#${res.seed}`;
    rec.title = `${res.nickname} · ${labelDate}${suffix}`;
    rec.titleEn = `${res.nickname} · ${labelDate}${suffix}`;
    rec.shareCode = res.shareCode || code;
    rec._source = 'shared';
    if (importing) {
      if ($('battles-overlay').classList.contains('hidden')) return;
      saveBattleRecord(platform, rec);
      updateMyBattlesBadge();
      showToast(t.t('replayImportOk'));
    } else {
      app.battlesReturnScreen = 'title';
    }
    startReplayPlayback(rec);
  } catch {
    showToast(t.t('sharedReplayNotFound'));
    if (typeof window !== 'undefined' && window.location && /^\/r\//.test(window.location.pathname)) {
      window.history.replaceState(null, '', '/');
    }
  }
}

async function handleDailyScoreSubmit() {
  if (app.archivedReport || !app.dailyMatchKey || !app.lastSavedRecord || !app.summary || app.dailySubmitted) return;
  const record = app.lastSavedRecord;
  const nickInput = $('inp-daily-nick');
  const statusEl = $('daily-submit-status');
  const subBtn = $('btn-daily-submit');
  const nickname = sanitizeClientCallsign(nickInput.value);

  if (!nickname) {
    statusEl.textContent = t.t('dailySubmitNickErr');
    statusEl.classList.remove('hidden', 'ok');
    statusEl.classList.add('err');
    nickInput.focus();
    return;
  }
  nickInput.value = nickname;

  const autoNickname =
    isAutoDailyNickname(platform) && nickname === getOrCreateDailyNickname(platform);

  subBtn.disabled = true;
  subBtn.textContent = t.t('dailySubmitting');
  statusEl.classList.add('hidden');

  let tokenConsumed = false;
  try {
    const { token: turnstileToken, cancelled } = await dailyTurnstile.acquireToken();
    if (app.lastSavedRecord !== record) return;
    if (cancelled) {
      subBtn.disabled = false;
      subBtn.textContent = t.t('dailySubmitBtn');
      return;
    }
    if (getTurnstileSitekey() && !turnstileToken) {
      const err = new Error('turnstile_timeout');
      err.code = 'TURNSTILE_FAILED';
      err.status = 403;
      throw err;
    }
    tokenConsumed = Boolean(turnstileToken);
    const replayDdr1 = encodeReplayToShareCode(app.lastSavedRecord);
    const res = await submitDailyScore(platform, {
      dailyKey: app.dailyMatchKey,
      playerSide: app.summary.playerSide,
      nickname,
      autoNickname,
      replayDdr1,
      turnstileToken,
    });
    if (res.entry?.shareCode) {
      record.shareCode = res.entry.shareCode;
      saveBattleRecord(platform, record);
    }
    if (app.lastSavedRecord !== record) return;
    app.dailySubmitted = true;
    const finalName = res.claimedNickname || res.entry?.nickname || nickname;
    syncDailyCallsignUI(true);
    $('daily-submit-form').classList.add('hidden');
    const pos = res.entry?.position ?? res.position ?? 1;
    statusEl.textContent = res.improved
      ? t.t('dailySubmitOkNew', { name: finalName, pos, total: res.totalEntries })
      : t.t('dailySubmitOkSame', { name: finalName, pos, total: res.totalEntries });
    statusEl.classList.remove('hidden', 'err');
    statusEl.classList.add('ok');
    $('btn-daily-open-board').classList.remove('hidden');
  } catch (err) {
    if (app.lastSavedRecord !== record) return;
    subBtn.disabled = false;
    subBtn.textContent = t.t('dailySubmitBtn');
    const isTaken = err?.code === 'CALLSIGN_TAKEN' || err?.status === 409;
    const isTurnstile = err?.code === 'TURNSTILE_FAILED' || err?.status === 403;
    if (isTurnstile) tokenConsumed = true;
    statusEl.textContent = isTaken
      ? t.t('dailySubmitTakenErr')
      : isTurnstile
        ? t.t('dailySubmitTurnstileErr')
        : t.t('dailySubmitFail', { err: err?.message || 'error' });
    statusEl.classList.remove('hidden', 'ok');
    statusEl.classList.add('err');
    if (isTaken) nickInput.focus();
  } finally {
    if (tokenConsumed) dailyTurnstile.consumeCleanup();
  }
}

$('btn-daily-battle').addEventListener('click', () => openDailyModal('title'));
$('btn-close-daily').addEventListener('click', closeDailyModal);
$('daily-overlay').addEventListener('click', (e) => {
  if (e.target === $('daily-overlay')) closeDailyModal();
});
for (const button of document.querySelectorAll('.daily-factions button, .daily-tab')) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    if (button.dataset.side) app.dailyModal.side = button.dataset.side;
    else {
      app.dailyModal.dayMode = button.dataset.dayMode;
      if (button.dataset.dayMode === 'alltime') trackUiAction('daily_alltime_tab');
    }
    refreshDailyModal();
  });
}
$('btn-daily-roll-modal').addEventListener('click', () => {
  rollNewDailyNickname(platform);
  syncDailyCallsignUI(true);
});
$('btn-daily-roll-nick').addEventListener('click', () => {
  rollNewDailyNickname(platform);
  syncDailyCallsignUI(true);
});
$('btn-daily-play').addEventListener('click', () => startDailyMatch(app.dailyModal.side));
$('btn-daily-submit').addEventListener('click', handleDailyScoreSubmit);
$('inp-daily-nick').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleDailyScoreSubmit();
});
$('btn-daily-open-board').addEventListener('click', () => {
  app.dailyModal.dayMode = 'today';
  openDailyModal('settlement', app.summary ? app.summary.playerSide : 'droplet');
});
$('btn-watch-this-replay').addEventListener('click', () => {
  if (currentReport().lastSavedRecord) {
    app.battlesReturnScreen = 'settlement';
    startReplayPlayback(currentReport().lastSavedRecord);
  }
});
$('btn-share-replay').addEventListener('click', () => {
  if (!currentReport().lastSavedRecord) return;
  const copied = app.archivedReport ? null : acquisition.first.shareAttempt();
  shareReplayRecord(currentReport().lastSavedRecord, $('btn-share-replay')).then(ok => { if (ok) copied?.(); });
});
$('btn-rep-share').addEventListener('click', () => {
  const rp = app.replayPlayer;
  if (rp.active && !rp.liveCoach && rp.record) {
    shareReplayRecord(rp.record, $('btn-rep-share'));
  }
});
$('btn-export-replay').addEventListener('click', () => {
  if (currentReport().lastSavedRecord) exportReplayFile(currentReport().lastSavedRecord);
});

function setImportOpen(open) {
  $('replay-import').classList.toggle('hidden', !open);
  $('btn-toggle-import').setAttribute('aria-expanded', String(open));
}
$('btn-toggle-import').onclick = () => setImportOpen($('replay-import').classList.contains('hidden'));
$('btn-import-file').addEventListener('click', () => $('inp-import-file').click());
$('inp-import-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { trackUiAction('replay_import'); importReplayFromText(String(reader.result || '')); };
  reader.readAsText(file);
  e.target.value = '';
});
$('replay-import').addEventListener('submit', e => {
  e.preventDefault();
  const val = $('inp-import-code').value;
  if (val && val.trim()) trackUiAction('replay_import');
  importReplayFromText(val);
  $('inp-import-code').value = '';
});

$('btn-rep-play').addEventListener('click', () => {
  const rp = app.replayPlayer;
  if (!rp.active) return;
  if (rp.clip && (app.world.finished || app.world.tick >= rp.clip.end)) return playMoment(rp.clip);
  if (app.world && app.world.finished) {
    if (rp.liveCoach) {
      startLiveAiCoachDemo({
        seed: rp.record.seed,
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
  seekReplayToTick(frac * totalTicks);
});
$('btn-rep-follow').addEventListener('click', () => {
  app.replayPlayer.followDroplet = !app.replayPlayer.followDroplet;
  updateReplayDockDom();
});
$('btn-rep-exit').addEventListener('click', exitReplayPlayback);

// =========================================================================
// Main 60Hz Loop
// =========================================================================
let lastTime = performance.now();
let accumulator = 0;
let hudCounter = 0;

const titleMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let lastTitleFrame = -Infinity;

function fitTitleCamera() {
  // Tiny windows can be narrower than the gameplay camera's minimum diameter.
  const diameter = Math.min(camera.width, camera.height) * 0.96;
  camera.minZoom = Math.min(camera.minZoom, diameter / (2 * camera.escapeRadius));
  camera.centerY = camera.height * 0.5;
}

titleMotion.addEventListener('change', () => { lastTitleFrame = -Infinity; });

function drawTitleBattle(now) {
  if (document.hidden) return;
  if (!app.world || app.world.finished) {
    const enteringTitle = !app.world;
    app.world = createWorld({ seed: app.seed, playerSide: 'spectator', difficulty: 'normal' });
    fx.clear();
    if (enteringTitle) {
      camera.resetForWorld(app.world);
      fitTitleCamera();
    }
    lastTitleFrame = -Infinity;
  }
  // The still formation only needs repainting after entry, resize or user input.
  if (titleMotion.matches && Number.isFinite(lastTitleFrame)) return;
  if (now - lastTitleFrame < 1000 / 30 - 1) return;
  lastTitleFrame = now;
  if (titleMotion.matches) {
    camera.zoom = camera.targetZoom;
  } else {
    for (let step = 0; step < 2; step++) {
      stepWorld(app.world, updateDropletAI, updateFleetAI);
      fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
      app.world.events.length = 0;
    }
    camera.updateZoom(2 * DT);
    fx.update(2 * DT);
  }
  renderer.render(ctx, app.world, camera, fx, null, t);
}

function soundScene() {
  if (aboutPage.opened || app.tutOpen) return 'silence';
  if (app.dailyModal.open) return 'arena';
  if (!$('battles-overlay').classList.contains('hidden')) return 'vault';
  if (app.obActive) return app.screen === 'playing' ? 'training' : 'silence';
  if (app.screen === 'playing') {
    const rp = app.replayPlayer;
    if (rp.active && (rp.paused || rp.seeking || rp.speed > 2)) return 'silence';
  }
  return app.screen;
}

let nextReportWarmup = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) warmNextReport(false);
});

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  audio.update(soundScene(), app.world);
  const isTitle = app.screen === 'title';
  if (now >= nextReportWarmup) {
    nextReportWarmup = now + 250;
    const vaultOpen = !$('battles-overlay').classList.contains('hidden');
    const titleIdle = isTitle && !aboutPage.opened && !app.dailyModal.open;
    warmNextReport(!document.hidden && (vaultOpen || titleIdle || (app.archivedReport && app.screen === 'settlement')));
  }
  document.body.classList.toggle('is-title', isTitle);
  if (isTitle) {
    if (aboutPage.opened) aboutPage.frame(now);
    else drawTitleBattle(now);
    return;
  }

  // The intro animates in CSS. Wait for confirmation without simulating or rendering the battle.
  if (app.screen === 'intro') return;
  if (app.screen === 'departure') return drawDeparture(rawDt);

  app.fpsSamples.push(1 / rawDt);
  if (app.fpsSamples.length > 45) {
    app.fpsSamples.shift();
    fx.lowPerfMode = app.fpsSamples.reduce((a, b) => a + b, 0) / app.fpsSamples.length < 46;
  }

  if (app.screen === 'paused' && !$('pause-overlay').classList.contains('hidden')) {
    pauseTips.update(rawDt);
  }

  if (app.screen === 'playing' && app.world) {
    const rp = app.replayPlayer;
    if (rp.active) {
      app.uiState.slowMoAlpha = 0;
      app.simTimeScale = 1.0;
      if (rp.lastActionAge > 0) rp.lastActionAge = Math.max(0, rp.lastActionAge - rawDt);
      if (rp.coachTipAge > 0) rp.coachTipAge = Math.max(0, rp.coachTipAge - rawDt);
      if (rp.seeking) {
        prepareMoment(rp);
        if (rp.seeking) return;
      }
      if (!rp.paused && !app.world.finished) {
        accumulator += rawDt * (rp.clip ? clipSpeed(rp.clip, app.world.tick) : rp.speed);
        const maxSteps = Math.min(16, Math.max(4, rp.speed * 2));
        let steps = 0;
        const actions = rp.record && rp.record.actions ? rp.record.actions : [];
        const coachDispatch = (code, ...args) => {
          const ok = dispatchPlayerAction(app.world, rp.coachRecorder, code, ...args);
          if (ok !== false) {
            rp.lastActionText = getReplayActionLabel(code);
            rp.lastActionAge = 2.0;
          }
          return ok;
        };
        while (accumulator >= DT && steps < maxSteps && !app.world.finished) {
          if (rp.clip && app.world.tick >= rp.clip.end) break;
          if (rp.liveCoach) {
            const tipKey =
              app.playerSide === 'droplet'
                ? stepDropletMasterCoach(app.world, rp.coachState, coachDispatch)
                : stepFleetMasterCoach(app.world, rp.coachState, coachDispatch);
            if (tipKey) {
              rp.coachTipKey = tipKey;
              rp.coachTipAge = 4.5;
            }
          } else {
            while (rp.actionIdx < actions.length && actions[rp.actionIdx][0] <= app.world.tick) {
              const act = actions[rp.actionIdx];
              applyReplayAction(app.world, act);
              rp.lastActionText = getReplayActionLabel(act[1]);
              rp.lastActionAge = 1.8;
              if (rp.record && rp.record.featured) {
                const tk = inferReplayCoachTip(act, app.playerSide);
                if (tk) { rp.coachTipKey = tk; rp.coachTipAge = 4.5; }
              }
              if (act[1] === 'Q') renderer.addMinimapPing(act[2], act[3], '#e8e5de');
              rp.actionIdx++;
            }
          }
          stepWorld(app.world, updateDropletAI, updateFleetAI);
          if (rp.liveCoach) {
            collectMoments(rp.moments, app.world);
            rp.clipRecorder.observe(app.world, rp.moments, rp.coachRecorder.actions.length);
          }
          fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
          if (rp.speed <= 2) audio.consumeWorldEvents(app.world);
          app.world.events.length = 0;
          accumulator -= DT;
          steps++;
        }
        if (app.world.finished || (rp.clip && app.world.tick >= rp.clip.end)) {
          rp.paused = true;
          if (rp.liveCoach && !rp.coachSaved && rp.coachRecorder) {
            rp.coachSaved = true;
            const aiSum = computeMatchSummary(app.world);
            const savedAi = finalizeReplayRecord(rp.coachRecorder, aiSum, {
              exactTicks: app.world.tick,
              author: 'AI Coach',
              title: `AI 同种子示范（#${aiSum.seedCode} · 逃逸 ${aiSum.escaped}）`,
              titleEn: `AI Same-Seed Demo (#${aiSum.seedCode} · Escaped ${aiSum.escaped})`,
            });
            const clips = battleClips(rp.moments, aiSum, app.world.tick);
            saveBattleRecord(platform, savedAi, { summary: aiSum, clips, checkpoints: rp.clipRecorder.forClips(clips) });
            updateMyBattlesBadge();
            showToast(t.t('coachLiveDone', { k: aiSum.destroyed, e: aiSum.escaped, r: aiSum.rank }));
          }
          updateReplayDockDom();
        }
      } else {
        accumulator = 0;
      }
      if (rp.clip) focusMoment(rp.clip);
      if (rp.followDroplet && app.world.droplet) {
        camera.panToWorld(app.world.droplet.x, app.world.droplet.y, false);
      }
    } else if (app.obActive) {
      // Hold the outcome before revealing the next instruction. Reading it
      // must not cost the player any of the remaining interception window.
      if (app.obPause > 0) {
        app.obPause -= rawDt;
        if (app.obPause <= 0) {
          const interrupted = app.obBattle.interrupted;
          if (interrupted) app.obSkipped = true;
          if (!interrupted && app.obStep.lastAction) {
            app.obMode = 'review';
            updateLiveGuideDom();
          } else {
            showLiveOnboardingBeat(interrupted ? app.obStep.total - 1 : app.obStep.index + 1);
          }
        }
      } else if (app.obMode === 'payoff' || app.obMode === 'arrival') {
        accumulator += rawDt * app.obStep.pace;
        while (accumulator >= DT) {
          const next = advanceTraining(app.obBattle, app.obStep);
          fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
          audio.consumeWorldEvents(app.world);
          app.world.events.length = 0;
          accumulator -= DT;
          if (next) {
            app.obPause = app.obStep.lastAction ? LESSON_RESULT_SECONDS : LESSON_PAUSE_SECONDS;
            if (app.obMode === 'arrival') updateArrivalClock();
            else $('lesson-pace').textContent = '';
            break;
          }
        }
      }
    } else {
      // V2.8 #1 Tactical Slow-Mo (Bullet-Time) while player is dragging a Kill-Box or Fleet Box/Scatter!
      // Only scales accumulator (DT = 1/60 remains exact), keeping 100% bit-exact determinism!
      const isLiveDraggingOrder =
        app.screen === 'playing' &&
        app.pointer.down &&
        !app.pointer.panning &&
        !app.pointer.minimapPan &&
        ((app.playerSide === 'droplet' && (app.pointer.isTouch || app.pointer.button === 2)) ||
          (app.playerSide === 'fleet' && Boolean(app.uiState.fleetBreakoutPreview)));
      const targetScale = isLiveDraggingOrder ? 0.28 : 1.0;
      const scaleLerp = 1 - Math.exp(-18 * rawDt);
      app.simTimeScale += (targetScale - app.simTimeScale) * scaleLerp;
      if (Math.abs(app.simTimeScale - targetScale) < 0.01) app.simTimeScale = targetScale;
      app.uiState.slowMoAlpha = app.screen === 'playing' ? Math.max(0, (1 - app.simTimeScale) / 0.72) : 0;

      accumulator += rawDt * (app.screen === 'playing' ? app.simTimeScale : 1.0);
      let steps = 0;
      while (accumulator >= DT && steps < 4) {
        const wasFinished = app.world.finished;
        stepWorld(app.world, updateDropletAI, updateFleetAI);
        collectMoments(app.moments, app.world);
        app.clipRecorder.observe(app.world, app.moments, app.recorder.actions.length);
        acquisition.first.advance(app.world.tick);
        fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
        audio.consumeWorldEvents(app.world);
        app.world.events.length = 0;
        accumulator -= DT;
        steps++;

        if (app.world.finished) {
          // The first-battle medal also covers players who finished before this update.
          if (!wasFinished) {
            app.departureSeen ||= platform.getStorage('dd_departure_seen', false) === true ||
              Boolean(readCareer(platform).awards.contact);
          }
          const showDeparture = !app.departureSeen && app.seed !== 'TUT-01';
          if (!showDeparture || app.world.endSilenceTimer <= 0) return finishMatch(showDeparture);
        }
      }
    }

    // Keyboard Arrow-key smooth map panning
    if (app.screen === 'playing' && app.keysDown.size > 0) {
      const panPx = 680 * rawDt;
      let px = 0, py = 0;
      if (app.keysDown.has('ArrowLeft')) px += panPx;
      if (app.keysDown.has('ArrowRight')) px -= panPx;
      if (app.keysDown.has('ArrowUp')) py += panPx;
      if (app.keysDown.has('ArrowDown')) py -= panPx;
      if (px !== 0 || py !== 0) {
        onLessonCameraMove();
        if (app.replayPlayer.active) app.replayPlayer.followDroplet = false;
        camera.panByScreenDelta(px, py);
      }
    }

    // Refresh live drag preview box every few frames so ship counts stay fresh as fleet scatters!
    if (app.screen === 'playing' && !app.obActive && !app.replayPlayer.active && app.pointer.down && !app.pointer.panning && hudCounter % 3 === 0) {
      const ws = app.pointer.worldStart;
      const wc = app.pointer.worldCurr;
      if (app.playerSide === 'droplet' && (app.pointer.isTouch || app.pointer.button === 2)) {
        app.uiState.previewBox = evaluateKillBox(app.world, ws.x, ws.y, wc.x, wc.y, 28);
      } else if (app.playerSide === 'fleet' && app.uiState.fleetBreakoutPreview) {
        app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, ws.x, ws.y, wc.x, wc.y);
      }
    }

    camera.update(app.world, rawDt, app.world.rng.fx);
    fx.update(rawDt);
    updateGuides();
    renderer.render(ctx, app.world, camera, fx, app.uiState, t, app.replayPlayer.active && !!app.replayPlayer.clip);

    hudCounter++;
    if (app.screen === 'playing' && hudCounter % 4 === 0) {
      updateHudDom();
      if (app.replayPlayer.active) updateReplayDockDom();
    }
  } else if (app.world && app.screen !== 'settlement') {
    updateGuides();
    renderer.render(ctx, app.world, camera, fx, app.uiState, t, app.replayPlayer.active && !!app.replayPlayer.clip);
  }

  if (app.screen === 'settlement' && currentReport().summary) {
    app.replayAnimTime = Math.min(3.0, app.replayAnimTime + rawDt);
    drawCalligraphyArt(
      replayCtx,
      currentReport().summary.replay,
      { x: 0, y: 0, w: replayCanvas.width, h: replayCanvas.height },
      app.replayAnimTime / 3.0,
      app.activeSnapshot,
      t.lang
    );
  }
}

const acquisition = createAcquisition(platform);
const renderSiteLike = initSiteLike(t, acquisition);
const renderFeedback = initFeedback(t);
const mixer = createMixer(audio, platform, t, toggleAudioMute);
const aboutPage = createAboutPage(t, renderer, audio, titleMotion, isDailyOnlineEnabled());
$('mix-dialog').addEventListener('close', () => aboutPage.syncAudio());
window.addEventListener('resize', resizeCanvas);
hydrateFromUrl();
resizeCanvas();
applyI18n();
const bootSharedCode =
  (typeof window !== 'undefined' && typeof window.__DROPLET_SHARED_REPLAY_CODE__ === 'string' && window.__DROPLET_SHARED_REPLAY_CODE__) ||
  (typeof window !== 'undefined' && window.location && /^\/r\/([A-Za-z0-9_-]{6,32})\/?$/.exec(window.location.pathname)?.[1]) ||
  '';

if (!bootSharedCode && !app.pendingSharedReplay && !window.__DROPLET_SHARED_REPLAY_NOT_FOUND__) {
  acquisition.open(t.lang, window.innerWidth <= 680);
}
if (typeof window !== 'undefined' && window.__DROPLET_SHARED_REPLAY_NOT_FOUND__) {
  showToast(t.t('sharedReplayNotFound'));
  if (window.location && /^\/r\//.test(window.location.pathname)) {
    window.history.replaceState(null, '', '/');
  }
} else if (bootSharedCode && isDailyOnlineEnabled()) {
  openSharedReplayByCode(bootSharedCode);
} else if (app.pendingSharedReplay) {
  startReplayPlayback(app.pendingSharedReplay);
  app.pendingSharedReplay = null;
} else if (app.pendingDailyHash !== null) {
  const val = app.pendingDailyHash.toLowerCase();
  if (val === 'alltime' || val === 'top20' || val === 'hall') {
    app.dailyModal.dayMode = 'alltime';
  } else if (val === 'yesterday' || val === prevUtcDateKey(utcDateKey())) {
    app.dailyModal.dayMode = 'yesterday';
  }
  app.pendingDailyHash = null;
  openDailyModal('title', app.playerSide);
}
// Start with the two recent personal battles and the two pinned demos.
queueReports([...loadSavedBattles(platform).slice(0, 2), ...FEATURED_REPLAYS]);
drawTitleProbe($('title-art'));
requestAnimationFrame(frame);
