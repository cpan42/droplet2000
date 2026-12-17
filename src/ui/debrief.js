import { $, escapeHtml } from './dom.js';
import { platform } from '../core/platform.js';
import { closingQuotes } from '../config/quotes.js';
import { fleetRoster, reportScene } from '../core/fleetReport.js';
import { reportChart } from '../render/reportChart.js';
import { shipClip } from '../core/highlights.js';
import { formatClock } from './settlement.js';

function gradeGoal(s, words) {
  const progress = $('fleet-progress');
  const title = $('coach-card-title');
  if (s.rank === 'SSS') {
    title.textContent = words('最高评级已达成 · SSS', 'Top grade reached · SSS');
    progress.max = progress.value = 1;
  } else if (s.playerSide === 'droplet') {
    const [n, grade] = { D: [440, 'C'], C: [220, 'B'], B: [65, 'A'], A: [20, 'S'], S: [2, 'SSS'] }[s.rank];
    const goal = words('冲击 ' + grade + ' 级 · 逃脱 ≤ ', 'Reach ' + grade + ' · Escapes ≤ ') + n;
    title.textContent = goal + (grade === 'SSS' ? words('，歼灭 ≥ 1880', ', kills ≥ 1880') : '');
    progress.max = 1;
    progress.value = Math.min((s.totalShips - s.escaped) / (s.totalShips - n),
      grade === 'SSS' ? s.destroyed / 1880 : 1);
  } else {
    const [n, grade] = { D: [1, 'C'], C: [4, 'B'], B: [10, 'A'], A: [30, 'S'], S: [120, 'SSS'] }[s.rank];
    const gap = n - s.escaped;
    title.textContent = words('距 ' + grade + ' 级还差 ' + gap + ' 艘', gap + ' more for ' + grade) + '　' + s.escaped + ' / ' + n;
    progress.max = n;
    progress.value = s.escaped;
  }
  progress.setAttribute('aria-label', title.textContent);
}

