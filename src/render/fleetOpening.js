// Live Fleet, full replays and same-seed demos share a ten-second opening.
// Replay speed scales this presentation clock. Clips and training use their own clocks.
export const FLEET_OPENING_RATE = 1.5;
export const openingTicksPerSecond = 60 * FLEET_OPENING_RATE;

export function fleetOpeningRate(opening) {
  return opening?.unlockedAt === null ? FLEET_OPENING_RATE : 1;
}

export function fleetLockSeconds(world, opening) {
  if (world.fleetState.phase !== 0) return 0;
  const ticks = world.fleetState.awakeTick - world.tick;
  return Math.max(0, ticks) / (opening ? openingTicksPerSecond : 60);
}

const FLEET_HANDOFF_SECONDS = 2.75;

// Observe every step, including seek fast-forward, so an early unlock from
// fleet losses gets the same handoff as a normally timed unlock.
export function advanceFleetOpening(ui, world) {
  const opening = ui.fleetOpening;
  if (!opening || world.fleetState.phase === 0) return false;
  if (opening.unlockedAt === null) {
    opening.unlockedAt = world.tick;
    return true;
  }
  if (world.tick - opening.unlockedAt >= 60 * FLEET_HANDOFF_SECONDS) ui.fleetOpening = null;
  return false;
}

const openingFaces = new Map();

function openingFace(seconds) {
  if (openingFaces.has(seconds)) return openingFaces.get(seconds);
  const segments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const bars = [
    [0, 0, 48, 0], [48, 0, 48, 50], [48, 50, 48, 100], [0, 100, 48, 100],
    [0, 50, 0, 100], [0, 0, 0, 50], [0, 50, 48, 50],
  ];
  // Draw tapered segments in a coordinate system with 100-unit digits.
  function digit(path, x, number) {
    for (const name of segments[number]) {
      const [x1, y1, x2, y2] = bars[name.charCodeAt(0) - 97];
      const u = x2 > x1 ? 1 : 0, v = 1 - u;
      const r = 2.25, gap = 1.4;
      const a = x + x1, b = y1 - 50, c = x + x2, d = y2 - 50;
      path.moveTo(a + gap*u, b + gap*v);
      path.lineTo(a + (gap+r)*u - r*v, b + (gap+r)*v + r*u);
      path.lineTo(c - (gap+r)*u - r*v, d - (gap+r)*v + r*u);
      path.lineTo(c - gap*u, d - gap*v);
      path.lineTo(c - (gap+r)*u + r*v, d - (gap+r)*v - r*u);
      path.lineTo(a + (gap+r)*u + r*v, b + (gap+r)*v - r*u);
      path.closePath();
    }
  }
  const face = new Path2D(), after = new Path2D();
  const current = String(seconds).padStart(6, '0');
  const last = String(seconds + 1).padStart(6, '0');
  [-227, -158, -59, 10, 109, 178].forEach((x, i) => {
    digit(face, x, current[i]);
    if (last[i] !== current[i]) digit(after, x, last[i]);
  });
  for (const x of [-84, 84]) {
    for (const y of [-20, 20]) {
      face.moveTo(x + 3.2, y);
      face.arc(x, y, 3.2, 0, Math.PI * 2);
    }
  }
  openingFaces.set(seconds, { face, after });
  return openingFaces.get(seconds);
}

