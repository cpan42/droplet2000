import { createBrakeCue } from './ui/brakeCue.js';
import { createFiveLights } from './render/fiveLights.js';
import { playFleetSignal } from './audio/fiveLights.js';
import { advanceFleetOpening, fleetOpeningRate, fleetLockSeconds } from './render/fleetOpening.js';
import { createFrameQuality, liveDelta } from './render/frameQuality.js';
import { platform } from './core/platform.js';
import { createTranslator } from './core/i18n.js';
import { randomSeedCode, dailySeedCode, utcDateKey, prevUtcDateKey } from './core/rng.js';
import {
  DT,
  createWorld,
  stepWorld,
  computeMatchSummary,
  evaluateKillBox,
  evaluateBreakoutBox,
} from './core/world.js';
import { updateDropletAI } from './ai/dropletAI.js';
import { updateFleetAI } from './ai/fleetAI.js';
import { stepDropletMasterCoach, stepFleetMasterCoach } from './ai/masterCoach.js';
import { DepartureScene, DEPARTURE_SECONDS } from './render/departure.js';
import { drawTitleProbe } from './render/titlePlate.js';
import { Camera2D } from './render/camera.js';
import { FXSystem } from './render/fx.js';
import { BattleRenderer } from './render/renderer.js';
import { createMixer } from './ui/mixer.js';
import { ProceduralAudio } from './audio/audio.js';
import { medals, readCareer, recordCareer, recordMilestone } from './core/career.js';
import { twinSignals } from './core/fleetReport.js';
import { collectMoments, battleClips, clipSpeed } from './core/highlights.js';
import { renderBestLines, renderCareerResult, renderArchive, renderMoments } from './ui/career.js';
import { renderDebrief } from './ui/debrief.js';
import { isDemo, keyEvents, reportRank, formatClock, reportComparison, reportEvents, reportStats, fleetAdvice } from './ui/settlement.js';
import { buildSharePosterCanvas, buildShareCopy } from './ui/shareCard.js';
import { drawManualBackdrop } from './render/manualBackdrop.js';
import { renderTutorialModalContent, clearManualLibrary } from './ui/fieldManual.js';
import { renderLiveOnboardingBeat, lessonCopy, renderLessonKeys } from './ui/tutorial.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  applyReplayAction,
  finalizeReplayRecord,
  decodeReplayInput,
  isLegacyReplay,
  REPLAY_MAX_SAVED,
  loadSavedBattles,
  saveBattleRecord,
  deleteBattleRecord,
} from './core/replay.js';
import { loadBattleReport, queueReports, warmNextReport, forgetQueuedReport } from './core/reportLoader.js';
import { ClipCheckpoints, captureClipPoint, restoreClipPoint } from './core/clipCheckpoints.js';
import { FEATURED_REPLAYS } from './core/featuredReplays.js';
import {
  isDailyOnlineEnabled, isPrivacyOptOutEnabled, timeline, flushMetrics, discardExperience,
  getOrCreateDailyNickname,
  fetchArenaHonor,
  fetchSharedReplayByCode,
  sendGameplayMetric,
} from './core/dailyApi.js';
import {
  LESSON_PAUSE_SECONDS,
  LESSON_RESULT_SECONDS,
  trainingStep,
  trainingResult,
  frameTrainingOverview,
  createTrainingBattle,
  advanceTraining,
  issueTrainingOrder,
  trainingBoxSelection,
  trainingGroupRect,
  frameTrainingBattle,
  snapTrainingDrag,
} from './ui/training.js';
import { createCameraHints, showCameraHint } from './ui/cameraHints.js';
import { FleetCoach } from './ui/fleetCoach.js';
import { HuntFeedback, showHuntNotice } from './ui/huntFeedback.js';
import { FirstGuide, guideRect, skillFailure, openingGuide, rememberBox } from './ui/firstGuide.js';
import { closingQuotes, quoteSource } from './config/quotes.js';
import { createQuotePicker } from './ui/openingQuote.js';
import { createPauseTips } from './ui/pauseTips.js';
import { createFlightLog } from './ui/flightLog.js';
import { createAboutPage } from './ui/about.js';
import { initFeedback } from './ui/feedback.js';
import { observeVisit } from './core/journey.js';
import { bindPlayerHistory } from './core/playerHistory.js';
import { createPlayHistory, bindPlayHistory } from './core/playHistory.js';
import { createAcquisition } from './core/acquisition.js';
import { initSiteLike } from './ui/siteLike.js';
import { paintArenaScene } from './render/arena.js';
import { drawVaultBackdrop } from './render/vaultBackdrop.js';
import { $, escapeHtml } from './ui/dom.js';
import { availableBreakoutSlots } from './ui/breakoutSlots.js';
import { createBattleHud } from './ui/battleHud.js';
import { bindBattlePointer } from './ui/battlePointer.js';
import { createDailyArena } from './ui/dailyArena.js';
import { createReplaySharing } from './ui/replaySharing.js';
import { createReplayControls } from './ui/replayControls.js';

const journey = observeVisit(platform);
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');
let updateHuntChart;

const t = createTranslator(platform.detectLanguage());
const camera = new Camera2D();
const cameraHint = $('camera-hint');
const cameraHints = createCameraHints(platform, cameraHint);
const fx = new FXSystem();
const renderer = new BattleRenderer();
const pauseTips = createPauseTips(renderer);
const nextOpeningQuote = createQuotePicker();
const audio = new ProceduralAudio();
const drawBrakeCue = createBrakeCue(() => {
  if (match?.brake) match.brake.warnings++;
});

const settings = {
  muted: Boolean(platform.getStorage('dd_muted', false)),
  reduceFlash: Boolean(platform.getStorage('dd_flash', false)),
  reduceShake: Boolean(platform.getStorage('dd_shake', false)),
};
audio.setMuted(settings.muted);
const motionListeners = [];
const titleMotion = {
  get matches() { return settings.reduceFlash; },
  addEventListener(_type, fn) { motionListeners.push(fn); },
};

const app = {
  screen: 'title', // 'title' | 'intro' | 'playing' | 'paused' | 'ending' | 'departure' | 'settlement'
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
    orderMode: false,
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
    shipHover: null,
    previewBox: null,
    previewIsQueue: false,
    fleetDrag: null,
    fleetBreakoutPreview: null,
    pipOpen: window.innerWidth >= 780 && window.innerHeight >= 520,
    pipBoost: false, // false = Zoom Sync, true = Macro 2x Boost
    minimapOpen: window.innerWidth >= 820,
    slowMoAlpha: 0,
    reducedFx: settings.reduceFlash,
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
  obSkipped: 0,
  obRetry: null,
  obHint: null,
  obAnchor: null,
  guide: null,
  modalPrevScreen: null,
};

const seenMenus = new Set();
function trackUiAction(action) {
  if (action !== 'match_restart' && action !== 'match_quit') timeline.record(action);
  if (['pause_open','about_open','lang_toggle','audio_toggle','github_click','daily_alltime_tab'].includes(action)) {
    if (seenMenus.has(action)) return;
    seenMenus.add(action);
  }
  sendGameplayMetric({
    event: 'ui_action',
    action,
    side: app.playerSide || '',
    lang: t.lang,
    mobile: window.innerWidth <= 680,
  });
}

function openPauseMenu(manual = true) {
  if (match) match.quality.sample();
  liveLastFrame = false;
  app.screen = 'paused';
  $('pause-overlay').dataset.side = app.playerSide;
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

// The tour is shared, while completing each faction's drill stays independent.
let tourSeen = ['dd_tour_seen', 'dd_onboarding_done_droplet', 'dd_onboarding_done_fleet']
  .some(key => platform.getStorage(key) === true);

function startLiveOnboarding(side = 'droplet') {
  app.archivedReport = null;
  exitChallenge();
  endAttempt('quit');
  acquisition.first.quit();
  if (app.obActive && app.obStep.id !== 'intro') exitTraining();
  if (!app.obActive) {
    const { pipOpen, pipBoost, minimapOpen } = app.uiState;
    app.obView = { pipOpen, pipBoost, minimapOpen };
  }
  audio.unlock();
  setFirstGuide(null);
  app.uiState.fleetOpening = null;
  app.obActive = true;
  app.obSkipped = 0;
  app.obRetry = null;
  app.obSkipTour = tourSeen;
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
  $('hud').dataset.side = side;
  $('hud').classList.remove('hidden');
  lessonMetric('intro');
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
    $('live-guide-bar').classList.add('gesture-done');
  }
}

