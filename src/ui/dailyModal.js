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

// createdAt is the player's first submission for this seed and side.
// updated_at also changes on verification and cannot date the best run.
export function arenaEntryTime(createdAt) {
  if (!Number.isSafeInteger(createdAt) || createdAt <= 0) return '';
  const date = new Date(createdAt);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}

function buildDailyRowHtml(entry, side, t) {
  const topCls = entry.position <= 3 ? ' top3' : '';
  const meCls = entry.isMe ? ' is-me' : '';
  const rankCls = entry.rank === 'SSS' || entry.rank === 'S' ? ' r-top' : '';
  const resText =
    side === 'droplet'
      ? t.t('dailyResDroplet', { e: entry.escaped, k: entry.destroyed })
      : t.t('dailyResFleet', { e: entry.escaped });
  const verifyBadge =
    entry.verifyStatus === 'verified'
      ? `<span class="daily-verify verified" title="${dailyEsc(t.t('dailyVerifiedTip'))}">✓</span>`
      : `<span class="daily-verify pending" title="${dailyEsc(t.t('dailyPendingTip'))}">·</span>`;
  const countryHtml = entry.country ? `<span class="daily-country">${dailyEsc(entry.country)}</span>` : '';
  const iso = arenaEntryTime(entry.createdAt);
  const dateHtml = iso
    ? `<time datetime="${iso}">${iso.slice(0, 10)} <span>${iso.slice(11, 19)} UTC</span></time>`
    : dailyEsc(entry.dailyKey || '—');
  const meTagHtml = entry.isMe ? `<span class="daily-me-tag">${dailyEsc(t.t('dailyMeTag'))}</span>` : '';

  const shareBtnHtml = entry.shareCode
    ? `<button class="pill-btn btn-daily-share" data-share-code="${dailyEsc(entry.shareCode)}" title="${dailyEsc(t.t('dailyShareLinkTip'))}" aria-label="${dailyEsc(t.t('dailyShareLinkTip'))}">↗</button>`
    : '';

  return `<div class="daily-row${topCls}${meCls}">
    <span class="daily-pos">#${entry.position}</span>
    <span class="daily-name"><span class="daily-name-txt">${dailyEsc(entry.nickname)}</span>${verifyBadge}${countryHtml}${meTagHtml}</span>
    <span class="daily-rank-cell${rankCls}">${dailyEsc(entry.rank)}</span>
    <span class="daily-col-result mono">${dailyEsc(resText)}${side === 'droplet' ? `<small>${Number(entry.avgDistKm || 0)} km/${dailyEsc(t.t('arenaPerShip'))}</small>` : ''}</span>
    <span class="daily-col-score mono">${Number(entry.score || 0).toLocaleString()}</span>
    <span class="arena-time mono"><span class="arena-time-label">${dailyEsc(t.t('arenaSubmitted'))}</span>${dateHtml}</span>
    <span class="daily-row-actions"><button class="pill-btn btn-daily-watch" data-entry-id="${dailyEsc(entry.id)}">${dailyEsc(t.t('dailyReplayBtn'))}</button>${shareBtnHtml}</span>
  </div>`;
}

export function renderDailyStreakBar(streak, t) {
  const el = document.getElementById('daily-streak-bar');
  if (!el || !streak) return;
  const statusCls = streak.completedToday ? 'streak-status is-done' : 'streak-status';
  const statusTxt = t.t(streak.completedToday ? 'streakDoneToday' : 'streakPendingToday');
  const dots = streak.week
    .map(
      (d) =>
        `<span class="streak-dot${d.done ? ' is-done' : ''}${d.isToday ? ' is-today' : ''}" title="${dailyEsc(d.day)} UTC" aria-label="${dailyEsc(d.day)}"></span>`
    )
    .join('');
  el.innerHTML = `<div class="streak-left">
      <span class="${statusCls}">${dailyEsc(statusTxt)}</span>
      <span class="streak-metric is-cur">${dailyEsc(t.t('streakCurrent', { n: streak.current }))}</span>
      <span class="streak-metric">${dailyEsc(t.t('streakBest', { n: streak.best }))}</span>
      <span class="streak-metric streak-total">${dailyEsc(t.t('streakTotal', { n: streak.total }))}</span>
    </div>
    <div class="streak-right">
      <span class="streak-week-lbl">${dailyEsc(t.t('streakWeekLabel'))}</span>
      <span class="streak-dots" aria-hidden="true">${dots}</span>
    </div>`;
}

