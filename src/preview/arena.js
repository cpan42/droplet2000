import { createTranslator } from '../core/i18n.js';
import { dailySeedCode, utcDateKey } from '../core/rng.js';
import { renderDailyBoardModal } from '../ui/dailyModal.js';
import { paint } from './arenaArt.js';

// Reuse the live panel markup and row renderer without booting a game or contacting the ranking service.
const $ = id => document.getElementById(id);
const doc = new DOMParser().parseFromString(await (await fetch('../index.html')).text(), 'text/html');
const panel = doc.querySelector('#daily-overlay');
panel.querySelectorAll('canvas').forEach(node => node.remove());
panel.classList.remove('hidden');
document.body.append(panel);
$('btn-daily-title').onclick = () => { location.href = '../index.html'; };
const t = createTranslator();
let side = 'droplet', dayMode = 'today';
function board() {
  const yesterday = dayMode === 'yesterday', history = dayMode === 'alltime';
  const day = utcDateKey(Date.now() - (yesterday ? 86400000 : 0));
  $('t-daily-sub').textContent = history ? t.t('dailyAllTimeSub') : yesterday ? t.t('arenaPractice') : '全球同局 · UTC 零点刷新 · 榜单预览';
  $('arena-day').textContent = history ? '' : day + ' UTC';
  $('daily-seed-pill').textContent = history ? '' : '#' + dailySeedCode(day);
  $('daily-callsign-val').textContent = 'Voyager-042';
  for (const el of panel.querySelectorAll('[data-side]')) {
    const key = el.dataset.side;
    const faction = key === 'fleet' ? 'Fleet' : 'Droplet';
    $('arena-' + key).textContent = t.t('play' + faction);
    $('arena-goal-' + key).textContent = t.t('arenaGoal' + faction);
    el.setAttribute('aria-pressed', side === key);
    el.onclick = () => { side = key; board(); };
  }
  for (const el of panel.querySelectorAll('[data-day-mode]')) {
    el.setAttribute('aria-pressed', dayMode === el.dataset.dayMode);
    el.onclick = () => { dayMode = el.dataset.dayMode; board(); };
  }
  $('btn-daily-play').textContent = t.t((yesterday ? 'dailyPlayArchive' : 'dailyPlay') + (side === 'fleet' ? 'Fleet' : 'Droplet'));
  const leaderboard = yesterday ? [] : ['Gravity-012', 'Singer-842', 'Ark-201'].map((nickname, i) => ({
    id: i + 1, position: i + 1, nickname, rank: ['SSS', 'SS', 'S'][i], verifyStatus: 'verified',
    score: (side === 'fleet' ? 23900 : 16483) - i * 1101,
    escaped: side === 'fleet' ? 220 - i * 65 : 2 + i * 12, destroyed: 1998 - i * 12,
    avgDistKm: 176 + i * 9, createdAt: Date.parse(day + 'T03:12:13Z') - i * (history ? 86400000 : 934000),
  }));
  renderDailyBoardModal({ data: {leaderboard, stats:{days:3, avgEscaped:side === 'fleet' ? 155 : 14}}, side, dayMode, t });
  panel.querySelectorAll('.daily-row-actions, #btn-daily-play, #btn-daily-roll-modal').forEach(el => {
    el.inert = true;
    el.title = '预览数据';
  });
}
board();
let show = innerWidth > 800 && !new URLSearchParams(location.search).has('art');
function updatePanel() {
  panel.style.visibility = show ? '' : 'hidden';
  $('toggle').textContent = show ? '只看画面' : '显示榜单';
}
$('btn-close-daily').onclick = $('toggle').onclick = () => { show = !show; updatePanel(); };
updatePanel();
const buttons = [...document.querySelectorAll('[data-scene]')];
function draw() {
  const active = buttons.find(el => el.dataset.scene === location.hash.slice(1)) || buttons[0];
  buttons.forEach(el => el.setAttribute('aria-pressed', el === active));
  const name = active.dataset.scene;
  paint($('art'), name);
  document.title = active.textContent + ' · 每日竞技场';
  $('art').dataset.scene = name;
}
buttons.forEach(el => el.onclick = () => { location.hash = el.dataset.scene; });
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const index = buttons.findIndex(el => el.getAttribute('aria-pressed') === 'true');
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') buttons[(index + (e.key === 'ArrowLeft' ? 3 : 1)) % 4].click();
  if (/^[a-d]$/i.test(e.key)) location.hash = e.key.toUpperCase();
  if (e.key === 'Escape') $('toggle').click();
});
let pending;
window.addEventListener('resize', () => { clearTimeout(pending); pending = setTimeout(draw, 120); });
window.addEventListener('hashchange', draw);
draw();
