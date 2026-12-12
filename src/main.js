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
  getHistoricalKillFraction,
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
import { drawTitleProbe } from './render/titlePlate.js';
import { Camera2D } from './render/camera.js';
import { FXSystem } from './render/fx.js';
import { BattleRenderer } from './render/renderer.js';
import { ProceduralAudio } from './audio/audio.js';
import { drawCalligraphyArt, buildSharePosterCanvas, buildShareCopy } from './ui/shareCard.js';
import { renderTutorialModalContent, renderLiveOnboardingBeat, getLiveOnboardingBeatMeta } from './ui/tutorial.js';
import {
  createReplayRecorder,
  dispatchPlayerAction,
  applyReplayAction,
  finalizeReplayRecord,
  encodeReplayToShareCode,
  decodeReplayInput,
  loadSavedBattles,
  saveBattleRecord,
  deleteBattleRecord,
} from './core/replay.js';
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
  submitDailyScore,
  fetchDailyReplay,
  shareReplayOnline,
  fetchSharedReplayByCode,
  buildShareShortUrl,
  sendGameplayMetric,
} from './core/dailyApi.js';
import { initFeedback } from './ui/feedback.js';
import { initSiteLike } from './ui/siteLike.js';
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
const audio = new ProceduralAudio();

const settings = {
  muted: Boolean(platform.getStorage('dd_muted', false)),
  reduceFlash: Boolean(platform.getStorage('dd_flash', false)),
  reduceShake: Boolean(platform.getStorage('dd_shake', false)),
};
audio.setMuted(settings.muted);

const app = {
  screen: 'title', // 'title' | 'intro' | 'playing' | 'paused' | 'settlement'
  playerSide: 'droplet',
  difficulty: 'normal',
  seed: randomSeedCode(),
  challengeInfo: null,
  world: null,
  summary: null,
  recorder: null,
  lastSavedRecord: null,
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
  introTimer: 0,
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
  obActive: false,
  obOpen: false,
  obBeat: 0,
  obMode: 'idle', // 'idle' | 'briefing' | 'practice' | 'payoff'
  obFromFirstVisit: false,
  obPayoffTimer: null,
  modalPrevScreen: null,
};

function clearOnboardingSpotlights() {
  document.querySelectorAll('.ob-spotlight').forEach((el) => el.classList.remove('ob-spotlight'));
}

function applyOnboardingSpotlight(key) {
  clearOnboardingSpotlights();
  if (key === 'hud') {
    const el = document.querySelector('.hud-top');
    if (el) el.classList.add('ob-spotlight');
  } else if (key === 'dock') {
    const eBar = $('energy-bar-wrap');
    const dock = $('action-dock');
    if (eBar) eBar.classList.add('ob-spotlight');
    if (dock) dock.classList.add('ob-spotlight');
  } else if (key === 'minimap') {
    const pip = $('pip-controls');
    const mm = $('minimap-controls');
    if (pip) pip.classList.add('ob-spotlight');
    if (mm) mm.classList.add('ob-spotlight');
  }
}

function trackUiAction(action) {
  sendGameplayMetric({
    event: 'ui_action',
    action,
    side: app.playerSide || '',
    lang: t.lang,
    mobile: window.innerWidth <= 680,
  });
}

function openTutorialModal(tab = 'overview') {
  trackUiAction('manual_open');
  if (!app.tutOpen && !app.obOpen && app.screen === 'playing') {
    app.modalPrevScreen = 'playing';
    app.screen = 'paused';
  }
  app.tutOpen = true;
  app.tutTab = tab || 'overview';
  renderTutorialModalContent(app.tutTab, t.lang);
  $('tutorial-overlay').classList.remove('hidden');
}

function closeTutorialModal(keepPaused = false) {
  app.tutOpen = false;
  $('tutorial-overlay').classList.add('hidden');
  if (!keepPaused && app.modalPrevScreen === 'playing') {
    app.screen = 'playing';
    app.modalPrevScreen = null;
  } else if (app.modalPrevScreen === 'pauseMenu') {
    app.modalPrevScreen = null;
    if (!keepPaused && app.screen === 'paused') $('pause-overlay').classList.remove('hidden');
  }
}

function startLiveOnboarding(fromFirstVisit = false) {
  trackUiAction('onboarding_start');
  clearTimeout(app.obPayoffTimer);
  clearOnboardingSpotlights();
  app.obActive = true;
  app.obFromFirstVisit = fromFirstVisit;
  app.obBeat = 0;
  app.obMode = 'briefing';
  app.modalPrevScreen = null;
  // Launch a real live Droplet match immediately so player learns directly inside the actual battlefield!
  app.seed = 'TUT-01';
  startNewMatch('droplet', true, false);
  // Advance 14 ticks so Droplet & 2,000-ship three-fleet matrix gleam vividly on frame 1!
  for (let k = 0; k < 14; k++) {
    stepWorld(app.world, updateDropletAI, updateFleetAI);
    fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
    app.world.events.length = 0;
  }
  updateHudDom();
  showLiveOnboardingBeat(0);
}

function showLiveOnboardingBeat(beatIdx) {
  clearTimeout(app.obPayoffTimer);
  app.obActive = true;
  app.obBeat = beatIdx;
  app.obMode = 'briefing';
  app.obOpen = true;
  app.screen = 'paused';
  $('live-guide-bar').classList.add('hidden');

  // Guarantee enough energy on Beat 3 (Skills) so player can ALWAYS fire Q or E immediately!
  if (beatIdx === 3 && app.world && app.world.droplet) {
    app.world.droplet.energy = Math.max(app.world.droplet.energy, 45);
    updateHudDom();
  }
  const bt = renderLiveOnboardingBeat(beatIdx, t.lang, app.obFromFirstVisit);
  if (beatIdx === 4) trackUiAction('onboarding_done');
  applyOnboardingSpotlight(bt.spotlight);
  $('onboarding-overlay').classList.remove('hidden');
}

function beginOnboardingPractice() {
  const bt = getLiveOnboardingBeatMeta(app.obBeat, t.lang);
  if (!bt.practiceKind) {
    showLiveOnboardingBeat(app.obBeat + 1);
    return;
  }
  clearOnboardingSpotlights();
  app.obOpen = false;
  app.obMode = 'practice';
  $('onboarding-overlay').classList.add('hidden');
  app.screen = 'playing';
  updateLiveGuideDom();
}

function skipLiveOnboarding(returnToTitle = false) {
  if (app.obActive && app.obBeat < 4) trackUiAction('onboarding_skip');
  clearTimeout(app.obPayoffTimer);
  clearOnboardingSpotlights();
  app.obActive = false;
  app.obOpen = false;
  app.obMode = 'idle';
  app.modalPrevScreen = null;
  $('onboarding-overlay').classList.add('hidden');
  $('live-guide-bar').classList.add('hidden');
  platform.setStorage('dd_onboarding_done', true);

  if (returnToTitle) {
    app.screen = 'title';
    $('hud').classList.add('hidden');
    $('pause-overlay').classList.add('hidden');
    $('title-overlay').classList.remove('hidden');
    app.world = null;
  } else if (app.world && !app.world.finished) {
    app.screen = 'playing';
  }
}

function updateLiveGuideDom() {
  const bar = $('live-guide-bar');
  const txt = $('live-guide-txt');
  const bNext = $('btn-live-guide-next');
  const bSkip = $('btn-live-guide-skip');
  if (!bar || !txt) return;
  if (!app.obActive || (app.obMode !== 'practice' && app.obMode !== 'payoff') || app.replayPlayer.active) {
    bar.classList.add('hidden');
    return;
  }
  const bt = getLiveOnboardingBeatMeta(app.obBeat, t.lang);
  const en = t.lang === 'en';
  const isDone = app.obMode === 'payoff';
  bar.classList.toggle('done', isDone);
  txt.textContent = isDone ? (bt.doneMsg || '') : (bt.taskMsg || '');
  if (bNext) {
    bNext.textContent = en ? 'Next →' : '下一步 →';
    bNext.classList.toggle('hidden', isDone);
  }
  if (bSkip) bSkip.textContent = en ? 'Skip' : '跳过教学';
  bar.classList.remove('hidden');
}

