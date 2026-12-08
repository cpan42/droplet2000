// Cold Silence Daily Battle & Hall of Fame Modal Renderer (pure DOM, zero external assets, strict HTML escaping).

function dailyEsc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function formatUtcCountdown(nextResetMs, nowMs = Date.now()) {
  const remSec = Math.max(0, Math.floor((nextResetMs - nowMs) / 1000));
  const h = Math.floor(remSec / 3600);
  const m = Math.floor((remSec % 3600) / 60);
  const s = remSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildDailyRowHtml(entry, side, isAllTime, t) {
  const topCls = entry.position <= 3 ? ' top3' : '';
  const meCls = entry.isMe ? ' is-me' : '';
  const rankCls = entry.rank === 'SSS' || entry.rank === 'S' ? ' r-top' : '';
  const resText =
    side === 'droplet'
      ? t.t('dailyResDroplet', { e: entry.escaped, km: entry.avgDistKm || 0 })
      : t.t('dailyResFleet', { e: entry.escaped });
  const verifyBadge =
    entry.verifyStatus === 'verified'
      ? `<span class="daily-verify verified" title="${dailyEsc(t.t('dailyVerifiedTip'))}">✓</span>`
      : `<span class="daily-verify pending" title="${dailyEsc(t.t('dailyPendingTip'))}">·</span>`;
  const countryHtml = entry.country ? `<span class="daily-country">${dailyEsc(entry.country)}</span>` : '';
  const dateHtml =
    isAllTime && entry.dailyKey
      ? `<span class="daily-date-tag">${dailyEsc(entry.dailyKey.slice(5))}</span>`
      : '';
  const meTagHtml = entry.isMe ? `<span class="daily-me-tag">${dailyEsc(t.t('dailyMeTag'))}</span>` : '';

  const shareBtnHtml = entry.shareCode
    ? `<button class="pill-btn btn-daily-share" data-share-code="${dailyEsc(entry.shareCode)}" title="${dailyEsc(t.t('dailyShareLinkTip'))}" aria-label="${dailyEsc(t.t('dailyShareLinkTip'))}">↗</button>`
    : '';

  return `<div class="daily-row${topCls}${meCls}">
    <span class="daily-pos">#${entry.position}</span>
    <span class="daily-name"><span class="daily-name-txt">${dailyEsc(entry.nickname)}</span>${verifyBadge}${countryHtml}${dateHtml}${meTagHtml}</span>
    <span class="daily-rank-cell${rankCls}">${dailyEsc(entry.rank)}</span>
    <span class="daily-col-result mono">${dailyEsc(resText)}</span>
    <span class="daily-col-score mono">${Number(entry.score || 0).toLocaleString()}</span>
    <span class="daily-row-actions"><button class="pill-btn btn-daily-watch" data-entry-id="${dailyEsc(entry.id)}">${dailyEsc(t.t('dailyReplayBtn'))}</button>${shareBtnHtml}</span>
  </div>`;
}

export function renderDailyBoardModal({ data, side, isAllTime = false, loading, errorMsg, offline, t, onWatchReplay, onShareLink }) {
  const statsEl = document.getElementById('daily-stats-bar');
  const bodyEl = document.getElementById('daily-board-body');
  const myRowEl = document.getElementById('daily-my-row');
  if (!bodyEl || !statsEl || !myRowEl) return;

  myRowEl.classList.add('hidden');
  myRowEl.innerHTML = '';

  if (offline) {
    statsEl.textContent = '';
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyOfflineNote'))}</div>`;
    return;
  }

  if (loading) {
    statsEl.textContent = '';
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyLoading'))}</div>`;
    return;
  }

  if (errorMsg || !data) {
    statsEl.textContent = '';
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyLoadErr'))}</div>`;
    return;
  }

  const entries = Array.isArray(data.leaderboard) ? data.leaderboard : [];
  const total = data.stats?.entries || entries.length;
  const avg = data.stats?.avgEscaped;

  if (isAllTime) {
    const days = data.stats?.days || 0;
    statsEl.textContent =
      total > 0
        ? t.t('dailyAllTimeStats', { n: total, d: days, avg: avg !== null && avg !== undefined ? avg : '-' })
        : t.t('dailyAllTimeEmpty');
  } else {
    const subs = data.stats?.submissions || total;
    statsEl.textContent =
      total > 0
        ? t.t('dailyStatsLine', { n: total, s: subs, avg: avg !== null && avg !== undefined ? avg : '-' })
        : t.t('dailyStatsEmpty');
  }

  if (entries.length === 0) {
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t(isAllTime ? 'dailyAllTimeEmpty' : 'dailyStatsEmpty'))}</div>`;
    return;
  }

  const headerHtml = `<div class="daily-row head">
    <span>${dailyEsc(t.t('dailyColRank'))}</span>
    <span>${dailyEsc(t.t('dailyColName'))}</span>
    <span>${dailyEsc(t.t('dailyColGrade'))}</span>
    <span class="daily-col-result">${dailyEsc(t.t('dailyColResult'))}</span>
    <span class="daily-col-score">${dailyEsc(t.t('dailyColScore'))}</span>
    <span>${dailyEsc(t.t('dailyColAction'))}</span>
  </div>`;

  bodyEl.innerHTML = headerHtml + entries.map((e) => buildDailyRowHtml(e, side, isAllTime, t)).join('');

  if (data.myEntry && !entries.some((e) => e.id === data.myEntry.id)) {
    const myLbl = isAllTime ? t.t('dailyMyAllTimeLabel') : t.t('dailyMyBestLabel');
    myRowEl.innerHTML =
      `<div class="daily-my-row-lbl">${dailyEsc(myLbl)}</div>` +
      buildDailyRowHtml(data.myEntry, side, isAllTime, t);
    myRowEl.classList.remove('hidden');
  }

  const bindActions = (root) => {
    root.querySelectorAll('.btn-daily-watch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-entry-id');
        if (id && onWatchReplay) onWatchReplay(id, btn);
      });
    });
    root.querySelectorAll('.btn-daily-share').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-share-code');
        if (code && onShareLink) onShareLink(code, btn);
      });
    });
  };
  bindActions(bodyEl);
  bindActions(myRowEl);
}
