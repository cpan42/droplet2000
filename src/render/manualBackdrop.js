import { mulberry32 } from '../core/rng.js';
import { codaGlow } from './wreckage.js';
import { beginStill, gleam, paintStardust, plateHull, plateLine } from './stillBackdrop.js';

const manualLight = '#a4d5ff';
const manualFire = '#ffb568';
const sat = t => Math.max(0, Math.min(1, t));

function manualHull(g, img, p) {
  const { width: w, a, age } = p;
  const drift = Math.min(0, age) * Math.min(3, w * .045);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(a);
  g.translate(drift, 0);
  if (age < 0) {
    g.save();
    g.translate(-w * .34, 0);
    g.scale(1, .13);
    codaGlow(g, -w * .3, 0, w * .72, manualLight + '50', manualLight + '23');
    g.restore();
    g.drawImage(img, -w * .5, -w * .2125, w, w * .425);
    codaGlow(g, -w * .34, 0, w * .22, '#fff', manualLight + '64');
  } else {
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * w * .1 * age, side * w * .046 * age);
      g.rotate(side * age * .24);
      g.save();
      g.beginPath();
      g.moveTo(side * w, -w * .3);
      g.lineTo(0, -w * .3);
      g.lineTo(-.044 * w, -.066 * w);
      g.lineTo(.025 * w, -.023 * w);
      g.lineTo(-.032 * w, .007 * w);
      g.lineTo(.035 * w, .072 * w);
      g.lineTo(0, w * .3);
      g.lineTo(side * w, w * .3);
      g.clip();
      g.drawImage(img, -w * .5, -w * .2125, w, w * .425);
      g.restore();
      g.globalCompositeOperation = 'lighter';
      codaGlow(g, 0, 0, w * .22, '#fff8b9', manualFire + '76');
      for (let j = -3; j < 4; j++) {
        const x = w * .024 * Math.sin(j * 5.4 + 1);
        const y = w * .018 * j;
        plateLine(g, x, y, x + side * w * (.06 + .04 * Math.sin(j * 7.6)), y + .012 * w, manualFire, 1);
      }
      g.restore();
    }
  }
  g.restore();
}

function manualSparks(g, p) {
  const { age } = p;
  const rand = mulberry32(58 + p.id);
  const r = p.width * .95;
  const heat = Math.exp(-age * 2.2);
  g.save();
  g.translate(p.x, p.y);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = Math.min(.83, heat * .8);
  codaGlow(g, 0, 0, r * 2, '#ffb565', manualFire + '35');
  gleam(g, 0, 0, r * 2.5, manualFire);
  codaGlow(g, 0, 0, r * .42, '#ffffff', manualFire + 'a0');
  for (let i = 0; i < 86; i++) {
    const angle = 2 * Math.PI * rand(), speed = (.12 + rand() ** 2 * 1.5) * r;
    const d = (1 - Math.exp(-age * 1.7)) * speed;
    const x = Math.cos(angle) * d, y = Math.sin(angle) * d * .72;
    const size = (.38 + rand() ** 4 * 1.65);
    g.globalAlpha = sat(1 - age / (.4 + rand() * 3.6));
    const color = i % 4 === 0 ? '#fff6ca' : manualFire;
    if (i % 7 === 0) codaGlow(g, x, y, 5 * size, color + 'be', color + '44');
    plateLine(g, x, y, x * (1 + heat * .29) + size, y * (1 + heat * .29), color, size * .64);
  }
  g.restore();
}

// Silver Night, frozen between the ninth and tenth ships on the preview's
// postman route. Each row gives distance from the nearest edge in 36ths
// of a gutter, height (%), scale, heading and seconds since impact.
// Negative ages mark intact ships. The first two wrecks have already faded.
const manualFleet = [
  [10, 36, 1.33, -0.4159, 5.66],
  [22, 52, 0.82, -0.4009, 4.90],
  [12, 72, 1.10, -0.3558, 4.07],
  [28, 85, 0.62, -0.3053, 3.29],
  [28, 88, 0.86, 3.5169, 2.30],
  [11, 73, 1.24, 3.4694, 1.46],
  [28, 57, 0.73, 3.5178, 0.59],
  [10, 40, 1.06, 3.6291, -0.32],
  [25, 23, 1.23, 3.5196, -1.16],
  [13, 12, 0.54, 3.6211, -1.81],
];

function manualTrail(g, from, to, probe) {
  if (from.age < 0 || to.age >= 4.5) return;
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const end = length * sat(from.age / (from.age - to.age));
  const gradient = g.createLinearGradient(0, 0, length, 0);
  const tint = age => manualLight + Math.round(255 * sat(1 - age / 4.5) ** 2).toString(16).padStart(2, '0');
  gradient.addColorStop(0, tint(from.age));
  gradient.addColorStop(1, tint(to.age));

  g.save();
  g.translate(from.x, from.y);
  g.rotate(Math.atan2(dy, dx));
  g.globalCompositeOperation = 'lighter';
  for (const [weight, opacity] of [[20, .04], [8, .11], [3, .33], [1, 1]]) {
    g.globalAlpha = opacity;
    plateLine(g, 0, 0, end, 0, gradient, weight);
  }
  if (to.age < 0) {
    g.translate(end, 0);
    codaGlow(g, 0, 0, 60, '#fff', manualLight + '46');
    g.globalCompositeOperation = 'source-over';
    g.rotate(Math.PI);
    g.drawImage(probe, -7.8, -5.1, 30, 10.2);
    codaGlow(g, -5.4, 0, 7.2, '#fff', manualLight + '60');
  }
  g.restore();
}

export function drawManualBackdrop(canvas, sprites, probe) {
  const still = beginStill(canvas);
  if (!still) return;
  const { g, w, h } = still;
  paintStardust(g, w, h, 143, .43, .33);

  const gutter = Math.max(64, (w - 880) / 2);
  const scale = Math.min(92, gutter * .31, h * .11);
  const ships = manualFleet.map(([inset, y, size, a, age], index) => {
    const offset = inset / 36 * gutter;
    return { x: a < 0 ? offset : w - offset, y: h * y / 100, width: size * scale, a, age, id: index + 2 };
  });
  const plated = sprites.map((bank, i) => plateHull(bank.normal, i));
  for (const ship of ships) {
    g.globalAlpha = sat(1 - ship.age / 6) ** 1.55;
    manualHull(g, plated[ship.id % 3], ship);
    if (ship.age >= 0) manualSparks(g, ship);
  }
  g.globalAlpha = 1;
  for (let i = 1; i < ships.length; i++) manualTrail(g, ships[i - 1], ships[i], probe);
}
