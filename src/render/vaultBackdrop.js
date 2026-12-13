import { mulberry32 } from '../core/rng.js';
import { codaGlow } from './wreckage.js';
import { beginStill, gleam, paintStardust, plateHull, plateLine } from './stillBackdrop.js';

function alloy(g, x, y, endX, endY, ...colors) {
  const grad = g.createLinearGradient(x, y, endX, endY);
  colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
  return grad;
}

function facet(g, points, color) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function canopyRib(g, x1, y1, x2, y2, width, rand, lit) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  g.save();
  g.translate(x1, y1);
  g.rotate(Math.atan2(y2 - y1, x2 - x1));
  g.scale(1, width / 60);
  const edge = lit ? '#e0bf96' : '#98b6cd';
  g.fillStyle = alloy(g, 0, -32, 0, 32, '#11191f', '#404b53', '#101317', '#07090e', '#141a20', '#040509', '#222c36', '#0a1015');
  g.fillRect(-4, -32, length + 8, 64);
  for (const y of [-31, -25, 21, 28]) {
    plateLine(g, 0, y, length, y, '#010205', 3);
    plateLine(g, 0, y - 1, length, y - 1, edge + (y === -31 ? 'bd' : '42'), 1);
  }
  for (let i = 0; i < 120; i++) {
    g.fillStyle = i % 3 ? '#0207134a' : '#cccac50d';
    g.fillRect(rand() * .85 * length, rand() * 56 - 28, rand() * .15 * length, rand() * 1.8);
  }
  // Recessed conduit, paired gasket seals and buckled collars.
  g.fillStyle = '#020305';
  g.fillRect(0, -14, length, 27);
  for (const y of [-9, 1, 8]) {
    g.fillStyle = alloy(g, 0, y - 3, 0, y + 3, edge + '61', y === 1 ? '#533c2b' : '#151a21', '#020407');
    g.fillRect(0, y - 3, length, 6);
  }
  for (let x = 0; x + 24 < length; x += 114 + rand() * 46) {
    g.fillStyle = alloy(g, x, 0, x + 24, 0, '#020309', '#242b32', '#11151a', '#010204');
    g.fillRect(x, -23, 24, 46);
    for (const y of [-18, 18]) {
      codaGlow(g, x + 12, y, 5, '#000', '#010305');
      plateLine(g, x + 10, y + 2, x + 14, y + 2, '#a4aab1', 1);
    }
    if (x + 107 > length) break;
    g.fillStyle = alloy(g, 0, -12, 0, 11, '#292e35', '#0a0c10', '#0e1013');
    g.fillRect(x + 30, -13, 75, 25);
    if (rand() < .45) {
      // Raised access cover with a pair of recessed screws.
      plateLine(g, x + 30, -13, x + 105, -13, edge + '67');
      for (const dx of [36, 99]) codaGlow(g, x + dx, -2, 5, '#000', '#010307');
      for (let i = 0; i < 3; i++) {
        const a = x + 45 + 6 * i;
        plateLine(g, a, 4, a + 5, -8, '#b18e58ac', 3);
      }
      continue;
    }
    for (let i = 0; i < 10; i++) {
      const u = x + 38 + i * 6;
      plateLine(g, u, -8, u - 3, 8, '#020405', 3);
      plateLine(g, u + 2, -8, u - 1, 8, '#80889454');
    }
  }
  // A soft shadow from the adjoining frame falls across the machined edges.
  g.fillStyle = alloy(g, 0, 0, length, 0, '#0102069e', '#0c101600', '#03050a4d', '#000108ae');
  g.fillRect(0, -32, length, 64);
  g.restore();
}

function dial(g, x, y, r) {
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 18; i++) {
    g.rotate(.349);
    plateLine(g, r + 1, 0, r + 3, 0, '#917d62', .7);
  }
  for (const [size, color] of [[r, '#020408'], [r * .82, alloy(g, -r, -r, r, r, '#9ba8b2', '#34373a', '#06080a')], [r * .69, '#161a1e']]) {
    g.beginPath(); g.arc(0, 0, size, 0, Math.PI * 2); g.fillStyle = color; g.fill();
  }
  plateLine(g, 0, -2, r * .36, -r * .56, '#ffbe79', 2);
  g.restore();
}

