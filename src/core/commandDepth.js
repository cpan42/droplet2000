import { ShipState } from './world.js';

// Per homepage's first formal game. Observe successful inputs only, after dispatch.
// Keep partial exposure separate from complete simulation intervals.
export function createCommandDepth(send) {
  const seen = new Set();
  let flags = [], total = 0, pending = 0, interval = 0, drags = 0;
  let last = null, previousGroups = 0, through = 0;
  function mark(key) {
    if (seen.has(key)) return;
    seen.add(key);
    flags.push(key);
  }
  function flush(sample) {
    if (!sample && !pending && !flags.length) return;
    send({ event: 'depth', flags, delta: pending, sample });
    flags = [];
    pending = 0;
  }
  mark('base');
  flush();
  return {
    flush,
    command(world, kind, code) {
      total++;
      interval++;
      pending++;
      last = world.tick;
      if (kind === 'drag') {
        drags++;
        if (drags === 1 || drags === 2 || drags === 5) mark('drag' + drags);
      }
      if (kind === 'skill') {
        if (code === 'S') mark('pierce');
        if (code === 'F') mark('flare');
        if (code === 'Z') mark('cloud');
      } else if (code === 'O') {
        // Successful breakout dispatch has already pruned inactive groups.
        const groups = world.fleetState.breakoutBoxes.filter(b => !b.isAuto).length;
        if (groups >= 2) mark('pair');
        if (groups >= 3) mark('triple');
        if (groups <= previousGroups) mark('refill');
        previousGroups = groups;
      } else if (kind === 'drag') {
        const { activeBox, queuedBox } = world.droplet;
        if ((queuedBox || activeBox)?.grade === 'S') mark('strip');
      }
      // Immediate manual targeting is observable. An eventual kill or intent isn't.
      if (code === 'S' || (kind !== 'skill' && code !== 'O' && !world.droplet.queuedBox)) {
        const d = world.droplet;
        const ship = world.ships[code === 'S' ? d.snapDash?.targetShipId : d.currentTargetId];
        if (ship && !ship.overGDead && !(ship.kamikazeTimer > 0) &&
            (ship.state === ShipState.DEEP_SEA_READY || ship.state === ShipState.AHEAD_FOUR)) mark('target');
      }
    },
    advance(end) {
      if (end <= through) return;
      through = end;
      if (![15,30,60,120,180].includes(end)) return flush();
      flush({ end, orders: interval, gap: last === null ? null : Math.floor(end - last / 60),
        minute: end === 60 ? total : undefined });
      interval = 0;
    },
  };
}
