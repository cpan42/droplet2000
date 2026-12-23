import { ShipState } from '../core/world.js';
import { openingTicksPerSecond } from '../render/fleetOpening.js';

// Shared across factions. Count appearances, not starts. A gesture learned
// before its turn also retires the corresponding hint.
export function createCameraHints(store, element) {
  const counts = {};
  for (const key of ['zoom', 'pan']) counts[key] = store.getStorage('dd_camera_' + key, 0);
  let queue = [], active, next, until, retry;

  function record(key, count) {
    counts[key] = count;
    store.setStorage('dd_camera_' + key, count);
  }
  function hide() {
    element.classList.add('hidden');
    active = null;
  }
  return {
    start(enabled) {
      hide();
      queue = enabled ? ['zoom', 'pan'] : [];
      next = 180;
      retry = 0;
    },
    learned(key, tick) {
      if (counts[key] < 2) record(key, 2);
      if (active === key) {
        hide();
        next = tick + 240;
      }
    },
    update(world, blocked, show) {
      const tick = world.tick;
      if (!active && !queue.length) return;
      const fleet = world.playerSide === 'fleet';
      const rate = openingTicksPerSecond;
      // Fleet hints have fixed slots on the opening countdown. Never carry
      // an unused slot past an early handoff or into the first breakout.
      if (fleet && (world.fleetState.phase || tick >= 9 * rate)) {
        queue.length = 0;
        if (active) hide();
        return;
      }
      if (blocked) {
        next = Math.max(next, tick + (active ? 240 : 180));
        if (active) hide();
        return;
      }
      if (active) {
        if (tick >= until) hide();
        return;
      }
      if (tick < retry) return;
      // Skip late starts with less than a second to read the tip.
      if (fleet && queue[0] === 'zoom' && tick > 4 * rate) queue.shift();
      if (!fleet && tick > 2700) queue.length = 0;
      while (queue.length && counts[queue[0]] >= 2) queue.shift();
      if (!queue.length) return;
      if (fleet) {
        const zoom = queue[0] === 'zoom';
        until = (zoom ? 5 : 9) * rate;
        if (tick < (zoom ? 1 : 5.5) * rate || tick > until - rate) return;
      } else {
        if (tick < next) return;
        until = tick + 300;
      }
      if (!show(queue[0])) {
        retry = tick + (fleet ? rate / 2 : 60);
        return;
      }
      active = queue.shift();
      record(active, counts[active] + 1);
      element.style.animationDuration = fleet ? (until - tick) / rate + 's' : '';
      next = until + 240;
    },
  };
}

// Probe only when a hint is due. Leave the center free, avoiding the
// optical scope above the left side and the minimap below the right.
export function showCameraHint(el, key, input, en, world, camera, renderer, ui) {
  const zoom = key === 'zoom';
  const touch = input === 'touch';
  const { width, height, hudTopPad, hudBottomPad } = camera;
  const compact = touch && (width <= 500 || height < 480);
  const pick = (zh, english) => en ? english : zh;
  if (compact) {
    el.textContent = zoom ? pick('双指张合\n缩放战场', 'Pinch to\nzoom') : pick('双指拖动\n移动视野', 'Two-finger\ndrag to pan');
  } else if (touch) {
    el.textContent = zoom ? pick('双指捏合或张开，缩放战场', 'Pinch to zoom') : pick('双指拖动，移动视野', 'Drag with two fingers to pan');
  } else {
    el.textContent = zoom ? pick('滚动鼠标滚轮，缩放战场', 'Scroll the mouse wheel to zoom') : pick('按住鼠标右键拖动，移动视野', 'Hold the right button and drag to pan');
  }
  el.className = key + (compact ? ' compact' : input === 'mouse' ? ' mouse' : '');
  const pip = ui.pipOpen && renderer.getPipRect(camera);
  const map = ui.minimapOpen && renderer.getMinimapRect(camera);
  // On short landscape screens use the strip just inside the minimap.
  el.style.right = zoom && map && height < 480 ? width - map.x + 16 + 'px' : '';
  const { x, width: w, height: h } = el.getBoundingClientRect();
  const top = Math.max(hudTopPad + 60, pip && x < pip.x + pip.w ? pip.y + pip.h + 48 : 0);
  const bottom = Math.min(height - hudBottomPad - 66, map && x + w > map.x ? map.y - 16 : height);
  for (const ratio of zoom ? [.4, .32, .65, .76] : [.6, .68, .76, .34]) {
    const y = Math.round(height * ratio - h / 2);
    if (y < top || y + h > bottom) continue;
    // A narrow window can put the side tip over the clock and its caption.
    if (ui.fleetOpening?.guided && y < height * .36 &&
        x < width / 2 + 200 && x + w > width / 2 - 200) continue;
    const overlaps = ship => {
      if (ship.state === ShipState.DESTROYED || ship.state === ShipState.ESCAPED) return false;
      const p = camera.worldToScreen(ship.x, ship.y);
      return p.x > x - 16 && p.x < x + w + 16 && p.y > y - 16 && p.y < y + h + 16;
    };
    // The hidden probe must not affect hint placement during first contact.
    if ((world.playerSide !== 'fleet' && overlaps(world.droplet)) || world.ships.some(overlaps)) continue;
    el.style.top = y + 'px';
    return true;
  }
  el.classList.add('hidden');
  return false;
}