function outboundChart(g, glow, rand) {
  // The grid and waypoints converge on the outbound heading.
  for (let x = -120; x < 255; x += 39) plateLine(g, 161, 34, x, 115, glow + '25', .7);
  for (const y of [42, 47, 54, 64, 79, 100]) plateLine(g, 0, y, 194, y, glow + '26', .7);
  for (let i = 0; i < 100; i++) {
    g.fillStyle = i % 5 ? '#ffca874e' : '#ffe8bed6';
    g.fillRect(rand() * 194, 26 + rand() * 86, 1.1, 1.1);
  }
  const route = [[-3, 111], [34, 92], [72, 82], [97, 59], [133, 49], [161, 34]];
  for (let i = 1; i < route.length; i++) {
    const [x, y] = route[i], [px, py] = route[i - 1];
    plateLine(g, px, py, x, y, '#ff982b31', 5);
    plateLine(g, px, py, x, y, i === 1 ? '#ce8553' : '#ffe3a5', 2 - i * .18);
    codaGlow(g, x, y, 10, '#fff0bd', '#ff9e294d');
    g.beginPath(); g.arc(x, y, i === 5 ? 6 : 2.8, 0, Math.PI * 2);
    g.strokeStyle = glow; g.lineWidth = 1; g.stroke();
  }
  facet(g, [[47, 88], [27, 86], [32, 93], [31, 100]], '#fff1cf');
  for (const x of [154, 161, 168]) {
    plateLine(g, x - 3, 91, x + 2, 95, glow);
    plateLine(g, x - 3, 99, x + 2, 95, glow);
  }
}

function driveReadout(g, glow) {
  g.fillStyle = '#dcf7ff';
  g.font = '600 29px "PingFang SC", "Microsoft YaHei", sans-serif';
  g.fillText('前进四', 12, 65);
  for (let i = 0; i < 4; i++) {
    const x = 116 + i * 18;
    g.fillStyle = alloy(g, 0, 30, 0, 75, '#e3fbff', '#6fbee3');
    for (let j = 0; j < 3 + i * 2; j++) g.fillRect(x, 70 - j * 5, 13, 3.6);
  }
  plateLine(g, 10, 83, 184, 83, glow + '88');
  for (let i = 0; i <= 32; i++) {
    const x = 11 + i * 5.35;
    plateLine(g, x, 89, x, i % 4 ? 94 : 100, glow, 1.1);
  }
  facet(g, [[177, 104], [187, 104], [182, 96]], '#ebfbff');
}

// Screens are etched into the panel in its own perspective. Counter-mirror
// the graphics on the starboard side so the typography stays legible.
function scope(g, port, rand) {
  const glow = port ? '#ffc17d' : '#acd7eb';
  const shade = port ? '#442313' : '#102c3b';
  g.fillStyle = alloy(g, 0, 0, 0, 116, '#57616b', '#151a1c', '#05070b', '#262930');
  g.fillRect(-5, -5, 204, 125);
  g.fillStyle = '#020406'; g.fillRect(-3, -3, 200, 121);
  g.fillStyle = alloy(g, 0, 0, 20, 115, shade, '#0b1116', '#05080c');
  g.fillRect(0, 0, 194, 115);
  g.font = 'bold 9px monospace';
  g.fillStyle = glow;
  g.fillText(port ? 'NAV   /   DEEP SPACE' : 'DRIVE   /   AHEAD FOUR', 10, 15);
  plateLine(g, 9, 21, 184, 21, glow + '68');
  g.save();
  g.beginPath(); g.rect(0, 22, 194, 93); g.clip();
  if (port) outboundChart(g, glow, rand);
  else driveReadout(g, glow);
  g.restore();
  for (let i = 0; i < 115; i += 3)plateLine(g, 0, i, 194, i, '#00000041', .75);
  codaGlow(g, 85, 29, 142, glow + '28');
}