function advanceLiveGuide(kind) {
  if (!app.obActive || app.obMode !== 'practice') return;
  const bt = getLiveOnboardingBeatMeta(app.obBeat, t.lang);
  if (!bt || bt.practiceKind !== kind) return;
  app.obMode = 'payoff';
  updateLiveGuideDom();
  clearTimeout(app.obPayoffTimer);
  // Let player enjoy real explosions / skill beam live before pausing smoothly into the next beat!
  const delayMs = kind === 'camera' ? 1350 : 2250;
  app.obPayoffTimer = setTimeout(() => {
    if (app.obActive && app.obMode === 'payoff') {
      showLiveOnboardingBeat(app.obBeat + 1);
    }
  }, delayMs);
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
  if (params.target) app.challengeInfo = { seed: app.seed, score: params.target };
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
  if (app.uiState.minimapOpen) {
    wrap.style.left = `${rect.x}px`;
    const toggleY = camera.width < 820 ? rect.y - 26 : rect.y + rect.h + 5;
    wrap.style.top = `${toggleY}px`;
    wrap.style.right = 'auto';
    bToggle.textContent = t.t('minimapHide');
  } else {
    wrap.style.left = 'auto';
    wrap.style.right = '12px';
    wrap.style.top = `${Math.max(camera.hudTopPad + 8, camera.height - (camera.width < 820 ? camera.hudBottomPad + 60 : 36))}px`;
    bToggle.textContent = t.t('minimapShow');
  }
}

function resizeCanvas() {
  lastTitleFrame = -Infinity;
  const vp = platform.getViewport();
  canvas.width = Math.floor(vp.width * vp.dpr);
  canvas.height = Math.floor(vp.height * vp.dpr);
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
  camera.resize(vp.width, vp.height);
  if (app.screen === 'title') fitTitleCamera();
  else if (app.world) camera.resetForWorld(app.world);
  syncPipControlsUI();
}

function syncAudioButtonsUI() {
  const label = settings.muted ? t.t('soundOff') : t.t('soundOn');
  $('btn-audio').textContent = label;
  $('btn-pause-audio').textContent = label;
  const hudAudio = $('btn-hud-audio');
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
  renderSiteLike();
  renderFeedback();
  document.documentElement.lang = t.lang === 'en' ? 'en' : 'zh-CN';
  document.querySelector('.side-grid').setAttribute('aria-label', t.t('chooseSide'));
  $('t-teardrop-quote').textContent = t.t('quoteTeardrop');
  $('btn-close-tut').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-close-about').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-close-battles').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-close-daily').setAttribute('aria-label', t.t('closeDialog'));
  $('btn-daily-battle').textContent = t.t('btnDailyBattle');
  $('t-daily-title').textContent = t.t('dailyModalTitle');
  $('btn-daily-tab-droplet').textContent = t.t('playDroplet');
  $('btn-daily-tab-fleet').textContent = t.t('playFleet');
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
  $('btn-lang').textContent = t.lang === 'en' ? '中文' : 'EN';
  syncAudioButtonsUI();
  $('t-play-droplet').textContent = t.t('playDroplet');
  $('t-play-droplet-desc').textContent = t.t('playDropletDesc');
  $('t-play-fleet').textContent = t.t('playFleet');
  $('t-play-fleet-desc').textContent = t.t('playFleetDesc');
  $('t-tribute').textContent = t.t('disclaimer');
  $('t-disclaimer').textContent = isDailyOnlineEnabled() ? t.t('privacyNote') : '';
  $('btn-about').textContent = t.t('btnAbout');
  $('t-about-title').textContent = t.t('aboutTitle');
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

  $('btn-skip-intro').textContent = t.t('skipIntro');
  $('t-settle-title').textContent = t.t('settlementTitle');
  $('btn-settle-replay').textContent = t.t('btnReplaySame');
  $('btn-settle-swap').textContent = t.t('btnSwapSide');
  $('btn-export-png').textContent = t.t('btnExportPng');
  $('btn-copy-text').textContent = t.t('btnCopyText');
  $('btn-watch-this-replay').textContent = t.t('btnWatchReplay');
  $('btn-share-replay').textContent = t.t('btnShareReplay');
  $('btn-export-replay').textContent = t.t('btnExportReplay');
  $('btn-settle-battles').textContent = t.t('btnMyBattles');
  $('btn-copy-event-log').textContent = t.t('btnCopyEventLog');
  if (app.summary) renderEventLogPanel();
  else $('t-event-log-title').textContent = t.t('eventLogTitle');
  $('t-battles-title').textContent = t.t('battlesTitle');
  $('t-battles-sub').textContent = t.t('battlesSub');
  $('btn-import-file').textContent = t.t('btnImportFile');
  $('inp-import-code').placeholder = t.t('importPlaceholder');
  $('btn-import-code').textContent = t.t('btnImportPlay');
  $('btn-tutorial').textContent = t.t('btnTutorial');
  $('btn-onboarding').textContent = t.t('btnOnboarding');
  $('btn-pause-tutorial').textContent = t.t('btnPauseTutorial');
  $('btn-pause-onboarding').textContent = t.t('btnPauseOnboarding');
  if (app.tutOpen) renderTutorialModalContent(app.tutTab, t.lang);
  if (app.obOpen) renderLiveOnboardingBeat(app.obBeat, t.lang, app.obFromFirstVisit);
  updateLiveGuideDom();
  $('btn-coach-same-seed').textContent = t.t('btnCoachSameSeed');
  $('btn-coach-featured').textContent = t.t('btnCoachFeatured');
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
    b.textContent = t.t('challengeBanner', app.challengeInfo);
    b.classList.remove('hidden');
  }
  if (app.screen === 'playing') buildActionDock();
  if (app.screen === 'settlement' && app.summary) populateSettlementUI();
  if (app.dailyModal.open) {
    syncDailyModalChrome();
    renderCurrentDailyBoard();
  }
  syncPipControlsUI();
}

function startNewMatch(side = app.playerSide, skipIntro = false, rollFreshSeed = false) {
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
    const todayKey = utcDateKey();
    if (app.seed === dailySeedCode(todayKey)) {
      app.dailyMatchKey = todayKey;
    } else if (app.dailyMatchKey && app.seed !== dailySeedCode(app.dailyMatchKey)) {
      app.dailyMatchKey = null;
    }
  }
  app.difficulty = 'normal'; // V2.9 One True Standard Mode (unified global leaderboard & comparison scale!)
  app.fleetMobileMode = 'select';
  app.uiState.previewBox = null;
  app.uiState.fleetDrag = null;
  app.uiState.fleetBreakoutPreview = null;
  app.summary = null;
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
  $('touch-tip').classList.remove('hidden');

  if (!app.obOpen && app.seed !== 'TUT-01') {
    const mode = app.dailyMatchKey ? 'daily' : app.challengeInfo ? 'challenge' : 'custom';
    sendGameplayMetric({
      event: 'match_start',
      side: app.playerSide,
      mode,
      lang: t.lang,
      mobile: window.innerWidth <= 680,
    });
  }

  if (skipIntro) {
    enterPlayingState();
  } else {
    app.screen = 'intro';
    app.introTimer = 2.8;
    $('intro-quote').textContent = t.t('quoteRun');
    $('intro-author').textContent = t.t('quoteRunAuthor');
    $('intro-hint').textContent = app.playerSide === 'droplet' ? t.t('introDropletHint') : t.t('introFleetHint');
    $('intro-overlay').classList.remove('hidden');
    $('hud').classList.add('hidden');
  }
}

