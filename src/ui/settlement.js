// The poster uses the first four figures from the same report as the game.
export function reportStats(s, t) {
  const stat = (key, value) => ({ label: t.t(key), value: String(value) });
  if (s.playerSide === 'fleet') {
    return [
      stat('statBreakouts', s.escaped),
      stat('statRescued', s.rescuedCrew.toLocaleString()),
      stat('statBreakoutRate', Number((100 * s.escaped / s.totalShips).toFixed(2)) + '%'),
      stat('statHeroEscaped', s.heroEscaped),
      stat('statLosses', s.destroyed),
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
    return t.t('historyCompareDroplet', { time: formatClock(s.elapsedSec), k: s.destroyed, total: s.totalShips });
  }
  const delta = s.escaped - 2;
  if (!delta) return t.t('historyCompareEqual');
  return t.t(delta > 0 ? 'historyCompareMore' : 'historyCompareFewer', { n: Math.abs(delta) });
}

export function reportEvents(summary) {
  // Historical banners are pacing cues in the HUD, not events in this battle.
  return summary.eventLog.filter(item => item.tone !== 'history');
}