function consoleBank(g, y, s, rand, flip) {
  g.save();
  g.translate(-24 * s, y);
  g.scale(s, s);
  g.transform(1, .213, -.39, .91, 0, 0);
  g.fillStyle = alloy(g, 0, -19, 0, 180, '#464b50', '#20232a', '#13171b', '#010307');
  g.fillRect(-6, -19, 553, 285);
  g.fillStyle = '#090e14';
  g.fillRect(6, -9, 525, 233);
  plateLine(g, 5, -17, 535, -17, flip ? '#87a5be' : '#a68a67', 1.1);
  for (let x = 2; x < 543; x += 26) plateLine(g, x, -15, x + 5, -10, '#080b10', 2);
  for (const x of [90, 310, 404]) {
    plateLine(g, x, -5, x, 181, '#010305', 5);
    plateLine(g, x + 2, -5, x + 2, 181, '#3b3f42');
  }
  g.save();
  g.translate(109, 6);
  if (flip) { g.translate(194, 0); g.scale(-1, 1) }
  scope(g, !flip, rand);
  g.restore();
  for (const x of [67, 334, 384]) {
    dial(g, x, 24, 16); dial(g, x, 69, 12);
    for (let i = 0; i < 5; i++) {
      const y = 98 + i * 17;
      g.fillStyle = '#2b3037'; g.fillRect(x - 15, y, 30, 14);
      g.fillStyle = '#06080b'; g.fillRect(x - 15, y + 2, 30, 11);
      if (rand() < .6) {
        const tint = flip ? '#a9dfff' : '#ffc078';
        g.fillStyle = tint; g.fillRect(x - 10, y + 4, 20, 2);
        codaGlow(g, x, y + 4, 23, tint + '58');
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 106 + i * 29;
    g.fillStyle = alloy(g, x, 0, x + 24, 0, '#0c1017', '#3e454b', '#11171b');
    g.fillRect(x, 137, 24, 43);
    g.fillStyle = '#04060a'; g.fillRect(x + 4, 141, 16, 34);
    const y = rand() < .5 ? 144 : 156;
    g.fillStyle = alloy(g, 0, y, 0, y + 14, '#949693', '#363c42', '#11141b');
    g.fillRect(x + 2, y, 20, 14);
    g.fillStyle = '#c69d69'; g.fillRect(x + 7, y + 2, 10, 2);
  }
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 4; j++) {
      const x = 416 + j * 27, y = 4 + i * 17;
      g.fillStyle = '#222932'; g.fillRect(x, y, 19, 12);
      g.fillStyle = '#030609'; g.fillRect(x + 1, y + 2, 17, 10);
      if (rand() < .33) {
        g.fillStyle = rand() < .2 ? '#b4d0e7' : '#f4a555'; g.fillRect(x + 2, y + 2, 13, 2);
        codaGlow(g, x + 10, y, 15, '#ffbc6b45');
      }
    }
  }
  // Worn bevels and raking light on the console surround.
  for (let i = 0; i < 340; i++) {
    g.fillStyle = i % 3 === 0 ? '#fff0cf16' : '#00000024';
    g.fillRect(rand() * 490, rand() * 195 - 15, 1 + rand() ** 4 * 31, rand() * .95);
  }
  g.fillStyle = alloy(g, 0, 0, 512, 80, '#04050845', '#00000000', '#03050630', '#01020488');
  g.fillRect(0, -19, 545, 241);
  g.restore();
}

