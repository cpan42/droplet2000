// A distant formation projected onto the sky, never part of the simulation.
// Offsets are measured at the overview scale. The whole group tracks the camera.
// Initial offset, relative speed and course correction for each engine.
const formation = [
  [0, 0, 1, 0],
  [-16, 3, .91, -.07],
  [0, -12, .84, -.035],
  [6, 13, .97, .06],
  [21, -4, .78, .09],
];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function lightsAt(cam, seconds) {
  const scale = cam.zoom / cam.minZoom;
  if (scale >= 1.34) return [];
  const w = cam.width, h = cam.height, r = cam.minZoom * cam.escapeRadius;
  const center = cam.worldToScreen(0, 0);
  const span = clamp(r / 310, .7, 1.16);
  // Narrow screens have more sky below the rim, wide ones have more to the left.
  const radius = r + Math.max(45, 54 * span);
  const maxX = w / 2 - 20 - 22 * span;
  const maxY = h - cam.centerY - cam.hudBottomPad - 33 - 16 * span;
  const baseY = Math.min(.5 * r, maxY - 29);
  const dx = Math.min(maxX - 32, Math.max(Math.min(w * .301, r * 1.7),
    Math.sqrt(Math.max(0, radius ** 2 - (maxY - .18 * r) ** 2))));
  const dy = Math.min(maxY - 31, Math.max(baseY, Math.sqrt(Math.max(0, radius ** 2 - dx ** 2))));
  const gap = Math.max(16, Math.min(w * .086, .31 * r, maxX - dx));
  const rise = Math.min(maxY - dy, r * .25, Math.max(.62 * gap, 36));
  // Let the formation recede toward a vanishing point inside the safe area.
  // Projection naturally slows distant ships, without wrapping them back to the rim.
  const roomX = w / 2 - dx - gap - 18;
  const roomY = h - cam.hudBottomPad - cam.centerY - dy - rise - 23;
  const flightX = Math.min(roomX, 150 * span);
  const flightY = Math.min(roomY, 100 * span);
  const course = Math.atan2(flightY, flightX);
  const range = Math.hypot(flightX, flightY);
  return formation.map(([a, b, speed, correction], i) => {
    const travel = seconds * speed * 2.8 * span;
    const fraction = travel / (range + travel);
    const angle = course + correction;
    const distance = range * fraction;
    return {
      x: center.x + scale * (-dx + (i ? span * a : -gap) - Math.cos(angle) * distance),
      y: center.y + scale * (dy + (i ? span * b : rise) + Math.sin(angle) * distance),
      angle, fraction,
    };
  });
}