export function renderDailyBoardModal({ data, side, dayMode, onRetry, loading, errorMsg, offline, t, onWatchReplay, onShareLink }) {
  const statsEl = document.getElementById('daily-stats-bar');
  const bodyEl = document.getElementById('daily-board-body');
  const myRowEl = document.getElementById('daily-my-row');
  if (!bodyEl || !statsEl || !myRowEl) return;

  const isAllTime = dayMode === 'alltime';
  statsEl.textContent = '';
  myRowEl.classList.add('hidden');
  myRowEl.innerHTML = '';

  if (offline) {
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyOfflineNote'))}</div>`;
    return;
  }

  if (loading) {
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyLoading'))}</div>`;
    return;
  }

  if (errorMsg || !data) {
    bodyEl.innerHTML = `<div class="daily-empty">${dailyEsc(t.t('dailyLoadErr'))}
      <button class="pill-btn">${dailyEsc(t.t('arenaRetry'))}</button></div>`;
    bodyEl.querySelector('button').onclick = onRetry;
    return;
  }

  const entries = Array.isArray(data.leaderboard) ? data.leaderboard : [];
  const total = data.stats?.entries || entries.length;
  const avg = data.stats?.avgEscaped;

  if (!entries.length) {
    const [heading, hint] = isAllTime ? ['arenaEmptyAll', 'dailyAllTimeEmpty']
      : dayMode === 'yesterday' ? ['arenaEmptyYesterday', 'arenaYesterdayHint'] : ['arenaEmptyToday', 'dailyStatsEmpty'];
    bodyEl.innerHTML = `<div class="daily-empty">
      <svg viewBox="0 0 140 38" aria-hidden="true">
        <path d="M1 19H47M93 19H139M43 16L46 19L43 22M97 16L94 19L97 22" opacity=".4"/>
        <circle cx="70" cy="19" r="17" stroke-dasharray="1 3"/>
        <path d="M70 4L73 16L84 19L73 22L70 34L67 22L56 19L67 16Z"/>
      </svg>
      <strong>${dailyEsc(t.t(heading))}</strong>
      <span>${dailyEsc(t.t(hint))}</span>
    </div>`;
    return;
  }

  statsEl.textContent = t.t(isAllTime ? 'dailyAllTimeStats' : 'dailyStatsLine', {
    n: total, d: data.stats?.days || 0, s: data.stats?.submissions || total, avg: avg ?? '—',
  });
  if (side === 'droplet') {
    const order = document.createElement('span');
    order.className = 'arena-order';
    order.textContent = t.t('arenaOrder');
    statsEl.append(order);
  }
  if (data.myEntry) {
    const me = document.createElement('strong');
    me.textContent = t.t('arenaMine', { n: data.myEntry.position });
    statsEl.append(me);
  }

  const headerHtml = `<div class="daily-row head">
    <span>${dailyEsc(t.t('dailyColRank'))}</span>
    <span>${dailyEsc(t.t('dailyColName'))}</span>
    <span>${dailyEsc(t.t('dailyColGrade'))}</span>
    <span class="daily-col-result">${dailyEsc(t.t('dailyColResult'))}</span>
    <span class="daily-col-score">${dailyEsc(t.t('dailyColScore'))}</span>
    <span class="arena-time">${dailyEsc(t.t('arenaSubmitted'))} (UTC)</span>
    <span>${dailyEsc(t.t('dailyColAction'))}</span>
  </div>`;

  bodyEl.innerHTML = headerHtml + entries.map((e) => buildDailyRowHtml(e, side, t)).join('');

  if (data.myEntry && !entries.some((e) => e.id === data.myEntry.id)) {
    const myLbl = isAllTime ? t.t('dailyMyAllTimeLabel') : t.t('dailyMyBestLabel');
    myRowEl.innerHTML =
      `<div class="daily-my-row-lbl">${dailyEsc(myLbl)}</div>` +
      buildDailyRowHtml(data.myEntry, side, t);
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
