import { closingQuotes } from '../config/quotes.js';

export function reportEnding(s, lang) {
  const en = lang === 'en';
  const count = s.escaped;
  if (s.playerSide === 'droplet') {
    if (!count) return (s.destroyed + s.overGEscaped === s.totalShips ? closingQuotes.fleetLost : closingQuotes.silence)[lang];
    return en ? count + (count === 1 ? ' ship escaped.' : ' ships escaped.') + ' Space fell silent.'
      : count + ' 艘战舰逃入深空。那片太空沉寂下来。';
  }
  if (!count) {
    if (s.rescuedCrew) return en ? 'A faint signal from the lifeboats.' : '微弱的信号，来自幸存的救生艇。';
    return en ? 'The silence returned.' : '那片太空沉寂下来。';
  }
  if (s.survivorPair && count === 2) return en ? 'Two lights at the edge of the Solar System.' : '太阳系边缘，仍有两点微光。';
  return en ? count + (count === 1 ? ' ship sails' : ' ships sail') + ' into deep space. Our story continues.'
    : count + ' 艘战舰驶入深空。人类的故事还没有结束。';
}

export function fleetAdvice(s, t) {
  const orders = s.fleetOrders;
  if (s.rank === 'SSS') return t.t('coachDiagFleetPro');
  if (!orders) return t.t(s.escaped < 10 ? 'coachDiagFleetLow' : 'coachDiagFleetPro');
  if (orders.maxBoxes < 2) return t.t('coachDiagFleetLow');
  if (!orders.clouds) return t.t('coachDiagFleetSave');
  if (!orders.covered) return t.t('coachDiagFleetTiming', { n: orders.clouds });
  if (orders.clouds === 1) return t.t('coachDiagFleetRepeat');
  return t.t('coachDiagFleetPro');
}

export function reportRank(s, t) {
  if (s.playerSide === 'fleet' && s.survivorPair && s.escaped === 2) {
    return t.lang === 'en'
      ? { title: 'Twin Lights', quote: 'As the Sun dimmed, each became a star for the other.' }
      : { title: '两点微光', quote: '太阳暗下去以后，他们成了彼此的星。' };
  }
  const ranks = s.playerSide === 'fleet' ? t.dict().ranksFleet : t.dict().ranksDroplet;
  return ranks[s.rank] || ranks.D;
}

// The poster uses the first four figures from the same report as the game.
export function reportStats(s, t) {
  const stat = (key, value) => ({ label: t.t(key), value: String(value) });
  if (s.playerSide === 'fleet') {
    return [
      stat('statBreakouts', s.escaped),
      stat('statRescued', s.rescuedCrew.toLocaleString()),
      stat('statHeroEscaped', s.heroEscaped + ' / ' + s.fleetIndex.heroes.length),
      stat('statTime', formatClock(s.elapsedSec)),
    ];
  }
  return [
    stat('statKills', s.destroyed),
    stat('statEscapes', s.escaped),
    stat('statMaxChain', '×' + s.maxChain),
    stat('statSpearCuts', s.spearCuts),
    stat('statSBoxes', s.sBoxes),
    stat('statDistance', s.destroyed ? s.avgDistPerKill + ' km' : '—'),
  ];
}

