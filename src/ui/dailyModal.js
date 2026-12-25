import { CALLSIGN_PROFILES } from '../core/dailyApi.js';
import { platform } from '../core/platform.js';
import { $, escapeHtml } from './dom.js';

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

const number = (n) => n.toLocaleString('en-US');
const star = '<path d="M0 -11L2 -2L10 0L2 2L0 11L-2 2L-10 0L-2 -2Z" fill="currentColor" stroke="none"/>';
const seal =
  '<svg class="seal" viewBox="-32 -32 64 64" fill="none" stroke="currentColor" stroke-width=".8" aria-hidden="true"><circle r="28" stroke-dasharray="1 4"/><circle r="22" opacity=".65"/><path d="M-31 0H31M0 -31V31M-17 -17L17 17M-17 17L17 -17" opacity=".45"/><path d="M0 -25L6 -6L24 0L6 6L0 25L-6 6L-24 0L-6 -6Z"/><g transform="scale(1.52)">' +
  star +
  '</g></svg>';
function medal(n) {
  if (n > 3) return '<i></i>';
  return (
    '<i><svg viewBox="-15 -15 30 30" stroke="currentColor" fill="none" stroke-width="1.1" aria-hidden="true">' +
    (n === 1
      ? '<circle r="12.3"/><circle r="9" stroke-dasharray="1 3"/>'
      : n === 2
        ? '<path d="M0 -14L13 0L0 14L-13 0Z"/>'
        : '<path d="M-8 -7L0 -11L8 -7M-8 7L0 11L8 7"/>') +
    '<g transform="scale(' +
    (n === 1 ? 1 : 0.74) +
    ')">' +
    star +
    '</g></svg></i>'
  );
}
const linkIcon =
  '<svg width="15" height="16" stroke="currentColor" fill="none" stroke-width="1.24" viewBox="0 0 18 18"><circle cx="4" cy="9" r="2.15"/><circle cx="14" cy="3.5" r="2.15"/><circle cx="14" cy="14.5" r="2.15"/><path d="M6 8L12 4.6M6 10L12 13.4"/></svg>';
const triangle =
  '<svg width="8" height="10" fill="currentColor" viewBox="0 0 8 10"><path d="M0 0L8 5L0 10Z"/></svg>';

const pad = (n) => String(n).padStart(2, '0');
const metric = (label, value, cls = '') =>
  `<div class="stat ${cls}"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`;
const intro = (a, b) => `<div class="intro"><strong>${escapeHtml(a)}</strong><small>${escapeHtml(b)}</small></div>`;
const note = (a, b) => `<div class="summaryHint">${escapeHtml(a)}<b>${escapeHtml(b)}</b></div>`;

function showInfo(title, html) {
  $('arena-dialog-title').textContent = title;
  $('arena-info').innerHTML = html;
  $('arena-dialog').showModal();
  $('arena-dialog').scrollTop = 0;
}

function profileText(profile, t) {
  return escapeHtml(profile[0]) + '<small>' + escapeHtml(profile[t.lang === 'en' ? 2 : 1]) + '</small>';
}

export function showCallsignDirectory(t) {
  const profiles = Object.entries(CALLSIGN_PROFILES);
  const list = profiles
    .map(([key, person]) => `<section><strong>${escapeHtml(key)}</strong><div>${profileText(person, t)}</div></section>`)
    .join('');
  showInfo(t.t('arenaRoster') + ' · ' + profiles.length, `<div class="directory">${list}</div>`);
}

export function showArenaRules({ side, data, dayMode }, t) {
  const lines = [
    t.t(side === 'droplet' ? 'arenaRulesDroplet' : 'arenaRulesFleet'),
    t.t('arenaTies'),
    t.t('arenaSchedule'),
    t.t('arenaVerification'),
    t.t('arenaCallsignRule'),
    t.t('dailyAllTimeSub'),
  ];
  if (data?.stats) {
    const { entries: n, days: d, submissions: s, avgEscaped: avg } = data.stats;
    lines.push(t.t(dayMode === 'alltime' ? 'dailyAllTimeStats' : 'dailyStatsLine', { n, d, s, avg: avg ?? '—' }));
  }
  showInfo(
    t.t('arenaRules'),
    lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('') +
      `<p>${escapeHtml(t.t('arenaProgress'))}</p><div class="arena-history">${$('daily-streak-bar').innerHTML}</div>`,
  );
}

