// A static environment reflected in a polished surface of revolution.
import { mulberry32 } from '../core/rng.js';
import { beginStill, gleam, paintStardust, plateHull } from './stillBackdrop.js';
import { codaGlow } from './wreckage.js';

function arenaFlare(g, x, y, r, tint) {
  codaGlow(g, x, y, r, tint + 'e8', tint + '38');
  codaGlow(g, x, y, r * .19, '#fff', '#fff4dddf');
  gleam(g, x, y, r * 1.7, tint);
}

// Light the approaching fleet separately from the cold reflection on the probe.
function sunlitHull(hull) {
  const g = hull.getContext('2d');
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const sunlight = g.createLinearGradient(0, 28, 0, 106);
  sunlight.addColorStop(0, '#fff0bbd6');
  sunlight.addColorStop(.28, '#f8b35889');
  sunlight.addColorStop(.47, '#ec99311b');
  sunlight.addColorStop(.62, '#bb722407');
  sunlight.addColorStop(.85, '#f3ae5263');
  sunlight.addColorStop(1, '#ffe2a67a');
  g.globalAlpha = .38;
  g.fillStyle = sunlight;
  g.fillRect(0, 0, hull.width, hull.height);
  g.restore();
  return hull;
}

function arenaShip(g, hull, x, y, length, angle, warm = false) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.drawImage(hull, -.5 * length, -.2125 * length, length, .425 * length);
  if (warm) {
    const opacity = g.globalAlpha;
    g.globalAlpha *= .32;
    g.globalCompositeOperation = 'lighter';
    codaGlow(g, -.38 * length, 0, length * .56, '#ffc47170', '#ffae4623');
    g.globalAlpha = opacity;
    arenaFlare(g, -.38 * length, 0, length * .195, '#ffe2af');
  } else {
    arenaFlare(g, -.38 * length, 0, length * .19, '#bbdcff');
  }
  g.restore();
}

// The reflected hemisphere has its own distant lights and a nearer formation.
// Project the whole field through the mirror, including the ships' silhouettes.
function arenaEnvironment(hulls) {
  const env = document.createElement('canvas');
  env.width = env.height = 1280;
  const g = env.getContext('2d');
  const rand = mulberry32(357);
  g.fillStyle = '#03050a';
  g.fillRect(0, 0, 1280, 1280);
  for (let i = 0; i < 7400; i++) {
    const x = rand() * 1280, y = rand() * 1280;
    const k = rand() ** 12;
    g.fillStyle = '#cde7ff';
    g.globalAlpha = .2 + .72 * k;
    g.fillRect(x, y, 1 + k * 2, 1 + k * 2);
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 2000; i++) {
    const t = rand(), d = rand() ** 4;
    const x = 238 + 635 * t;
    const y = 600 - t * 190 + (rand() + rand() - 1) * (298 - 68 * t);
    const size = (1.58 - t * .72) * (1.2 + d * 3.7);
    const tint = i % 3 ? '#bedfff' : '#ffcb8e';
    if (d > .4) codaGlow(g, x, y, size * 4, tint, tint + '4d');
    g.fillStyle = d > .28 ? '#fff9ec' : tint;
    g.fillRect(x, y, size, size * .82);
  }
  for (let i = 0; i < 24; i++) {
    const t = i / 24;
    arenaShip(g, hulls[i % 3], 314 + 511 * t, 588 - t * 190 + (rand() - .5) * 358,
      (1 - t * .48) * (65 + rand() * 90), 1.56 + .22 * t);
  }
  return g.getImageData(0, 0, env.width, env.height);
}

