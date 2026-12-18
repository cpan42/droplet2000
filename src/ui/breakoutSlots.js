import { ShipState } from '../core/world.js';

// Keep each group in the same cell until the last preparing ship leaves.
// Auto orders can be replaced by a manual order even when every cell is occupied.
export function assignBreakoutSlots(previous, boxes, capacity) {
  const cells = Array(capacity).fill(null);
  for (const box of boxes) {
    const i = previous.findIndex(b => b?.id === box.id);
    if (i >= 0 && i < capacity) cells[i] = box;
  }
  for (const box of boxes) {
    if (cells.includes(box)) continue;
    const empty = cells.indexOf(null);
    if (empty >= 0) cells[empty] = box;
  }
  return cells;
}

// A box can contain ships with different fill rates. Report the next ignition
// and flag suppression independently so a partially stalled box stays legible.
export function breakoutStatus(box, ships) {
  let stall = 0, ignition = Infinity;
  for (const id of box.shipIds) {
    const s = ships[id];
    if (s.state !== ShipState.DEEP_SEA_PREP && s.state !== ShipState.DEEP_SEA_READY) continue;
    if (s.deepSeaStallTimer > 0) stall = Math.max(stall, s.deepSeaStallTimer);
    else if (s.state === ShipState.DEEP_SEA_READY) ignition = Math.min(ignition, s.readyCountdown);
  }
  const progress = Math.floor(box.maxPrep * 100);
  const seconds = n => (Math.ceil(n * 10) / 10).toFixed(1) + 's';
  if (ignition < Infinity) return { state: 'ignite', value: (stall ? 'Ⅱ ' : '') + seconds(ignition), progress };
  if (stall) return { state: 'stall', value: 'Ⅱ ' + seconds(stall), progress };
  return { state: 'fill', value: progress + '%', progress };
}

export function createBreakoutSlots(root, t, settings) {
  const title = root.querySelector('strong');
  const count = root.querySelector('small');
  const row = root.lastElementChild;
  let fleet, cells = [], tick = 0;
  function text(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  return (w, boxes, lockTxt) => {
    const { phase, endgameClimaxTriggered } = w.fleetState;
    const capacity = w.cfg.deepSeaSlots + Number(endgameClimaxTriggered);
    const previous = fleet === w.fleetState && tick <= w.tick ? cells : [];
    fleet = w.fleetState;
    tick = w.tick;
    cells = assignBreakoutSlots(previous, boxes, capacity);
    const free = capacity - boxes.filter(b => !b.isAuto).length;
    const en = t.lang === 'en';
    text(title, t.t('deepSeaSlots'));
    text(count, phase ? (en ? 'FREE ' : '可用 ') + free + '/' + capacity : lockTxt);
    while (row.childElementCount > capacity) row.lastElementChild.remove();
    cells.forEach((box, i) => {
      let el = row.children[i];
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = '<span></span><span></span><span></span>';
        row.appendChild(el);
      }
      const status = box && breakoutStatus(box, w.ships);
      const state = status?.state || (phase ? 'free' : 'locked');
      const label = box ? (box.isAuto ? 'AUTO ' : '') + '×' + box.aliveCount : phase ? '+' : '—';
      const value = status?.value || '';
      if (el.dataset.state !== state) el.dataset.state = state;
      const action = state === 'fill' ? (en ? 'FILL' : '注液')
        : state === 'ignite' ? (en ? 'IGN' : '点火')
        : state === 'stall' ? (en ? 'HOLD' : '压制') : '';
      el.toggleAttribute('data-auto', Boolean(box?.isAuto));
      text(el.firstChild, label);
      text(el.children[1], box?.isAuto ? '' : action);
      text(el.lastChild, value);
      el.style.setProperty('--progress', (status?.progress || 0) + '%');
      const unlocked = i === w.cfg.deepSeaSlots && previous.length === i;
      if (!settings.reduceFlash && (unlocked || (previous[i] && !box))) {
        el.animate([{ backgroundColor: '#b88742aa', borderColor: '#f5d091' }, {}], 700);
      }
    });
  };
}
