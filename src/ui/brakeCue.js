import { ShipState, brakeTarget, BRAKE_WINDOW_SECONDS } from '../core/world.js';
import { platform } from '../core/platform.js';

export function signal(audio, kind) {
  if (!audio.ctx || audio.muted) return;
  const notes = { alert: [740, 880], brake: [988, 494, 247], saved: [440, 659, 880] }[kind];
  const c = audio.ctx;
  const now = c.currentTime;
  notes.forEach((hz, i) => {
    const osc = c.createOscillator(),
      gain = c.createGain();
    const start = now + i * (kind === 'saved' ? 0.12 : 0.065);
    const end = start + (kind === 'alert' ? 0.095 : 0.45);
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.13, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(audio.effects);
    osc.start(start);
    osc.stop(end);
  });
}

export function drawMarker(ctx, camera, w, ship, status, risk, pulseTick, en = false) {
  const pos = camera.worldToScreen(ship.x, ship.y);
  const d = camera.worldToScreen(w.droplet.x, w.droplet.y);
  const width = camera.width,
    height = camera.height;
  const isAlert = status === 'alert',
    compact = width < 650;
  const color = isAlert ? '#ff795f' : status === 'brake' ? '#9ee5ff' : status === 'lost' ? '#ac9289' : '#f3d08b';
  const x = Math.max(26, Math.min(width - 26, pos.x)),
    y = Math.max(36, Math.min(height - 36, pos.y));
  ctx.save();
  if (isAlert) {
    const path = ctx.createLinearGradient(d.x, d.y, x, y);
    path.addColorStop(0, '#ff573a44');
    path.addColorStop(1, '#ff795fe0');
    ctx.strokeStyle = path;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.translate(x, y);
  if (pulseTick != null && w.tick - pulseTick < 36) {
    const f = (w.tick - pulseTick) / 36;
    ctx.strokeStyle = 'rgba(147,225,255,' + 0.95 * (1 - f) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + 112 * Math.sqrt(f), 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  const R = compact ? 19 : 24;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(R - 9, -R);
    ctx.lineTo(R, -R);
    ctx.lineTo(R, -R + 9);
    ctx.stroke();
    ctx.rotate(Math.PI / 2);
  }
  if (isAlert && risk) {
    ctx.beginPath();
    ctx.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * risk.eta) / BRAKE_WINDOW_SECONDS);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  const label = en ? ship.nameEn : ship.nameZh;
  const touch = isAlert && platform.getViewport().isTouch;
  const text = en
    ? isAlert
      ? (touch ? 'Tap EM Brake' : 'Q  Brake now')
      : status === 'brake'
        ? 'Precision brake'
        : 'Clutch rescue'
    : isAlert
      ? (touch ? '轻点电磁急停' : 'Q  立即阻击')
      : status === 'brake'
        ? '精准阻击'
        : status === 'saved'
          ? '极限救援'
          : status === 'lost'
            ? '失去信号'
            : ship.state === ShipState.AHEAD_FOUR
              ? '前进四'
              : '等待点火';
  const size = compact ? 13 : 15;
  ctx.font = '500 ' + size + 'px "PingFang SC",sans-serif';
  const len = Math.min(
    width / 2 - R - 26,
    Math.ceil(Math.max(ctx.measureText(label).width, ctx.measureText(text).width)) + 24
  );
  const dir = x + R + 24 + len <= width - 8 ? 1 : -1;
  const up = y > 125 ? -1 : 1;
  const left = dir === 1 ? R + 20 : -R - 20 - len;
  const top = up === 1 ? R + 18 : -R - 70;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(dir * (R - 4), up * (R - 4));
  ctx.lineTo(dir * (R + 20), up * (R + 18));
  ctx.stroke();
  ctx.fillStyle = '#070a0f';
  ctx.globalAlpha = 0.9;
  ctx.fillRect(left, top, len, 52);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fillRect(left, top, 2, 52);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, left + 10, top + 15, len - 16);
  ctx.font = 'bold ' + (size - 2) + 'px monospace';
  ctx.fillStyle = isAlert ? '#ff927e' : '#d8d4ca';
  ctx.fillText(text, left + 10, top + 36, len - 16);
  ctx.restore();
}

// Only the active fleet player gets a prompt. Replay viewers see the outcome.
export function createBrakeCue(onWarning) {
  let lastDash, lastHit, lastSave;
  return function draw(ctx, camera, world, audio, lang, watching) {
    if (!world.precisionBrake) return;
    const risk = watching ? null : brakeTarget(world);
    const button = document.getElementById('act-fleet-pin');
    button?.classList.toggle('brake-alert', Boolean(risk));
    if (risk) {
      if (lastDash !== world.droplet.snapDash) {
        lastDash = world.droplet.snapDash;
        onWarning?.();
        signal(audio, 'alert');
      }
      drawMarker(ctx, camera, world, risk.ship, 'alert', risk, null, lang === 'en');
      return;
    }
    const hit = world.fleetState.lastBrake;
    if (!hit) return;
    const ship = world.ships[hit.shipId];
    const saved = hit.savedTick != null;
    const age = world.tick - (saved ? hit.savedTick : hit.tick);
    if (age < 0 || age > (saved ? 75 : 45) || ship.state === ShipState.DESTROYED || ship.overGDead) return;
    if (!watching && saved && lastSave !== hit) {
      lastSave = hit;
      signal(audio, 'saved');
    } else if (!watching && !saved && lastHit !== hit) {
      lastHit = hit;
      signal(audio, 'brake');
    }
    drawMarker(ctx, camera, world, ship, saved ? 'saved' : 'brake', null, hit.tick, lang === 'en');
  };
}
