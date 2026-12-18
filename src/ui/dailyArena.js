import { platform } from '../core/platform.js';
import { readDailyStreak } from '../core/career.js';
import { dailySeedCode, utcDateKey, prevUtcDateKey, nextUtcResetMs } from '../core/rng.js';
import { encodeReplayToShareCode, decodeReplayInput, saveBattleRecord } from '../core/replay.js';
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
} from '../core/dailyApi.js';
import { paintArenaScene } from '../render/arena.js';
import { showArenaRules, showCallsignDirectory, formatUtcCountdown, renderDailyBoardModal, renderDailyStreakBar } from './dailyModal.js';
import { $ } from './dom.js';
import { createTurnstileController } from './turnstile.js';

// Own the leaderboard, callsign, submission and verification widget for one page.
export function createDailyArena({
  app,
  t,
  renderer,
  trackUiAction, journey,
  showToast,
  startNewMatch,
  syncArenaHonor,
  copyShareShortUrl,
  startReplayPlayback,
}) {
  function getDailyNowMs() {
    return Date.now() + (app.dailyModal.serverOffsetMs || 0);
  }

  function syncDailyCallsignUI(forceInput = false) {
    const nick = getOrCreateDailyNickname(platform);
    $('daily-callsign-val').textContent = nick;
    $('daily-callsign-val').setAttribute('aria-label', t.t('dailyCallsignLbl') + ' ' + nick + ' · ' + t.t('arenaRoster'));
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
    $('t-daily-sub').textContent = countdown;
    const side = app.dailyModal.side;
    $('daily-overlay').dataset.side = side;
    for (const name of ['droplet', 'fleet']) {
      $('btn-daily-tab-' + name).setAttribute('aria-pressed', String(side === name));
    }
    for (const mode of ['today', 'yesterday', 'alltime']) {
      $('btn-daily-day-' + mode).setAttribute('aria-pressed', String(app.dailyModal.dayMode === mode));
    }
    const faction = side === 'droplet' ? 'Droplet' : 'Fleet';
    const me = app.dailyModal.data?.myEntry;
    const action = isAllTime ? 'arenaChallenge' : isYesterday ? 'dailyPlayArchive' + faction
      : !me ? 'dailyPlay' + faction : me.position === 1 ? 'arenaImprove' : 'arenaAgain';
    $('btn-daily-play').textContent = t.t(action);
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
    app.dailyModal.data = null;
    app.dailyModal.day = getDailyModalDayKey();
    renderDailyStreakBar(readDailyStreak(platform, utcDateKey(getDailyNowMs())), t);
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
    journey.signal('arena:open');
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
    $('arena-dialog').close();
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
    if (app.dailyModal.dayMode === 'today' && app.dailyModal.data?.myEntry) journey.signal('arena:retry');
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
      if (!rec.engineVer && res.engineVer) rec.engineVer = res.engineVer;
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

    journey.signal('arena:attempt');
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
      journey.signal('arena:success');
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
      journey.signal('arena:failed');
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
  $('arena-close-info').addEventListener('click', () => $('arena-dialog').close());
  $('arena-dialog').addEventListener('click', e => {
    if (e.target === $('arena-dialog')) $('arena-dialog').close();
  });
  $('daily-callsign-val').addEventListener('click', () => showCallsignDirectory(t));
  $('arena-rules').addEventListener('click', () => showArenaRules(app.dailyModal, t));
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

  return {
    getDailyNowMs,
    syncDailyModalChrome,
    renderCurrentDailyBoard,
    openDailyModal,
    closeDailyModal,
    ensureDailyTurnstileRendered,
  };
}