function enterPlayingState() {
  app.screen = 'playing';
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
  const isMobile = platform.getViewport().isTouch;

  const addBtn = (id, text, sub, onClick) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = 'act-btn';
    const keyMatch = /\s*\(([^)]+)\)\s*$/.exec(text);
    const key = keyMatch ? keyMatch[1] : '';
    const name = keyMatch ? text.slice(0, keyMatch.index) : text;
    b.innerHTML = `<span class="k">${escapeHtml(key === 'Space' ? '␣' : key)}</span><span class="n">${escapeHtml(name)}</span><span class="sub">${sub}</span>`;
    b.title = text;
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audio.unlock();
      onClick();
      advanceLiveGuide('skill');
    });
    dock.appendChild(b);
  };

  let tickCosts;
  if (app.playerSide === 'droplet') {
    $('touch-tip').textContent = isMobile ? t.t('dropletTipMobile') : t.t('dropletTip');
    $('energy-bar-wrap').classList.remove('hidden');
    const cfg = app.world.cfg;
    addBtn('act-snap', t.t('btnSnap'), `${cfg.skillCostSnap} ϟ`, () => dispatchPlayerAction(app.world, app.recorder, 'S'));
    addBtn('act-dragon', t.t('btnDragon'), `${cfg.skillCostDragon} ϟ`, () => dispatchPlayerAction(app.world, app.recorder, 'D'));
    addBtn('act-flare', t.t('btnFlare'), `${cfg.skillCostFlare} ϟ`, () => dispatchPlayerAction(app.world, app.recorder, 'F'));
    tickCosts = [cfg.skillCostFlare, cfg.skillCostSnap, cfg.skillCostDragon];
  } else {
    $('touch-tip').textContent = isMobile ? t.t('fleetTipMobile') : t.t('fleetTip');
    // V4.4 Zero-Overlap 3-Skill Triangle: Q EM Brake (30ϟ) | E Overpressure (35ϟ) | Space Kamikaze Cloud (50ϟ · 14s CD)!
    $('energy-bar-wrap').classList.remove('hidden');
    addBtn('act-fleet-pin', t.t('btnFleetFocusPin'), '30 ϟ', () => dispatchPlayerAction(app.world, app.recorder, 'H'));
    addBtn('act-fleet-overpress', t.t('btnFleetOverpress'), '35 ϟ', () => dispatchPlayerAction(app.world, app.recorder, 'R'));
    addBtn('act-fleet-cage', t.t('btnFleetCloudCage'), '50 ϟ', () => dispatchPlayerAction(app.world, app.recorder, 'Z'));
    tickCosts = [30, 35, 50];
  }
  document.querySelectorAll('#energy-bar-wrap .energy-tick').forEach((tick, i) => {
    tick.style.left = `${tickCosts[i] ?? 0}%`;
  });
}

