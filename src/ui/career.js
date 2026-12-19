import { medals, medalHistory, readCareer } from '../core/career.js';
import { formatClock } from './settlement.js';

function careerNode(tag, css, text) {
  const el = document.createElement(tag);
  el.className = css;
  if (text !== undefined) el.textContent = text;
  return el;
}

function bestLine(side, best, en) {
  if (side === 'fleet') return en ? best.escaped + ' saved' : best.escaped + ' 艘突围';
  return en ? best.escaped + ' escaped' : best.escaped + ' 艘逃逸';
}

export function renderBestLines(store, t) {
  const profile = readCareer(store);
  const en = t.lang === 'en';
  const hint = !profile.awards.twinLights && profile.fleetGames % 4 === 3;
  document.getElementById('t-play-fleet-desc').textContent = hint
    ? (en ? 'Can you save Quantum and Bronze Age together?' : '试试在同一局里救出量子号和青铜时代号。')
    : t.t('playFleetDesc');
  for (const side of ['droplet', 'fleet']) {
    const best = profile[side];
    document.getElementById('best-' + side).textContent = !best ? '' :
      (en ? 'Best · ' : '个人最佳 · ') + bestLine(side, best, en) + '  /  ' + best.rank + ' · ' + best.score.toLocaleString();
  }
}

export function renderCareerResult(result, side, t, open) {
  const root = document.getElementById('career-result');
  root.replaceChildren();
  root.classList.toggle('hidden', !result);
  if (!result) return;
  const en = t.lang === 'en';
  const n = Math.abs(result.delta);
  const fleet = side === 'fleet';
  const messages = {
    first: en ? 'First result on this side' : '本阵营首份战绩',
    tie: en ? 'Personal best matched' : '追平个人最佳',
    behind: en ? 'Personal best' : '个人最佳',
    better: en ? 'New record · ' + n + (fleet ? ' more saved' : ' fewer escaped')
      : '新纪录 · 比此前最佳' + (fleet ? '多救出 ' : '少放跑 ') + n + ' 艘',
    unavailable: en ? 'Device storage unavailable · progress not saved' : '本机存储不可用，未保存纪录与成就',
  };
  const label = messages[result.status] + (result.status === 'behind' ? ' · ' + bestLine(side, result.best, en) : '');
  root.append(careerNode('span', result.status === 'better' ? 'record-up' : '', label));
  if (!result.earned.length) return;
  const first = medalHistory.find(([id]) => id === result.earned[0]);
  const more = result.earned.length - 1;
  const btn = careerNode('button', 'medal-link', (en ? 'Unlocked · ' : '解锁成就 · ') + first[en ? 3 : 2] +
    (more ? '  +' + more : '') + '   ›');
  btn.onclick = open;
  root.append(btn);
}

