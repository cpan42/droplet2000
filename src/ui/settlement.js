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
    if (s.escaped === 0) return t.t('historyCompareDropletZero', { time: formatClock(s.elapsedSec) });
    if (s.escaped === 1) return t.t('historyCompareDropletOne');
    if (s.escaped === 2) return t.t('historyCompareDropletEqual');
    return t.t('historyCompareDropletOver', { e: s.escaped, n: s.escaped - 2 });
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