function updateHudDom() {
  const w = app.world;
  if (!w || app.screen !== 'playing') return;
  const { stats, droplet, fleetState, cfg, playerSide } = w;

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

    const bSnap = $('act-snap');
    if (bSnap) {
      const canSnap = droplet.energy >= cfg.skillCostSnap && !isSnapping;
      bSnap.classList.toggle('active', isSnapping);
      bSnap.classList.toggle('ready', canSnap);
      bSnap.classList.toggle('insufficient', !canSnap && !isSnapping);
      bSnap.querySelector('.sub').textContent = isSnapping ? (t.lang === 'en' ? 'PIERCING' : '贯穿中') : `${cfg.skillCostSnap} ϟ`;
    }
    const bDragon = $('act-dragon');
    if (bDragon) {
      const canDragon = droplet.energy >= cfg.skillCostDragon && droplet.dragonTimer <= 0 && droplet.dragonCd <= 0;
      bDragon.classList.toggle('active', droplet.dragonTimer > 0);
      bDragon.classList.toggle('ready', canDragon);
      bDragon.classList.toggle('insufficient', !canDragon && droplet.dragonTimer <= 0);
      bDragon.querySelector('.sub').textContent =
        droplet.dragonTimer > 0
          ? `${droplet.dragonTimer.toFixed(1)}s`
          : droplet.dragonCd > 0
            ? `${Math.ceil(droplet.dragonCd)}s · ${cfg.skillCostDragon}ϟ`
            : `${cfg.skillCostDragon} ϟ`;
    }
    const bFlare = $('act-flare');
    if (bFlare) {
      const canFlare = droplet.energy >= cfg.skillCostFlare && droplet.flareCd <= 0;
      bFlare.classList.toggle('active', droplet.flareTimer > 0);
      bFlare.classList.toggle('ready', canFlare);
      bFlare.classList.toggle('insufficient', !canFlare && droplet.flareTimer <= 0);
      bFlare.querySelector('.sub').textContent =
        droplet.flareTimer > 0
          ? `${droplet.flareTimer.toFixed(1)}s`
          : droplet.flareCd > 0
            ? `${Math.ceil(droplet.flareCd)}s · ${cfg.skillCostFlare}ϟ`
            : `${cfg.skillCostFlare} ϟ`;
    }
  } else {
    const activeBoxes = getActiveBreakoutBoxes(w);
    const maxSlots = fleetState.endgameClimaxTriggered ? cfg.deepSeaSlots + 1 : cfg.deepSeaSlots;
    const freeSlots = Math.max(0, maxSlots - activeBoxes.length);
    const locked = fleetState.phase === 0;
    const lockRem = Math.max(1, Math.ceil((fleetState.awakeTick - w.tick) / 60));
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

    const bPin = $('act-fleet-pin');
    if (bPin) {
      const canPin = !locked && fleetState.pinSkillCd <= 0 && fleetState.energy >= 30;
      bPin.classList.toggle('active', droplet.slowTimer > 0.2);
      bPin.classList.toggle('ready', canPin);
      bPin.classList.toggle('insufficient', !canPin && droplet.slowTimer <= 0.2);
      bPin.querySelector('.sub').textContent = locked
        ? (t.lang === 'en' ? `${lockRem}s LOCK` : `${lockRem}s 解锁`)
        : fleetState.pinSkillCd > 0
          ? `${Math.ceil(fleetState.pinSkillCd)}s · 30ϟ`
          : '30 ϟ';
    }
    const bOver = $('act-fleet-overpress');
    if (bOver) {
      const hasDS = activeBoxes.length > 0;
      const canOver = !locked && fleetState.overpressSkillCd <= 0 && fleetState.energy >= 35 && hasDS;
      bOver.classList.toggle('active', false);
      bOver.classList.toggle('ready', canOver);
      bOver.classList.toggle('insufficient', !canOver);
      bOver.querySelector('.sub').textContent = locked
        ? (t.lang === 'en' ? `${lockRem}s LOCK` : `${lockRem}s 解锁`)
        : fleetState.overpressSkillCd > 0
          ? `${Math.ceil(fleetState.overpressSkillCd)}s · 35ϟ`
          : !hasDS
            ? (t.lang === 'en' ? 'NEED BOX' : '需先拉突围框')
            : '35 ϟ';
    }
    const bCage = $('act-fleet-cage');
    if (bCage) {
      const isActive = Boolean(fleetState.cloudCage);
      const canCage = !locked && fleetState.cageSkillCd <= 0 && fleetState.energy >= 50;
      bCage.classList.toggle('active', isActive);
      bCage.classList.toggle('ready', canCage);
      bCage.classList.toggle('insufficient', !canCage && !isActive);
      bCage.querySelector('.sub').textContent = locked
        ? (t.lang === 'en' ? `${lockRem}s LOCK` : `${lockRem}s 解锁`)
        : isActive
          ? `${fleetState.cloudCage.timer.toFixed(1)}s`
          : fleetState.cageSkillCd > 0
            ? `${Math.ceil(fleetState.cageSkillCd)}s · 50ϟ`
            : '50 ϟ';
    }
  }

  // Historical Ghost bar
  const canonFrac = getHistoricalKillFraction(w.tick / 60);
  const playerFrac = stats.destroyed / Math.max(1, stats.totalShips);
  $('ghost-fill-player').style.width = `${Math.min(100, playerFrac * 100).toFixed(1)}%`;
  $('ghost-marker-canon').style.left = `${Math.min(99, canonFrac * 100).toFixed(1)}%`;
  $('ghost-left-txt').textContent = t.t(`phase${fleetState.phase}`);
  $('ghost-right-txt').textContent = `${t.t('historyGhost')} ${Math.round(canonFrac * 100)}%`;

  // Real-time Three-Fleet Status Strip (Asian 800 | North American 650 | European 550)
  if (stats.fleets) {
    const compact = camera.width < 640;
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
      if (val) val.textContent = compact ? `${fl.alive}` : `${fl.alive}/${fl.total}`;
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

function enterSettlement() {
  app.screen = 'settlement';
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
    saveBattleRecord(platform, rec);
    updateMyBattlesBadge();
    showToast(t.t('replaySavedToast'));

    if (app.summary.seedCode !== 'TUT-01') {
      const mode = app.dailyMatchKey && app.summary.seedCode === dailySeedCode(app.dailyMatchKey)
        ? 'daily'
        : app.challengeInfo
          ? 'challenge'
          : 'custom';
      sendGameplayMetric({
        event: 'match_end',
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
  }

  $('hud').classList.add('hidden');
  document.querySelectorAll('#settlement-overlay details').forEach((d) => {
    d.open = false;
  });
  setActiveSnapBtn('btn-snap-full');
  $('settlement-overlay').classList.remove('hidden');
  populateSettlementUI();
}

function populateSettlementUI() {
  const s = app.summary;
  const rankMap = s.playerSide === 'droplet' ? t.dict().ranksDroplet : t.dict().ranksFleet;
  const rankInfo = rankMap[s.rank] || rankMap.D;

  const isDailyMatch = Boolean(app.dailyMatchKey && s.seedCode === dailySeedCode(app.dailyMatchKey));
  $('settle-seed-badge').textContent = isDailyMatch
    ? `${t.t('dailyBadgePrefix')} · #${s.seedCode}`
    : `#${s.seedCode}`;
  const rankEl = $('settle-rank');
  rankEl.textContent = s.rank;
  rankEl.classList.toggle('r-top', s.rank === 'SSS' || s.rank === 'S');
  rankEl.classList.toggle('r-low', s.rank === 'C' || s.rank === 'D');
  $('settle-rank-title').textContent = rankInfo.title;
  $('settle-score').textContent = `${t.t('statScore')}  ${s.score.toLocaleString()}`;
  $('settle-quote').textContent = rankInfo.quote;

  const ratio = s.escaped >= 2 ? `${Math.round((s.escaped / 2) * 100)}%` : `${s.escaped}/2`;
  $('settle-history').textContent = s.playerSide === 'fleet'
    ? t.t('historyCompareFleet', { e: s.escaped, ratio })
    : t.t('historyCompareDroplet', { k: s.destroyed, total: s.totalShips, time: formatClock(s.elapsedSec) });

  $('st-k-lbl').textContent = t.t('statKills');
  $('st-k-val').textContent = `${s.destroyed}/${s.totalShips}`;
  $('st-e-lbl').textContent = t.t('statEscapes');
  $('st-e-val').textContent = s.overGEscaped > 0 ? `${s.escaped} (+${s.overGEscaped}†)` : `${s.escaped}`;
  $('st-c-lbl').textContent = t.t('statMaxChain');
  $('st-c-val').textContent = `×${s.maxChain}`;
  $('st-s-lbl').textContent = s.playerSide === 'droplet' ? t.t('statSBoxes') : t.t('statSpearCuts');
  $('st-s-val').textContent = s.playerSide === 'droplet' ? `${s.sBoxes}` : `${s.spearCuts}`;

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
  if (distEl && s.totalDistance) {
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
  const hasRec = Boolean(app.lastSavedRecord);
  $('btn-watch-this-replay').classList.toggle('hidden', !hasRec);
  $('btn-share-replay').classList.toggle('hidden', !hasRec);
  $('btn-export-replay').classList.toggle('hidden', !hasRec);
  activeEventLogFilter = 'all';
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
    isDailyOnlineEnabled() &&
    Boolean(app.dailyMatchKey) &&
    Boolean(app.lastSavedRecord) &&
    !app.replayPlayer.active &&
    s.seedCode === dailySeedCode(app.dailyMatchKey) &&
    (app.lastSavedRecord.actions?.length || 0) > 0;
  dailyBar.classList.toggle('hidden', !canSubmitDaily);
  if (canSubmitDaily) {
    $('daily-submit-seed').textContent = `${app.dailyMatchKey} UTC · #${s.seedCode}`;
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
    if (e.button === 2 && !app.replayPlayer.active) {
      if (app.playerSide === 'droplet') {
        dispatchPlayerAction(app.world, app.recorder, 'Q', mWorld.x, mWorld.y);
        renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
      } else if (app.world.fleetState.phase > 0) {
        dispatchPlayerAction(app.world, app.recorder, 'O', mWorld.x - 135, mWorld.y - 115, mWorld.x + 135, mWorld.y + 115);
        renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
      }
      return;
    }
    app.pointer.down = true;
    app.pointer.minimapPan = true;
    app.pointer.button = e.button;
    app.pointer.isTouch = e.pointerType === 'touch';
    camera.panToWorld(mWorld.x, mWorld.y, true);
    if (app.replayPlayer.active) app.replayPlayer.followDroplet = false;
    canvas.style.cursor = 'crosshair';
    return;
  }

  const wPos = camera.screenToWorld(e.clientX, e.clientY);
  const isTouch = e.pointerType === 'touch';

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
        camera.zoomBy(dist / app.lastPinchDist);
      }
      if (app.lastPinchCenter) {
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
    camera.panByScreenDelta(dx, dy);
    if (Math.abs(dx) + Math.abs(dy) > 3) advanceLiveGuide('camera');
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
    app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, ws.x, ws.y, wPos.x, wPos.y);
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

  if (app.screen !== 'playing' || !app.world || wasPanning || app.replayPlayer.active) return;

  if (app.playerSide === 'droplet') {
    app.uiState.previewBox = null;
    app.uiState.previewIsQueue = false;
    if (isTouch || btn === 2) {
      if (screenDrag < 18) {
        // Right-click / tap -> surgical intercept attack command (or Shift+Click queue!)
        if (isQueue) dispatchPlayerAction(app.world, app.recorder, 'N', we.x - 145, we.y - 145, we.x + 145, we.y + 145);
        else dispatchPlayerAction(app.world, app.recorder, 'Q', we.x, we.y);
      } else {
        dispatchPlayerAction(app.world, app.recorder, isQueue ? 'N' : 'B', ws.x, ws.y, we.x, we.y);
      }
      advanceLiveGuide('box');
    }
  } else if (app.uiState.fleetBreakoutPreview) {
    app.uiState.fleetBreakoutPreview = null;
    if (isTouch || btn === 2) {
      if (screenDrag < 18) {
        // Quick Right-Click / Tap = instant compact S-grade Breakout Box around cursor!
        dispatchPlayerAction(app.world, app.recorder, 'O', we.x - 135, we.y - 115, we.x + 135, we.y + 115);
      } else {
        dispatchPlayerAction(app.world, app.recorder, 'O', ws.x, ws.y, we.x, we.y);
      }
      advanceLiveGuide('box');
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
  camera.zoomBy(e.deltaY > 0 ? 0.90 : 1.11);
  if (app.screen === 'playing') advanceLiveGuide('camera');
  else if (titleMotion.matches) lastTitleFrame = -Infinity;
}

canvas.addEventListener('wheel', zoomWithWheel, { passive: false });
$('title-overlay').addEventListener('wheel', zoomWithWheel, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target?.tagName === 'TEXTAREA' && (e.code !== 'Escape' || e.isComposing)) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    app.keysDown.add(e.code);
    e.preventDefault();
  }
  if (app.screen === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
    enterPlayingState();
    return;
  }
  if (e.code === 'KeyR' && (app.screen === 'playing' || app.screen === 'paused' || app.screen === 'settlement')) {
    startNewMatch(app.playerSide, true, true);
    return;
  }
  if (e.code === 'Escape') {
    if (!$('about-overlay').classList.contains('hidden')) { $('about-overlay').classList.add('hidden'); return; }
    if (app.dailyModal.open) { closeDailyModal(); return; }
    if (!$('battles-overlay').classList.contains('hidden')) { closeBattlesModal(); return; }
    if (app.obActive) { skipLiveOnboarding(false); return; }
    if (app.tutOpen) { closeTutorialModal(); return; }
    if (app.screen === 'playing') { app.screen = 'paused'; $('pause-overlay').classList.remove('hidden'); trackUiAction('pause_open'); }
    else if (app.screen === 'paused') { app.screen = 'playing'; $('pause-overlay').classList.add('hidden'); }
    return;
  }
  if (app.screen !== 'playing' || !app.world) return;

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
      app.replayPlayer.paused = !app.replayPlayer.paused;
      updateReplayDockDom();
    }
    return;
  }

  if (app.playerSide === 'droplet') {
    if (e.code === 'KeyQ') { dispatchPlayerAction(app.world, app.recorder, 'S'); advanceLiveGuide('skill'); }
    else if (e.code === 'Space') { e.preventDefault(); dispatchPlayerAction(app.world, app.recorder, 'D'); advanceLiveGuide('skill'); }
    else if (e.code === 'KeyE') { dispatchPlayerAction(app.world, app.recorder, 'F'); advanceLiveGuide('skill'); }
  } else {
    // V4.4 Zero-Overlap Hotkeys: Q (EM Brake 30ϟ), E (Overpressure 35ϟ), Space (Kamikaze Cloud 50ϟ)!
    if (e.code === 'KeyQ') { dispatchPlayerAction(app.world, app.recorder, 'H'); advanceLiveGuide('skill'); }
    else if (e.code === 'KeyE') { dispatchPlayerAction(app.world, app.recorder, 'R'); advanceLiveGuide('skill'); }
    else if (e.code === 'Space') { e.preventDefault(); dispatchPlayerAction(app.world, app.recorder, 'Z'); advanceLiveGuide('skill'); }
  }
});

