// Observe the same events consumed by the renderer. Keep only a few candidate
// ticks, never the simulation objects or a second copy of the battle.
export function collectMoments(m, world) {
  for (const e of world.events) {
    if (e.type === 'dragon_overheat') m.dragonBlast = true;
    if (e.type !== 'nuke_kill' && e.type !== 'graze_kill') continue;
    if (!e.isChain) {
      if (!m.first) m.first = { tick: e.tick };
      const box = world.droplet.activeBox;
      if (box && !box.isAuto && e.type === 'nuke_kill') {
        if (box !== m.box || e.combo === 1) m.run = 0;
        m.box = box;
        m.run++;
        if (m.run >= 100) m.postman = true;
      }
    }
    if (e.isSpearCut && !world.ships[e.shipId].overGDead) {
      const distance = Math.hypot(e.x, e.y);
      if (!m.intercept || distance > m.intercept.distance) m.intercept = { tick: e.tick, distance };
    }
    if (world.droplet.dragonTimer > 0) {
      const burst = m.recent ??= [];
      burst.push(e.tick);
      while (burst[0] <= e.tick - 60) burst.shift();
      if (!m.dragon || burst.length > m.dragon.count) m.dragon = { tick: e.tick, count: burst.length };
    }
  }
}

export function battleClips(m, summary, duration) {
  const { pivotalMaxChain: peak, escapeEvents } = summary.replay;
  const escapes = escapeEvents.filter(e => !e.overGDead);
  const last = escapes.at(-1);
  const candidates = [
    ['first', m.first],
    ['dragon', m.dragon?.count >= 5 && m.dragon],
    ['chain', peak && { tick: peak.tick, count: summary.maxChain }],
    ['cut', m.intercept],
    ['escape', last && { tick: last.tick, shipId: last.shipId, x: last.x1, y: last.y1 }],
  ];
  const clips = [];
  for (const [kind, event] of candidates) {
    if (!event || event.tick > duration) continue;
    const start = Math.max(0, Math.min(event.tick - 420, duration - 660));
    clips.push({ kind, ...event, start, end: Math.min(duration, start + 660) });
  }
  return clips.sort((a, b) => a.tick - b.tick);
}

export function clipSpeed(clip, tick) {
  return tick >= clip.tick - 42 && tick < clip.tick + 30 ? 0.4 : 1;
}