export function formatClock(sec) {
  const v = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

export function reportComparison(s, t) {
  if (s.playerSide === 'droplet') {
    const duration = t.t('statTime') + ' ' + formatClock(s.elapsedSec) + ' · ';
    if (s.escaped === 0) return duration + t.t('historyCompareDropletZero');
    if (s.escaped === 1) return duration + t.t('historyCompareDropletOne');
    if (s.escaped === 2) return duration + t.t('historyCompareDropletEqual');
    return duration + t.t('historyCompareDropletOver', { e: s.escaped, n: s.escaped - 2 });
  }
  if (s.escaped === 0) return t.t('historyCompareFleetZero');
  if (s.escaped === 1) return t.t('historyCompareFleetOne');
  if (s.escaped === 2) return t.t('historyCompareEqual');
  return t.t('historyCompareFleetMore', { e: s.escaped, n: s.escaped - 2 });
}

export function reportEvents(summary) {
  // Historical banners are pacing cues in the HUD, not events in this battle.
  return summary.eventLog.filter(item => item.tone !== 'history');
}

// Measure the current grade interval only. Never feed this display value into scoring.
export function gradeGoal(s, words) {
  const ranks = ['D', 'C', 'B', 'A', 'S', 'SSS'];
  const i = ranks.indexOf(s.rank);
  if (i === 5) return { title: words('最高评级已达成 · SSS', 'Top grade reached · SSS'), progress: 1 };
  const grade = ranks[i + 1];
  const fleet = s.playerSide === 'fleet';
  const levels = fleet ? [0, 1, 4, 10, 30, 120] : [s.totalShips, 440, 220, 65, 20, 2];
  const gap = Math.max(0, (levels[i + 1] - s.escaped) * (fleet ? 1 : -1));
  const goals = [];
  let progress = Math.max(0, 1 - gap / Math.abs(levels[i + 1] - levels[i]));
  if (gap) goals.push(fleet ? words('再护送 ' + gap + ' 艘突围', 'Save ' + gap + ' more')
    : words('再拦截 ' + gap + ' 艘', 'Intercept ' + gap + ' more'));
  if (!fleet && grade === 'SSS' && s.destroyed < 1880) {
    goals.push(words('歼灭至少 1,880 艘', 'Destroy at least 1,880'));
    progress = Math.min(progress, s.destroyed / 1880);
  }
  return { title: goals.join(words('，', ' · ')) + words('，晋升 ' + grade + ' 级', ' for ' + grade), progress };
}

export function isDemo(rec) {
  return rec?.featured || rec?.author === 'AI Coach';
}

export function demoComparison(s, baseline, words) {
  const fleet = s.playerSide === 'fleet';
  const delta = s.escaped - baseline.escaped;
  const verb = fleet ? '救出' : '放跑';
  const result = delta === 0 ? (fleet ? '突围数相同' : '逃脱数相同')
    : 'AI ' + (delta > 0 ? '多' : '少') + verb + ' ' + Math.abs(delta) + ' 艘';
  const unit = fleet ? words(' 艘突围', ' saved') : words(' 艘逃脱', ' escaped');
  const signed = n => (n > 0 ? '+' : '') + n.toLocaleString();
  const line = r => r.rank + ' · ' + r.escaped + unit + ' · ' + r.score.toLocaleString() + words(' 分', ' pts');
  return {
    title: words('同局对照 · ' + result, 'AI vs you · ' + signed(delta) + unit) +
      ((s.scoreVersion ?? 1) === (baseline.scoreVersion ?? 1)
        ? ' · ' + signed(s.score - baseline.score) + words(' 分', ' pts') : ''),
    text: words('你　', 'You  ') + line(baseline) + '\nAI　' + line(s),
  };
}

// Keep the strongest instance of each tactic and the bookends of recorded
// breakouts/interceptions. The full log stays available for inspection/export.
export function keyEvents(logs, side) {
  const fleet = side === 'fleet';
  const best = new Map();
  const weight = e => e.vars?.chain ?? e.vars?.ds ?? e.vars?.count ?? e.vars?.n ?? 1;
  for (const e of logs) {
    const k = e.key;
    if (k === 'evEscaped' || k === 'evSpearCut') {
      if (!best.has(k)) best.set(k, e);
      best.set(k + 'Last', e);
      continue;
    }
    if (fleet ? !k.startsWith('evFleet') : !['evDragonOn', 'evFlareOn', 'evCritFusion', 'evCritClutch', 'evCritSweep'].includes(k)) continue;
    if (weight(e) > 0 && (!best.has(k) || weight(e) > weight(best.get(k)))) best.set(k, e);
  }
  const chosen = new Set(best.values());
  return chosen.size ? logs.filter(e => chosen.has(e)) : logs;
}