export function renderDailyStreakBar(streak, t) {
  const dots = streak.week
    .map(
      (d) =>
        `<span class="sk-dot${d.done ? ' on' : ''}${d.isToday ? ' now' : ''}" title="${escapeHtml(d.day)} UTC"></span>`,
    )
    .join('');
  const m = (key, n) => escapeHtml(t.t(key, { n })).replace(/\d+/, '<b>$&</b>');
  $('daily-streak-bar').innerHTML =
    `<span class="sk-st${streak.completedToday ? ' on' : ''}">${escapeHtml(t.t(streak.completedToday ? 'streakDoneToday' : 'streakPendingToday'))}</span>` +
    `<span class="sk-m cur">${m('streakCurrent', streak.current)}</span>` +
    `<span class="sk-m best">${m('streakBest', streak.best)}</span>` +
    `<span class="sk-m tot">${m('streakTotal', streak.total)}</span>` +
    `<span class="sk-wk">${escapeHtml(t.t('streakWeekLabel'))}</span>` +
    `<span class="sk-dots" aria-hidden="true">${dots}</span>`;
}

// Show a target that beats the primary metric outright. Ties depend on score and time.
export function arenaTarget(side, me, entries) {
  if (!me || me.position <= 1) return null;
  const position = me.position > 20 ? 20 : me.position > 3 ? 3 : 1;
  const rival = entries[position - 1];
  if (!rival) return null;
  const fleet = side === 'fleet';
  const goal = rival.escaped + (fleet ? 1 : -1);
  const delta = goal < 0 || goal > 2000 ? 0 : Math.abs(goal - me.escaped);
  return { position, delta };
}

function summary(data, side, dayMode, t) {
  const { myEntry: me, leaderboard: entries, arenaHonorAt } = data;
  const top = entries[0],
    fleet = side === 'fleet',
    past = dayMode === 'yesterday';
  const label = t.t(fleet ? 'arenaRescues' : 'arenaEscapes');
  const score = t.t('dailyColScore');
  const leaders = top
    ? metric(t.t(fleet ? 'arenaLeaderRescues' : 'arenaLeaderEscapes'), top.escaped) +
      metric(t.t('arenaLeaderScore'), number(top.score))
    : '';
  if (dayMode === 'alltime') {
    const day = arenaEntryTime(arenaHonorAt).slice(0, 10);
    return (
      intro(t.t('arenaHall'), day ? t.t('arenaHonor', { day }) : t.t('arenaHallNote')) +
      (me
        ? metric(t.t('arenaBest'), '#' + pad(me.position)) +
          metric(label, me.escaped) +
          metric(score, number(me.score))
        : leaders)
    );
  }
  if (!me && data.myReview) {
    return intro(t.t('arenaReview'), t.t('arenaReviewRun', {
      n: data.myReview.escaped, score: number(data.myReview.score),
    })) + leaders;
  }
  if (!me)
    return (
      intro(
        t.t(past ? 'arenaClosed' : top ? 'arenaNotPlayed' : 'arenaFirst'),
        t.t(past ? 'arenaPractice' : fleet ? 'arenaAimFleet' : 'arenaAimDroplet'),
      ) + leaders
    );
  let hint = '';
  if (past) hint = note(t.t('arenaClosed'), t.t('arenaPractice'));
  else if (me.position === 1) hint = note(t.t('arenaLead'), t.t('arenaHold'));
  else {
    const target = arenaTarget(side, me, entries);
    if (target)
      hint = note(
        t.t('arenaTop', { n: target.position }),
        target.delta
          ? t.t(fleet ? 'arenaCatchFleet' : 'arenaCatchDroplet', { n: target.delta })
          : t.t('arenaTieScore'),
      );
  }
  return (
    metric(t.t(past ? 'arenaYesterdayRank' : 'arenaMine'), '#' + pad(me.position)) +
    metric(t.t('dailyColGrade'), me.rank, 'grade') +
    (fleet ? '' : metric(t.t('arenaKills'), number(me.destroyed), 'kills')) +
    metric(label, me.escaped) +
    metric(score, number(me.score)) +
    hint
  );
}

