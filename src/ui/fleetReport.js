import { $, escapeHtml } from './dom.js';
import { platform } from '../core/platform.js';
import { fleetRoster } from '../core/fleetReport.js';
import { breakoutChart } from '../render/breakoutChart.js';
import { shipClip } from '../core/highlights.js';
import { formatClock } from './settlement.js';

function fleetGoal(s, words) {
  const target = { D: [1, 'C'], C: [4, 'B'], B: [10, 'A'], A: [30, 'S'], S: [120, 'SSS'] }[s.rank];
  const [n, grade] = target || [120];
  const gap = n - s.escaped;
  $('coach-card-title').textContent = grade
    ? words('距 ' + grade + ' 级还差 ' + gap + ' 艘', gap + ' more for ' + grade) + '　' + s.escaped + ' / ' + n
    : words('最高评级已达成 · SSS', 'Top grade reached · SSS');
  const progress = $('fleet-progress');
  progress.max = n;
  progress.value = s.escaped;
}

export function renderFleetReport(report, t, play, toast) {
  const { summary: s, lastSavedRecord: rec } = report;
  const fleet = s.playerSide === 'fleet';
  const panel = $('settle-event-panel');
  panel.classList.remove('show-log');
  for (const id of [
    'fleet-art',
    'fleet-tabs',
    'fleet-list',
    'fleet-foot',
    'fleet-filters',
    'fleet-progress',
    'fleet-end',
    'fleet-export',
  ]) {
    $(id).classList.toggle('hidden', !fleet);
  }
  const words = (zh, en) => (t.lang === 'en' ? en : zh);
  $('t-settle-title').textContent = fleet
    ? words('人类联合舰队　·　终局战报', 'United Fleet · Battle report')
    : t.t('settlementTitle');
  $('t-settle-breakdown').textContent = fleet
    ? words('救援与战损明细', 'Rescue and loss details')
    : t.t('lossDetails');
  if (!fleet) {
    for (const id of ['fleet-list', 'fleet-tabs', 'fleet-foot', 'fleet-filters', 'fleet-snap'])
      $(id).replaceChildren();
    const canvas = $('fleet-chart');
    canvas.onclick = canvas.onpointermove = canvas.onpointerleave = null;
    canvas.width = canvas.height = 1;
    return;
  }
  $('fleet-png').textContent = t.t('btnExportPng');
  $('fleet-png').onclick = () => $('btn-export-png').click();
  $('fleet-copy').textContent = words('复制战报', 'Copy report');
  $('fleet-copy').onclick = async () => {
    const title = $('settle-rank-title').textContent;
    const text = [
      title + '  #' + s.seedCode,
      s.rank + ' · ' + s.score.toLocaleString() + ' ' + t.t('scoreUnit'),
      $('settle-history').textContent,
      t.t('casualtyNoteFleet', { n: s.rescuedCrew.toLocaleString() }),
    ].join('\n');
    toast((await platform.copyText(text)) ? words('已复制战报', 'Report copied') : t.t('copyFailed'));
  };
  fleetGoal(s, words);
  const scene = fleetRoster(s, t.lang);
  const { ships, fates } = scene;
  const count = ships.length;
  const canvas = $('fleet-chart');
  const chart = breakoutChart(canvas, scene);
  const list = $('fleet-list');
  const filters = $('fleet-filters');
  const foot = $('fleet-foot');
  const tabs = $('fleet-tabs');
  const snap = $('fleet-snap');
  const region = ['fleetAsian', 'fleetEuropean', 'fleetAmerican'];
  const names = region.map(k => t.t(k));
  const status = {
    sunk: words('战沉', 'Sunk'),
    lost: words('过载', 'Over-G'),
    unknown: words('未突围', 'Unconfirmed'),
  };
  const stamp = ship => (ship.tick >= 0 ? formatClock(ship.tick / 60) : '—');
  const time = rec?.exactTicks || rec?.totalTicks || s.elapsedSec * 60;
  $('fleet-chart-title').textContent = words('突围星图', 'Breakout chart');
  canvas.setAttribute('aria-label', words('选择星点查看对应战舰', 'Select a light to locate its ship'));
  $('fleet-end').textContent = !count
    ? s.rescuedCrew
      ? words('微弱的信号，来自幸存的救生艇。', 'A faint signal from the lifeboats.')
      : words('那片太空沉寂下来。', 'The silence returned.')
    : s.survivorPair && count === 2
      ? words('太阳系边缘，仍有两点微光。', 'Two lights at the edge of the Solar System.')
      : words(
          count + ' 艘战舰驶入深空。人类的故事还没有结束。',
          count + (count === 1 ? ' ship sails' : ' ships sail') + ' into deep space. Our story continues.',
        );
  $('settle-enemy-line').textContent =
    t.t('statLosses') +
    ' ' +
    s.destroyed +
    '　·　' +
    t.t('statBreakoutRate') +
    ' ' +
    Number(((100 * count) / s.totalShips).toFixed(2)) +
    '%';
  function showRescue({ boats, losses }) {
    $('settle-dist-line').textContent =
      boats == null
        ? ''
        : words('救生艇获救约 ', 'Lifeboat survivors ≈ ') +
          Math.round(boats * 500).toLocaleString() +
          (losses ? words('　·　过载伤亡 ', ' · Over-G casualties ') + losses.toLocaleString() : '');
  }
  showRescue(s.fleetIndex);
  $('settle-fleets-line').textContent = [0, 2, 1]
    .map(i => names[i] + ' ' + ships.filter(b => b.fleet === i).length + '/' + s.fleetBreakdown[i].total)
    .join(' · ');

  let tab, group, query, pin, current, visible;
  const mark = (button, active) => {
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  };
  function button(parent, label, action, css = '') {
    const el = document.createElement('button');
    el.className = css;
    el.textContent = label;
    el.onclick = action;
    parent.append(el);
    return el;
  }
  function focus(ship = pin) {
    if (current === ship) return;
    current = ship;
    chart.draw(ship, group);
    $('fleet-caption').textContent = ship ? stamp(ship) + '　' + ship.name : '';
    list.querySelector('.selected')?.classList.remove('selected');
    if (ship) list.children[visible.indexOf(ship)]?.classList.add('selected');
  }
  function select(ship) {
    pin = ship;
    focus(ship);
    const index = !ship ? 0 : ship.index === 0 ? 1 : ship.index === count - 1 ? 2 : -1;
    Array.from(snap.children).forEach((btn, i) => mark(btn, i === index));
  }
  function locate(ship) {
    if (tab !== 0 || !visible.includes(ship)) openTab(0);
    select(ship);
    if (!ship) return;
    const row = list.children[visible.indexOf(ship)];
    list.scrollTop +=
      row.getBoundingClientRect().top -
      list.getBoundingClientRect().top -
      list.clientHeight / 2 +
      row.clientHeight / 2;
  }
  function renderRows() {
    list.replaceChildren();
    foot.replaceChildren();
    visible =
      tab === 1
        ? fates
        : ships.filter(
            b =>
              (group < 0 || group === b.fleet) &&
              (!query || (b.nameZh + ' ' + b.nameEn).toLowerCase().includes(query)),
          );
    current = undefined;
    select(null);
    for (const b of visible) {
      const row = document.createElement('div');
      row.className =
        'fleet-entry region-' + b.fleet + (b.isHero ? ' flagship' : '') + (b.fate ? ' missing' : '');
      const tag = tab === 1 ? status[b.fate] || words('突围', 'Saved') : names[b.fleet];
      const watch = () =>
        play(
          shipClip(
            { tick: b.tick, shipId: b.shipId, nameEn: b.nameEn, nameZh: b.nameZh },
            time,
            b.fate ? 'sunk' : 'ship',
          ),
        );
      const choose = button(
        row,
        '',
        b.fate
          ? watch
          : () => {
              select(pin === b ? null : b);
              if (pin && window.innerWidth <= 1060) canvas.scrollIntoView({ block: 'center' });
            },
        'fleet-choose',
      );
      choose.disabled = !!b.fate && (!rec || b.tick < 0);
      choose.title = b.name + ' · ' + names[b.fleet] + ' · ' + stamp(b);
      choose.innerHTML =
        '<span>' +
        (b.isHero ? '✧' : String(b.index + 1).padStart(2, '0')) +
        '</span><span>' +
        escapeHtml(b.name) +
        '</span><span>' +
        escapeHtml(tag) +
        '</span><time>' +
        stamp(b) +
        '</time>';
      if (rec && b.tick >= 0) {
        const go = button(row, '', watch, 'fleet-play');
        go.setAttribute('aria-label', words('回放 ', 'Replay ') + choose.title);
      }
      if (!b.fate) {
        row.onpointerenter = e => {
          if (e.pointerType !== 'touch') focus(b);
        };
        row.onpointerleave = () => focus();
      }
      list.append(row);
    }
    if (!visible.length) {
      list.textContent = count
        ? words('未找到匹配的战舰', 'No matches')
        : words('没有载人战舰突围', 'No crewed ships escaped');
      button(
        list,
        count ? words('查看全部', 'Show all') : words('查看名舰命运', 'View flagships'),
        () => openTab(count ? 0 : 1),
        'pill-btn',
      );
    }
    list.scrollTop = 0;
    foot.textContent =
      tab === 1
        ? words('✧　联合舰队名舰', '✧　Flagships')
        : words('按突围时间排列 · ', 'By escape time · ') + visible.length;
    if (visible.length)
      button(foot, words('复制名册', 'Copy list'), async () => {
        const text = visible
          .map(b => [stamp(b), b.name, names[b.fleet], status[b.fate] || words('突围', 'Saved')].join('　'))
          .join('\n');
        toast((await platform.copyText(text)) ? words('已复制名册', 'Roster copied') : t.t('copyFailed'));
      });
  }
  function filterBar() {
    filters.replaceChildren();
    if (tab === 1) {
      filters.textContent = words('名舰突围 ', 'Flagships saved ') + s.heroEscaped + ' / ' + fates.length;
      return;
    }
    for (const i of [-1, 0, 2, 1]) {
      const label =
        i < 0 ? words('全部', 'All') : t.t(region[i] + 'Short') + ' ' + ships.filter(b => b.fleet === i).length;
      const btn = button(
        filters,
        label,
        () => {
          group = i;
          Array.from(filters.children).forEach(el => mark(el, el === btn));
          renderRows();
        },
        'region-' + i,
      );
      mark(btn, group === i);
    }
    const search = button(
      filters,
      '',
      () => {
        filters.replaceChildren();
        group = -1;
        const input = document.createElement('input');
        input.type = 'search';
        input.placeholder = words('输入舰名…', 'Search ships…');
        input.setAttribute('aria-label', input.placeholder);
        input.oninput = () => {
          query = input.value.trim().toLowerCase();
          renderRows();
        };
        input.onkeydown = e => {
          if (e.key === 'Escape' && !e.isComposing) {
            e.stopPropagation();
            openTab(0);
          }
        };
        filters.append(input);
        button(filters, words('取消', 'Cancel'), () => openTab(0));
        input.focus();
        renderRows();
      },
      'fleet-find',
    );
    search.setAttribute('aria-label', words('搜索舰名', 'Search ships'));
  }
  function openTab(i) {
    tab = i;
    group = -1;
    query = '';
    Array.from(tabs.children).forEach((el, j) => mark(el, i === j));
    panel.classList.toggle('show-log', i === 2);
    if (i !== 2) {
      filterBar();
      renderRows();
    } else {
      current = undefined;
      select(null);
    }
  }
  tabs.replaceChildren();
  [words('突围名册 ', 'Escaped ') + count, words('名舰命运', 'Flagships'), words('战场日志', 'Log')].forEach(
    (l, i) => button(tabs, l, () => openTab(i)),
  );
  snap.replaceChildren();
  if (count) {
    button(snap, words('突围全图', 'All routes'), () => locate(null), 'pill-btn snap-btn');
    button(snap, words('首舰突围', 'First escape'), () => locate(ships[0]), 'pill-btn snap-btn');
    if (count > 1)
      button(snap, words('末舰突围', 'Last escape'), () => locate(ships.at(-1)), 'pill-btn snap-btn');
  }
  canvas.onpointermove = e => {
    if (e.pointerType === 'touch') return;
    const hit = chart.hit(e);
    canvas.style.cursor = hit ? 'pointer' : 'default';
    focus(hit || pin);
  };
  canvas.onpointerleave = () => focus();
  canvas.onclick = e => {
    const ship = chart.hit(e);
    locate(pin === ship ? null : ship);
  };
  if (report.upgrade)
    report.refreshFates = updated => {
      showRescue(updated.fleetIndex);
      fates.splice(
        0,
        fates.length,
        ...fleetRoster(updated, t.lang).fates.map(h => ships.find(b => b.shipId === h.shipId) || h),
      );
      if (tab === 1) renderRows();
    };
  openTab(count ? 0 : 1);
}
