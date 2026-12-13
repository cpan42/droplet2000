import { mulberry32 } from '../core/rng.js';
import { codaGlow } from './wreckage.js';

const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

export function plateLine(g, x, y, x2, y2, color, width = 1) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.stroke();
}

export function gleam(g, x, y, r, color) {
  g.save();
  g.translate(x, y);
  g.scale(1, .018);
  codaGlow(g, 0, 0, r, color, color + '62');
  g.restore();
}

// Bake a thin, turbulent sheet of interstellar dust once per lens and aspect.
export function paintStardust(ctx, w, h, seed, elevation, tilt) {
  const fog = [62, 79, 112], rim = [148, 151, 163];
  const rand = mulberry32(seed);
  const field = Float32Array.from({ length: 256 * 256 }, () => rand());
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
    const a = (j & 255) * 256, b = ((j + 1) & 255) * 256, c = i & 255, d = (i + 1) & 255;
    return mix(mix(field[a + c], field[a + d], u), mix(field[b + c], field[b + d], u), v);
  }
  const plate = document.createElement('canvas');
  const resolution = Math.min(.5, 1024 / w, 720 / h);
  const W = plate.width = Math.ceil(w * resolution), H = plate.height = Math.ceil(h * resolution);
  const g = plate.getContext('2d');
  const img = g.createImageData(W, H);
  const weights = Array.from({ length: 7 }, (_, i) => Math.pow(2.08, -.76 * i));
  for (let j = 0, p = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / W, y = j / H;
    const u = (x - .5) * w / h;
    const v = y - elevation + u * tilt;
    const s = u * 4 + 17, t = v * 6 + noise(u * 2, 4 * v) * 2 + 18;
    let n = 0;
    for (let k = 0, f = 1; k < weights.length; k++, f *= 2.08) {
      n += (noise(s * f, t * f) - .5) * weights[k];
    }
    const band = v + .23 * (noise(u * 3, 2 * v) - .5) + n * .12;
    const density = Math.max(0, .6 + n) * Math.exp(-band * band * 8);
    const edge = Math.exp(-Math.abs(band + .06) * 16) * Math.max(0, .5 - n);
    const dust = density * .38;
    const lum = edge * .31 * (.48 + .52 * Math.cos(7 * u)) ** 2;
    const amber = Math.max(0, n - .12) * Math.exp(-band * band * 21);
    const grain = rand() * 2;
    img.data[p++] = 3 + fog[0] * dust + rim[0] * lum + 38 * amber + grain;
    img.data[p++] = 5 + fog[1] * dust + rim[1] * lum + 16 * amber + grain;
    img.data[p++] = 9 + fog[2] * dust + rim[2] * lum + grain;
    img.data[p++] = 255;
  }
  g.putImageData(img, 0, 0);
  ctx.save();
  ctx.drawImage(plate, 0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  // Fine grains of light follow the dust lane, with the brighter stars scattered across the field.
  for (let i = 0; i < w * h / 130; i++) {
    const x = rand() * w;
    const y = elevation * h - (x - w * .5) * tilt + (rand() + rand() + rand() - 1.5) * h * .22;
    ctx.fillStyle = i % 4 ? '#cfdefd' : '#f1d5b8';
    ctx.globalAlpha = .05 + rand() ** 4 * .38;
    ctx.fillRect(x, y, .7, .7);
  }
  for (let i = 0; i < w * h / 405; i++) {
    const x = rand() * w, y = rand() * h, r = .34 + rand() ** 6 * 1.3;
    const color = rand() < .19 ? '#ffd6af' : '#a9caff';
    ctx.globalAlpha = .14 + rand() ** 3 * .67;
    ctx.fillStyle = '#eaf2ff';
    ctx.fillRect(x, y, r, r);
    if (r > 1.2) codaGlow(ctx, x, y, r * 4, color + 'a0', color + '30');
    if (rand() < .003) {
      gleam(ctx, x, y, 20, color);
      codaGlow(ctx, x, y, 24, '#ffffff', color + '26');
    }
  }
  ctx.restore();
}

// Layer small hull panels and ports onto the game's own fleet silhouettes.
export function plateHull(sprite, id) {
  const img = document.createElement('canvas');
  img.width = 320;
  img.height = 136;
  const g = img.getContext('2d');
  g.drawImage(sprite, 0, 0, 320, 136);
  g.globalCompositeOperation = 'source-atop';
  const rand = mulberry32(16 + id);
  const metal = g.createLinearGradient(0, 34, 0, 100);
  metal.addColorStop(0, '#f7ecdc27');
  metal.addColorStop(.34, '#181d27b9');
  metal.addColorStop(.5, '#090c12eb');
  metal.addColorStop(.62, '#1a1d24b0');
  metal.addColorStop(1, '#01040ee5');
  g.fillStyle = metal;
  g.fillRect(0, 0, 320, 136);
  for (let i = 0; i < 325; i++) {
    g.fillStyle = rand() < .58 ? '#05091380' : '#c1cfdb4d';
    g.fillRect(40 + rand() * 243, 34 + rand() * 68, rand() ** 2 * 65 + 1, rand() * 4 + .4);
  }
  for (let j = 0; j < 4; j++) {
    const y = 46 + j * 12;
    plateLine(g, 60, y, 270, y, '#080911b0', 1.8);
    for (let x = 66; x < 245; x += 6) if (rand() < .42) {
      g.fillStyle = rand() < .65 ? '#ffe5bb' : '#aecbdf';
      g.fillRect(x, y, rand() * 4 + 1, 1.1);
    }
  }
  return img;
}

// Resize invalidates the still. Switching tabs and reopening the same panel reuse its pixels.
export function beginStill(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1, 4096 / w, 4096 / h);
  const width = Math.round(w * ratio), height = Math.round(h * ratio);
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { g, w, h };
}