function flightDeck(g, w, h, s, rand, narrow) {
  // The sill and canopy meet the screen edges even on wide windows.
  const bankScale = Math.min(h / 870, w / 1230);
  const sill = h - 203 * bankScale;
  g.fillStyle = alloy(g, 0, h * .83, 0, h, '#20242c', '#0d1015', '#010306');
  g.fillRect(0, h * .865, w, h * .135);
  canopyRib(g, .23 * w, sill + 90 * bankScale, .77 * w, sill + 90 * bankScale, 48 * s, rand, false);
  for (const flip of [false, true]) {
    g.save();
    if (flip) { g.translate(w, 0); g.scale(-1, 1) }
    const tint = flip ? '#9ed4ff' : '#ffb764';
    // The glass catches only a faint, doubled trace of the instruments.
    g.fillStyle = alloy(g, 0, 0, w * .21, 0, '#02050a9c', '#0d192133', '#00000000');
    g.fillRect(0, 0, .21 * w, h);
    g.save(); g.translate(.111 * w, .658 * h); g.rotate(-.23); g.scale(.76 * s, .39 * s);
    g.globalAlpha = .095;
    for (let j = 0; j < 2; j++) {
      g.translate(4, 6);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = tint; g.fillRect(-53 + i * 19, 19, 12, 4);
        codaGlow(g, -47 + i * 19, 20, 22, tint + 'ad');
      }
      g.strokeStyle = tint; g.strokeRect(-64, 6, 169, 31);
    }
    g.restore();

    // Recessed inner seal, outer brace and the two insulated return lines.
    canopyRib(g, -.05 * w, .506 * h, .25 * w, -.085 * h, 48 * s, rand, !flip);
    canopyRib(g, -.032 * w, .29 * h, .065 * w, sill + 47 * bankScale, 91 * s, rand, !flip);
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(-.015 * w, .32 * h);
      g.bezierCurveTo(.025 * w, .37 * h, .074 * w, .36 * h, .203 * w, -.055 * h);
      g.strokeStyle = '#020304'; g.lineWidth = 10 * s; g.stroke();
      g.strokeStyle = flip ? '#334452' : '#594c44'; g.lineWidth = 1.6 * s; g.stroke();
      g.translate(0, 11 * s);
    }
    g.translate(0, -22 * s);
    // On narrow screens the only uncovered window is above the list.
    g.save();
    if (narrow) g.translate(0, -.076 * h - 34 * s);
    facet(g, [[0, 0], [.51 * w, 0], [.51 * w, .089 * h], [.38 * w, .09 * h], [0, .018 * h]], '#030508');
    canopyRib(g, -.014 * w, 0, .39 * w, .076 * h, 64 * s, rand, false);
    canopyRib(g, .39 * w, .076 * h, .504 * w, .076 * h, 64 * s, rand, false);

    // Chamfered overhead latch with recessed indicator lamps.
    g.save();
    g.translate(w * .188, h * .034);
    g.rotate(Math.atan2(h * .076, w * .404));
    g.scale(s, s);
    facet(g, [[-86, -45], [86, -45], [85, 20], [65, 44], [-64, 44], [-84, 21]], alloy(g, 0, -30, 0, 45, '#070a0e', '#262e36', '#080b0d', '#1e252c'));
    plateLine(g, -61, 44, 61, 44, '#8495a3');
    g.fillStyle = '#04070b'; g.fillRect(-66, -11, 132, 35);
    for (let i = 0; i < 6; i++) {
      const x = -54 + i * 19;
      g.fillStyle = i === 2 || i === 3 ? tint : '#363d41';
      g.fillRect(x, 3, 12, 3);
      if (i === 2 || i === 3) codaGlow(g, x + 6, 5, 28, tint + '69');
    }
    g.restore();
    g.restore();
    facet(g, [[0, sill - 50 * bankScale], [w * .335, sill + 88 * bankScale], [w * .43, h], [0, h]], '#08090c');
    canopyRib(g, -.015 * w, sill - 47 * bankScale, .33 * w, sill + 90 * bankScale, 58 * s, rand, !flip);
    consoleBank(g, sill, bankScale, rand, flip);
    g.restore();
  }
  g.save();
  g.translate(.5 * w, h - 99 * bankScale);
  g.scale(bankScale, bankScale);
  facet(g, [[-205, 140], [-159, -12], [159, -12], [205, 140]], alloy(g, 0, -12, 0, 118, '#383d41', '#101418', '#030509'));
  plateLine(g, -159, -12, 159, -12, '#646765');
  g.fillStyle = '#030509'; g.fillRect(-110, 2, 220, 95);
  // Heading tape and a fixed flight-path marker between the two displays.
  g.textAlign = 'center';
  g.font = '9px monospace';
  g.fillStyle = '#efc28a';
  for (let i = -15; i <= 15; i++) {
    const x = i * 6.5;
    plateLine(g, x, 14, x, i % 5 ? 19 : 24, '#c6a37b');
    if (i % 5 === 0) g.fillText(String((360 + i * 2) % 360).padStart(3, '0'), x, 36);
  }
  facet(g, [[-4, 7], [4, 7], [0, 14]], '#ffd498');
  for (const side of [-1, 1]) {
    plateLine(g, side * 97, 65, side * 26, 65, '#a07851');
    plateLine(g, side * 26, 65, side * 26, 71, '#a07851');
    plateLine(g, side * 17, 65, side * 6, 65, '#efc28a', 1.6);
  }
  plateLine(g, 0, 50, 0, 59, '#efc28a', 1.6);
  g.beginPath(); g.arc(0, 65, 6, 0, Math.PI * 2); g.stroke();
  codaGlow(g, 0, 65, 52, '#ffb76730');
  for (const x of [-137, 137]) dial(g, x, 30, 18);
  g.restore();
  g.globalCompositeOperation = 'lighter';
  codaGlow(g, .118 * w, .825 * h, 200 * s, '#ff812635', '#ff7b3115');
  codaGlow(g, .884 * w, .825 * h, 200 * s, '#90cfff23', '#91d8ff0c');
  g.globalCompositeOperation = 'source-over';
}