function drawFlame(ctx, point, index, time, focus) {
  ctx.save();
  ctx.translate(point.x, point.y);
  const pulse = .95 + .05 * Math.sin(time * 1.4 + index * 3.1);
  const size = (index ? .86 : 1.05) * (1 - .15 * point.fraction);
  ctx.scale(size, size);
  ctx.rotate(-point.angle);
  ctx.globalAlpha *= pulse * (1 - .2 * point.fraction) * (.62 + .35 * focus);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 9);
  glow.addColorStop(0, '#accfe650');
  glow.addColorStop(.32, '#83afce22');
  glow.addColorStop(1, '#4a729100');
  ctx.fillStyle = glow;
  ctx.fillRect(-9, -9, 18, 18);
  const plume = ctx.createLinearGradient(0, 0, 17, 0);
  plume.addColorStop(0, '#b5d1e667');
  plume.addColorStop(.42, '#87a7c234');
  plume.addColorStop(1, '#779fbd00');
  ctx.fillStyle = plume;
  ctx.beginPath();
  ctx.moveTo(0, -.72);
  ctx.lineTo(17, 0);
  ctx.lineTo(0, .72);
  ctx.fill();
  ctx.fillStyle = index ? '#bfdaee73' : '#c6e2f898';
  ctx.beginPath();
  ctx.arc(0, 0, 1.12, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

// The flagship carries a spoken command instead of a telemetry card.
function drawCommand(ctx, x, y, en, progress) {
  const serif = en ? 'Georgia, "Times New Roman", serif'
    : '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", serif';
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 5;
  ctx.fillStyle = '#e8e5de';
  ctx.font = '500 17px ' + serif;
  ctx.letterSpacing = en ? '.3px' : '1.3px';
  ctx.fillText(en ? 'Natural Selection!' : '自然选择！', x + 8, y + (en ? 18 : 30));
  ctx.globalAlpha *= progress;
  ctx.fillStyle = '#ebc785';
  ctx.font = '600 20px ' + serif;
  ctx.letterSpacing = en ? '.6px' : '1.8px';
  ctx.fillText(en ? 'Ahead Four!' : '前进四！', x + (en ? 8 : 101), y + (en ? 44 : 30));
  ctx.restore();
}

function drawSignal(ctx, points, group, camera, en, elapsed) {
  const point = points[group];
  const title = en ? 'Pursuit fleet' : '追击舰队';
  const info = en ? ['Blue Space · Deep Space', 'Enterprise · Ultimate Law'] : ['蓝色空间号 · 深空号', '企业号 · 终极规律号'];
  const color = '#e5c58b', { x, y } = point;
  const height = group ? 72 : en ? 56 : 44;
  const width = group ? (en ? 183 : 149) : (en ? 172 : 190);
  const left = clamp(x - width - 22, 13, camera.width - width - 13);
  const top = clamp(Math.min(y - 42, points[1].y - 36) - height, camera.hudTopPad + 8, camera.height - height - camera.hudBottomPad - 8);
  ctx.save();
  ctx.globalAlpha *= clamp(elapsed / 180, 0, 1);
  ctx.strokeStyle = '#d6b780ad';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const join = clamp(x - 22, left + 10, left + width - 8);
  ctx.moveTo(x - 5, y - 7);
  ctx.lineTo(join, top + height + 12);
  ctx.lineTo(join, top + height);
  ctx.stroke();
  if (!group) {
    const line = ctx.createLinearGradient(left, top, left + width, top);
    line.addColorStop(0, '#d6b78000');
    line.addColorStop(.25, '#d6b78070');
    line.addColorStop(.75, '#d6b78095');
    line.addColorStop(1, '#d6b78000');
    ctx.fillStyle = line;
    ctx.fillRect(left, top + height, width, 1);
    drawCommand(ctx, left, top, en, clamp((elapsed - 115) / 165, 0, 1));
    ctx.restore();
    return;
  }
  const bg = ctx.createLinearGradient(left, top, left + width, top);
  bg.addColorStop(0, '#0f1114f5');
  bg.addColorStop(1, '#090c10e6');
  ctx.fillStyle = bg;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(left, top, 1, height);
  ctx.font = '500 14px "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, left + 12, top + 18);
  ctx.font = '12px "PingFang SC", system-ui, sans-serif';
  ctx.fillStyle = '#c2cbd4';
  info.forEach((line, i) => ctx.fillText(line, left + 12, top + 40 + 17 * i));
  ctx.restore();
}

export function createFiveLights(playCue) {
  let firstSight, sounded = false;
  let points = [], focus = -1, since = 0, held = null, linger = 0;
  function hit(p, pad) {
    if (!p) return -1;
    let group = -1;
    for (let i = 0; i < points.length; i++) {
      const d = Math.hypot(points[i].x - p.x, points[i].y - p.y);
      if (d <= pad) { group = i ? 1 : 0; pad = d; }
    }
    return group;
  }
  return {
    press(e) {
      if (hit({ x: e.clientX, y: e.clientY }, 23) < 0) return false;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY };
      linger = 0;
      return true;
    },
    cancel() { held = null; linger = 0; },
    move(e) {
      if (held?.id === e.pointerId && Math.hypot(held.x - e.clientX, held.y - e.clientY) > 12) this.cancel();
    },
    release(e) {
      if (held?.id === e.pointerId) {
        if (e.type === 'pointerup' && performance.now() - since >= 760) linger = performance.now() + 1800;
        held = null;
      }
    },
    draw(ctx, camera, world, ui, en) {
      if (camera.zoom < camera.minZoom * 1.34) firstSight ??= world.tick;
      const time = ui.reducedFx ? 0 : (world.tick - (firstSight ?? world.tick)) / 60;
      const now = performance.now();
      points = lightsAt(camera, time);
      const target = held ? hit(held, 23) : now < linger ? focus : hit(ui.shipHover, 17);
      if (!points.length || target !== focus) {
        focus = points.length ? target : -1;
        since = now;
        sounded = false;
      }
      if (!points.length) return;
      ctx.save();
      ctx.globalAlpha = clamp((1.34 - camera.zoom / camera.minZoom) / .23, 0, 1);
      const reveal = clamp((now - since - 250) / 480, 0, 1);
      points.forEach((q, i) => drawFlame(ctx, q, i, time, focus === Math.sign(i) ? reveal : 0));
      if (focus >= 0 && now - since > 760) {
        if (!sounded) {
          playCue?.(focus);
          sounded = true;
        }
        drawSignal(ctx, points, focus, camera, en, ui.reducedFx ? 300 : now - since - 760);
      }
      ctx.restore();
    },
  };
}