window.addEventListener('keyup', (e) => {
  app.keysDown.delete(e.code);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.suspend();
    if (app.screen === 'playing') { app.screen = 'paused'; $('pause-overlay').classList.remove('hidden'); }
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

// UI Button Bindings
$('btn-lang').addEventListener('click', () => {
  t.setLang(t.lang === 'zh' ? 'en' : 'zh');
  platform.setStorage('dd_lang', t.lang);
  applyI18n();
  trackUiAction('lang_toggle');
});
$('btn-audio').addEventListener('click', toggleAudioMute);
$('btn-hud-audio').addEventListener('click', toggleAudioMute);
$('btn-pause-audio').addEventListener('click', toggleAudioMute);
$('btn-about').addEventListener('click', () => {
  trackUiAction('about_open');
  $('about-overlay').classList.remove('hidden');
  $('about-overlay').scrollTop = 0;
});
$('btn-close-about').addEventListener('click', () => {
  $('about-overlay').classList.add('hidden');
});
$('about-overlay').addEventListener('click', (e) => {
  if (e.target === $('about-overlay')) $('about-overlay').classList.add('hidden');
});
$('btn-github').addEventListener('click', () => trackUiAction('github_click'));

$('btn-start-droplet').addEventListener('click', () => {
  const roll = !app.urlSeedLocked;
  app.urlSeedLocked = false;
  app.dailyMatchKey = null;
  startNewMatch('droplet', false, roll);
});
$('btn-start-fleet').addEventListener('click', () => {
  const roll = !app.urlSeedLocked;
  app.urlSeedLocked = false;
  app.dailyMatchKey = null;
  startNewMatch('fleet', false, roll);
});
$('intro-overlay').addEventListener('click', () => { if (app.screen === 'intro') enterPlayingState(); });
$('btn-hud-tutorial').addEventListener('click', () => openTutorialModal(app.playerSide === 'fleet' ? 'skills' : 'overview'));
$('btn-hud-restart').addEventListener('click', () => {
  trackUiAction('match_restart');
  if (app.obActive) skipLiveOnboarding(false);
  startNewMatch(app.playerSide, true, true);
});
$('btn-hud-pause').addEventListener('click', () => { app.screen = 'paused'; $('pause-overlay').classList.remove('hidden'); trackUiAction('pause_open'); });
$('btn-pause-tutorial').addEventListener('click', () => {
  $('pause-overlay').classList.add('hidden');
  openTutorialModal('overview');
  if (app.screen === 'paused' && !app.obActive) app.modalPrevScreen = 'pauseMenu';
});
$('btn-pause-onboarding').addEventListener('click', () => {
  $('pause-overlay').classList.add('hidden');
  startLiveOnboarding(false);
});
$('btn-tutorial').addEventListener('click', () => openTutorialModal('overview'));
$('btn-onboarding').addEventListener('click', () => startLiveOnboarding(false));
$('btn-close-tut').addEventListener('click', () => closeTutorialModal(false));
$('btn-tut-close-foot').addEventListener('click', () => closeTutorialModal(false));
$('btn-tut-launch-ob').addEventListener('click', () => {
  closeTutorialModal(true);
  startLiveOnboarding(false);
});
$('tut-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.tut-tab-btn');
  if (!btn || !btn.dataset.tab) return;
  app.tutTab = btn.dataset.tab;
  renderTutorialModalContent(app.tutTab, t.lang);
});
$('btn-ob-skip').addEventListener('click', () => skipLiveOnboarding(false));
$('btn-ob-home').addEventListener('click', () => skipLiveOnboarding(true));
$('btn-ob-cta').addEventListener('click', () => beginOnboardingPractice());
$('btn-ob-continue-match').addEventListener('click', () => skipLiveOnboarding(false));
$('btn-ob-play-fleet').addEventListener('click', () => {
  skipLiveOnboarding(false);
  startNewMatch('fleet', true, true);
});
$('btn-ob-open-tut').addEventListener('click', () => {
  skipLiveOnboarding(false);
  openTutorialModal('overview');
});
$('btn-live-guide-next').addEventListener('click', () => {
  if (app.obActive) showLiveOnboardingBeat(app.obBeat + 1);
});
$('btn-live-guide-skip').addEventListener('click', () => skipLiveOnboarding(false));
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
$('btn-pause-title').addEventListener('click', () => {
  if (app.obActive) { skipLiveOnboarding(true); return; }
  trackUiAction('match_quit');
  app.dailyMatchKey = null;
  app.screen = 'title';
  $('pause-overlay').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('title-overlay').classList.remove('hidden');
  app.world = null;
});