let flagsSupported;
function canShowFlags() {
  if (flagsSupported === undefined) {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return false;
    ctx.font = '16px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';
    flagsSupported = ctx.measureText('🇯🇵').width < ctx.measureText('🇯').width + ctx.measureText('🇵').width;
  }
  return flagsSupported;
}
export function submissionRegion(value, regions) {
  const code = String(value || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || ['XX', 'ZZ', 'EU', 'UN'].includes(code)) return null;
  const name = regions ? regions.of(code) : code;
  return name ? { code, name } : null;
}
function regionBadge(region, t) {
  if (!region) return '<span class="region" aria-hidden="true"></span>';
  const { code, name } = region;
  const label = escapeHtml(t.t('arenaRegion') + ' · ' + name + (name === code ? '' : ' (' + code + ')'));
  const flag = canShowFlags();
  const mark = flag ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : code;
  return `<span class="region${flag ? ' flag' : ''}" role="img" title="${label}" aria-label="${label}">${mark}</span>`;
}

function verificationLabel(entry, t) {
  if (entry.verifyStatus === 'verified') return t.t('dailyVerifiedTip');
  return entry.verifyStatus === 'listed' ? t.t('dailyListedTip') : t.t('dailyPendingTip');
}

function entryDetails(entry, region, side, t) {
  const key = entry.nickname.match(/^([a-zA-Z]+)-\d{3}$/)?.[1];
  const profile = Object.hasOwn(CALLSIGN_PROFILES, key) ? CALLSIGN_PROFILES[key] : null;
  const lines = [
    region && t.t('arenaRegion') + ' · ' + region.name,
    '#' + pad(entry.position) + ' · ' + entry.rank + ' · ' + t.t('dailyColScore') + ' ' + number(entry.score),
    t.t(side === 'fleet' ? 'dailyResFleet' : 'dailyResDroplet', { e: entry.escaped, k: entry.destroyed }),
    side === 'droplet' && entry.avgDistKm + ' km/' + t.t('arenaPerShip'),
    '#' + entry.seed,
    t.t('arenaSubmitted') + ' · ' + arenaEntryTime(entry.createdAt).slice(0, 19).replace('T', ' ') + ' UTC',
    verificationLabel(entry, t),
  ];
  showInfo(
    entry.nickname,
    (profile ? `<div class="profile">${profileText(profile, t)}</div>` : '') +
      lines
        .filter(Boolean)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join(''),
  );
}

function row(entry, index, region, side, hall, t) {
  const iso = arenaEntryTime(entry.createdAt);
  const date = iso.slice(0, 10) || entry.dailyKey;
  const time = iso.slice(11, 19);
  const verified = entry.verifyStatus === 'verified';
  const badge = escapeHtml(verificationLabel(entry, t));
  const share = escapeHtml(t.t('dailyShareLinkTip'));
  const nickname = escapeHtml(entry.nickname);
  const label = escapeHtml(t.t(side === 'fleet' ? 'arenaRescues' : 'arenaEscapes'));
  const n = Number(entry.position);
  return `<div data-index="${index}" class="grid row daily-row${entry.isMe ? ' mine' : ''}">
 <div class="rank medal${n}">${medal(n)}${pad(n)}</div>
 <div class="name">${regionBadge(region, t)}<button class="alias" aria-haspopup="dialog" title="${nickname}">${nickname}</button>
 <i title="${badge}" aria-label="${badge}">${verified ? '✓' : entry.verifyStatus === 'listed' ? '' : '…'}</i>${entry.isMe ? `<em>${escapeHtml(t.t('dailyMeTag'))}</em>` : ''}</div>
 <div class="level">${escapeHtml(entry.rank)}</div>
 <div class="result" data-label="${label}">${Number(entry.escaped)} <small>${escapeHtml(t.t('arenaShips'))}</small></div>
 <div class="score">${number(entry.score)}</div>
 <time class="date" datetime="${iso}" title="${escapeHtml(date)} ${time} UTC">${hall ? escapeHtml(date) + '<small>' + time + '</small>' : time || '—'}</time>
 <div class="actions"><button class="watch btn-daily-watch" aria-label="${escapeHtml(t.t('dailyReplayBtn'))} · ${nickname}">${triangle}${escapeHtml(t.t('dailyReplayBtn'))}</button>
 ${entry.shareCode ? `<button class="share btn-daily-share" aria-label="${share} · ${nickname}" title="${share}">${linkIcon}</button>` : ''}</div></div>`;
}