function frameLesson(smooth = false) {
  const { x, y, zoom } = camera;
  const scene = app.obStep.id;
  $('btn-lesson-reset').classList.toggle('hidden', scene !== 'pan' && scene !== 'zoom');
  frameTrainingBattle(camera, app.world);
  if (app.uiState.trainingOverview) {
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
  const step = trainingStep(app.playerSide, index, app.obSkipTour);
  app.obStep = step;
  app.obHint = app.obAnchor = null;
  app.obOpen = step.id === 'intro' || step.id === 'finish';
  app.obPause = 0;
  app.obMode = app.obOpen ? 'briefing' : step.tour ? 'tour' : step.id === 'arrival' ? 'arrival' : 'practice';
  $('hud').dataset.lesson = step.id;
  $('hud').dataset.side = app.playerSide;
  $('hud').classList.toggle('tour', step.tour);
  $('hud').classList.toggle('drill', Boolean(step.code));
  app.uiState.guideCountdown = step.id === 'arrival';
  app.uiState.trainingOverview = step.id === 'zoom' || step.id === 'rescue';
  app.uiState.trainingHideAutoBox = true;
  $('live-guide-bar').classList.remove('gesture-done');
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
  if (app.obOpen) renderLiveOnboardingBeat(step, app.obBattle, t.lang, lessonInput(), app.obSkipped);
  if (step.id === 'finish') {
    const outcome = app.obBattle.interrupted ? 'interrupted' : app.obSkipped ? 'assisted' : 'done';
    lessonMetric(outcome);
    if (outcome !== 'interrupted') trained.add(app.playerSide);
    if (outcome !== 'interrupted') trackUiAction('onboarding_done');
    if (outcome === 'assisted') rememberBox(app.playerSide, platform);
    if (outcome === 'done') platform.setStorage('dd_onboarding_done_' + app.playerSide, true);
  }
  updateLiveGuideDom();
  if (step.id === 'zoom' || step.id === 'pan' || (step.id === 'flare' && camera.portraitRotated)) frameLesson(true);
  else if (step.id === 'intro' || step.box) frameLesson();
  syncPipControlsUI();
}

function beginOnboardingPractice() {
  lessonMetric('start');
  lessonMetric(app.obSkipTour ? 'reuse' : 'tour');
  trackUiAction('onboarding_start');
  showLiveOnboardingBeat(1);
}

function clearBattleGesture() {
  app.pointer.down = app.pointer.panning = app.pointer.minimapPan = false;
  app.activeTouches.clear();
  app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
  app.uiState.slowMoAlpha = 0;
  canvas.style.cursor = 'default';
}

function exitTraining() {
  if (app.obStep.index && app.obStep.id !== 'finish') {
    lessonMetric('exit:' + app.obStep.id);
    trackUiAction('onboarding_skip');
  }
  app.obActive = app.obOpen = false;
  app.obMode = 'idle';
  clearBattleGesture();
  app.uiState.trainingTargets = null;
  app.obRetry = null;
  app.obBattle = app.obAnchor = app.obHint = app.obStep = null;
  app.modalPrevScreen = null;
  app.world = null;
  app.screen = 'title';
  Object.assign(app.uiState, app.obView);
  app.uiState.trainingOverview = app.uiState.guideCountdown = app.uiState.trainingHideAutoBox = false;
  delete $('hud').dataset.lesson;
  delete $('hud').dataset.side;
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
  if (!app.obStep.index) lessonMetric('skip');
  if (app.obStep.id === 'finish' && !app.obBattle.interrupted) fromLesson = side;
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
  const copy = lessonCopy(step, app.playerSide, t.lang, lessonInput());
  const stagePrefix = copy.phaseLabel ? copy.phaseLabel + ' · ' : (step.index + 1) + ' / ' + step.total + '　';
  $('lesson-stage').textContent = review
    ? (en ? 'Drill complete' : '演练告捷')
    : stagePrefix + copy.title;
  const pct = review ? 100 : Math.round(((step.index + (done ? 0.85 : 0.45)) / Math.max(1, step.total - 1)) * 100);
  $('lesson-progress-fill').style.width = Math.min(100, Math.max(6, pct)) + '%';
  $('lesson-view').textContent = step.id === 'row' && !done && !step.skipTour ? copy.view : '';
  $('live-guide-bar').classList.toggle('done', done);
  $('live-guide-bar').classList.toggle('review', review);
  $('live-guide-bar').classList.toggle('mouse', step.tour && lessonInput() === 'mouse');
  const message = $('live-guide-txt');
  if (review) {
    const { count, total } = trainingResult(app.obBattle);
    const fleet = app.playerSide === 'fleet';
    message.textContent = count + ' / ' + total + (en
      ? (fleet ? ' ships escaped.' : ' ships intercepted — hunt loop complete.')
      : (fleet ? ' 艘载人舰成功突围。' : ' 艘目标舰已拦截，两翼清场。'));
  } else if (app.uiState.trainingOverview && step.id !== 'rescue' && done) {
    message.textContent = en ? 'Ahead Four! Protect all five ships until they escape.' : '前进四！继续掩护，等 5 艘载人舰全部突围。';
  } else if ((step.tour || arrival) && !copy.action) {
    renderLessonKeys(message, copy.task, t.lang);
  } else if (done && step.id === 'cloud' && app.world.fleetState.cloudCage) {
    message.textContent = en ? 'Impact! The cloud blinds the Droplet.' : '撞击成功！金属云已致盲水滴。';
  } else if (done || app.obHint) {
    message.textContent = done ? copy.done : t.t(app.obHint.key, app.obHint.vars);
  } else {
    const [before, after] = copy.task.split(copy.action);
    const action = document.createElement('strong');
    renderLessonKeys(action, copy.action, t.lang);
    message.replaceChildren(before, action, after);
  }
  $('lesson-pace').textContent = done
    ? (step.pace < 1 ? t.t('trainSlow') : (en ? 'Executing…' : '指令执行中…'))
    : step.tour || review || arrival ? '' : t.t('trainWaiting');
  if (arrival) updateArrivalClock();
  if (!review && app.obBattle.objective) updateHuntCount();
  $('btn-lesson-reset').textContent = t.lang === 'en' ? 'Reset view' : '复位视角';
  $('btn-lesson-retry').classList.toggle('hidden', done || !app.obRetry);
  $('btn-lesson-retry').textContent = en ? 'Try it myself' : '重练上一步';
  $('btn-live-guide-next').textContent = review ? (en ? 'View summary →' : '进入演练小结 →')
    : step.id === 'pan' ? (en ? 'Start drill →' : '开始实操 →')
    : step.tour ? (en ? 'Next →' : '下一步 →') : t.t('guideNext');
  $('btn-live-guide-next').classList.toggle('hidden', done || arrival);
  $('btn-tour-skip').textContent = en ? 'Skip tour' : '跳过导览';
  $('btn-tour-skip').classList.toggle('hidden', !step.tour || step.id === 'pan');
  $('btn-live-guide-skip').textContent = t.lang === 'en' ? 'Exit' : '退出教学';
}

function updateHuntCount() {
  const { count, total } = trainingResult(app.obBattle);
  const label = (t.lang === 'en' ? 'Intercepted ' : '已拦截 ') + count + '/' + total;
  if ($('lesson-pace').textContent !== label) $('lesson-pace').textContent = label;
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
  // Keep only the most recent demonstration. The checkpoint restores ship
  // objects in place, including the targets referenced by the lesson director.
  const retry = demonstrate && typeof structuredClone === 'function'
    ? { battle: { ...app.obBattle }, point: captureClipPoint(app.world, app.obStep.index) } : null;
  if (!issueTrainingOrder(app.obBattle, app.obStep, coords)) {
    guideFeedback(app.obStep.box ? { key: 'guideEmpty' } : skillFailure(app.world, app.obStep.code));
    return;
  }
  lessonMetric((demonstrate ? 'demo:' : 'pass:') + app.obStep.id);
  app.obRetry = retry;
  if (demonstrate) app.obSkipped++;
  app.obMode = 'payoff';
  app.obHint = null;
  accumulator = 0;
  updateLiveGuideDom();
}

function setFirstGuide(guide) {
  if (guide && !guide.mark && guide !== match?.fleetCoach) {
    if (match) match.fleetCoach = null;
    cameraHints.start(false);
    if (match) match.hunt = null;
  }
  app.guide = guide;
  $('hud').classList.toggle('stealth', !!guide && guide === match?.fleetCoach);
  if (guide) $('guide-end').textContent = t.t(guide.side === 'fleet' ? 'trainRelease' : 'guideRelease');
  $('first-guide').classList.add('hidden');
  $('first-guide-demo').classList.add('hidden');
  $('hud').classList.remove('guiding');
  app.uiState.guideCountdown = false;
}

function updateFirstGuide() {
  const { guide, world } = app;
  const playing = app.screen === 'playing' && !app.replayPlayer.active;
  const tip = playing ? guide.message(world) : null;
  if (playing && !tip && ((guide.mark && guide.stage) || guide === match?.fleetCoach)) return setFirstGuide(null);
  const locked = playing && guide.side === 'fleet' && !world.fleetState.phase;
  // Only the manual guide supplies its own countdown during the command lock.
  app.uiState.guideCountdown = locked && !!tip;
  $('hud').classList.toggle('guiding', Boolean(tip));
  $('first-guide').classList.toggle('hidden', !tip);
  if (tip) {
    const clock = locked ? Math.ceil(fleetLockSeconds(world, app.uiState.fleetOpening)) + 's' : '';
    const reward = app.uiState.fleetAccent && tip.key === 'guideSplit';
    const message = (reward ? t.t('guideStealth') + '\n' : '') + t.t(tip.key, tip.vars || orderHint);
    if ($('first-guide-clock').textContent !== clock) $('first-guide-clock').textContent = clock;
    if ($('first-guide-text').textContent !== message) $('first-guide-text').textContent = message;
  }

  const aiming = app.pointer.down && app.pointer.orderMode;
  const rect = tip && !locked && !guide.boxed && !aiming && (guide === match?.fleetCoach
    ? guide.example(world, camera) : guideRect(world, camera, guide.anchor, false, guide.groups));
  if (rect?.anchor) guide.anchor = rect.anchor;
  drawGuideDemo(rect, false);
}

function drawGuideDemo(rect, training) {
  const demo = $('first-guide-demo');
  demo.classList.toggle('hidden', !rect);
  if (!rect) return;
  demo.classList.toggle('aiming', app.pointer.down && !app.pointer.panning);
  const room = rect.left > 192 && rect.left + rect.width + 115 < camera.width;
  demo.classList.toggle('labeled', training || (room && !!app.guide?.mark));
  const signal = training && app.playerSide === 'droplet' && !app.obStep.box;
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

function trySkill(code, source) {
  if (app.screen !== 'playing' || app.replayPlayer.active) return;
  if (app.obActive) {
    if (app.obMode !== 'practice') return;
    if (code === app.obStep.code) playLessonOrder();
    else guideFeedback({ key: app.obStep.box ? 'trainDrag' : 'trainSkill' });
    return;
  }
  if (dispatchPlayerAction(app.world, app.recorder, code)) {
    orderMetric('skill', code, source);
    acquisition.first.skill();
    if (app.guide?.mark) app.guide.usedSkill = true;
    if (app.guide?.skillError) {
      app.guide.until = 0;
      app.guide.skillError = false;
    }
  } else {
    audio.rejected();
    const error = skillFailure(app.world, code);
    if (match) timeline.skillFailed(app.world.tick, code, error.key, source);
    guideFeedback(error);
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
  if (!issueSelection(code, ...coords)) return;
  orderMetric('tap', code);
  acquisition.first.tap();
  if (app.guide?.mark && app.playerSide === 'droplet') app.guide.taps++;
}

function dragBox(code, start, end) {
  const coords = [start.x, start.y, end.x, end.y].map(Math.round);
  if (app.obActive) {
    if (app.obMode !== 'practice' || !app.obStep.box) return;
    const drag = app.obStep.id !== 'row' ? snapTrainingDrag(app.obBattle.targets, camera.zoom, coords) : coords;
    const selection = trainingBoxSelection(app.obBattle, app.obStep, drag);
    if (selection.error) return guideFeedback({ key: selection.error, vars: selection.vars });
    playLessonOrder(selection.coords);
    return;
  }
  const hit = issueSelection(code, ...coords);
  if (hit) {
    if (code === 'B' && match?.mode === 'custom') fx.optics.commit(app.world.droplet.activeBox);
    orderMetric('drag', code);
    acquisition.first.box(app.world.tick);
    match?.hunt?.drag(app.world, code === 'N' && app.world.droplet.queuedBox);
    if (match) rememberBox(app.playerSide, platform);
  } else if (match) {
    const full = code === 'O' && availableBreakoutSlots(app.world) <= 0;
    timeline.record('drag_failed', app.world.tick, full ? 'busy' : 'empty');
  }
  if (!app.guide || app.guide.boxed) return;
  if (hit) {
    if (app.guide.mark) {
      if (!app.guide.nextBox(app.world.tick)) setFirstGuide(null);
    } else app.guide.onBox(app.world.tick);
  } else {
    const busy = code === 'O' && evaluateBreakoutBox(app.world, ...coords).count > 0;
    app.guide.mark?.(busy ? 'busy' : 'empty');
    guideFeedback({ key: busy ? 'guideBusy' : 'guideEmpty' });
  }
}

const huntNotice = $('hunt-notice');
let shownNotice;
function updateGuides() {
  const coach = match?.fleetCoach;
  if (coach && app.screen === 'playing' && coach.ready(app.world)) setFirstGuide(coach);
  const current = coach?.notice || match?.hunt?.notice;
  app.uiState.fleetAccent = current?.group && app.world.tick < current.until ? current.group : null;
  if (app.guide) updateFirstGuide();
  const notice = current && app.screen === 'playing' && !app.guide && app.world.tick < current.until
    ? current : undefined;
  if (shownNotice !== notice) {
    shownNotice = notice;
    huntNotice.classList.toggle('hidden', !notice);
    if (notice) showHuntNotice(huntNotice, notice, t.lang === 'en');
  }
  if (match?.mode === 'custom') {
    const busy = app.screen !== 'playing' || document.hidden || app.pointer.down || app.activeTouches.size ||
      notice || $('hud').classList.contains('guiding');
    cameraHints.update(app.world, busy, key =>
      showCameraHint(cameraHint, key, lessonInput(), t.lang === 'en', app.world, camera, renderer, app.uiState));
  }
  if (!app.obActive) return;
  const { targets } = app.obBattle;
  const highlight = app.playerSide === 'droplet' && targets.length > 0;
  app.uiState.trainingTargets = targets.length ? targets : null;
  const practice = app.obMode === 'practice';
  const boxing = practice && app.obStep.box;
  const signal = highlight && practice && !boxing;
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

function exitChallenge() {
  if (!app.challengeInfo && $('challenge-banner').classList.contains('hidden')) return;
  app.challengeInfo = null;
  app.urlSeedLocked = false;
  $('challenge-banner').classList.add('hidden');
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('seed');
  history.replaceState(null, '', url);
}

function saveWarning() {
  showToast(t.lang === 'en' ? 'Replay not saved. Export it before leaving.' : '录像未能保存，离开前可手动导出。');
}

function storeImport(rec, notify = true) {
  if (!saveBattleRecord(platform, rec)) {
    app.unsavedReplay = rec;
    saveWarning();
  } else {
    app.unsavedReplay = null;
    updateMyBattlesBadge();
    if (notify) showToast(t.t('replayImportOk'));
  }
}

function hydrateFromUrl() {
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  if (hash && hash.includes('replay=')) {
    const rec = decodeReplayInput(hash);
    if (rec) {
      rec._source = 'shared';
      app.pendingSharedReplay = rec;
      storeImport(rec, false);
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
  if (platform.getViewport().isTouch) bToggle.textContent = bToggle.textContent.replace(' (M)', '');
  if (app.obActive) syncLessonSpot();
}

let viewport, renderCap = 2;
function sizeBattleCanvas(cap) {
  renderCap = cap;
  const dpr = Math.min(viewport.dpr, cap);
  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function resizeCanvas() {
  lastTitleFrame = -Infinity;
  const vp = viewport = platform.getViewport();
  match?.quality.reset();
  sizeBattleCanvas(renderCap);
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
const motionListeners = [];
const titleMotion = {
  get matches() { return settings.reduceFlash; },
  addEventListener(_type, fn) { motionListeners.push(fn); },
};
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
  $('arena-close-info').setAttribute('aria-label', t.t('closeDialog'));
  $('daily-callsign-val').title = t.t('arenaRoster');
  $('arena-rules').textContent = t.t('arenaRules') + '  ⓘ';
  $('arena-kicker').textContent = t.t('arenaKicker');
  $('arena-reset').textContent = t.t('arenaReset');
  $('btn-daily-roll-modal').title = t.t('dailyRollNickTip');
  $('btn-daily-roll-modal').setAttribute('aria-label', t.t('dailyRollNickTip'));
  $('btn-daily-roll-nick').title = t.t('dailyRollNickTip');
  $('btn-daily-roll-nick').setAttribute('aria-label', t.t('dailyRollNickTip'));
  $('t-daily-submit-title').textContent = t.t('dailySubmitTitle');
  $('inp-daily-nick').title = t.t('arenaCallsignRule');
  $('inp-daily-nick').placeholder = t.t('dailyNickPlaceholder');
  $('btn-daily-submit').textContent = t.t('dailySubmitBtn');
  $('btn-daily-open-board').textContent = t.t('dailyViewBoardBtn');
  $('t-settle-breakdown').textContent = t.t('lossDetails');
  $('t-settle-share').textContent = t.t('shareOptions');
  $('t-title').innerHTML = `<span class="t-pre">${escapeHtml(t.t('titlePre'))}</span><span class="t-main">${escapeHtml(t.t('titleMain'))}</span>`;
  $('t-title').setAttribute('aria-label', t.t('title'));
  $('t-kicker-droplet').textContent = t.t('kickerDroplet');
  $('t-kicker-fleet').textContent = t.t('kickerFleet');
  for (const button of [$('btn-lang'), $('btn-about-lang')]) {
    button.textContent = t.lang === 'en' ? '中文' : 'EN';
    button.lang = t.lang === 'en' ? 'zh-CN' : 'en';
    button.setAttribute('aria-label', t.lang === 'en' ? '切换到中文' : 'Switch to English');
  }
  syncAudioButtonsUI();
  $('t-play-droplet').textContent = t.t('playDroplet');
  $('t-play-droplet-desc').textContent = t.t('playDropletDesc');
  $('t-play-fleet').textContent = t.t('playFleet');
  $('t-tribute').textContent = t.t('disclaimer');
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
  $('t-about-priv-body').textContent = t.t('aboutPrivacyBody') + (playHistory ? ' ' + t.t('historyHelp') : '');
  $('history-label').textContent = t.t('historyLabel');
  historyText?.(t.lang);
  playerHistory?.localize(t.lang);
  $('history-help').textContent = t.t('historyHelp');
  const privacyLink = $('t-turnstile-privacy');
  if (privacyLink.href) {
    privacyLink.parentElement.classList.remove('hidden');
    $('t-turnstile-notice').textContent = t.t('turnstileNotice');
    privacyLink.textContent = t.t('turnstilePrivacy');
  }
  $('t-paused').textContent = t.t('paused');
  $('btn-resume').textContent = t.t('resume');
  $('btn-pause-restart').textContent = t.t('restart');
  $('btn-pause-title').textContent = t.t('backTitle');
  $('t-reduce-flash').textContent = t.t('reduceFlash');
  $('t-reduce-shake').textContent = t.t('reduceShake');
  syncOrderHint();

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
  $('t-training-label').textContent = t.t('btnOnboarding');
  $('t-training-hint').textContent = t.t('trainingHint');
  $('btn-pause-tutorial').textContent = t.t('btnPauseTutorial');
  $('guide-end').textContent = t.t(app.playerSide === 'fleet' ? 'trainRelease' : 'guideRelease');
  $('btn-guide-again').textContent = t.t('guideAgain');
  $('btn-guide-skip').textContent = t.t('guideSkip');
  $('btn-pause-onboarding').textContent = t.t('btnPauseOnboarding');
  if (app.tutOpen) renderManualPage();
  if (app.obOpen) renderLiveOnboardingBeat(app.obStep, app.obBattle, t.lang, lessonInput(), app.obSkipped);
  updateLiveGuideDom();
  $('btn-coach-same-seed').textContent = t.t('btnCoachSameSeed');
  $('btn-rep-challenge').textContent = t.t('btnRepChallenge');
  $('btn-rep-share').textContent = t.t('btnRepShare');
  $('btn-rep-follow').textContent = t.t('repFollow');
  $('btn-rep-save').textContent = t.t('btnExport');
  $('btn-rep-exit').textContent = t.t('repExit');
  updateMyBattlesBadge();

  if (app.challengeInfo) {
    const b = $('challenge-banner');
    const { seed, score, side } = app.challengeInfo;
    b.dataset.side = side;
    b.textContent = t.t('challengeBanner', { seed, score, side: t.t(side === 'fleet' ? 'playFleet' : 'playDroplet') });
    const exit = document.createElement('button');
    exit.className = 'pill-btn';
    exit.textContent = t.lang === 'en' ? 'Leave challenge' : '退出挑战';
    exit.onclick = exitChallenge;
    b.append(' ', exit);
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

function startNewMatch(side = app.playerSide, skipIntro = false, rollFreshSeed = false, fromTitle = false, replayChallenge = false) {
  if (app.obActive) return startLiveOnboarding(app.playerSide);
  endAttempt('restart');
  if (app.archivedReport) app.dailyMatchKey = null;
  app.archivedReport = null;
  audio.unlock();
  closeDailyModal();
  app.replayPlayer.active = false;
  app.replayPlayer.record = null;
  app.dailySubmitted = false;
  app.uiState.fiveLights = createFiveLights(group => playFleetSignal(audio, group));
  app.uiState.fleetOpening = side === 'fleet' ? { unlockedAt: null, settings } : null;
  if (app.uiState.fleetOpening) {
    accumulator = 0;
    app.simTimeScale = 1;
  }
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
  app.uiState.shipHover = null;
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
    enterPlayingState(replayChallenge);
  } else {
    app.screen = 'intro';
    $('intro-overlay').dataset.side = side;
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

function enterPlayingState(replayChallenge = false) {
  liveLastFrame = false;
  app.screen = 'playing';
  if (!app.obOpen && app.seed !== 'TUT-01') {
    const mode = app.dailyMatchKey ? 'daily' : (replayChallenge || app.challengeInfo) ? 'challenge'
      : app.seed === dailySeedCode(prevUtcDateKey(getDailyNowMs())) ? 'practice' : 'custom';
    const side = app.playerSide;
    match = { side, mode, skills: new Set(), active: false, fromLesson: fromLesson === side };
    cameraHints.start(mode === 'custom');
    if (mode === 'custom' && !trained.has(side)) setFirstGuide(openingGuide(side, platform, sampleMatch));
    if (side === 'fleet' && mode === 'custom') match.fleetCoach = new FleetCoach();
    if (side === 'droplet' && app.guide?.mark) match.hunt = new HuntFeedback();
    match.quality = createFrameQuality(window.innerWidth <= 680, sampleMatch, sizeBattleCanvas);
    if (side === 'fleet') match.brake = { warnings: 0, interrupts: 0, clouds: 0 };
    timeline.start(side, mode);
    playerHistory?.start(side, mode);
    journey.play();
    playHistory?.start(side);
    if (sharedLanding) journey.signal('shared:start');
    if (match.fromLesson) lessonMetric('play');
    fromLesson = '';
    if (mode === 'practice') journey.signal('arena:practice');
    if (mode === 'daily') {
      const key = side + app.dailyMatchKey;
      if (arenaStarts.has(key)) journey.signal('arena:retry');
      arenaStarts.add(key);
      journey.signal('arena:play');
    }
    sendGameplayMetric({
      event: 'match_start',
      controls: lessonInput() === 'mouse' ? 'left1' : undefined,
      trained: trained.has(side),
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

let finalFrameUntil = 0;

function finishMatch() {
  // Check before recordCareer grants the first-battle medal.
  app.departureSeen ||= platform.getStorage('dd_departure_seen', false) === true ||
    Boolean(readCareer(platform).awards.contact);
  setFirstGuide(null);
  app.summary = computeMatchSummary(app.world);

  // Auto-save completed battle to local "My Battles" vault!
  if (app.recorder && !app.replayPlayer.active) {
    const rec = finalizeReplayRecord(app.recorder, app.summary, {
      engineVer: app.world.engineVer,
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
      if (mode === 'daily') journey.signal('arena:finish');
      const baseline = match?.quality.flush(canvas.width * canvas.height);
      if (match) playHistory?.finish(app.summary.rank);
      if (match) playerHistory?.end('finish', app.summary);
      timeline.record('finish', app.world.tick, app.summary.rank, app.summary.score, app.summary.escaped, app.summary.destroyed);
      sendGameplayMetric({
        event: 'match_end',
        baseline,
        engine: app.world.engineVer,
        savedFlagships: app.summary.playerSide === 'fleet' ? app.summary.savedFlagships : undefined,
        active: !!match?.active,
        brake: match?.active && match.brake ? {
          ...match.brake,
          saved: Object.values(app.world.fleetState.brakes || {}).filter(hit => hit.savedTick != null).length,
        } : undefined,
        skills: [...(match?.skills || [])],
        trained: trained.has(app.playerSide),
        visit: acquisition.finish(),
        side: app.summary.playerSide,
        mode: match?.mode || mode,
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
    cameraHints.start(false);
    match = null;
    app.checkpoints = app.clipRecorder.forClips(app.clips);
    app.clipRecorder = null;
    saveBattleRecord(platform, rec, {
      summary: app.summary, clips: app.clips, checkpoints: app.checkpoints, careerResult: app.careerResult, dailyMatchKey: app.dailyMatchKey,
    });
    updateMyBattlesBadge();
  }

  // Commit the last tick immediately. Let the final effects play at normal speed.
  clearBattleGesture();
  accumulator = 0;
  app.simTimeScale = 1;
  updateHudDom();
  $('hud').inert = true;
  app.screen = 'ending';
  finalFrameUntil = performance.now() + 1500;
}

function leaveBattlefield() {
  $('hud').inert = false;
  $('hud').classList.add('hidden');
  if (app.departureSeen || app.seed === 'TUT-01') return enterSettlement();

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
  app.activeSnapshot = null;
  app.replayAnimTime = 0;
  app.screen = 'settlement';
  if (!app.archivedReport) {
    acquisition.first.report();
    timeline.record('report');
  }
  if (!app.archivedReport && app.lastSavedRecord && !app.lastSavedRecord.featured) {
    const saved = loadSavedBattles(platform).some(rec => rec?.id === app.lastSavedRecord.id);
    if (saved) showToast(t.t('replaySavedToast'));
    else saveWarning();
  }
  document.querySelectorAll('#settlement-overlay details').forEach((d) => {
    d.open = false;
  });
  $('settlement-overlay').classList.remove('hidden');
  activeEventLogFilter = 'key';
  populateSettlementUI();
  $('settlement-overlay').querySelector('.settlement-card').scrollTop = 0;
  $('event-log-list').scrollTop = 0;
}

function populateSettlementUI() {
  const { summary: s, lastSavedRecord, careerResult, clips, dailyMatchKey } = currentReport();
  $('settlement-overlay').dataset.side = s.playerSide;
  $('settlement-overlay').classList.toggle('archived', Boolean(app.archivedReport));
  $('btn-settle-title').textContent = '← ' + t.t(app.archivedReport ? 'btnMyBattles' : 'backTitle');
  $('btn-settle-battles').textContent = t.t(app.archivedReport ? 'backTitle' : 'btnMyBattles');
  const rankInfo = reportRank(s, t);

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
  renderMoments(clips, t, playMoment, s.playerSide === 'fleet');
  $('settle-quote').textContent = rankInfo.quote;
  // Only a personally completed match has a career result. Never unlock via imported recordings.
  const log = $('survivor-link');
  const hint = $('survivor-hint');
  const pair = s.survivorPair;
  const show = careerResult && s.playerSide === 'fleet' && (pair || !readCareer(platform).awards.twinLights);
  log.classList.toggle('hidden', !show || !pair);
  hint.classList.toggle('hidden', !show || pair);
  if (show) {
    const signals = twinSignals(s);
    const ship = signals.find(Boolean);
    const en = t.lang === 'en';
    let text = en ? 'Twin Lights · Save Quantum and Bronze Age together.' : '两点微光 · 同局救出量子号和青铜时代号。';
    if (pair) text = en ? 'Twin Lights · View flight log ›' : '两点微光　·　查看航行日志 ›';
    else if (ship) {
      const other = signals[0] ? (en ? 'Quantum' : '量子号') : (en ? 'Bronze Age' : '青铜时代号');
      text = en ? ship.nameEn + ' awaits a signal from ' + other + '…' : ship.nameZh + '已突围，仍在等待' + other + '的信号……';
    }
    flightLog.showSignal(pair ? log : hint, signals, text);
  }
  $('settle-history').textContent = reportComparison(s, t);
  $('settle-stats').innerHTML = reportStats(s, t).map(({ label, value }) =>
    `<div class="stat-box"><div class="k">${escapeHtml(label)}</div><div class="v mono">${escapeHtml(value)}</div></div>`
  ).join('');
  $('settle-enemy-line').textContent = '';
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
  if (s.totalDistance && s.playerSide === 'droplet') {
    distEl.textContent = t.t('distLineDroplet', { d: s.totalDistance.toLocaleString(), avg: s.avgDistPerKill });
  }

  const flEl = $('settle-fleets-line');
  if (s.playerSide === 'droplet' && flEl && s.fleetBreakdown) {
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
  coachCard.classList.toggle('hidden', !!isDemo(lastSavedRecord) && !currentReport().baseline);
  if (!isDemo(lastSavedRecord)) {
    const needsHelp = s.rank === 'B' || s.rank === 'C' || s.rank === 'D';
    coachCard.classList.toggle('highlight', needsHelp);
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
      diag = fleetAdvice(s, t);
    }
    $('coach-card-diag').textContent = diag;
  }

  updateHuntChart = renderDebrief(currentReport(), t, playMoment, showToast, app);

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
    }
  }
}

bindBattlePointer({
  app, canvas, camera, renderer, audio, onLessonCameraMove, learnCamera, guideFeedback, tapSelection, dragBox,
  lockedDrag: () => { if (match) timeline.record('drag_failed', app.world.tick, 'locked'); },
});

function learnCamera(key) {
  if (app.screen === 'playing' && !app.replayPlayer.active) cameraHints.learned(key, app.world.tick);
}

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
  if (camera.targetZoom !== previous) {
    learnCamera('zoom');
    onLessonCameraMove('zoom');
  }
  if (app.screen === 'title' && titleMotion.matches) lastTitleFrame = -Infinity;
}

canvas.addEventListener('wheel', zoomWithWheel, { passive: false });
$('title-overlay').addEventListener('wheel', zoomWithWheel, { passive: false });

window.addEventListener('keydown', (e) => {
  if (flightLog.opened || $('mix-dialog').open || playerHistory?.promptOpen) return;
  if ($('arena-dialog').open) {
    if (e.code === 'Escape' && !e.isComposing) {
      e.preventDefault();
      $('arena-dialog').close();
    }
    return;
  }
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
      else {
        const open = $('battles-list').querySelector('[aria-expanded=true]');
        if (open && $('battles-list').offsetHeight) {
          open.click();
          open.focus();
        } else closeBattlesModal();
      }
    }
    return;
  }
  if (app.screen === 'settlement') {
    if (e.isComposing || e.repeat) return;
    if (e.code === 'Escape') backFromReport();
    else if (e.code === 'KeyR') $('btn-settle-replay').click();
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
  // Keep repeat dispatch intact. Only the optional timeline distinguishes its origin.
  const source = e.repeat ? 'repeat' : 'keyboard';
  if (e.code === 'KeyQ') trySkill(human ? 'H' : 'S', source);
  else if (e.code === 'KeyE') trySkill(human ? 'R' : 'F', source);
  else if (e.code === 'Space') {
    e.preventDefault();
    trySkill(human ? 'Z' : 'D', source);
  }
});

window.addEventListener('keyup', (e) => {
  app.keysDown.delete(e.code);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    match?.quality.sample();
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
$('btn-guide-skip').addEventListener('click', () => {
  cameraHints.start(false);
  app.guide?.mark?.('skip');
  if (match) match.hunt = match.fleetCoach = null;
  rememberBox(app.playerSide, platform);
  setFirstGuide(null);
});
$('btn-guide-again').addEventListener('click', () => {
  setFirstGuide(new FirstGuide(app.playerSide));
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
$('btn-ob-tour').addEventListener('click', () => {
  app.obSkipTour = false;
  showLiveOnboardingBeat(0);
});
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
$('btn-lesson-retry').addEventListener('click', () => {
  if (!app.obRetry || app.screen !== 'playing' || app.obMode === 'payoff') return;
  const { battle, point } = app.obRetry;
  app.obRetry = null;
  app.obBattle = battle;
  app.obSkipped--;
  restoreClipPoint(app.world, [point], point.tick);
  fx.clear();
  clearBattleGesture();
  showLiveOnboardingBeat(point.actionIdx);
  frameLesson();
});
$('btn-live-guide-next').addEventListener('click', () => {
  if (app.screen !== 'playing') return;
  if (app.obStep.id === 'pan') {
    tourSeen = true;
    platform.setStorage('dd_tour_seen', true);
  }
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
$('btn-pause-restart').addEventListener('click', () => { startNewMatch(app.playerSide, true, true); });
function quitToTitle() {
  app.archivedReport = null;
  app.clipRecorder = null;
  setFirstGuide(null);
  if (app.obActive) { exitTraining(); return; }
  exitChallenge();
  endAttempt('quit');
  acquisition.first.quit();
  app.dailyMatchKey = null;
  app.screen = 'title';
  $('pause-overlay').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('title-overlay').classList.remove('hidden');
  app.world = null;
}
$('btn-pause-title').addEventListener('click', quitToTitle);

function lessonInput() {
  return platform.getViewport().isTouch ? 'touch' : 'mouse';
}

const orderHint = {};
function syncOrderHint() {
  const touch = platform.getViewport().isTouch;
  $('guide-start').classList.toggle('mouse', !touch);
  orderHint.click = t.t(touch ? 'guideTap' : 'guideClick');
  orderHint.hold = t.t(touch ? 'guideFinger' : 'guideLeft');
  $('guide-start').textContent = orderHint.hold;
}
document.documentElement.classList.toggle('reduce-motion', settings.reduceFlash);
for (const [id, key] of [['flash', 'reduceFlash'], ['shake', 'reduceShake']]) {
  const input = $('chk-' + id);
  input.checked = settings[key];
  input.onchange = () => {
    settings[key] = input.checked;
    platform.setStorage('dd_' + id, input.checked);
    if (id === 'flash') {
      app.uiState.reducedFx = input.checked;
      document.documentElement.classList.toggle('reduce-motion', input.checked);
      for (const fn of motionListeners) fn();
    }
  };
}

function leaveSettlement() {
  exitChallenge();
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
$('btn-settle-replay').addEventListener('click', () => {
  const demo = isDemo(currentReport().lastSavedRecord);
  startNewMatch(app.playerSide, true, !demo, false, demo);
});
$('btn-settle-swap').addEventListener('click', () => startNewMatch(app.playerSide === 'droplet' ? 'fleet' : 'droplet', true, false));
$('btn-copy-event-log').addEventListener('click', async () => {
  const logs = reportEvents(currentReport().summary);
  if (logs.length === 0) return;
  const header = `${t.t('eventLogTitle')} #${currentReport().summary.seedCode}`;
  const lines = logs.map((item) => `[${formatClock(item.tick / 60)}] ${formatTelemetryText(item)}`);
  const ok = await platform.copyText(`${header}\n${lines.join('\n')}`);
  showToast(ok ? t.t('eventLogCopiedToast') : t.t('copyFailed'));
});

let activeEventLogFilter = 'key';

function getEventLogCategory(key) {
  if (key === 'evCollision' || key === 'evShipCollide' || key === 'evShipCollideCloud') return 'collision';
  if (
    key === 'evScoutPair' ||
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
  $('t-event-log-title').textContent = t.lang === 'en' ? logs.length + ' events' : '共 ' + logs.length + ' 条记录';
  const highlights = keyEvents(logs, currentReport().summary.playerSide);
  const counts = { key: highlights.length, all: logs.length, collision: 0, breakout: 0, combat: 0 };
  for (let i = 0; i < logs.length; i++) {
    const cat = getEventLogCategory(logs[i].key);
    if (counts[cat] !== undefined) counts[cat]++;
  }

  const tabs = [
    ['key', 'eventLogFilterKey'],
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

  const filtered = activeEventLogFilter === 'key' ? highlights : activeEventLogFilter === 'all'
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

$('btn-export-png').addEventListener('click', async () => {
  if (!currentReport().summary) return;
  trackUiAction('export_png');
  try {
    const { summary, lastSavedRecord } = currentReport();
    const poster = buildSharePosterCanvas(summary, t, isDemo(lastSavedRecord));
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
  const { summary, lastSavedRecord } = currentReport();
  const ok = await platform.copyText(buildShareCopy(summary, t, isDemo(lastSavedRecord)));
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

function announceMilestone(id, date) {
  if (!recordMilestone(platform, id, date)) return '';
  if (!$('battles-overlay').classList.contains('hidden')) {
    renderArchive(platform, t, app.battlesReturnScreen === 'settlement' ? app.careerResult?.earned : [], openFlightLog);
  }
  const medal = medals.find(item => item[0] === id);
  return t.lang === 'en' ? 'Achievement unlocked · ' + medal[3] : '解锁成就 · ' + medal[2];
}

function syncArenaHonor(date) {
  const message = announceMilestone('hall', date);
  if (message) showToast(message);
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
      scroll: $('battles-list').scrollTop,
    };
    const opened = app.archivedReport;
    report.upgrade?.then(updated => {
      if (!updated) return;
      opened.summary = updated.summary;
      opened.clips = updated.clips;
      if (opened === app.archivedReport && app.screen === 'settlement') {
        renderMoments(updated.clips, t, playMoment, true);
        opened.refreshFates?.(updated.summary);
      }
    });
    app.playerSide = rec.playerSide;
    app.seed = rec.seed;
    app.difficulty = rec.difficulty;
    app.challengeInfo = null;
    $('title-overlay').classList.add('hidden');
    $('battles-overlay').classList.add('hidden');
    enterSettlement();
    $('btn-settle-title').focus({ preventScroll: true });
  } catch {
    if (app.archivedReport) returnToBattles();
    showToast(t.t(isLegacyReplay(rec) ? 'reportLegacyUnavailable' : 'reportUnavailable'));
  } finally {
    button.textContent = t.t('btnDetails');
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (reportLoad === load) reportLoad = null;
  }
}

function returnToBattles(archive = false) {
  const { previous, filter, scroll, lastSavedRecord } = app.archivedReport;
  app.archivedReport = null;
  Object.assign(app, previous);
  activeEventLogFilter = filter;
  const live = app.screen === 'settlement';
  $('title-overlay').classList.toggle('hidden', live);
  $('settlement-overlay').classList.toggle('hidden', !live);
  if (live) {
    populateSettlementUI();
  }
  if (archive) return openBattlesModal(app.screen, true);
  $('battles-overlay').classList.remove('hidden');
  renderBattlesList();
  $('battles-list').scrollTop = scroll;
  const button = [...document.querySelectorAll('.btn-rep-details')].find(b => b.dataset.id === String(lastSavedRecord.id));
  (button || $('btn-close-battles')).focus({ preventScroll: true });
  drawVaultBackdrop($('vault-backdrop'), renderer.shipSprites);
}

function backFromReport() {
  const origin = app.archivedReport?.coachOrigin;
  if (origin) {
    app.archivedReport = origin.archive;
    app.activeSnapshot = origin.shot;
    app.replayAnimTime = origin.time;
    activeEventLogFilter = origin.filter;
    populateSettlementUI();
    $('settlement-overlay').querySelector('.settlement-card').scrollTop = origin.scroll;
    $('btn-coach-same-seed').focus({ preventScroll: true });
    return;
  }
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
  renderArchive(platform, t, returnScreen === 'settlement' ? app.careerResult?.earned : [], openFlightLog);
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
  const year = String(new Date().getFullYear());
  const rows = listEl.getElementsByClassName('battle-item');
  // Wait for scrolling to settle. Don't enqueue every row passed on a fast swipe.
  listEl.onscroll = () => {
    clearTimeout(vaultScrollTimer);
    vaultScrollTimer = setTimeout(() => {
      if (!listEl.offsetHeight) return;
      const bounds = listEl.getBoundingClientRect();
      const visible = items.filter((rec, i) => {
        const row = rows[i]?.getBoundingClientRect();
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

  const en = t.lang === 'en';
  const columns = en ? ['Escaped', 'Score', 'Time'] : ['逃逸 / 突围', '得分', '用时'];
  listEl.innerHTML = `
    <div class="battle-head" aria-hidden="true">
      <span>${en ? 'Rank' : '评级'}</span><span>${en ? 'Side' : '阵营'}</span>
      <div class="battle-columns">${columns.map(c => `<span>${c}</span>`).join('')}</div>
    </div>`;
  for (const rec of items) {
    const sm = rec.summary || {};
    const fleet = rec.playerSide === 'fleet';
    const legacy = isLegacyReplay(rec);
    const side = fleet ? (en ? 'Fleet' : '人类舰队') : (en ? 'Droplet' : '三体水滴');
    const title = `${side} #${rec.seed}`;
    const tag = rec.featured ? 'badgeFeatured'
      : rec.author === 'AI Coach' ? 'vaultCoach'
      : rec._source === 'shared' || rec._source === 'import' || String(rec.id).startsWith('imp_') ? 'vaultImported'
      : /^D-\d{8}$/.test(rec.seed) ? 'vaultDaily' : '';
    const date = formatDateShort(rec.createdAt);
    const count = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
    const labels = [fleet ? (en ? 'Saved' : '突围') : (en ? 'Escaped' : '逃逸'), ...columns.slice(1)];
    const stats = [count(sm.escaped), count(sm.score),
      Number.isFinite(sm.elapsedSec) ? formatClock(sm.elapsedSec) : '—'];
    const rank = /^(SSS|SS|[SABCD])$/.test(sm.rank) ? sm.rank : '—';
    const row = document.createElement('div');
    row.className = `battle-item${rec.featured ? ' featured' : ''}${legacy ? ' legacy' : ''}`;
    row.setAttribute('role', 'group');
    row.dataset.side = fleet ? 'fleet' : 'droplet';
    row.setAttribute('aria-label', title + ' · ' + date);
    row.innerHTML = `
      <div class="battle-rank">${escapeHtml(rank)}</div>
      <div>
        <div class="battle-name">
          <strong class="battle-side">
            <svg viewBox="0 0 24 20" aria-hidden="true">${fleet
              ? '<path d="M5 6 16 9 23 10 16 11 5 14 8 10Z M1 1 13 4 1 6 3 4Z M1 14 13 16 1 19 3 16Z"/>'
              : '<path d="M22 2C18 6 12 15 8 17A5.5 5.5 0 0 1 3 7C7 5 17 4 22 2ZM4 11Q3 14 7 15Q5 14 4 11Z" fill-rule="evenodd"/>'}</svg>
            ${side}
          </strong>
          ${tag ? `<span class="battle-tag">${t.t(tag)}</span>` : ''}
          ${legacy ? `<span class="battle-tag battle-legacy" title="${escapeHtml(t.t('vaultLegacyTip'))}">${t.t('vaultLegacy')}</span>` : ''}
        </div>
        <time title="${date}">${date.startsWith(year) ? date.slice(5) : date}</time>
      </div>
      <dl class="battle-stats battle-columns">${stats.map((value, i) =>
        `<div><dt>${labels[i]}</dt><dd aria-label="${labels[i]} ${value}">${value}</dd></div>`).join('')}</dl>
      <div class="battle-actions">
        <button class="pill-btn btn-rep-watch"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1L11 7 1 13Z"/></svg>${t.t('btnPlay')}</button>
        <button class="pill-btn btn-rep-details" title="${t.t('reportHint')}">${t.t('btnDetails')}</button>
        <button class="pill-btn btn-rep-more" aria-expanded="false" aria-label="${en ? 'More actions' : '更多操作'}">•••</button>
      </div>
      <div class="battle-extra hidden">
        <span class="battle-seed">#${escapeHtml(rec.seed)}</span>
        <button class="pill-btn btn-rep-share">${t.t('btnShare')}</button>
        <button class="pill-btn btn-rep-exp">${t.t('btnExport')}</button>
        ${rec.featured ? '' : `<button class="pill-btn btn-rep-del">${t.t('btnDelete')}</button>`}
      </div>
    `;
    const more = row.querySelector('.btn-rep-more');
    more.onclick = () => {
      const previous = listEl.querySelector('[aria-expanded=true]');
      if (previous && previous !== more) previous.click();
      const expanded = !row.querySelector('.battle-extra').classList.toggle('hidden');
      more.setAttribute('aria-expanded', String(expanded));
      if (expanded) row.scrollIntoView({ block: 'nearest' });
    };
    const original = en ? rec.titleEn || rec.title : rec.title;
    if (original && tag === 'vaultImported') row.querySelector('.battle-seed').title = original;
    const tipParts = [];
    if (Number.isFinite(sm.destroyed)) tipParts.push((en ? 'Destroyed ' : '歼灭 ') + count(sm.destroyed));
    if (Number.isFinite(sm.totalDistance) && sm.totalDistance > 0) {
      tipParts.push((en ? 'Flight path ' : '航程 ') + count(sm.totalDistance) + ' km');
      if (sm.destroyed && Number.isFinite(sm.avgDistPerKill)) {
        tipParts.push(sm.avgDistPerKill + (en ? ' km per kill' : ' km/舰'));
      }
    }
    if (tipParts.length) row.querySelector('.battle-stats').title = tipParts.join(' · ');
    const details = row.querySelector('.btn-rep-details');
    details.dataset.id = rec.id;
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

function finishCoach(rec, report) {
  const { summary: original, lastSavedRecord: source } = currentReport();
  const coachOrigin = {
    archive: app.archivedReport, shot: app.activeSnapshot, time: app.replayAnimTime,
    filter: activeEventLogFilter, scroll: $('settlement-overlay').querySelector('.settlement-card').scrollTop,
  };
  // Keep comparison data local to the report, outside the shareable replay.
  if (!source?._source && !String(source?.id).startsWith('imp_') &&
      original.seedCode === rec.seed && original.playerSide === rec.playerSide && original.difficulty === rec.difficulty) {
    const { rank, escaped, score } = original;
    report.baseline = { rank, escaped, score, scoreVersion: original.scoreVersion };
  }
  if (!saveBattleRecord(platform, rec, report)) saveWarning();
  updateMyBattlesBadge();
  exitReplayPlayback();
  app.archivedReport = { ...report, lastSavedRecord: rec, coachOrigin };
  enterSettlement();
  $('btn-settle-title').focus({ preventScroll: true });
}

function exitReplayPlayback() {
  app.uiState.fleetOpening = null;
  app.unsavedReplay = null;
  app.replayPlayer.active = false;
  app.replayPlayer.liveCoach = false;
  app.replayPlayer.record = null;
  app.replayPlayer.clipRecorder = null;
  app.replayPlayer.coachRecorder = null;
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
  }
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
  storeImport(rec);
  startReplayPlayback(rec);
}

$('btn-coach-same-seed').addEventListener('click', () => {
  const { summary, lastSavedRecord } = currentReport();
  if (!summary || isDemo(lastSavedRecord)) return;
  trackUiAction('ai_coach_same_seed');
  startLiveAiCoachDemo({
    seed: summary.seedCode,
    engineVer: lastSavedRecord?.engineVer,
    playerSide: summary.playerSide,
    difficulty: summary.difficulty,
    returnScreen: 'settlement',
  });
});
$('btn-rep-challenge').addEventListener('click', () => {
  trackUiAction('replay_challenge');
  if (landingReplay && app.replayPlayer.record === landingReplay) journey.signal('shared:challenge');
  exitChallenge();
  const rp = app.replayPlayer;
  const seed = (rp.record && rp.record.seed) || app.seed;
  const side = (rp.record && rp.record.playerSide) || app.playerSide;
  app.seed = seed;
  app.dailyMatchKey = null;
  app.replayPlayer.active = false;
  app.replayPlayer.liveCoach = false;
  $('replay-dock').classList.add('hidden');
  $('rep-coach-tip').classList.add('hidden');
  startNewMatch(side, true, false, false, true);
});

$('btn-my-battles').addEventListener('click', () => openBattlesModal('title'));
$('btn-settle-battles').addEventListener('click', () => app.archivedReport ? leaveSettlement() : openBattlesModal('settlement'));
$('btn-close-battles').addEventListener('click', closeBattlesModal);

// Invalidate outstanding imports even if the player later returns to this screen.
let replayRequest = 0;
for (const event of ['click', 'pagehide', 'hashchange']) {
  window.addEventListener(event, () => { replayRequest++; }, true);
}
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') replayRequest++;
}, true);

async function openSharedReplayByCode(code, importing = false) {
  if (!code || !isDailyOnlineEnabled()) return;
  const request = ++replayRequest;
  const stale = () => request !== replayRequest || app.replayPlayer.active || (importing
    ? $('battles-overlay').classList.contains('hidden') : app.screen !== 'title');
  showToast(t.t('sharedReplayLoading'));
  try {
    const res = await fetchSharedReplayByCode(code);
    if (stale()) return;
    const rec = decodeReplayInput(res.replayDdr1);
    if (!rec) throw new Error('decode_failed');
    const rankTag = rec.summary?.rank || res.rank || '';
    const suffix = rankTag ? ` (${rankTag})` : '';
    const labelDate = res.dailyKey ? res.dailyKey : `#${res.seed}`;
    rec.title = `${res.nickname} · ${labelDate}${suffix}`;
    rec.titleEn = `${res.nickname} · ${labelDate}${suffix}`;
    if (!rec.engineVer && res.engineVer) rec.engineVer = res.engineVer;
    rec._source = 'shared';
    if (!importing) landingReplay = rec;
    if (importing) {
      storeImport(rec);
    } else {
      app.battlesReturnScreen = 'title';
    }
    startReplayPlayback(rec);
    if (!importing) journey.signal('shared:play');
  } catch (error) {
    if (stale()) return;
    journey.signal('fault:replay');
    if (error.name === 'TimeoutError') showToast(t.lang === 'en' ? 'Replay timed out. Retry.' : '加载录像超时，请重试。');
    else if (navigator.onLine === false) showToast(t.lang === 'en' ? 'Offline. Reconnect and retry.' : '网络已断开，请联网后重试。');
    else showToast(t.t(error.status === 404 ? 'sharedReplayNotFound' : 'dailyReplayErr'));
  }
}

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
  const request = ++replayRequest;
  reader.onload = () => {
    if (request !== replayRequest) return;
    trackUiAction('replay_import');
    importReplayFromText(String(reader.result || ''));
  };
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

$('btn-rep-save').onclick = () => exportReplayFile(app.replayPlayer.record);
$('btn-rep-exit').addEventListener('click', exitReplayPlayback);

// =========================================================================
// Main 60Hz Loop
// =========================================================================
let lastTime = performance.now(), liveLastFrame = false;
let accumulator = 0;
let hudCounter = 0;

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
    // At 30 Hz, run the first 15 battle seconds at 4× without stepping past the cutoff.
    const openingTicksLeft = 15 / DT - app.world.tick;
    const steps = openingTicksLeft > 0 ? Math.min(8, openingTicksLeft) : 2;
    for (let step = 0; step < steps; step++) {
      stepWorld(app.world, updateDropletAI, updateFleetAI);
      fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
      app.world.events.length = 0;
    }
    camera.updateZoom(2 * DT);
    fx.update(steps * DT);
  }
  renderer.render(ctx, app.world, camera, fx, null, t);
}

function soundScene() {
  if (flightLog.opened || aboutPage.opened || app.tutOpen) return 'silence';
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
  const elapsed = Math.max(.001, (now - lastTime) / 1000);
  const rawDt = Math.min(.05, elapsed);
  lastTime = now;
  const live = match && app.screen === 'playing' && !document.hidden && !app.replayPlayer.active && !app.obActive;
  const seconds = live && liveLastFrame ? liveDelta(elapsed) : 0;
  liveLastFrame = !!live;
  if (match && !live) match.quality.sample();
  if (!match && renderCap !== 2 && app.screen !== 'ending') sizeBattleCanvas(2);
  let logicMs = 0, tickBefore = 0, lostMs = 0, dragMs = 0;
  audio.update(soundScene(), app.world);
  if (flightLog.opened) return flightLog.frame(now);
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

  if ((app.screen === 'playing' || app.screen === 'ending') && app.world) {
    const rp = app.replayPlayer;
    if (app.screen === 'ending') {
      if (now >= finalFrameUntil) return leaveBattlefield();
    } else if (rp.active) {
      app.uiState.slowMoAlpha = 0;
      app.simTimeScale = 1.0;
      if (rp.lastActionAge > 0) rp.lastActionAge = Math.max(0, rp.lastActionAge - rawDt);
      if (rp.coachTipAge > 0) rp.coachTipAge = Math.max(0, rp.coachTipAge - rawDt);
      if (rp.seeking) {
        prepareMoment(rp);
        if (rp.seeking) return;
      }
      if (!rp.paused && !app.world.finished) {
        if (sharedLanding && rp.record === landingReplay && !document.hidden && sharedTime < 10) {
          sharedTime += rawDt;
          if (sharedTime >= 10) journey.signal('shared:watch');
        }
        const openingRate = fleetOpeningRate(app.uiState.fleetOpening);
        accumulator += rawDt * openingRate * (rp.clip ? clipSpeed(rp.clip, app.world.tick) : rp.speed);
        const maxSteps = Math.ceil(openingRate * Math.min(16, Math.max(4, rp.speed * 2)));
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
          if (advanceFleetOpening(app.uiState, app.world)) {
            accumulator /= openingRate;
            updateHudDom();
          }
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
              engineVer: rp.record.engineVer,
              title: `AI 同种子示范（#${aiSum.seedCode} · ${aiSum.playerSide === 'fleet' ? '突围' : '逃逸'} ${aiSum.escaped}）`,
              titleEn: `AI Same-Seed Demo (#${aiSum.seedCode} · ${aiSum.playerSide === 'fleet' ? 'Saved' : 'Escaped'} ${aiSum.escaped})`,
            });
            const clips = battleClips(rp.moments, aiSum, app.world.tick);
            const report = { summary: aiSum, clips, checkpoints: rp.clipRecorder.forClips(clips) };
            return finishCoach(savedAi, report);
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
          if (app.obBattle.objective) updateHuntCount();
          if (app.obStep.id === 'cloud' && !app.obBattle.cloudHit && app.world.fleetState.cloudCage) {
            app.obBattle.cloudHit = true;
            updateLiveGuideDom();
          }
          if (app.obBattle.signalTick != null) {
            if (!app.uiState.trainingOverview) {
              app.uiState.trainingOverview = true;
              updateLiveGuideDom();
              frameLesson(true);
            }
            const { count, total } = trainingResult(app.obBattle);
            const progress = (t.lang === 'en' ? 'Escaped ' : '已突围 ') + count + ' / ' + total;
            if ($('lesson-pace').textContent !== progress) $('lesson-pace').textContent = progress;
          }
          fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
          audio.consumeWorldEvents(app.world);
          app.world.events.length = 0;
          accumulator -= DT;
          if (next) {
            app.obPause = app.obStep.lastAction ? LESSON_RESULT_SECONDS : LESSON_PAUSE_SECONDS;
            if (app.obMode === 'arrival') updateArrivalClock();
            else if (!app.uiState.trainingOverview && !app.obBattle.objective) $('lesson-pace').textContent = '';
            break;
          }
        }
      }
    } else {
      // V2.8 #1 Tactical Slow-Mo (Bullet-Time) while player is dragging a Kill-Box or Fleet Box/Scatter!
      // Only scales accumulator (DT = 1/60 remains exact), keeping 100% bit-exact determinism!
      const openingRate = fleetOpeningRate(app.uiState.fleetOpening);
      const locked = openingRate > 1;
      const isLiveDraggingOrder =
        !locked &&
        app.pointer.down &&
        !app.pointer.panning &&
        !app.pointer.minimapPan &&
        ((app.playerSide === 'droplet' && app.pointer.orderMode) ||
          (app.playerSide === 'fleet' && Boolean(app.uiState.fleetBreakoutPreview)));
      const targetScale = isLiveDraggingOrder ? 0.28 : 1.0;
      const scaleLerp = 1 - Math.exp(-18 * rawDt);
      app.simTimeScale += (targetScale - app.simTimeScale) * scaleLerp;
      if (Math.abs(app.simTimeScale - targetScale) < 0.01) app.simTimeScale = targetScale;
      app.uiState.slowMoAlpha = Math.max(0, (1 - app.simTimeScale) / 0.72);

      // Spend only this foreground interval. Never queue a backlog across orders.
      const start = performance.now();
      tickBefore = app.world.tick;
      const dt = match ? seconds : rawDt;
      const rate = locked ? openingRate : app.simTimeScale;
      accumulator += dt * rate;
      lostMs = (elapsed - dt) * 1000;
      if (!locked) dragMs = dt * (1 - rate) * 1000;
      let steps = 0;
      while (accumulator >= DT) {
        // Preserve the old step budget, then allow extra ticks only with CPU headroom.
        if (steps >= (locked ? 5 : 3) && performance.now() - start >= 12) {
          const remainder = accumulator % DT;
          lostMs += (accumulator - remainder) * 1000 / rate;
          accumulator = remainder;
          break;
        }
        stepWorld(app.world, updateDropletAI, updateFleetAI);
        collectMoments(app.moments, app.world);
        app.clipRecorder.observe(app.world, app.moments, app.recorder.actions.length);
        if (app.world.tick === 1800) journey.signal('fps:' + (fx.lowPerfMode ? 'low' : 'ok'), false);
        acquisition.first.advance(app.world.tick);
        fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
        const hunt = match?.hunt;
        if (hunt) {
          for (const event of app.world.events) {
            if (event.type === 'energy_gain') hunt.clear(event, app.world.tick);
          }
        }
        audio.consumeWorldEvents(app.world, hunt?.accent || match?.fleetCoach?.accent, fx.optics.firstImpact);
        if (match?.fleetCoach) match.fleetCoach.accent = null;
        if (hunt) hunt.accent = null;
        app.world.events.length = 0;
        accumulator -= DT;
        steps++;
        if (advanceFleetOpening(app.uiState, app.world)) {
          // Convert any remaining part of this frame back to real time.
          accumulator /= openingRate;
          updateHudDom();
        }

        if (app.world.finished) {
          finishMatch();
          break;
        }
      }
      logicMs = performance.now() - start;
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
      if (app.playerSide === 'droplet' && app.pointer.orderMode) {
        app.uiState.previewBox = evaluateKillBox(app.world, ws.x, ws.y, wc.x, wc.y, 28);
      } else if (app.playerSide === 'fleet' && app.uiState.fleetBreakoutPreview) {
        app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, ws.x, ws.y, wc.x, wc.y);
      }
    }

    camera.update(app.world, rawDt, app.world.rng.fx);
    fx.update(rawDt);
    app.uiState.scopeClip = app.replayPlayer.active && !settings.reduceShake && !settings.reduceFlash
      ? app.replayPlayer.clip : null;
    updateGuides();
    const lights = app.screen === 'playing' && !app.obActive && !app.replayPlayer.active && app.uiState.fiveLights;
    // Resize before painting, otherwise changing canvas.width erases this frame.
    // Attribute the previous draw submission to its following frame interval.
    if (live && match) match.quality.sample(now, canvas.width * canvas.height, viewport.dpr,
      logicMs, match.paintMs, app.world.tick - tickBefore, lostMs, dragMs);
    app.uiState.distantHulls = live && match?.quality.light;
    const paintStart = performance.now();
    renderer.render(ctx, app.world, camera, fx, app.uiState, t, app.replayPlayer.active && !!app.replayPlayer.clip, lights || null);

    if (app.screen === 'playing' && (!app.obActive || app.obStep.id === 'rescue')) {
      drawBrakeCue(ctx, camera, app.world, audio, t.lang, app.replayPlayer.active);
    }
    if (live && match) match.paintMs = performance.now() - paintStart;
    hudCounter++;
    if (app.screen === 'playing' && hudCounter % 4 === 0) {
      updateHudDom();
      if (app.replayPlayer.active) updateReplayDockDom();
    }
  } else if (app.world && app.screen !== 'settlement') {
    updateGuides();
    renderer.render(ctx, app.world, camera, fx, app.uiState, t, app.replayPlayer.active && !!app.replayPlayer.clip);
  }

  if (app.screen === 'settlement') updateHuntChart?.(rawDt);
}

const playHistory = isDailyOnlineEnabled()
  ? createPlayHistory(platform, () => !isPrivacyOptOutEnabled(), sendGameplayMetric, discardExperience)
  : null;
const acquisition = createAcquisition(platform, playHistory);
const playerHistory = playHistory && bindPlayerHistory(platform, $);
const historyText = playHistory && bindPlayHistory(playHistory, $);
if (isDailyOnlineEnabled()) {
  // First-match deltas can be queued by other listeners during the same event.
  window.addEventListener('pagehide', () => { flushMetrics(); queueMicrotask(flushMetrics); });
  document.addEventListener('visibilitychange', () => {
    timeline.record(document.hidden ? 'hidden' : 'visible');
    if (document.hidden) flushMetrics();
  });
}
let match = null;
let sharedLanding = false;
let sharedTime = 0, landingReplay;
let fromLesson = '';
const trained = new Set();
const arenaStarts = new Set();

function lessonMetric(stage) {
  journey.signal('lesson:' + app.playerSide[0] + ':' + stage, false);
}
// Reuse the aggregate sampling cadence, including the final partial FPS sample.
function sampleMatch(data) {
  sendGameplayMetric(data);
  const tick = app.world.tick;
  if (data.event === 'quality') {
    timeline.record('fps', tick, data.fps);
    playerHistory?.sample();
  }
  else if (data.key.startsWith('box:')) {
    const stage = data.key.split(':')[2];
    if (stage !== 'busy' && stage !== 'empty') timeline.record('guide', tick, stage);
  } else {
    const [, , , from, to] = data.key.split(':');
    timeline.record('downscale', tick, +from, +to);
  }
}
function orderMetric(kind, code, source) {
  if (!match) return;
  if (kind === 'skill') timeline.record(code, app.world.tick, source);
  else {
    timeline.selection(app.world, kind, code);
    if (code === 'O' && match.fleetCoach) {
      match.fleetCoach.order(app.world, kind === 'drag');
      if (app.guide === match.fleetCoach) setFirstGuide(null);
    }
  }
  acquisition.first.command(app.world, kind, code);
  if (kind === 'skill') match.skills.add(code);
  playHistory?.command(app.world, kind, code, match.skills);
  if (code === 'Z' && match.brake) match.brake.clouds++;
  if (code === 'H' && match.brake && app.world.fleetState.lastBrake?.tick === app.world.tick) match.brake.interrupts++;
  if (match.active) return;
  match.active = true;
  const seconds = Math.max(0, app.world.tick - (app.playerSide === 'fleet' ? 900 : 0)) / 60;
  journey.signal('order:' + app.playerSide[0] + ':' + (seconds < 10 ? 'early' : seconds < 30 ? 'mid' : 'late'), false);
  if (match.fromLesson) lessonMetric('order');
  acquisition.first.action();
}
function endAttempt(reason) {
  if (!match) return;
  const seconds = (app.world?.tick || 0) / 60;
  match.quality.flush(canvas.width * canvas.height);
  timeline.record(reason, app.world?.tick || 0);
  playerHistory?.end(reason);
  journey.signal('exit:' + match.side[0] + ':' + reason + ':' + (seconds < 30 ? 'early' : seconds < 60 ? 'mid' : 'late'), false);
  trackUiAction('match_' + reason);
  if (renderCap !== 2) sizeBattleCanvas(2);
  cameraHints.start(false);
  match = null;
}
const { buildActionDock, updateHudDom, formatTelemetryText } = createBattleHud({
  app, t, camera, audio, settings, updateArrivalClock, trySkill,
});
const { copyShareShortUrl, shareReplayRecord, exportReplayFile } = createReplaySharing({
  t, showToast, announceMilestone, acquisition,
});
const {
  getReplayActionLabel, inferReplayCoachTip, startReplayPlayback, startLiveAiCoachDemo,
  playMoment, prepareMoment, focusMoment, updateReplayDockDom,
} = createReplayControls({
  app, t, camera, fx, renderer, audio, settings, setFirstGuide, syncPipControlsUI, updateHudDom,
  currentReport, cancelReportLoad, showToast, acquisition, exitChallenge, resetClock: () => { accumulator = 0; },
});
const {
  getDailyNowMs, syncDailyModalChrome, renderCurrentDailyBoard,
  openDailyModal, closeDailyModal,
} = createDailyArena({
  app, t, renderer, trackUiAction, showToast, startNewMatch, exitChallenge, syncArenaHonor, journey,
  copyShareShortUrl, startReplayPlayback,
});
const renderSiteLike = initSiteLike(t, acquisition);
const renderFeedback = initFeedback(t);
const mixer = createMixer(audio, platform, t, toggleAudioMute);
const flightLog = createFlightLog(t, audio, titleMotion);
function openFlightLog() {
  trackUiAction('flight_log_open');
  flightLog.open();
}
$('survivor-link').onclick = openFlightLog;
const aboutPage = createAboutPage(t, renderer, audio, titleMotion, isDailyOnlineEnabled());
$('mix-dialog').addEventListener('close', () => aboutPage.syncAudio());
window.addEventListener('resize', resizeCanvas);
hydrateFromUrl();
resizeCanvas();
applyI18n();
// An empty replay tag marks a missing share. Plain static hosts can still use the URL.
const sharedReplay = document.querySelector('meta[name="droplet-replay"]');
const bootSharedCode = sharedReplay?.content ?? /^\/r\/([A-Za-z0-9_-]{6,32})\/?$/.exec(location.pathname)?.[1];
const missingReplay = sharedReplay?.content === '';
const invalidLink = location.hash.includes('replay=') && !app.pendingSharedReplay;
if (invalidLink) journey.signal('fault:replay');
sharedLanding = !!(bootSharedCode || app.pendingSharedReplay || missingReplay || invalidLink);
if (sharedLanding) journey.signal('shared:land');
if (!sharedLanding) {
  acquisition.open(t.lang, window.innerWidth <= 680);
  playerHistory?.open();
}
if (missingReplay) {
  journey.signal('fault:replay');
  showToast(t.t('sharedReplayNotFound'));
  if (window.location && /^\/r\//.test(window.location.pathname)) {
    window.history.replaceState(null, '', '/');
  }
} else if (bootSharedCode && isDailyOnlineEnabled()) {
  history.replaceState(null, '', '/');
  openSharedReplayByCode(bootSharedCode);
} else if (app.pendingSharedReplay) {
  history.replaceState(null, '', location.href.split('#')[0]);
  landingReplay = app.pendingSharedReplay;
  startReplayPlayback(app.pendingSharedReplay);
  journey.signal('shared:play');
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
} else if (location.search === '?preview=twin-lights' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  flightLog.open();
}
// Start with the two recent personal battles and the two pinned demos.
queueReports([...loadSavedBattles(platform).slice(0, 2), ...FEATURED_REPLAYS]);
drawTitleProbe($('title-art'));
journey.ready();
requestAnimationFrame(frame);
