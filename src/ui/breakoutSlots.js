import { getActiveBreakoutBoxes } from '../core/world.js';

function slotCapacity(world) {
  return world.cfg.deepSeaSlots + Number(world.fleetState.endgameClimaxTriggered);
}

// When all slots are occupied, a manual order replaces an automatic one.
export function availableBreakoutSlots(world, boxes = getActiveBreakoutBoxes(world)) {
  return slotCapacity(world) - boxes.filter(box => !box.isAuto).length;
}

export function createBreakoutSlots(root, t, settings) {
  const label = root.querySelector('span');
  const count = root.querySelector('b');
  const marks = root.querySelector('i');
  let lastFleet, lastFree, lastTick;

  return (world, boxes, lockSeconds) => {
    const fleet = world.fleetState;
    const capacity = slotCapacity(world);
    const locked = fleet.phase === 0;
    const free = locked ? 0 : availableBreakoutSlots(world, boxes);
    const title = t.t(locked ? 'slotsLocked' : free ? 'slotsAvailable' : 'slotsFull');
    const value = locked ? lockSeconds + 's' : free + '/' + capacity;
    if (label.textContent !== title) label.textContent = title;
    if (count.textContent !== value) count.textContent = value;
    root.classList.toggle('idle', locked);
    root.classList.toggle('full', !locked && !free);
    if (marks.childElementCount !== capacity) {
      marks.replaceChildren(...Array.from({ length: capacity }, () => document.createElement('em')));
    }
    for (let i = 0; i < capacity; i++) marks.children[i].classList.toggle('lit', i < free);

    if (fleet === lastFleet && world.tick > lastTick && free > lastFree &&
        !settings.reduceFlash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.animate([{ backgroundColor: 'transparent' }, { backgroundColor: '#e6bd7355', offset: .22 },
        { backgroundColor: 'transparent' }], 1150);
    }
    lastFleet = fleet;
    lastFree = free;
    lastTick = world.tick;
  };
}
