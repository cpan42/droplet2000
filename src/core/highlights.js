// Observe the same events consumed by the renderer. Keep only a few candidate
// ticks, never the simulation objects or a second copy of the battle.
export function collectMoments(m, world) {
  if (world.playerSide === 'fleet') {
    collectFleetMoments(m, world);
    return;
  }
  for (const e of world.events) {
    if (e.type === 'dragon_overheat') m.dragonBlast = true;
    if (e.type !== 'nuke_kill' && e.type !== 'graze_kill') continue;
    if (!e.isChain) {
      if (!m.first) m.first = { tick: e.tick, x: e.x, y: e.y };
      const ship = world.ships[e.shipId];
      if (!ship.overGDead) {
        m.lastHit = { tick: e.tick, x: e.x, y: e.y };
        if (ship.heroId) m.flagship = { tick: e.tick, x: e.x, y: e.y, shipId: e.shipId, nameZh: ship.nameZh, nameEn: ship.nameEn };
      }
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
      if (!m.intercept || distance > m.intercept.distance) m.intercept = { tick: e.tick, x: e.x, y: e.y, distance };
    }
    if (world.droplet.dragonTimer > 0) {
      const burst = m.recent ??= [];
      burst.push(e.tick);
      while (burst[0] <= e.tick - 60) burst.shift();
      if (!m.dragon || burst.length > m.dragon.count) m.dragon = { tick: e.tick, x: e.x, y: e.y, count: burst.length };
    }
  }
}

// Observe after each step, without consuming RNG or changing the simulation.
function collectFleetMoments(m, world) {
  const escapes = world.replay.escapeEvents;
  m.cursor ??= 0;
  while (m.cursor < escapes.length) {
    const e = escapes[m.cursor++];
    if (e.overGDead) continue;
    if (e.brakeTick != null && !m.rescue) m.rescue = e;
    const km = Math.hypot(e.x1 - world.droplet.x, e.y1 - world.droplet.y);
    if (km <= 120 && (!m.close || km < m.close.km)) m.close = { ...e, km };
  }
  for (const e of world.events) {
    if (e.type === 'cloud_cage_launch') m.launch = e.count;
    if (e.type === 'kamikaze_impact' && (!m.cloud || (e.isCrit && !m.cloud.isCrit))) {
      m.cloud = { tick: e.tick, count: m.launch, isCrit: e.isCrit };
    }
    if (e.type === 'focus_pin_salvo' && !m.brake) m.brake = { tick: e.tick };
  }
}

export function shipClip(e, duration, kind = 'ship') {
  const start = Math.max(0, Math.min(e.tick - 420, duration - 660));
  return { kind, ...e, start, end: Math.min(duration, start + 660) };
}

function fleetClips(m, escapes, duration) {
  let best, left = 0;
  for (let i = 0; i < escapes.length; i++) {
    while (escapes[i].tick - escapes[left].tick > 600) left++;
    const count = i - left + 1;
    if (count >= 5 && count > (best?.count || 0)) best = { ...escapes[i], count };
  }
  const final = Number.isFinite(duration) && !escapes.length && { tick: duration };
  const candidates = [
    ['rescue', m.rescue], ['close', m.close], ['cloud', m.cloud], ['formation', best],
    ['hero', escapes.find(e => e.isHero)], ['history', escapes[2]],
    ['breakout', escapes[0]], ['escape', escapes.at(-1)], ['brake', !m.rescue && m.brake], ['signal', final],
  ];
  // One entry per instant. Also keep the bookends when there are many highlights.
  const byTick = new Map();
  for (const [kind, event] of candidates) {
    if (!event || event.tick > duration || byTick.has(event.tick)) continue;
    byTick.set(event.tick, shipClip(event, duration, kind));
  }
  const clips = [...byTick.values()];
  const anchors = [escapes[0]?.tick, escapes.at(-1)?.tick, final?.tick];
  clips.sort((a, b) => Number(anchors.includes(b.tick)) - Number(anchors.includes(a.tick)));
  return clips.slice(0, Number.isFinite(duration) ? 5 : clips.length).sort((a, b) => a.tick - b.tick);
}

export function battleClips(m, summary, duration) {
  const { pivotalMaxChain: peak, escapeEvents } = summary.replay;
  if (summary.playerSide === 'fleet') return fleetClips(m, escapeEvents.filter(e => !e.overGDead), duration);
  const candidates = [
    ['flagship', m.flagship],
    ['dragon', m.dragon?.count >= 5 && m.dragon],
    ['chain', peak && { tick: peak.tick, x: peak.dropletX, y: peak.dropletY, count: summary.maxChain }],
    ['cut', m.intercept],
    ['finalHit', m.lastHit && m.lastHit.tick !== m.first?.tick && m.lastHit],
    ['first', m.first],
  ];
  const clips = [];
  for (const [kind, event] of candidates) {
    if (!event || event.tick > duration || clips.some(c => c.tick === event.tick)) continue;
    clips.push(shipClip(event, duration, kind));
  }
  return clips.slice(0, 5).sort((a, b) => a.tick - b.tick);
}

export function clipSpeed(clip, tick) {
  return tick >= clip.tick - 42 && tick < clip.tick + 30 ? 0.4 : 1;
}
