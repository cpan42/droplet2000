import { HERO_SHIP_DEFS } from './names.js';

// Saved escape events carry unique bilingual names, even in pre-index reports.
// Only the simulation's survivorPair flag can open the flight log.
export function twinSignals(summary) {
  return ['bronze', 'quantum'].map(id => {
    const def = HERO_SHIP_DEFS.find(h => h.id === id);
    return summary.replay.escapeEvents.find(e => e.isHero && !e.overGDead && e.nameEn === def.en);
  });
}

// The saved DDR1 inputs stay unchanged. This small index lives only in the
// local report, keyed by the same ship IDs as replay.escapeEvents.
export function fleetIndex(world, events = world.replay.escapeEvents) {
  const fleets = {};
  for (const e of events) fleets[e.shipId] = world.ships[e.shipId]?.fleet;
  const heroes = Object.values(world.heroMap).map(shipId => {
    const { nameEn, nameZh, fleet, destroyedTick, overGDead } = world.ships[shipId];
    return { shipId, nameEn, nameZh, fleet, destroyedTick, overGDead };
  });
  return {
    fleets,
    heroes,
    boats: world.stats.lifeboatRescuedShips,
    losses: world.fleetState.forcedCrewLoss || 0,
  };
}

export function fleetRoster(s, lang) {
  const { fleets, heroes } = s.fleetIndex;
  const name = ship => (lang === 'en' ? ship.nameEn : ship.nameZh);
  const ships = s.replay.escapeEvents
    .filter(e => !e.overGDead)
    .map((e, index) => {
      // Preserve the real bearing. Stagger adjacent lights along their rays
      // so tight formations remain individually selectable via the roster.
      const r = 211 + ((index * 17) % 29);
      const angle = Math.atan2(e.y1, e.x1);
      const x = Math.cos(angle) * r,
        y = Math.sin(angle) * r;
      // Extend each wake towards the formation. This is a bearing chart,
      // not a reconstruction of the ship's full trajectory.
      const scale = 48 / Math.max(1, Math.hypot(e.x1, e.y1));
      return {
        ...e,
        index,
        name: name(e),
        fleet: fleets[e.shipId],
        x,
        y,
        ax: e.x0 * scale,
        ay: e.y0 * scale,
      };
    });
  const fates = heroes
    .map(h => {
      const escaped = ships.find(s => s.shipId === h.shipId);
      if (escaped) return escaped;
      const hull = s.replay.escapeEvents.find(e => e.shipId === h.shipId);
      return {
        ...h,
        name: name(h),
        isHero: true,
        tick: hull?.tick ?? h.destroyedTick,
        fate: h.overGDead || hull ? 'lost' : h.destroyedTick >= 0 ? 'sunk' : 'unknown',
      };
    })
    .sort((a, b) => Number(!!a.fate) - Number(!!b.fate) || a.tick - b.tick);
  return { ships, fates, lang };
}

// Hunt markers use actual impact coordinates and exit positions. Older
// recordings identify impacts by unique ship names rather than a ship ID.
export function reportScene(s, lang) {
  if (s.playerSide === 'fleet') return fleetRoster(s, lang);
  const { killEvents, escapeEvents } = s.replay;
  const fates = s.fleetIndex.heroes.map(h => {
    const k = killEvents.find(e => e.isHero && e.nameZh === h.nameZh);
    const e = escapeEvents.find(e => e.shipId === h.shipId);
    const fate = k ? 'sunk' : !e ? 'unknown' : e.overGDead ? 'lost' : 'escaped';
    return {
      ...h, isHero: true, name: lang === 'en' ? h.nameEn : h.nameZh, fate,
      x: (k?.x ?? e?.x1) * (196 / 3200), y: (k?.y ?? e?.y1) * (196 / 3200),
      tick: k?.tick ?? e?.tick ?? -1,
    };
  }).sort((a,b) => a.tick - b.tick);
  return { fates, ships: fates.filter(h => h.tick >= 0), lang, hunt: s.replay };
}