// The insignia use a shared orbit and an individual line drawing per entry.
const insignia = {
  signal: 'M8 5A8 8 0 0 0 8 19M16 5A8 8 0 0 1 16 19M10 8A5 5 0 0 0 10 16M14 8A5 5 0 0 1 14 16M12 11V13',
  hall: 'M12 3L14 9L20 11L14 13L12 19L10 13L4 11L10 9ZM6 16L9 19L12 21L15 19L18 16',
  contact: 'M5 12H19M12 5V19M9 9L15 15M9 15L15 9',
  mirror: 'M10 6A6 6 0 0 0 10 18ZM14 6A6 6 0 0 1 14 18Z',
  orbit: 'M3 18Q14 18 21 6Q10 6 3 18ZM10 12H14',
  echo: 'M6 17L12 12L18 17M6 12L12 7L18 12',
  postman: 'M5 8H17L7 12H19L6 17',
  angle: 'M6 6L10 18L18 7L11 12',
  dragon: 'M5 15L10 7L14 13L19 7M6 18L10 12L14 18L19 11',
  light: 'M12 4V14M6 9L12 15L18 9M6 18H18',
  spear: 'M4 17L20 7M7 7L17 17M15 6L20 7L19 11',
  tear: 'M12 4C11 7 6 11 7 15A5 5 0 0 0 17 15C18 11 13 7 12 4Z',
  zero: 'M12 5A7 7 0 1 0 12 19A7 7 0 1 0 12 5M6 18L18 6',
  ahead: 'M7 18L12 5L17 18L12 15ZM12 17V21',
  spark: 'M4 12L10 10L12 3L14 10L20 12L14 14L12 21L10 14Z',
  cloud: 'M5 13Q12 3 19 13M5 16Q12 6 19 16M9 17L12 14L15 17',
  beacon: 'M9 19L12 8L15 19M5 12L9 10M15 10L19 12M7 6L9 8M15 8L17 6',
  earth: 'M4 12H20M12 4Q4 12 12 20Q20 12 12 4M6 8H18M6 16H18',
  dawn: 'M4 15H20M7 15A5 5 0 0 1 17 15M12 4V8M5 7L8 10M16 10L19 7M8 18H16',
  twinLights: 'M4 14L10 10L9 13ZM11 10L19 5L17 9ZM4 18L14 13',
  firstTruth: 'M3 12Q12 2 21 12Q12 22 3 12ZM9 12A3 3 0 1 1 15 12A3 3 0 1 1 9 12',
  noSacrifice: 'M12 4L19 7V11Q19 17 12 20Q5 17 5 11V7ZM8 12H16M12 8V16',
  lastLight: 'M6 19H18M9 16Q5 13 11 7L12 4Q21 13 15 16ZM12 16V12',
  sixStars: 'M12 3V9M9 6H15M5 9V13M3 11H7M19 9V13M17 11H21M7 15V19M5 17H9M17 15V19M15 17H19M12 10V16M9 13H15',
  lone: 'M5 17L19 7L15 15L5 17ZM6 9L10 7',
};

export function renderArchive(store, t, recent = [], playLog) {
  const profile = readCareer(store);
  const total = medals.filter(([id]) => profile.awards[id]).length;
  const en = t.lang === 'en';
  const root = document.getElementById('career-archive');
  const tab = document.getElementById('tab-career');
  tab.textContent = (en ? 'Achievements' : '成就档案') + '  ' + total + ' / ' + medals.length;
  const records = careerNode('div', 'career-bests');
  for (const side of ['droplet', 'fleet']) {
    const best = profile[side];
    const cell = careerNode('div', side);
    cell.append(careerNode('small', '', t.t(side === 'fleet' ? 'playFleet' : 'playDroplet') + (en ? ' · Best' : ' · 最佳')),
      careerNode('strong', '', best ? bestLine(side, best, en) : '—'));
    if (best) {
      const meta = careerNode('small', 'record-meta mono');
      for (const part of [best.rank + ' · ' + best.score.toLocaleString(), '#' + best.seed, new Date(best.date).toLocaleDateString(t.lang)]) {
        meta.append(careerNode('span', '', part));
      }
      cell.append(meta);
    }
    records.append(cell);
  }
  root.replaceChildren(records);
  root.append(careerNode('p', 'career-note', en
    ? 'Personal bests come from completed games on this device. Deleting a replay keeps your records.'
    : '个人最佳仅统计本机完成的正式对局。删除录像不影响纪录与成就。'));
  const groups = [
    ['both', en ? 'Journey' : '征途'],
    ['droplet', t.t('playDroplet')],
    ['fleet', t.t('playFleet')],
    ['ultimate', en ? 'Ultimate' : '终极成就'],
    ['legacy', en ? 'Retired achievements' : '往期成就'],
  ];
  for (const [group, name] of groups) {
    const list = medalHistory.filter(([id, category]) => category === group && (group !== 'legacy' || profile.awards[id]));
    if (!list.length) continue;
    const count = list.filter(([id]) => profile.awards[id]).length;
    const heading = careerNode('h3', 'archive-heading', group === 'legacy' ? name : name + '   ·   ' + count + ' / ' + list.length);
    root.append(heading);
    const grid = careerNode('div', 'medals-grid');
    if (group === 'droplet' || group === 'fleet') {
      heading.dataset.side = group;
      grid.dataset.side = group;
    }
    if (group === 'ultimate') grid.classList.add('ultimate');
    for (const [id, , zh, english, hint, description, , hidden] of list) {
      const date = profile.awards[id];
      const item = careerNode('div', 'medal' + (date ? ' earned' : ''));
      const secret = hidden && !date;
      const mark = careerNode('div', 'insignia');
      mark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="' +
        (secret ? 'M8 10V8A4 4 0 0 1 16 8V10M6 10H18V18H6Z' : insignia[id]) + '"/></svg>';
      const info = careerNode('div', '');
      info.append(careerNode('strong', '', secret ? (en ? 'Hidden achievement' : '隐藏成就') : en ? english : zh));
      if (!secret) info.append(careerNode('small', '', en ? description : hint));
      if (date) info.append(careerNode('time', 'mono', (recent.includes(id) ? (en ? 'NEW · ' : '本局解锁 · ') : '') + new Date(date).toLocaleDateString(t.lang)));
      if (date && id === 'twinLights' && playLog) {
        const watch = careerNode('button', 'medal-link', en ? 'View flight log  ›' : '查看航行日志  ›');
        watch.onclick = playLog;
        info.append(watch);
      }
      item.append(mark, info);
      grid.append(item);
    }
    root.append(grid);
  }
}