export function renderDailyBoardModal({
  data,
  side,
  dayMode,
  onRetry,
  loading,
  errorMsg,
  offline,
  t,
  onWatchReplay,
  onShareLink,
}) {
  const rows = $('daily-board-wrap'),
    columns = $('daily-columns'),
    stats = $('daily-stats-bar');
  const hall = dayMode === 'alltime',
    fleet = side === 'fleet';
  const failed = !offline && !loading && (errorMsg || !data);
  const live = !offline && !loading && !failed;
  const entries = live ? [...data.leaderboard] : [];
  const total = live ? (data.stats?.entries ?? entries.length) : 0;
  const info = live
    ? summary(data, side, dayMode, t)
    : intro(t.t(fleet ? 'playFleet' : 'playDroplet'), t.t(fleet ? 'arenaAimFleet' : 'arenaAimDroplet'));
  $('daily-summary').innerHTML = seal + `<div class="stats">${info}</div>`;
  stats.textContent = live ? t.t(hall ? 'arenaRunCount' : 'arenaCaptainCount', { n: total }) : '';
  columns.classList.toggle('hidden', !entries.length);
  rows.scrollTop = 0;
  rows.onclick = null;
  const review = live && !hall && data.myReview;
  const reviewNote = review ? escapeHtml(t.t('arenaReviewRun', {
    n: review.escaped, score: number(review.score),
  }) + ' · ' + t.t('arenaReviewReason')) : '';
  if (!entries.length && review) {
    rows.innerHTML = `<div class="empty">${seal}<h2>${escapeHtml(t.t('arenaReview'))}</h2><p>${reviewNote}</p></div>`;
    return;
  }
  if (!entries.length) {
    const [heading, hint] = offline
      ? ['', 'dailyOfflineNote']
      : loading
        ? ['', 'dailyLoading']
        : failed
          ? ['', 'dailyLoadErr']
          : hall
            ? ['arenaEmptyAll', 'dailyAllTimeEmpty']
            : dayMode === 'yesterday'
              ? ['arenaEmptyYesterday', 'arenaYesterdayHint']
              : ['arenaEmptyToday', 'dailyStatsEmpty'];
    rows.innerHTML = `<div class="empty">${seal}${heading ? `<h2>${escapeHtml(t.t(heading))}</h2>` : ''}<p>${escapeHtml(t.t(hint))}</p>${failed ? `<button>${escapeHtml(t.t('arenaRetry'))}</button>` : ''}</div>`;
    if (typeof __ITCH__ !== 'undefined' && __ITCH__ && offline) {
      const link = document.createElement('a');
      link.href = platform.gameShareBase() + '#daily';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'droplet2000.com ↗';
      rows.querySelector('p').append(' ', link);
    }
    if (failed) rows.querySelector('button').onclick = onRetry;
    return;
  }
  columns.innerHTML = [
    'dailyColRank',
    'dailyColName',
    'dailyColGrade',
    fleet ? 'arenaRescues' : 'arenaEscapes',
    'dailyColScore',
    'arenaSubmitted',
    'dailyColAction',
  ]
    .map((key) => `<span>${escapeHtml(t.t(key))}${key === 'arenaSubmitted' ? ' · UTC' : ''}</span>`)
    .join('');
  // An off-board personal best still has a replay and a share link.
  if (data.myEntry && !entries.some((e) => e.id === data.myEntry.id)) entries.push(data.myEntry);
  const regions =
    typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames(t.lang, { type: 'region', fallback: 'none' })
      : null;
  const origins = entries.map((e) => submissionRegion(e.country, regions));
  const notice = review
    ? `<p class="arena-review" role="status">${escapeHtml(t.t('arenaReview'))} · ${reviewNote}</p>` : '';
  rows.innerHTML = notice + entries.map((entry, index) => row(entry, index, origins[index], side, hall, t)).join('');
  rows.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const index = Number(button.closest('.daily-row').dataset.index);
    const entry = entries[index];
    if (button.matches('.alias')) entryDetails(entry, origins[index], side, t);
    else if (button.matches('.watch')) onWatchReplay(entry.id, button);
    else if (button.matches('.share')) onShareLink(entry.shareCode, button);
  };
}