export function renderDebrief(report, t, play, toast, app) {
  const { summary: s, lastSavedRecord: rec } = report;
  const fleet = s.playerSide === 'fleet';
  const panel = $('settle-event-panel');
  const words = (zh, en) => (t.lang === 'en' ? en : zh);
  $('t-settle-title').textContent = fleet
    ? words('人类联合舰队　·　终局战报', 'United Fleet · Battle report')
    : t.t('settlementTitle');
  $('t-settle-breakdown').textContent = fleet
    ? words('救援与战损明细', 'Rescue and loss details')
    : t.t('lossDetails');
  $('fleet-copy').textContent = words('复制战报', 'Copy report');
  $('fleet-copy').onclick = async () => {
    const title = $('settle-rank-title').textContent;
    const text = [
      title + '  #' + s.seedCode,
      s.rank + ' · ' + s.score.toLocaleString() + ' ' + t.t('scoreUnit'),
      $('settle-history').textContent,
      $('settle-casualty').textContent,
    ].join('\n');
    toast((await platform.copyText(text)) ? words('已复制战报', 'Report copied') : t.t('copyFailed'));
  };
  gradeGoal(s, words);
  const scene = reportScene(s, t.lang);
  const { ships, fates } = scene;
  const count = ships.length;
  const canvas = $('fleet-chart');
  const chart = reportChart(canvas, scene);
  const list = $('fleet-list');
  const filters = $('fleet-filters');
  const foot = $('fleet-foot');
  const tabs = $('fleet-tabs');
  const snap = $('fleet-snap');
  const region = ['fleetAsian', 'fleetEuropean', 'fleetAmerican'];
  const names = region.map(k => t.t(k));
  const status = {
    sunk: fleet ? words('战沉', 'Sunk') : words('摧毁', 'Destroyed'),
    escaped: words('逃脱', 'Escaped'),
    lost: words('过载', 'Over-G'),
    unknown: words('未确认', 'Unconfirmed'),
  };
  const stamp = ship => (ship.tick >= 0 ? formatClock(ship.tick / 60) : '—');
  const time = rec?.exactTicks || rec?.totalTicks || s.elapsedSec * 60;
  $('fleet-chart-title').textContent = fleet ? words('突围星图', 'Breakout chart') : words('猎杀星图', 'Hunt chart');
  canvas.setAttribute('aria-label', fleet ? words('选择星点查看对应战舰', 'Select a light to locate its ship')
    : words('猎杀星图，可在名舰命运中查看各舰回放', 'Hunt chart. Ship replays are available under Flagships.'));
  if (!fleet) {
    const lost = !s.escaped && s.destroyed + s.overGEscaped === s.totalShips;
    $('fleet-end').textContent = lost ? closingQuotes.fleetLost[t.lang] : s.escaped
      ? words(s.escaped + ' 艘战舰逃入深空。那片太空沉寂下来。',
          s.escaped + (s.escaped === 1 ? ' ship escaped.' : ' ships escaped.') + ' Space fell silent.')
      : closingQuotes.silence[t.lang];
  } else {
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
    showRescue(s.fleetIndex);
    $('settle-fleets-line').textContent = [0, 2, 1]
      .map(i => names[i] + ' ' + ships.filter(b => b.fleet === i).length + '/' + s.fleetBreakdown[i].total)
      .join(' · ');
  }
  function showRescue({ boats, losses }) {
    $('settle-dist-line').textContent =
      boats == null
        ? ''
        : words('救生艇获救约 ', 'Lifeboat survivors ≈ ') +
          Math.round(boats * 500).toLocaleString() +
          (losses ? words('　·　过载伤亡 ', ' · Over-G casualties ') + losses.toLocaleString() : '');
  }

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
  function drawChart() {
    chart.draw(current, group, app.activeSnapshot, app.replayAnimTime / 3);
    const shot = app.activeSnapshot;
    $('fleet-caption').textContent = current ? stamp(current) + '　' + current.name :
      shot ? formatClock(shot.tick / 60) + '　' + t.t('statKills') + ' ' + shot.destroyed +
        ' · ' + t.t('statEscapes') + ' ' + shot.escaped : '';
  }
  function focus(ship = pin) {
    if (current === ship) return;
    current = ship;
    drawChart();
    list.querySelector('.selected')?.classList.remove('selected');
    if (ship) list.children[visible.indexOf(ship)]?.classList.add('selected');
  }
  function select(ship) {
    pin = ship;
    focus(ship);
    if (!fleet) return;
    const index = !ship ? 0 : ship.index === 0 ? 1 : ship.index === count - 1 ? 2 : -1;
    Array.from(snap.children).forEach((btn, i) => mark(btn, i === index));
  }
  function locate(ship) {
    if (!fleet) {
      if (!ship) return select(null);
      if (tab !== 1) openTab(1);
    } else if (tab !== 0 || !visible.includes(ship)) openTab(0);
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
      const canLocate = fleet ? !b.fate : b.tick >= 0;
      const row = document.createElement('div');
      row.className =
        'fleet-entry region-' + b.fleet + (b.isHero ? ' flagship' : '') + (canLocate ? '' : ' missing');
      const tag = tab === 1 ? status[b.fate] || words('突围', 'Saved') : names[b.fleet];
      const watch = () =>
        play(
          shipClip(
            { tick: b.tick, shipId: b.shipId, nameEn: b.nameEn, nameZh: b.nameZh },
            time,
            b.fate && b.fate !== 'escaped' ? 'sunk' : 'ship',
          ),
        );
      const choose = button(
        row,
        '',
        !canLocate
          ? watch
          : () => {
              if (!fleet && (app.activeSnapshot || app.replayAnimTime < 3)) showSnapshot(null, false);
              select(pin === b ? null : b);
              if (pin && window.innerWidth <= 1060) canvas.scrollIntoView({ block: 'center' });
            },
        'fleet-choose',
      );
      choose.disabled = !canLocate && (!rec || b.tick < 0);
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
      if (canLocate) {
        row.onpointerenter = e => {
          if (e.pointerType !== 'touch' && !app.activeSnapshot && (fleet || app.replayAnimTime === 3)) focus(b);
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
      filters.textContent = (fleet ? words('名舰突围 ', 'Flagships saved ') + s.heroEscaped
        : words('名舰摧毁 ', 'Flagships destroyed ') + fates.filter(h => h.fate === 'sunk').length) + ' / ' + fates.length;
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
    Array.from(tabs.children).forEach(el => mark(el, Number(el.dataset.tab) === i));
    panel.classList.toggle('show-log', i === 2);
    if (i !== 2) {
      filterBar();
      renderRows();
    } else {
      list.replaceChildren();
      filters.replaceChildren();
      foot.replaceChildren();
      visible = [];
      current = undefined;
      select(null);
    }
  }
  tabs.replaceChildren();
  const labels = [words('突围名册 ', 'Escaped ') + count, words('名舰命运', 'Flagships'), words('战场日志', 'Log')];
  for (const i of fleet ? [0, 1, 2] : [2, 1])
    button(tabs, labels[i], () => openTab(i)).dataset.tab = i;
  snap.replaceChildren();
  const snapshots = [null, s.replay.pivotalFirstEscape, s.replay.pivotalMaxChain];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function showSnapshot(shot, animate) {
    app.activeSnapshot = shot;
    app.replayAnimTime = animate && !reduceMotion ? 0 : 3;
    Array.from(snap.children).forEach(btn => mark(btn, snapshots[btn.dataset.index] === shot));
    current = undefined;
    select(null);
  }
  if (!fleet) {
    snapshots.forEach((shot, i) => {
      if (i && !shot) return;
      const label = t.t(['pivotalFull', 'pivotalFirstEscape', 'pivotalMaxKill'][i]);
      const btn = button(snap, label, () => showSnapshot(shot, !i), 'pill-btn snap-btn');
      btn.id = 'btn-snap-' + ['full', 'esc', 'chain'][i];
      btn.dataset.index = i;
    });
  } else if (count) {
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
    if (!fleet && ship && rec) {
      play(shipClip(ship, time, ship.fate === 'escaped' ? 'ship' : 'sunk'));
    } else locate(pin === ship ? null : ship);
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
  if (fleet) return openTab(count ? 0 : 1);
  openTab(2);
  showSnapshot(app.activeSnapshot, app.replayAnimTime === 0);
  return dt => {
    if (app.replayAnimTime >= 3) return;
    app.replayAnimTime = Math.min(3, app.replayAnimTime + dt);
    drawChart();
  };
}