let arenaMirror;
export function arenaProbe(hulls) {
  if (arenaMirror) return arenaMirror;
  const plate = document.createElement('canvas');
  const w = plate.width = 1440, h = plate.height = 504;
  const g = plate.getContext('2d');
  const pixels = g.createImageData(w, h);
  const { width: skySize, data: sky } = arenaEnvironment(hulls);
  for (let x = 0; x < w; x++) {
    const u = (x + .5) / w;
    const radius = w * .49 * Math.sqrt(u) * (1 - u) ** 1.4;
    const slope = radius / w * (.5 / u - 1.4 / (1 - u));
    const inv = 1 / Math.hypot(1, slope);
    for (let y = Math.floor(h / 2 - radius); y < h / 2 + radius; y++) {
      const v = (y + .5 - h / 2) / radius;
      if (Math.abs(v) >= 1) continue;
      const nz = inv * Math.sqrt(1 - v * v);
      const rx = -2 * nz * slope * inv, ry = 2 * nz * v * inv, rz = 2 * nz * nz - 1;
      // Equal-area sky map turned toward the incoming fleet.
      const scale = .5 / Math.sqrt(2 * (1.00001 - .6 * rx + .8 * rz));
      const sx = Math.floor(skySize * (.5 + scale * (.8 * rx + .6 * rz)));
      const sy = Math.floor(skySize * (.5 + scale * ry));
      const sample = (sy * skySize + sx) * 4;
      const daylight = Math.max(0, -.49 * rx + .8 * ry - .345 * rz);
      const sun = Math.max(0, -.34 * rx + .86 * ry + .38 * rz);
      const bounce = Math.max(0, .36 * rx - .81 * ry - .44 * rz);
      const silver = 171 * daylight ** 2 + 156 * sun ** 8 + 280 * sun ** 170
        + 105 * bounce ** 5 + 223 * (1 - nz) ** 5;
      // Near the almost conical tail a single texel can stretch across many
      // pixels. Fade unresolved stars there, keeping the broad sky reflection.
      const detail = 1 / (1 + 720 * Math.max(0, rx) ** 4);
      const k = (y * w + x) * 4;
      pixels.data[k] = 3 + (sky[sample] - 3) * detail + silver * .925;
      pixels.data[k + 1] = 5 + (sky[sample + 1] - 5) * detail + silver;
      pixels.data[k + 2] = 10 + (sky[sample + 2] - 10) * detail + silver * 1.085;
      pixels.data[k + 3] = 255 * Math.min(1, radius - Math.abs(y + .5 - h / 2));
    }
  }
  g.putImageData(pixels, 0, 0);
  arenaMirror = plate;
  return plate;
}

export function paintArenaScene(canvas, sprites) {
  const still = beginStill(canvas);
  if (!still) return;
  const { g, w, h } = still;
  const hulls = sprites.map((s, i) => plateHull(s.normal, i));
  const rand = mulberry32(125);
  paintStardust(g, w, h, 334, .52, -.22);
  g.fillStyle = '#01040782';
  g.fillRect(0, 0, w, h);

  // Use the actual margins, so ranking changes never move or rescale the probe.
  const card = canvas.parentElement.querySelector('.daily-card');
  const margin = (w - card.offsetWidth) * .5;
  const compact = w <= 1060;
  const length = compact ? Math.min(w * .43, h * .21, 228) : Math.min(margin * 1.4, h * .65, 504);
  const x = compact ? w * .265 + length * .45 : margin * .5 + length * .18;
  // Center the compact composition below the persistent navigation row.
  const top = parseFloat(getComputedStyle(canvas).getPropertyValue('--safe-top')) || 0;
  const y = compact ? top + 48 + Math.min(h * .05, 44) + length * .07 : h * .5 + length * .43;
  codaGlow(g, margin * .43, compact ? 0 : h * .47, length * .91, '#5877927a', '#35496447');
  g.save();
  g.translate(x, y);
  g.rotate(compact ? -2.93 : -2.04);
  g.imageSmoothingQuality = 'high';
  g.drawImage(arenaProbe(hulls), 0, -length * .175, length, length * .35);
  g.restore();

  const span = compact ? w * .42 : margin;
  const mid = compact ? y * .7 : h * .52;
  const scale = Math.min(span / 370, h / (compact ? 1120 : 790), 1.25);
  // The mirror has already sampled the original hulls. Only warm the right margin.
  hulls.forEach(sunlitHull);
  codaGlow(g, w, mid, span * 1.29, '#d3aa7335', '#a27e5626');
  g.save();
  g.translate(w, mid);
  g.scale(scale, scale);
  g.rotate(compact ? -.085 : -.19);
  g.save();
  g.scale(1, compact ? .42 : .83);
  g.globalAlpha = .36;
  codaGlow(g, -148, 0, 235, '#ffc76624', '#f79d4514');
  const dust = mulberry32(684);
  for (let i = 0; i < 165; i++) {
    const dx = -dust() * 370, dy = (dust() + dust() - 1) * 217;
    const brightness = dust() ** 4;
    g.globalAlpha = .36 * (.18 + brightness * .58);
    if (brightness > .74) codaGlow(g, dx, dy, 5, '#ffe6ad92', '#ffb44639');
    g.fillStyle = '#ffdaa2';
    g.fillRect(dx, dy, .45 + brightness, .45 + brightness);
  }
  g.restore();
  for (let i = 0; i < 120; i++) {
    const dx = -rand() * (compact ? 395 : 360), dy = (rand() + rand() - 1) * (compact ? 75 : 170);
    const d = 1 - rand() * .76;
    g.globalAlpha = .3 + d * .6;
    arenaShip(g, hulls[i % 3], dx, dy, 3 + d ** 4 * 27, Math.PI + .08, true);
  }
  g.globalAlpha = 1;
  for (const [dx, dy, size] of [[-184, 22, 124], [-295, 88, 69], [-92, -61, 48]]) {
    arenaShip(g, hulls[1], dx, compact ? dy * .55 : dy, size, Math.PI + .14, true);
  }
  g.restore();
}