export function momentTitle(clip, t) {
  const en = t.lang === 'en';
  const name = en ? clip.nameEn : clip.nameZh;
  const fleet = en ? {
    ship: 'Breakout', sunk: 'Final signal', close: 'Narrow escape', cloud: 'A cloud of steel',
    hero: 'Flagship saved', history: 'Third ship through', breakout: 'First breakout',
    formation: clip.count + ' ships in 10 seconds', brake: 'EM Brake', rescue: 'Clutch rescue', signal: 'Final transmission',
  } : {
    ship: '成功突围', sunk: '最后的信号', close: '极限突围', cloud: '舍身铸云',
    hero: '名舰脱险', history: '第三艘突围', breakout: '首舰突围',
    formation: '集群突围 · 10 秒内 ' + clip.count + ' 艘', brake: '电磁急停', rescue: '极限救援', signal: '最后一次通讯',
  };
  if (name && clip.kind === 'escape') fleet.escape = en ? 'Last breakout' : '末舰突围';
  if (fleet[clip.kind]) {
    let detail = name || '';
    if (clip.kind === 'close') detail += ' · ' + Math.round(clip.km) + ' km';
    if (clip.kind === 'cloud' && clip.count) detail = clip.count + (en ? ' ships committed' : ' 艘战舰驰援');
    return fleet[clip.kind] + (detail ? ' · ' + detail : '');
  }
  const names = t.lang === 'en' ? {
    first: 'First impact', dragon: 'Silver Dragon · ' + clip.count + ' kills in 1s',
    chain: 'Longest chain ×' + clip.count, cut: 'Outer interception', flagship: 'Flagship destroyed · ' + name, finalHit: 'Final strike',
  } : {
    first: '首次穿刺', dragon: '银光巨龙 · 1 秒歼灭 ' + clip.count + ' 艘',
    chain: '最高连穿 ×' + clip.count, cut: '最远截杀', flagship: '名舰摧毁 · ' + name, finalHit: '最后一次穿刺',
  };
  return names[clip.kind];
}

export function renderMoments(clips, t, play, fleet = false) {
  const root = document.getElementById('battle-moments');
  root.classList.toggle('hidden', !clips.length);
  root.replaceChildren();
  document.getElementById('highlights-title').textContent = !clips.length ? '' :
    fleet ? (t.lang === 'en' ? 'Command highlights' : '指挥高光') : (t.lang === 'en' ? 'Hunt highlights' : '猎杀高光');
  for (const clip of clips) {
    const button = careerNode('button', 'moment');
    button.append(careerNode('span', 'mono', formatClock(clip.tick / 60)), careerNode('span', '', momentTitle(clip, t)));
    button.onclick = () => play(clip);
    root.append(button);
  }
}