export function drawVaultBackdrop(canvas, sprites) {
  const still = beginStill(canvas);
  if (!still) return;
  const { g, w, h } = still;
  const rand = mulberry32(793);
  const s = Math.min(h / 880, w / 1440);
  paintStardust(g, w, h, 793, .49, .39);
  g.fillStyle = alloy(g, 0, 0, 0, h, '#01030987', '#01040968', '#010208ae');
  g.fillRect(0, 0, w, h);

  // One wingmate flying away from the viewer. Keep it clear of the archive card.
  const margin = (w - 820) * .5;
  const narrow = margin < 140 * s;
  const shipScale = narrow ? Math.min(s * 1.6, h / 2600) : s;
  g.save();
  if (narrow) g.translate(Math.max(.43 * w, 155 + shipScale * 95), .034 * h);
  else g.translate(Math.min(.189 * w, margin * .68), .47 * h);
  g.rotate(narrow ? -.16 : -.41);
  g.scale(shipScale, shipScale);
  g.drawImage(plateHull(sprites[0].normal, 0), -53, -25, 106, 50);
  g.globalCompositeOperation = 'lighter';
  for (const y of [-6.25, 6.25]) {
    g.save();
    g.translate(-40, y);
    g.rotate(-y * .007);
    g.scale(1, .054);
    g.beginPath(); g.rect(-190, -190, 191, 380); g.clip();
    codaGlow(g, 0, 0, 190, '#8dc4ff96', '#73b7ff41');
    codaGlow(g, 0, 0, 71, '#e5f8ffdd', '#acf1ff54');
    g.restore();
    codaGlow(g, -40, y, 15, '#f1fcff', '#73bfff62');
    gleam(g, -40, y, 16, '#c0deff');
  }
  g.restore();
  flightDeck(g, w, h, s, rand, narrow);
  g.fillStyle = alloy(g, 0, 0, 0, h, '#0102076e', '#01030900', '#02030900', '#00020845');
  g.fillRect(0, 0, w, h);
}