export function drawFleetOpening(ctx, camera, world, opening, t) {
  const unlocked = opening.unlockedAt !== null;
  const elapsed = unlocked ? (world.tick - opening.unlockedAt) / 60 : 0;
  const remaining = fleetLockSeconds(world, opening);
  const seconds = Math.ceil(remaining);
  const command = elapsed >= 1.1;
  const stage = Math.floor(3 * world.tick / world.fleetState.awakeTick);
  const caption = command ? t.t('fleetCommandReceived') : unlocked ? t.t('fleetContact')
    : stage === 0 ? t.t('fleetUnderAttack') : stage === 1 ? t.t('fleetNoEcho') : t.t('fleetOpticalSearch');

  const width = camera.width;
  const room = camera.centerY - camera.hudTopPad;
  const clear = room - (camera.portraitRotated ? 1310 : 370) * camera.zoom;
  const y = camera.hudTopPad + Math.max(26, Math.min(room * .35, clear * .45));
  const size = Math.max(20, Math.min(width * (width < 700 ? .147 : .111), room * .245, clear * .38, 99));
  const label = Math.max(10, Math.min(15, size * .185));
  const secondsIn = world.tick / openingTicksPerSecond;
  const alpha = Math.min(1, .34 + secondsIn * 3) * Math.max(0, 1 - elapsed * 1.95);
  ctx.save();
  ctx.translate(width / 2, y);
  if (alpha > 0) {
    const beat = opening.settings.reduceFlash ? 0 : Math.exp(-(secondsIn % 1) * 5.6);
    const danger = Math.min(1, Math.max(0, (4 - remaining) / 2));
    const { face, after } = openingFace(seconds);
    ctx.save();
    const blurScale = ctx.getTransform().a * size / 100;
    ctx.scale(size / 100, size / 100);
    ctx.save();
    ctx.scale(1.3, .6);
    const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, 352);
    aura.addColorStop(0, 'rgba(122,22,12,.17)');
    aura.addColorStop(.68, 'rgba(130,23,8,.078)');
    aura.addColorStop(1, 'rgba(100,6,3,0)');
    ctx.fillStyle = aura;
    ctx.globalAlpha = alpha * (.62 + beat * .25 + danger * .83);
    ctx.fillRect(-355, -355, 710, 710);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    function glow(path, blur, opacity, color) {
      ctx.globalAlpha = alpha * opacity;
      ctx.shadowColor = ctx.fillStyle = color;
      ctx.shadowBlur = blur * blurScale;
      ctx.fill(path);
    }
    if (beat && secondsIn >= 1) glow(after, 7, .36 * beat, '#ef4922');
    glow(face, 34, .29 + danger * .44 + beat * .11, '#fe170a');
    glow(face, 10, .37 + danger * .15, '#ee2411');
    glow(face, 3, .27, '#ff6233');
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = alpha * (.73 + .16 * beat + .08 * danger);
    ctx.fillStyle = `rgb(255,${163-105*danger},${128-95*danger})`;
    ctx.fill(face);
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowBlur = 7;
  ctx.shadowColor = '#210301';
  const captionY = size * .55 + label * 1.72;
  // Keep all three story captions. On short screens use the gap above the
  // clock, and yield to the HUD when the player zooms into the formation.
  if (opening.guided && !unlocked) {
    const hintSize = Math.max(12, label);
    const below = captionY + hintSize * 1.8;
    const hintY = y + below + hintSize < camera.hudTopPad + clear ? below : -size / 2 - hintSize;
    if (y + hintY >= camera.hudTopPad + hintSize / 2) {
      ctx.font = `500 ${hintSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ead7ad';
      ctx.fillText(t.t('guideWatch'), 0, hintY, width - 32);
    }
  }
  ctx.font = `400 ${label}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  const spacing = label * (t.lang === 'en' ? .14 : caption.length > 6 ? .34 : .58);
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  ctx.globalAlpha = command ? Math.min(1, (elapsed - 1.1) * 7, (FLEET_HANDOFF_SECONDS - elapsed) * 2.3)
    : unlocked ? Math.min(1, (1.1 - elapsed) * 6) : alpha * .94;
  ctx.fillStyle = command ? '#e0efff' : unlocked ? '#b9deff' : '#f5b7a0';
  ctx.fillText(caption, 0, captionY);
  const gap = ctx.measureText(caption).width / 2 + label * .8;
  for (const dir of [-1, 1]) {
    const line = ctx.createLinearGradient(dir * gap, 0, dir * (gap + label * 4), 0);
    line.addColorStop(0, unlocked ? '#91cceeb0' : '#ec836bac');
    line.addColorStop(1, 'transparent');
    ctx.fillStyle = line;
    ctx.fillRect(dir * gap, captionY, dir * label * 4, 1);
  }
  ctx.restore();
}