$('chk-flash').checked = settings.reduceFlash;
$('chk-shake').checked = settings.reduceShake;
$('chk-flash').addEventListener('change', (e) => { settings.reduceFlash = e.target.checked; platform.setStorage('dd_flash', settings.reduceFlash); });
$('chk-shake').addEventListener('change', (e) => { settings.reduceShake = e.target.checked; platform.setStorage('dd_shake', settings.reduceShake); });

$('btn-settle-replay').addEventListener('click', () => startNewMatch(app.playerSide, true, true));
$('btn-settle-swap').addEventListener('click', () => startNewMatch(app.playerSide === 'droplet' ? 'fleet' : 'droplet', true, false));
$('btn-copy-event-log').addEventListener('click', async () => {
  const logs = getCurrentMatchEventLog();
  if (logs.length === 0) return;
  const header = `${t.t('eventLogTitle')} #${app.summary ? app.summary.seedCode : app.seed}`;
  const lines = logs.map((item) => `[${formatClock(item.tick / 60)}] ${formatTelemetryText(item)}`);
  const ok = await platform.copyText(`${header}\n${lines.join('\n')}`);
  showToast(ok ? t.t('eventLogCopiedToast') : 'Copy failed');
});

let activeEventLogFilter = 'all';

function getCurrentMatchEventLog() {
  if (app.summary && Array.isArray(app.summary.eventLog)) return app.summary.eventLog;
  if (app.world && Array.isArray(app.world.telemetryHistory)) return app.world.telemetryHistory;
  return [];
}

function getEventLogCategory(key) {
  if (key === 'evCollision' || key === 'evShipCollide' || key === 'evShipCollideCloud') return 'collision';
  if (
    key === 'evDeepSeaAlert' ||
    key === 'evAheadFourAlert' ||
    key === 'evEscaped' ||
    key === 'evDecoyLaunched' ||
    key === 'evOverGAheadFour' ||
    key === 'evOverGEscaped' ||
    key === 'evFleetForceLaunch'
  ) return 'breakout';
  if (key === 'evHistory1' || key === 'evHistory2' || key === 'evHistory3' || key === 'evHistory4' || key === 'evHistory5' || key === 'evZhaoLi' || key === 'evFleetAwake') return 'canon';
  return 'combat';
}

function renderEventLogPanel() {
  const logs = getCurrentMatchEventLog();
  $('t-event-log-title').textContent = `${t.t('eventLogTitle')} (${logs.length})`;
  const counts = { all: logs.length, collision: 0, breakout: 0, combat: 0, canon: 0 };
  for (let i = 0; i < logs.length; i++) {
    const cat = getEventLogCategory(logs[i].key);
    if (counts[cat] !== undefined) counts[cat]++;
  }

  const tabs = [
    ['all', 'eventLogFilterAll'],
    ['collision', 'eventLogFilterCollide'],
    ['breakout', 'eventLogFilterBreakout'],
    ['combat', 'eventLogFilterCombat'],
    ['canon', 'eventLogFilterCanon'],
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
$('btn-snap-esc').addEventListener('click', () => { app.activeSnapshot = app.summary.replay.pivotalFirstEscape; setActiveSnapBtn('btn-snap-esc'); });
$('btn-snap-chain').addEventListener('click', () => { app.activeSnapshot = app.summary.replay.pivotalMaxChain; setActiveSnapBtn('btn-snap-chain'); });

$('btn-export-png').addEventListener('click', async () => {
  if (!app.summary) return;
  trackUiAction('export_png');
  const poster = buildSharePosterCanvas(app.summary, t);
  const copy = buildShareCopy(app.summary, t);
  await platform.shareOrDownloadImage(poster, `doomsday-${app.summary.seedCode}.png`, t.t('title'), copy);
  showToast(t.t('savedToast'));
});
$('btn-copy-text').addEventListener('click', async () => {
  if (!app.summary) return;
  trackUiAction('copy_summary');
  const ok = await platform.copyText(buildShareCopy(app.summary, t));
  showToast(ok ? t.t('copiedToast') : 'Copy failed');
});

// =========================================================================
// My Battles Vault ("我的战局") & Live Deterministic Cinema Replay Player
// =========================================================================
function getAllBattles() {
  return [...FEATURED_REPLAYS, ...loadSavedBattles(platform)];
}

function updateMyBattlesBadge() {
  const btn = $('btn-my-battles');
  if (!btn) return;
  const total = getAllBattles().length;
  btn.textContent = `${t.t('btnMyBattles')} (${total})`;
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function formatDateShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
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

async function copyShareShortUrl(shareCode) {
  const url = buildShareShortUrl(shareCode);
  const ok = await platform.copyText(url);
  showToast(ok ? t.t('dailyShareLinkCopied', { url }) : 'Copy failed');
  return ok;
}

async function shareReplayRecord(rec, triggerBtn = null) {
  if (!rec) return;
  if (!isDailyOnlineEnabled()) {
    const code = encodeReplayToShareCode(rec);
    const isHttp = typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol);
    const text = isHttp ? `${window.location.origin}${window.location.pathname}#replay=${code}` : code;
    const ok = await platform.copyText(text);
    showToast(ok ? t.t('replaySharedToast') : 'Copy failed');
    return;
  }

  if (rec.shareCode) {
    await copyShareShortUrl(rec.shareCode);
    return;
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
    showToast(ok ? t.t('dailyShareLinkCopied', { url }) : t.t('dailyShareLinkReady', { url }));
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
  const json = JSON.stringify(rec);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `doomsday-replay-${rec.seed}-${rec.summary?.rank || 'S'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast(t.t('replayExportedToast'));
}

function openBattlesModal(returnScreen = app.screen) {
  trackUiAction('my_battles_open');
  app.battlesReturnScreen = returnScreen;
  renderBattlesList();
  $('battles-overlay').classList.remove('hidden');
}

function closeBattlesModal() {
  $('battles-overlay').classList.add('hidden');
}

function renderBattlesList() {
  const listEl = $('battles-list');
  if (!listEl) return;
  const items = getAllBattles();
  if (items.length === 0) {
    listEl.innerHTML = `<div class="battle-empty">${escapeHtml(t.t('battlesEmpty'))}</div>`;
    return;
  }

  listEl.innerHTML = '';
  for (const rec of items) {
    const sm = rec.summary || {};
    const sideTxt = rec.playerSide === 'fleet'
      ? (t.lang === 'en' ? 'Fleet' : '人类舰队')
      : (t.lang === 'en' ? 'Droplet' : '三体水滴');
    const title = t.lang === 'en'
      ? (rec.titleEn || rec.title || `${sideTxt} (#${rec.seed})`)
      : (rec.title || `${sideTxt}（#${rec.seed}）`);
    const note = t.lang === 'en' ? (rec.noteEn || rec.note || '') : (rec.note || '');
    const distPart = sm.totalDistance
      ? (t.lang === 'en' ? ` · Path ${(sm.totalDistance / 1000).toFixed(1)}k km (${sm.avgDistPerKill}km/k)` : ` · 航程 ${(sm.totalDistance / 10000).toFixed(1)}万km(${sm.avgDistPerKill}km/舰)`)
      : '';
    const meta = t.lang === 'en'
      ? `Kills ${sm.destroyed ?? '-'}/2000 · Escaped ${sm.escaped ?? '-'} · ${formatClock(sm.elapsedSec)}${distPart} · ${formatDateShort(rec.createdAt)}`
      : `歼灭 ${sm.destroyed ?? '-'}/2000 · 逃逸 ${sm.escaped ?? '-'} · 用时 ${formatClock(sm.elapsedSec)}${distPart} · ${formatDateShort(rec.createdAt)}`;

    const row = document.createElement('div');
    row.className = `battle-item${rec.featured ? ' featured' : ''}`;
    row.innerHTML = `
      <div class="battle-left">
        <div class="battle-rank">${escapeHtml(sm.rank || 'S')}</div>
        <div class="battle-info">
          <div class="battle-name">
            ${rec.featured ? `<span class="battle-tag gold">${escapeHtml(t.t('badgeFeatured'))}</span>` : ''}
            <span class="battle-tag">${escapeHtml(sideTxt)}</span>
            <span>${escapeHtml(title)}</span>
          </div>
          <div class="battle-meta mono">${escapeHtml(meta)}</div>
          ${note ? `<div class="battle-note">${escapeHtml(note)}</div>` : ''}
        </div>
      </div>
      <div class="battle-actions">
        <button class="pill-btn primary btn-rep-watch">${escapeHtml(t.t('btnPlay'))}</button>
        <button class="pill-btn btn-rep-share">${escapeHtml(t.t('btnShare'))}</button>
        <button class="pill-btn btn-rep-exp">${escapeHtml(t.t('btnExport'))}</button>
        ${rec.featured ? '' : `<button class="pill-btn btn-rep-del" title="${escapeHtml(t.t('btnDelete'))}">✕</button>`}
      </div>
    `;
    const shareBtn = row.querySelector('.btn-rep-share');
    row.querySelector('.btn-rep-watch').addEventListener('click', () => startReplayPlayback(rec));
    shareBtn.addEventListener('click', () => shareReplayRecord(rec, shareBtn));
    row.querySelector('.btn-rep-exp').addEventListener('click', () => exportReplayFile(rec));
    const delBtn = row.querySelector('.btn-rep-del');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        deleteBattleRecord(platform, rec.id);
        updateMyBattlesBadge();
        renderBattlesList();
      });
    }
    listEl.appendChild(row);
  }
}

function createReplayWorldInstance(rec) {
  const w = createWorld({
    seed: rec.seed,
    playerSide: rec.playerSide,
    difficulty: rec.difficulty,
  });
  if (rec.playerSide === 'fleet') {
    const qId = w.heroMap.quantum;
    const sqId = qId !== undefined ? w.ships[qId].squadId : 0;
    w.fleetState.selectedSquadIds = [sqId];
    w.fleetState.selectedShipCount = w.squads[sqId]?.aliveCount || 50;
  }
  return w;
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
  app.screen = 'playing';
  $('title-overlay').classList.add('hidden');
  $('intro-overlay').classList.add('hidden');
  $('pause-overlay').classList.add('hidden');
  $('settlement-overlay').classList.add('hidden');
  $('battles-overlay').classList.add('hidden');
  $('hud').classList.remove('hidden');

  $('action-dock').classList.add('hidden');
  $('touch-tip').classList.add('hidden');
  $('energy-bar-wrap').classList.remove('hidden');
  $('replay-dock').classList.remove('hidden');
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

function seekReplayToTick(targetTick) {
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
  while (!app.world.finished && app.world.tick < clamped) {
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
  $('touch-tip').classList.remove('hidden');
  $('hud').classList.add('hidden');

  if (app.battlesReturnScreen === 'daily-settlement' && app.summary) {
    app.screen = 'settlement';
    $('settlement-overlay').classList.remove('hidden');
    openDailyModal('settlement');
  } else if (app.battlesReturnScreen === 'daily-title') {
    app.screen = 'title';
    $('title-overlay').classList.remove('hidden');
    app.world = null;
    openDailyModal('title');
  } else if (app.battlesReturnScreen === 'settlement' && app.summary) {
    app.screen = 'settlement';
    $('settlement-overlay').classList.remove('hidden');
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
  const rec = decodeReplayInput(raw);
  if (!rec) {
    showToast(t.t('replayImportErr'));
    return;
  }
  saveBattleRecord(platform, rec);
  updateMyBattlesBadge();
  showToast(t.t('replayImportOk'));
  startReplayPlayback(rec);
}

$('btn-coach-same-seed').addEventListener('click', () => {
  if (!app.summary) return;
  trackUiAction('ai_coach_same_seed');
  startLiveAiCoachDemo({
    seed: app.summary.seedCode,
    playerSide: app.summary.playerSide,
    difficulty: app.summary.difficulty,
    returnScreen: 'settlement',
  });
});
$('btn-coach-featured').addEventListener('click', () => {
  trackUiAction('ai_demo_watch');
  app.battlesReturnScreen = 'settlement';
  const side = app.summary ? app.summary.playerSide : 'droplet';
  const demo = FEATURED_REPLAYS.find((r) => r.playerSide === side) || FEATURED_REPLAYS[0];
  if (demo) startReplayPlayback(demo);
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
$('btn-settle-battles').addEventListener('click', () => openBattlesModal('settlement'));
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
  const isToday = app.dailyModal.dayMode === 'today';
  const isYesterday = app.dailyModal.dayMode === 'yesterday';
  const isAllTime = app.dailyModal.dayMode === 'alltime';

  if (isAllTime) {
    $('t-daily-sub').textContent = t.t('dailyAllTimeSub');
  } else {
    const countdown = formatUtcCountdown(nextUtcResetMs(nowMs), nowMs);
    $('t-daily-sub').textContent = t.t('dailyModalSub', { t: countdown });
  }

  $('btn-daily-tab-droplet').classList.toggle('active', app.dailyModal.side === 'droplet');
  $('btn-daily-tab-fleet').classList.toggle('active', app.dailyModal.side === 'fleet');
  $('btn-daily-day-today').classList.toggle('active', isToday);
  $('btn-daily-day-yesterday').classList.toggle('active', isYesterday);
  $('btn-daily-day-alltime').classList.toggle('active', isAllTime);

  const playDroplet = $('btn-daily-play-droplet');
  const playFleet = $('btn-daily-play-fleet');
  playDroplet.textContent = isYesterday ? t.t('dailyPlayArchiveDroplet') : t.t('dailyPlayDroplet');
  playFleet.textContent = isYesterday ? t.t('dailyPlayArchiveFleet') : t.t('dailyPlayFleet');
  playDroplet.classList.toggle('primary', app.dailyModal.side === 'droplet');
  playFleet.classList.toggle('primary', app.dailyModal.side === 'fleet');

  $('daily-seed-pill').textContent = isAllTime
    ? `${DAILY_ENGINE_VER} · TOP 20`
    : `#${dailySeedCode(dayKey)} · ${dayKey} UTC`;
  syncDailyCallsignUI(false);
}

function renderCurrentDailyBoard() {
  renderDailyBoardModal({
    data: app.dailyModal.data,
    side: app.dailyModal.side,
    isAllTime: app.dailyModal.dayMode === 'alltime',
    loading: app.dailyModal.loading,
    errorMsg: app.dailyModal.errorMsg,
    offline: !isDailyOnlineEnabled(),
    t,
    onWatchReplay: watchDailyLeaderboardReplay,
    onShareLink: (code) => copyShareShortUrl(code),
  });
}

async function refreshDailyModal() {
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
    }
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
  clearInterval(app.dailyModal.timer);
  app.dailyModal.timer = setInterval(() => {
    if (app.dailyModal.open) syncDailyModalChrome();
  }, 1000);
  refreshDailyModal();
}

function closeDailyModal() {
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
  if (btn) btn.disabled = true;
  try {
    const res = await fetchDailyReplay(entryId);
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
    showToast(t.t('dailyReplayErr'));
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

async function openSharedReplayByCode(code) {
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
    app.battlesReturnScreen = 'title';
    startReplayPlayback(rec);
  } catch {
    showToast(t.t('sharedReplayNotFound'));
    if (typeof window !== 'undefined' && window.location && /^\/r\//.test(window.location.pathname)) {
      window.history.replaceState(null, '', '/');
    }
  }
}

async function handleDailyScoreSubmit() {
  if (!app.dailyMatchKey || !app.lastSavedRecord || !app.summary || app.dailySubmitted) return;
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
    app.dailySubmitted = true;
    if (res.entry?.shareCode) {
      app.lastSavedRecord.shareCode = res.entry.shareCode;
      saveBattleRecord(platform, app.lastSavedRecord);
    }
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
$('btn-daily-tab-droplet').addEventListener('click', () => {
  if (app.dailyModal.side === 'droplet') return;
  app.dailyModal.side = 'droplet';
  refreshDailyModal();
});
$('btn-daily-tab-fleet').addEventListener('click', () => {
  if (app.dailyModal.side === 'fleet') return;
  app.dailyModal.side = 'fleet';
  refreshDailyModal();
});
$('btn-daily-day-today').addEventListener('click', () => {
  if (app.dailyModal.dayMode === 'today') return;
  app.dailyModal.dayMode = 'today';
  refreshDailyModal();
});
$('btn-daily-day-yesterday').addEventListener('click', () => {
  if (app.dailyModal.dayMode === 'yesterday') return;
  app.dailyModal.dayMode = 'yesterday';
  refreshDailyModal();
});
$('btn-daily-day-alltime').addEventListener('click', () => {
  if (app.dailyModal.dayMode === 'alltime') return;
  trackUiAction('daily_alltime_tab');
  app.dailyModal.dayMode = 'alltime';
  refreshDailyModal();
});
$('btn-daily-roll-modal').addEventListener('click', () => {
  rollNewDailyNickname(platform);
  syncDailyCallsignUI(true);
});
$('btn-daily-roll-nick').addEventListener('click', () => {
  rollNewDailyNickname(platform);
  syncDailyCallsignUI(true);
});
$('btn-daily-play-droplet').addEventListener('click', () => startDailyMatch('droplet'));
$('btn-daily-play-fleet').addEventListener('click', () => startDailyMatch('fleet'));
$('btn-daily-submit').addEventListener('click', handleDailyScoreSubmit);
$('inp-daily-nick').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleDailyScoreSubmit();
});
$('btn-daily-open-board').addEventListener('click', () => {
  app.dailyModal.dayMode = 'today';
  openDailyModal('settlement', app.summary ? app.summary.playerSide : 'droplet');
});
$('btn-watch-this-replay').addEventListener('click', () => {
  if (app.lastSavedRecord) {
    app.battlesReturnScreen = 'settlement';
    startReplayPlayback(app.lastSavedRecord);
  }
});
$('btn-share-replay').addEventListener('click', () => {
  if (app.lastSavedRecord) shareReplayRecord(app.lastSavedRecord, $('btn-share-replay'));
});
$('btn-rep-share').addEventListener('click', () => {
  const rp = app.replayPlayer;
  if (rp.active && !rp.liveCoach && rp.record) {
    shareReplayRecord(rp.record, $('btn-rep-share'));
  }
});
$('btn-export-replay').addEventListener('click', () => {
  if (app.lastSavedRecord) exportReplayFile(app.lastSavedRecord);
});

$('btn-import-file').addEventListener('click', () => $('inp-import-file').click());
$('inp-import-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { trackUiAction('replay_import'); importReplayFromText(String(reader.result || '')); };
  reader.readAsText(file);
  e.target.value = '';
});
$('btn-import-code').addEventListener('click', () => {
  const val = $('inp-import-code').value;
  if (val && val.trim()) trackUiAction('replay_import');
  importReplayFromText(val);
  $('inp-import-code').value = '';
});

$('btn-rep-play').addEventListener('click', () => {
  const rp = app.replayPlayer;
  if (!rp.active) return;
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

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const isTitle = app.screen === 'title';
  document.body.classList.toggle('is-title', isTitle);
  if (isTitle) {
    drawTitleBattle(now);
    return;
  }

  app.fpsSamples.push(1 / rawDt);
  if (app.fpsSamples.length > 45) {
    app.fpsSamples.shift();
    fx.lowPerfMode = app.fpsSamples.reduce((a, b) => a + b, 0) / app.fpsSamples.length < 46;
  }

  if (app.screen === 'intro') {
    app.introTimer -= rawDt;
    if (app.introTimer <= 0) enterPlayingState();
  }

  if (app.screen === 'playing' && app.world) {
    const rp = app.replayPlayer;
    if (rp.active) {
      app.uiState.slowMoAlpha = 0;
      app.simTimeScale = 1.0;
      if (rp.lastActionAge > 0) rp.lastActionAge = Math.max(0, rp.lastActionAge - rawDt);
      if (rp.coachTipAge > 0) rp.coachTipAge = Math.max(0, rp.coachTipAge - rawDt);
      if (!rp.paused && !app.world.finished) {
        accumulator += rawDt * rp.speed;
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
          fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
          if (rp.speed <= 2) audio.consumeWorldEvents(app.world);
          app.world.events.length = 0;
          accumulator -= DT;
          steps++;
        }
        if (app.world.finished) {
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
            saveBattleRecord(platform, savedAi);
            updateMyBattlesBadge();
            showToast(t.t('coachLiveDone', { k: aiSum.destroyed, e: aiSum.escaped, r: aiSum.rank }));
          }
          updateReplayDockDom();
        }
      } else {
        accumulator = 0;
      }
      if (rp.followDroplet && app.world.droplet) {
        camera.panToWorld(app.world.droplet.x, app.world.droplet.y, false);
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
        stepWorld(app.world, updateDropletAI, updateFleetAI);
        fx.consumeWorldEvents(app.world, camera, app.world.rng.fx, settings, t);
        audio.consumeWorldEvents(app.world);
        app.world.events.length = 0;
        accumulator -= DT;
        steps++;

        if (app.world.finished && app.world.endSilenceTimer <= 0) { enterSettlement(); break; }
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
        if (app.replayPlayer.active) app.replayPlayer.followDroplet = false;
        camera.panByScreenDelta(px, py);
      }
    }

    // Refresh live drag preview box every few frames so ship counts stay fresh as fleet scatters!
    if (app.screen === 'playing' && !app.replayPlayer.active && app.pointer.down && !app.pointer.panning && hudCounter % 3 === 0) {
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
    renderer.render(ctx, app.world, camera, fx, app.uiState, t);

    hudCounter++;
    if (app.screen === 'playing' && hudCounter % 4 === 0) {
      updateHudDom();
      if (app.replayPlayer.active) updateReplayDockDom();
    }
  } else if (app.world) {
    renderer.render(ctx, app.world, camera, fx, app.uiState, t);
  }

  if (app.screen === 'settlement' && app.summary) {
    app.replayAnimTime = Math.min(3.0, app.replayAnimTime + rawDt);
    drawCalligraphyArt(
      replayCtx,
      app.summary.replay,
      { x: 0, y: 0, w: replayCanvas.width, h: replayCanvas.height },
      app.replayAnimTime / 3.0,
      app.activeSnapshot,
      t.lang
    );
  }
}

const renderSiteLike = initSiteLike(t);
const renderFeedback = initFeedback(t);
window.addEventListener('resize', resizeCanvas);
hydrateFromUrl();
resizeCanvas();
applyI18n();
const bootSharedCode =
  (typeof window !== 'undefined' && typeof window.__DROPLET_SHARED_REPLAY_CODE__ === 'string' && window.__DROPLET_SHARED_REPLAY_CODE__) ||
  (typeof window !== 'undefined' && window.location && /^\/r\/([A-Za-z0-9_-]{6,32})\/?$/.exec(window.location.pathname)?.[1]) ||
  '';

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
drawTitleProbe($('title-art'));
requestAnimationFrame(frame);
