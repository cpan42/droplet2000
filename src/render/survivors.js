// Both tableaux are drawn entirely in Canvas 2D. Allocate the private textures only
// when the log opens. No game state, battle RNG or external image resources.
export function createSurvivorScene(film) {
  const ctx = film.getContext('2d', { alpha: false });
  const { sin, cos, PI, abs, sqrt, pow, min, max } = Math,
    TAU = PI * 2;
  let c = ctx,
    seed = 43,
    W,
    H,
    unit,
    portrait;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const rnd = (a, b) => a + (b - a) * random();
  const buf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  function stops(g, v) {
    v.forEach((col, i) => g.addColorStop(i / (v.length - 1), col));
    return g;
  }
  function grad(x, y, u, v, ...cl) {
    return stops(c.createLinearGradient(x, y, u, v), cl);
  }
  function paint(d, f, l, w = 1) {
    let p = typeof d === 'string' ? new Path2D(d) : d;
    if (f) {
      c.fillStyle = f;
      c.fill(p);
    }
    if (l) {
      c.strokeStyle = l;
      c.lineWidth = w;
      c.stroke(p);
    }
    return p;
  }
  function line(d, l, w) {
    return paint(d, null, l, w);
  }
  function oval(x, y, a, b, f, l, w) {
    const p = new Path2D();
    p.ellipse(x, y, a, b, 0, 0, TAU);
    return paint(p, f, l, w);
  }
  function dot(x, y, r, f) {
    c.fillStyle = f;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  function halo(x, y, a, b, color) {
    c.save();
    c.translate(x, y);
    c.scale(a, b);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function layer(w, h, fn) {
    const surface = buf(w, h),
      prev = c;
    c = surface.getContext('2d');
    c.lineCap = c.lineJoin = 'round';
    fn();
    c = prev;
    return surface;
  }
  // A seeded, warped density field for dust, light and gaps in the star band.
  const field = Float32Array.from({ length: 65536 }, random);
  function noise(x, y) {
    let i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    let k = (i + j * 256) & 65535;
    return (
      (field[k] * (1 - u) + field[(k + 1) & 65535] * u) * (1 - v) +
      (field[(k + 256) & 65535] * (1 - u) + field[(k + 257) & 65535] * u) * v
    );
  }
  function clouds(x, y) {
    let n = 0,
      a = 0.53;
    for (let i = 0; i < 7; i++) {
      n += noise(x, y) * a;
      let k = 1.72 * x + 1.14 * y;
      y = 1.72 * y - 1.14 * x;
      x = k;
      a *= 0.495;
    }
    return n;
  }
  let sky,
    grain,
    stars = [];
  function universe() {
    seed = 380;
    sky = layer(1500, 960, () => {
      const im = c.createImageData(1500, 960),
        b = im.data;
      for (let j = 0, k = 0; j < 960; j++)
        for (let i = 0; i < 1500; i++, k += 4) {
          const u = i / 155,
            v = j / 155,
            p = clouds(u + 6, v + 18),
            q = clouds(u * 2 + p, v * 2 - p);
          const y = j - 470 + (i - 750) * 0.37 + 70 * sin(i * 0.005) + 190 * (p - 0.52);
          let density = Math.exp(-abs(y) / 88),
            dust = pow(max(0, q * 1.7 - 0.31), 3);
          const heat = max(0, min(1, (p - 0.39) * 4 + (750 - i) * 0.0009));
          const spark = pow(random(), 12) * 24,
            glow = density * (95 * dust + 4 + spark) * (0.2 + p * 1.5);
          const shade = pow(p, 3) * 18 + random() * 2;
          b[k] = 2 + shade * 0.55 + glow * (0.45 + 0.85 * heat);
          b[k + 1] = 5 + shade + glow * (0.89 + 0.08 * heat);
          b[k + 2] = 10 + shade * 1.31 + glow * (1.08 - 0.5 * heat);
          b[k + 3] = 255;
        }
      c.putImageData(im, 0, 0);
      for (let i = 0; i < 26000; i++) {
        let x = rnd(0, 1500),
          y = 470 - (x - 750) * 0.37 - 70 * sin(x * 0.005) + rnd(-255, 255) * random();
        c.globalAlpha = rnd(0.08, 0.68);
        dot(x, y, rnd(0.12, 0.59), i % 3 ? '#d1ecff' : '#ffdbac');
      }
      c.globalAlpha = 1;
    });
    grain = layer(420, 420, () => {
      const im = c.createImageData(420, 420);
      for (let i = 0; i < im.data.length; i += 4) {
        im.data[i] = im.data[i + 1] = im.data[i + 2] = random() > 0.5 ? 255 : 0;
        im.data[i + 3] = random() * 11;
      }
      c.putImageData(im, 0, 0);
    });
    stars = Array.from({ length: 3200 }, () => [
      rnd(-480, 2080),
      rnd(-820, 1730),
      0.18 + pow(random(), 7) * 1.3,
      rnd(0, 6),
    ]);
  }
  function space(t, near) {
    c.fillStyle = '#02070e';
    c.fillRect(-900, -1550, 3500, 4100);
    c.globalAlpha = near ? 0.34 : 0.95;
    c.drawImage(sky, -520 - 8 * sin(t * 0.02), near ? -335 : -512, 2550, 1632);
    for (const [x, y, r, p] of stars) {
      c.globalAlpha = (near ? 0.45 : 0.55) + 0.22 * sin(t * 0.7 + p);
      const dx = x - 6 * r * sin(0.018 * t);
      dot(dx, y, r, p < 2 ? '#ffdfb8' : '#d1eaff');
      if (r > 1.37) {
        halo(dx, y, 6, 6, '#b9e3ff55');
        halo(dx, y, 10, 0.55, '#ecffffa8');
      }
    }
    c.globalAlpha = 1;
  }
  function flare(x, y, r, hot) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const col = hot ? '#ff8846' : '#379eff';
    halo(x, y, r * 8, r * 7, col + '12');
    halo(x, y, r * 3, r * 3, col + '24');
    halo(x, y, r, r, col + '86');
    halo(x, y, r * 0.4, r * 0.4, hot ? '#ffd39e' : '#a5eeff');
    halo(x, y, r * 5, r * 0.045, hot ? '#ffc9919a' : '#82c7ffb8');
    halo(x, y, r * 0.02, r * 2, '#ffffff8c');
    dot(x, y, r * 0.1, '#fffdf3');
    c.restore();
  }

  // Thin, edge-lit facets, inset radiators and two offset drive banks.
  function cruiser(side) {
    return layer(1080, 300, () => {
      seed = 295 + side;
      c.translate(80, 150);
      let hull = paint(
        'M-18 -48 L24 -63 179 -65 264 -59 319 -61 558 -41 621 -36 788 -29 949 -6 961 -2 942 3 706 21 520 26 360 41 229 45 173 54 28 51 -11 39Z',
        grad(0, -65, 8, 66, '#afaf9f', '#384651', '#111a26', '#060b11', '#142131'),
      );
      c.save();
      c.clip(hull);
      paint('M-10 -54L360 -60 1000 -3 578 -24 192 -35Z', grad(0, -60, 960, 0, '#677587', '#8d8774', '#eed1a1'));
      paint('M0 -30L950 -3 181 -5 0 3Z', '#192831');
      paint('M30 39L551 15 963 -3 436 36Z', '#0b1119');
      for (let i = 0; i < 1100; i++) {
        const x = rnd(0, 960),
          y = rnd(-65, 55),
          h = rnd(1, 8),
          w = rnd(3, 55);
        c.globalAlpha = rnd(0.04, 0.47);
        c.fillStyle = random() < 0.54 ? '#02070e' : y < -22 ? '#ddd2bd' : '#4c6271';
        c.fillRect(x, y, w, h);
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 31; i++) {
        const x = rnd(0, 810);
        line('M' + x + ' -75l-10 69 11 62', '#000812af', rnd(1, 3));
      }
      c.restore();
      for (let i = 0; i < 32; i++) {
        const x = rnd(6, 500),
          y = -64 + max(0, x - 190) * 0.064,
          h = random() * 13,
          w = rnd(5, 32);
        c.fillStyle = '#1e2b33';
        c.fillRect(x, y - h, w, h + 6);
        c.fillStyle = '#d1bd9d';
        c.fillRect(x, y - h, w, 1.6);
        if (i % 5 === 0) line('M' + x + ' ' + (y - h) + 'v-18', '#938579', 1.4);
      }
      for (let i = 0; i < 9; i++) {
        c.save();
        c.translate(25 + 69 * i, -35 + 2.9 * i);
        c.scale(1, 1 - 0.055 * i);
        paint('M0 0L60 0 63 18 59 58 4 61 -2 28Z', '#0d1721', '#3f525c', 1.6);
        for (let j = 0; j < 10; j++) line('M' + (4 + j * 5) + ' 5l-1 22 3 26', '#263541', 2.1);
        line('M0 0L60 0', '#9e9990', 1.8);
        for (let j = 0; j < 7; j++) if (random() > 0.3) dot(5 + j * 8, 47, 1.4, j % 2 ? '#ffd89b' : '#9bcfeb');
        c.restore();
      }
      paint(
        'M-8 -18L275 -14 367 -10 408 -12 728 -7 957 -2 501 4 294 11 -2 13Z',
        grad(0, -15, 0, 14, '#556475', '#202f40', '#070e13'),
      );
      line('M49 -18L271 -15 372 -11 450 -12 917 -3', '#e7c38c', 1.4);
      line('M314 -61L582 -40 790 -29 950 -6', '#ffe4bc', 2.4);
      line('M356 41L521 26 701 21 933 2', '#547387', 1.6);
      for (let i = 0; i < 92; i++) {
        let x = rnd(5, 773);
        c.fillStyle = i % 3 ? '#e1cb9b' : '#8cdffe';
        c.fillRect(x, -7 + x / 230, rnd(1, 6), 1.5);
      }
      if (side) {
        paint('M70 -36L-82 -100 -15 -104 222 -40Z', grad(-38, -96, 97, -41, '#727566', '#23313e', '#111922'));
        line('M-15 -104L222 -40', '#ceb68f', 2);
        paint('M86 21L-52 83 29 76 298 16Z', '#0a131c', '#394857', 1.5);
      }
      for (let y of [-39, 4, 33]) {
        c.save();
        c.translate(0, y);
        paint(
          'M-51 -9L-18 -12 20 -12 49 -6 49 9 -50 10Z',
          grad(0, -12, 0, 10, '#b1a380', '#2c3944', '#09111d', '#26384a'),
        );
        for (let j = 0; j < 7; j++) line('M' + (j * 9 - 42) + ' -9v19', '#000916', 2.5);
        line('M-50 -8V9', '#b2e8ff', 5);
        c.restore();
      }
    });
  }
  let fleet;
  function ship(x, y, size, a, t, type) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(size, size);
    const pulse = 1 + 0.045 * sin(t * 3) + 0.03 * sin(t * 5.3);
    c.globalCompositeOperation = 'lighter';
    for (let y of [-39, 4, 33]) {
      c.save();
      c.translate(-51, y);
      const length = 2100 + 240 * sin(t * 0.33 + y);
      const plume = grad(-length, 0, 0, 0, '#3464b000', '#306eac11', '#5cbbff52', '#6cd9ffc8');
      paint('M0 -7 Q-110 -7 -320 -4 L-' + length + ' 0 -300 4 Q-120 9 0 7Z', plume);
      line('M0 0H-' + length, grad(-length, 0, 0, 0, '#347fc800', '#6ac6ff65', '#c6faff'), 2.1);
      halo(-86, 0, 222, 16 * pulse, '#4fbbffb8');
      c.restore();
    }
    c.globalCompositeOperation = 'source-over';
    c.drawImage(fleet[type], -80, -150);
    for (let y of [-39, 4, 33]) flare(-52, y, pulse * 49, false);
    halo(-47, 4, 168, 119, '#4aacff59');
    halo(-52, 0, 6, 73, '#adfaffb6');
    if (type) halo(-23, -102, 12, 12, '#ff875f');
    c.restore();
  }
  function voyage(t) {
    space(t, false);
    const k = portrait ? 0.7 : 1;
    const sx = portrait ? 455 : 249,
      sy = portrait ? 755 : 464;
    const r = 5 + 3 * Math.exp(-0.029 * t);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.58;
    halo(sx, sy, 4.4 * r, 4.4 * r, '#f78c3525');
    halo(sx, sy, r * 1.35, r * 1.35, '#ffbc5991');
    halo(sx, sy, r * 2.4, 0.62, '#ffcf8c79');
    halo(sx, sy, 0.55, r * 2, '#fac48968');
    dot(sx, sy, r * 0.23, '#ffe6a9');
    c.restore();
    c.save();
    c.translate(800, 421);
    c.scale(k, k);
    const course = 1 - Math.exp(-t * 0.029),
      dx = 156 * course;
    ship(266 + 0.42 * dx, -140 - 0.15 * dx, 0.204 - 0.024 * course, -0.243, t, 0);
    ship(-361 + dx, 110 - 0.26 * dx, 0.553 - 0.098 * course, -0.25, t, 1);
    c.restore();
  }
  function hull() {
    seed = 86;
    c.fillStyle = grad(-200, 340, 680, 260, '#04080e', '#101b24', '#08121a', '#14222c');
    c.fillRect(-440, -490, 2440, 1910);
    // Clean modular composite bulkhead cladding (no exposed pipes or rivets)
    c.save();
    c.transform(1, 0, -0.1, 1, 0, 0);
    for (let i = 0; i < 6; i++) {
      const x = -200 + i * 164;
      c.fillStyle = grad(x, 0, x + 160, 0, '#091119', '#162430', '#0f1a24', '#081017');
      c.fillRect(x, -460, 160, 1780);
      line('M' + x + ' -460v1780', '#03080e', 2.8);
      line('M' + (x + 2) + ' -460v1780', '#7ca4b828', 0.9);
    }
    for (let y of [-10, 310, 680]) {
      line('M-220 ' + y + 'h1040', '#03080e', 2.6);
      line('M-220 ' + (y + 2) + 'h1040', '#7da6ba22', 0.9);
    }
    c.restore();
    // Flush quartz-covered Deep-Sea fluid conduit channel (sealed luminous hydraulic rails)
    c.save();
    c.translate(148, 326);
    c.rotate(-0.115);
    paint('M-98 -310H46V590H-98Z', '#070f17', '#273c4d', 1.6);
    paint('M-84 -296H32V576H-84Z', '#040a10');
    for (let i = 0; i < 3; i++) {
      const cx = -60 + i * 34;
      line('M' + cx + ' -280V560', '#0d222e', 13);
      line('M' + cx + ' -280V560', i === 1 ? '#57b8cf66' : '#3a849955', 6.5);
      line('M' + (cx - 1.5) + ' -280V560', '#b8f0ff88', 1.4);
      for (let k = -220; k < 500; k += 58) {
        c.fillStyle = i === 1 ? '#8ae4f548' : '#58b4c830';
        c.fillRect(cx - 3, k, 6, 22);
      }
    }
    halo(-26, 120, 110, 340, '#3ca0b822');
    paint('M-84 -296H32V576H-84Z', grad(-84, -100, 32, 220, '#8ad8ec14', '#ffffff04', '#4aa8bd10'), '#466a7d55', 1.0);
    for (let y of [-110, 140, 370]) {
      paint('M-94 ' + y + 'H42V' + (y + 14) + 'H-94Z', grad(0, y, 0, y + 14, '#2a3d4e', '#13202b', '#0b141c'), '#050b11', 1.2);
      line('M-92 ' + (y + 2) + 'H40', '#96b9cc44', 0.8);
    }
    // Integrated flush glass telemetry panel beside the fluid conduit
    paint('M62 20H202V162H62Z', '#060d15eb', '#3c5b6e88', 1.2);
    c.font = '8.5px monospace';
    c.fillStyle = '#9cd0de';
    c.fillText('DEEP SEA  /  04', 74, 42);
    c.font = '7px monospace';
    c.fillStyle = '#d3ba8cbb';
    c.fillText('HYDRAULIC  120G', 74, 57);
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i < 13 ? '#6ec6da' : '#182c36';
      c.fillRect(74 + i * 7.2, 72, 4.4, 11);
    }
    for (let i = 0; i < 3; i++) {
      const lx = 86 + i * 40;
      dot(lx, 112, 3.3, i === 0 ? '#f6ba68' : '#5bc4db');
      halo(lx, 112, 13, 13, i === 0 ? '#ff9f4338' : '#5bc4db28');
    }
    c.font = '6.5px monospace';
    c.fillStyle = '#7ea3b5aa';
    c.fillText('AF-1041 · NOMINAL', 74, 142);
    c.restore();
    // Sleek recessed dual-tone linear ceiling cove light
    c.save();
    c.translate(168, 92);
    c.rotate(-0.96);
    paint('M-125 -14H235V14H-125Z', '#091119', '#2b3e4f', 1.3);
    paint('M-112 -3.5H222V3.5H-112Z', grad(-112, 0, 222, 0, '#72d4ea22', '#ffcf86', '#ffe9c2', '#82dff2', '#72d4ea22'));
    halo(55, 0, 220, 44, '#ff9c4238');
    halo(55, 0, 270, 92, '#4ab8cf22');
    c.restore();
  }
  function cabinWall() {
    return layer(2400, 1860, () => {
      c.translate(400, 480);
      hull();
      seed = 65;
      c.save();
      c.translate(1020, 359);
      c.scale(0.96, 0.965);
      const metal = grad(-511, -280, 464, 413, '#08121a', '#213342', '#425b6d', '#14232f', '#2a3d4d', '#0d1721', '#061018');
      for (let [r, w, col] of [
        [656, 126, '#040910'],
        [650, 68, metal],
        [612, 16, '#08111a'],
        [578, 50, '#13202c'],
        [546, 10, '#040910'],
        [528, 24, metal],
        [512, 6, '#050b12'],
        [505, 8, '#1e3545'],
        [499, 2.2, '#8cd6e6'],
      ])
        oval(0, 0, r, r, null, col, w);
      oval(0, 0, 513, 513, null, '#63cde042', 1.4);
      for (let r of [544, 608, 666]) {
        oval(0, 0, r, r, null, '#03080db0', 1.6);
        oval(0, 0, r + 1.5, r + 1.5, null, '#8bc2d438', 0.9);
      }
      for (let i = 0; i < 72; i++) {
        c.rotate(TAU / 72);
        if (i % 6 === 0) {
          line('M544 0h64', '#040910', 2.4);
          line('M546 2h60', '#7bb8cc44', 0.8);
          paint('M620 -12H642V12H620Z', '#0b1520', '#48738a77', 1.0);
        } else if (i % 2 === 0) {
          line('M517 0h7', '#7ad0e344', 0.9);
        }
        if ([5, 11, 44, 56, 65].includes(i)) {
          paint('M523 -36H533V36H523Z', '#07121b', '#38586b', 0.9);
          paint('M526.5 -29H529.5V29H526.5Z', i % 2 ? '#ffd494' : '#8ce8ff');
          halo(528, 0, 26, 56, i % 2 ? '#ff9d4058' : '#58d2eb44');
        }
      }
      c.globalCompositeOperation = 'destination-out';
      dot(0, 0, 497, 'black');
      c.globalCompositeOperation = 'source-over';
      // The thick inner bevel reflects the cabin lights on the inner pane.
      const glass = c.createRadialGradient(0, 0, 375, 0, 0, 498);
      glass.addColorStop(0, '#19383c00');
      glass.addColorStop(0.83, '#21373b28');
      glass.addColorStop(0.98, '#010915a6');
      glass.addColorStop(1, '#296e7861');
      dot(0, 0, 498, glass);
      for (let i = 0; i < 1200; i++) {
        const a = rnd(0, TAU),
          r = 498 - 115 * random() ** 3;
        dot(r * cos(a), r * sin(a), rnd(0.18, 1.15), '#8cbabd24');
      }
      c.restore();
      glaze(239, 85, 370, 87, -0.96, '#ff9a382e');
      glaze(312, 323, 280, 481, 0, '#02090f68');
      glaze(948, 856, 925, 215, -0.08, '#01040aa8');
      const m = c.getImageData(0, 0, 2400, 1860),
        d = m.data;
      for (let j = 0, k = 0; j < 1860; j++)
        for (let i = 0; i < 2400; i++, k += 4) {
          if (!d[k + 3]) continue;
          const f =
            (random() - 0.5) * 9 +
            (noise(i * 0.016, j * 0.016) - 0.5) * 8 +
            (noise(i * 0.11, j * 0.11) - 0.5) * 5;
          for (let a = k; a < k + 3; a++) d[a] += f * min(0.85, d[a] * 0.014);
        }
      c.putImageData(m, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = stops(c.createLinearGradient(0, -480, 0, 1380), ['#0000', '#000', '#000', '#000', '#0000']);
      c.fillRect(-400, -480, 2400, 1860);
    });
  }

  // The foreshortened suit is built from overlapping limbs, joint seals and stitched panels.
  const cold = '#b7e6de89',
    shadow = '#060f16d8',
    spec = '#96a9a5a1',
    copper = '#c19762';
  function glaze(x, y, w, h, angle, tint) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, tint);
    g.addColorStop(
      0.46,
      tint.slice(0, 7) +
        Math.round(parseInt(tint.slice(7), 16) * 0.57)
          .toString(16)
          .padStart(2, '0'),
    );
    g.addColorStop(1, tint.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function pilot() {
    seed = 97;
    // Sleek shipboard Deep-Sea cabin uniform (tailored deep navy-slate knit with pale brass officer trim)
    const suit = (x, y, u, v) => grad(x, y, u, v, '#08101a', '#162333', '#273a4e', '#485f75');
    const trim = '#d3ba8c';
    function seam(d, w = 1.6) {
      line(d, '#030911b0', w + 1.8);
      line(d, '#7f99ad66', w * 0.55);
    }
    function leg(far) {
      c.save();
      if (far) {
        c.translate(55, -79);
        c.rotate(0.066);
      }
      // Soft shipboard cabin shoe / neoprene deck bootie & tailored trouser calf
      paint(
        'M602 729Q616 708 658 729L705 782Q715 796 762 806C789 815 783 838 770 845L710 842 622 810 572 794 567 772Z',
        grad(660, 818, 695, 745, '#070e17', '#172230', '#2d3c4b'),
        '#050b12b8',
        2,
      );
      // Slim flexible deck sole (no chunky EVA lug tread)
      paint('M566 783L712 835 776 838 774 848 710 849 616 815 570 805 562 793Z', '#050b12', '#263544', 1.2);
      line('M660 732L702 782Q709 795 756 806', '#85a6b858', 1.4);
      seam('M615 724L660 781', 1.1);
      // Fitted trouser calf (smooth fabric, no corrugated bellows or heavy shin armor)
      paint(
        'M695 458Q735 426 784 448C845 476 824 538 789 582L718 682 673 749Q628 761 588 717L627 640 673 531Z',
        suit(655, 539, 806, 610),
        '#050c15c0',
        2.2,
      );
      // Clean ankle cuff band
      paint('M588 712Q629 748 674 739L666 753Q622 762 582 724Z', '#101b28', '#3e556b88', 1.2);
      line('M592 715Q630 747 671 740', trim + '7a', 1.1);
      seam('M695 628L762 536', 1.2);
      line('M786 452Q834 470 825 513L806 551', cold, 1.9);
      line('M784 587L732 673 711 698', '#8eb0c255', 1.4);
      // Tailored trouser thigh & bent knee (smooth hip blend, no boxy flap)
      paint(
        'M412 566Q460 550 516 540Q578 530 640 479L706 436C737 416 778 424 794 466Q808 497 773 534L700 610 588 684C545 713 452 682 416 630Q399 596 412 566Z',
        suit(585, 667, 533, 489),
        '#050c15a8',
        1.8,
      );
      seam('M526 566Q602 528 672 480', 1.1);
      line('M544 574Q622 536 690 486', trim + '50', 1.2);
      line('M633 486L705 436Q761 405 793 458', cold, 2.2);
      line('M705 439Q762 413 782 453', '#c4f9ef80', 1.1);
      if (far) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = '#03111c88';
        c.fillRect(380, 375, 550, 580);
      }
      c.restore();
    }
    leg(true);
    // Fitted indoor torso & slender feminine chest/waist
    paint(
      'M467 303Q501 340 572 350L608 429Q618 449 591 506L566 564 494 646 400 582 414 429Z',
      suit(418, 477, 606, 421),
      '#050c15b0',
      1.9,
    );
    line('M571 353Q589 404 607 424', cold, 2.0);
    // Slender, fitted feminine back-to-waist-to-hip S-curve (tightened ~30px inward, no bulky jacket hump)
    paint(
      'M460 320C440 330 424 348 416 394Q408 446 396 494C380 562 406 634 470 668L546 626 520 531 548 418 527 362Z',
      suit(396, 444, 552, 474),
      '#050c15b8',
      1.9,
    );
    seam('M430 398Q398 534 446 604M426 564L474 586', 1.0);
    // Subtle fitted waist contour highlight & seam (follows slender waist inward)
    line('M406 544Q446 576 502 580', '#060e1799', 2.0);
    line('M408 543Q446 574 501 578', trim + '50', 0.95);
    // Trim standing mandarin collar hugging the neck smoothly
    paint('M444 328L457 301Q500 331 569 340L574 360Q499 350 444 328Z', grad(488, 354, 510, 302, '#0b1522', '#1d2f44', '#354b62'), '#060e18c0', 1.7);
    line('M457 303Q498 332 569 341', trim, 1.85);
    line('M450 315Q501 343 571 350', '#07101a90', 1.4);
    // Subtle front zip/placket line with brass collar clasp
    line('M554 361Q576 405 584 455', trim + '5c', 1.25);
    dot(561, 349, 2.2, trim);
    leg(false);
    // Smooth continuous hip & lower-back drape blending torso into bent thigh (erases sharp hip box corner)
    paint(
      'M404 510Q392 558 412 612Q432 652 478 672Q506 664 524 636Q464 606 438 548Z',
      grad(396, 598, 496, 556, '#0a1420', '#172536', '#26384c'),
    );
    // Delicate fitted uniform sleeve wrapping cleanly to bare wrist
    paint(
      'M434 396C442 350 516 348 538 392L555 470 577 506C623 511 676 492 734 481L752 536Q656 579 560 587C513 592 492 548 468 496L438 441Z',
      suit(538, 547, 610, 389),
      '#050c15c0',
      2.0,
    );
    // Slim upper shoulder cap & natural sleeve drape
    paint(
      'M441 384Q472 350 518 371Q548 386 540 440L472 464 440 434Z',
      grad(442, 420, 526, 362, '#0d1927', '#213448', '#4d657c'),
      '#06101a66',
      1.3,
    );
    line('M440 384Q468 351 515 370Q538 379 542 406', '#d8e8ec5c', 1.5);
    seam('M458 460L526 437 533 408', 1.0);
    // === Original Asian Fleet Shoulder Emblem (玄铁重戟 + 轨道弧 + 北极星) ===
    c.save();
    c.translate(481, 399);
    c.rotate(-0.31);
    const shield = 'M0 -24L21 -16V4Q21 19 0 25Q-21 19 -21 4V-16Z';
    paint(shield, grad(-16, 18, 18, -22, '#08121d', '#15273a', '#243c54'), '#071018', 2.2);
    paint(shield, null, trim, 1.5);
    c.setLineDash([1.4, 1.3]);
    line('M0 -21.2L18.2 -14V3.5Q18.2 16.5 0 22Q-18.2 16.5 -18.2 3.5V-14Z', '#f3dfb578', 0.65);
    c.setLineDash([]);
    // Planetary horizon orbital arc
    line('M-14.5 7.5Q0 -1.5 14.5 7.5', '#cfa96c9e', 1.5);
    line('M-11 11.5Q0 5.5 11 11.5', '#8fb6cca0', 0.9);
    // Twin-pronged Asian Fleet halberd-cruiser silhouette (玄铁重戟)
    paint('M0 -15L4 -4 8.5 3 5.2 4.5 3.6 -0.5 2.4 13.5 0 11 -2.4 13.5 -3.6 -0.5 -5.2 4.5 -8.5 3 -4 -4Z', grad(0, -15, 0, 14, '#fff2cf', '#dec18c', '#9d8254'));
    // Center ice-white spine & guiding star at apex
    line('M0 -13.5V8.5', '#e4f7ff', 1.15);
    paint('M0 -20.5L1.3 -17.3 4.5 -16 1.3 -14.7 0 -11.5 -1.3 -14.7 -4.5 -16 -1.3 -17.3Z', '#fff4d4');
    dot(-10, -8, 1, '#e6cf9c');
    dot(10, -8, 1, '#e6cf9c');
    // Subtle embroidered thread sheen
    for (let i = -18; i < 20; i += 2.2) line('M-17 ' + i + 'h34', '#050a1033', 0.45);
    // Clean stacked rocker tabs: BRONZE AGE + crew name tape Wenli. F
    paint('M-26 27H26V37H-26Z', '#0c1622', trim + '99', 0.8);
    c.font = 'bold 6px monospace';
    c.textAlign = 'center';
    c.fillStyle = '#e2cfa7';
    c.fillText('BRONZE AGE', 0, 34);
    paint('M-24 39.5H24V49.5H-24Z', '#0b141f', '#89a3b588', 0.75);
    c.fillStyle = '#ede6d8';
    c.fillText('Wenli. F', 0, 46.5);
    c.restore();
    // Subtle hull-number chest stencil along the tailored placket: AF-1041
    c.save();
    c.translate(557, 404);
    c.rotate(0.28);
    c.font = 'bold 6.2px monospace';
    c.fillStyle = '#d3ba8cb8';
    c.fillText('AF-1041', -14, 0);
    c.restore();
    // Tailored forearm seam & fitted officer cuff (no armored forearm plate)
    seam('M588 516L718 489M606 566L726 538', 1.0);
    line('M590 508L724 482', '#a8dfda5e', 1.5);
    // Bare human hand & relaxed fingers gently cradling her knee (sculptural warm skin + soft wrist shadow)
    const handPath =
      'M738 484Q782 456 809 475L842 500Q848 511 838 513L822 503L840 524Q842 533 833 535L818 521 830 540Q832 547 824 548L811 535 816 549Q811 557 804 548L786 528 754 535Z';
    const hp = paint(
      handPath,
      grad(755, 542, 822, 466, '#5c3631', '#9c6658', '#cd9882', '#e8c1aa'),
      '#3a212088',
      1.35,
    );
    c.save();
    c.clip(hp);
    glaze(752, 512, 22, 34, -0.25, '#2b181970'); // soft shadow cast by cuff onto wrist
    glaze(786, 486, 30, 17, -0.26, '#ffe4ca66'); // top hand highlight
    glaze(813, 518, 25, 19, 0.55, '#82463d58'); // knuckle & finger valley warmth
    glaze(822, 496, 18, 12, 0.4, '#b8ece644'); // cool deep-sea bounce along fingers
    line('M790 496L820 520M802 486L825 504M779 508L811 534', '#58302aa8', 1.05);
    c.restore();
    line('M749 479Q783 457 809 476L841 500', '#c8f1eca8', 1.3);
    // Sleek dark cuff layered cleanly OVER the wrist with pale brass officer rank ring + subtle vital-sign LED
    paint('M714 481L737 476 756 537 734 545Z', grad(724, 540, 742, 478, '#0b1521', '#1c2d40', '#2c4156'), '#08111ab0', 1.4);
    line('M722 481L741 540', trim, 2.0);
    dot(732, 496, 1.5, '#ffcb7a');
    // Soft cloth occlusion & gentle fabric creases (indoors knit feel, not heavy armored folds)
    c.save();
    c.globalCompositeOperation = 'source-atop';
    for (const d of [
      [562, 638, 187, 67, -0.46],
      [783, 568, 56, 28, 0.42],
      [422, 444, 34, 148, 0.2],
      [482, 356, 90, 18, 0.22],
      [543, 484, 54, 20, 1.19],
      [718, 511, 56, 13, 1.28],
      [626, 588, 128, 18, -0.22],
      [478, 626, 102, 54, 0.12],
      [644, 717, 70, 32, 0.58],
    ])
      glaze(...d, '#020712b0');
    for (const [x, y, r, h, a] of [
      [414, 557, 70, 18, 0.3],
      [441, 570, 44, 17, -0.6],
      [495, 643, 74, 15, -0.6],
      [553, 619, 52, 11, -0.6],
      [531, 576, 40, 11, 0.49],
      [567, 576, 36, 17, -1.35],
      [736, 450, 40, 8, 0.48],
      [740, 650, 40, 13, -1.3],
      [673, 577, 46, 8, -0.8],
      [459, 365, 36, 6, -0.3],
      [589, 419, 34, 8, 0.9],
      [490, 455, 35, 10, -0.21],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      glaze(0, 1, r, h, 0, '#040a1496');
      glaze(3, -h * 0.46, r * 0.85, h * 0.46, 0.015, '#9ab2c71f');
      c.restore();
    }
    // Fine indoor knit weave micro-texture (skipping bare hand zone x > 742)
    for (let i = 0; i < 850; i++) {
      const x = rnd(355, 740),
        y = rnd(345, 790);
      line('M' + x + ' ' + y + 'l' + rnd(0.4, 2.6) + ' -0.8', i % 3 ? '#040a1460' : '#b7cee022', 0.4);
    }
    c.restore();
  }
  function cloth() {
    // Diffuse, woven highlights are baked once into the suit, with finer grain on skin.
    const m = c.getImageData(510, 182, 1070, 1400),
      b = m.data;
    for (let j = 0, k = 0; j < m.height; j++)
      for (let i = 0; i < m.width; i++, k += 4) {
        if (!b[k + 3]) continue;
        const y = (j + 182) / 1.8,
          x = (i + 510) / 1.8;
        const skin = y < 310 || (y < 338 && x > 573) || (x > 742 && y > 455 && y < 562);
        const n = skin
          ? (random() - 0.5) * 6
          : (random() - 0.5) * 17 +
            sin(0.9 * j - 1.65 * i) * 2.5 +
            sin(1.9 * j + 0.87 * i) * 2 +
            (noise(x * 0.045, y * 0.035) - 0.5) * 21 +
            (noise(x * 0.18, y * 0.09) - 0.5) * 9;
        const f = min(1, (b[k + 1] + 6) * 0.013);
        for (let a = k; a < k + 3; a++) b[a] += n * f;
      }
    c.putImageData(m, 510, 182);
  }
  const P = {
    x: 406,
    y: 136,
    s: 0.455,
    eye: [472, 229, 1.14, 0.12],
    brow: [471, 181, 1.18, 0.1],
    nose: [510, 306, 0.87],
    lip: [482, 348, 1.2, 0.02],
    neck: [384, 397],
    outline:
      'M295 100 C377 25 484 19 506 139 C512 157 512 177 513.5 189 C515 199 509 203 507 219 C504 233 509 242 518 258 C525 271 535 287 532.7 298 C531 308 518 309 506 312 C497 315 501 325 504 334 C507 344 501 345 493.5 347 C489 349 496 352 496 358 C496 367 485 368.6 481.5 374.6 C476 385 486 400 474.5 411 C458 426 428 412 401 402 C393 399 389 398 384 397',
    cheek: [427, 277, 1.13],
    jaw: [381, 379, 0.44],
    chin: [457, 391],
    temple: [375, 201],
  };
  function localFrame(coords, fn) {
    const [x, y, s = 1, a = 0] = coords;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    fn();
    c.restore();
  }
  function face(angle) {
    const g = glaze;
    c.save();
    c.translate(P.x, P.y);
    c.scale(P.s, P.s);
    function local(x, y) {
      return [
        (576 + (x - 576) * cos(angle) + (y - 242) * sin(angle) - P.x) / P.s,
        (242 - (x - 576) * sin(angle) + (y - 242) * cos(angle) - P.y) / P.s,
      ].join(' ');
    }
    const [nx, ny] = P.neck;
    const edge = paint(
      P.outline +
        ' C' +
        (nx - 23) +
        ' ' +
        (ny - 3) +
        ' ' +
        local(558, 329) +
        ' ' +
        local(566, 349) +
        ' L' +
        local(485, 335) +
        ' Q' +
        local(500, 314) +
        ' ' +
        '195 257' +
        'Z',
      grad(
        P.temple[0] - 48,
        P.cheek[1] + 70,
        P.nose[0] + 17,
        P.eye[1] - 14,
        '#3b2a2b',
        '#8b5b4e',
        '#c2917e',
        '#e4c0aa',
        '#f2d8bb',
      ),
    );
    c.clip(edge);
    const [mx, my] = P.cheek,
      [cx, cy] = P.chin,
      [hx, hy] = P.temple,
      [jx, jy, ja] = P.jaw;
    // A broad continuous shadow joins the jaw to the neck.
    g(nx - 50, ny + 50, 127, 102, 0, '#432b3044');
    g(nx - 8, ny + 9, 74, 35, 0.18, '#6a403541');
    g(nx - 64, ny + 43, 64, 97, -0.32, '#cf947a8e');
    g(nx - 26, ny + 48, 56, 43, -0.6, '#d295737e');
    g(jx, jy + 6, 119, 63, ja, '#693d3649');
    g(jx + 3, jy + 11, 90, 32, ja, '#5d373131');
    g(hx - 64, hy + 46, 84, 185, -0.09, '#20181d96');
    g(hx - 22, hy - 6, 59, 126, 0.24, '#4520279c');
    g(hx + 49, hy - 35, 122, 54, -0.38, '#3c2122ad');
    g(hx + 114, hy - 42, 58, 55, 0, '#c98c7477');
    g(mx - 38, my + 42, 93, 116, -0.19, '#9f61494a');
    g(mx + 4, my + 8, 80, 78, 0.31, '#efb398a5');
    g(mx + 4, my - 5, 58, 38, -0.3, '#ffe3c789');
    g(mx - 13, my + 24, 53, 34, 0.28, '#cf665c57');
    g(mx - 15, my + 72, 77, 25, 0.53, '#b16d584f');
    g(mx + 9, my + 58, 59, 40, 0.31, '#f5b48a5b');
    g(cx - 10, cy - 1, 50, 29, 0.03, '#dfaa8b96');
    g(cx + 10, cy - 6, 31, 22, -0.18, '#fff1d153');
    g(cx - 5, cy + 25, 58, 14, 0.06, '#91645958');
    g(jx - 7, jy - 6, 90, 80, 0.2, '#e1a17f4c');
    g(cx - 15, cy + 12, 49, 24, 0.18, '#ac756360');
    for (let i = 0; i < 1300; i++) {
      const x = rnd(mx - 49, mx + 40),
        y = rnd(my - 14, my + 48);
      dot(x, y, rnd(0.12, 0.65), i % 3 ? '#8b49361a' : '#ffe2c729');
    }
    // Shape the orbit in the reference frame, closing the eye for sleep.
    localFrame(P.brow, () => {
      g(2, -20, 56, 28, 0, '#f8d6b86a');
      g(-4, 1, 45, 13, -0.07, '#45252193');
      g(0, 1, 28, 7, 0, '#39202293');
      g(0, 9, 36, 6, 0, '#fcc5a580');
      for (let i = 0; i < 380; i++) {
        const u = random(),
          x = -31 + u * 60,
          y = 4 - 7 * sin(u * PI) + rnd(-2.7, 2.9) * Math.sqrt(u);
        line(
          'M' + x + ' ' + y + 'q-6 ' + -3 * u + ' ' + (-10 + u * 7) + ' ' + (5 - 10 * u),
          i % 3 ? '#2616155c' : '#37201b80',
          rnd(0.22, 0.9),
        );
      }
    });
    localFrame(P.eye, () => {
      g(-1, -7, 55, 28, 0.07, '#713e36b6');
      g(25, -8, 14, 23, -0.1, '#7038368c');
      g(-9, -1, 42, 15, 0.06, '#5a302873');
      g(3, 2, 25, 10, 0.03, '#ffceaecc');
      g(3, 7, 29, 5, 0.05, '#331d22bc');
      g(-4, 13, 35, 13, 0.04, '#a8635270');
      g(4, 14, 23, 4, 0.01, '#ead1b74c');
      g(29, 26, 12, 26, -0.41, '#a56f6061');
      g(3, 20, 28, 3.4, -0.1, '#fff2d040');
      g(36, 0, 8, 25, -0.05, '#fff1c47b');
      line('M-26 0Q-1 -9 21 2', grad(-26, 0, 21, 0, '#36192100', '#72372d82', '#632c2709'), 0.85);
      line('M-29 2 C-19 7 5 9 21 6.1', grad(-29, 0, 21, 0, '#1a101228', '#211419', '#321a19'), 1.7);
      for (let i = 0; i < 106; i++) {
        const u = random(),
          x = -24 + u * 44,
          y = 4.4 + 1.8 * u + 2.15 * sin(PI * u);
        line(
          'M' + x + ' ' + y + 'q-1 2 ' + rnd(-3 + 3 * u, 1 + 3 * u) + ' ' + rnd(2, 6) * (1 - 0.36 * u),
          '#180e17a0',
          rnd(0.18, 0.61),
        );
      }
    });
    localFrame(P.nose, () => {
      g(-8, -36, 17, 38, -0.36, '#ac725b77');
      g(5, -40, 9, 42, -0.49, '#ffdfb78c');
      g(-15, -7, 16, 18, -0.16, '#bd806ea8');
      g(-9, -5, 14, 9, -0.24, '#ffdbc398');
      g(18, -12, 13, 12, -0.36, '#fff1c996');
      g(19, -12, 5, 4, 0, '#fff4ce65');
      g(0, 1, 21, 9, -0.02, '#a45846bc');
      g(4, 3, 16, 4, -0.1, '#70342bb1');
      g(1, -0.2, 8, 2.6, -0.28, '#3c211ee6');
      line('M-5 2Q1 -3.4 8 -1', '#582a23d7', 1.1);
      line('M-16 -13Q-22 -3 -12 2', '#9c5c4757', 0.95);
      g(4, 13, 6, 11, -0.31, '#ffe2b996');
      g(-3, 13, 7, 12, 0.31, '#ab685777');
      g(-24, 6, 6, 23, 0.5, '#92554a2f');
    });
    localFrame(P.lip, () => {
      g(-1, 0, 25, 15, 0, '#ad5654b7');
      g(-15, 0, 5.5, 5.5, 0, '#7136319a');
      g(-0.2, 17, 17, 7, 0, '#733c3280');
      g(-10, -11, 12, 8, 0, '#e5a28460');
      paint(
        'M-18 1C-11 -6 -4 -6 3 -8 Q14 -12 22 -12L22 0 Q9 -1 -18 1',
        grad(-17, 0, 19, 0, '#aa454900', '#994e48', '#ad5952', '#d18476'),
      );
      paint('M-17 0Q-3 1 20 0L16 11 Q-2 17 -17 0', grad(0, 0, 0, 14, '#9e504a', '#d48273', '#c7846c80'));
      line('M-19 1Q-11 0 -3 0T17 -.6', grad(-19, 0, 17, 0, '#732f3700', '#61292a', '#672430', '#ac5556'), 1.8);
      g(3, 7, 11, 3, 0.01, '#ffdec367');
      g(9, -9, 16, 5, -0.14, '#f9cda591');
      g(13, 1, 8, 2, 0.1, '#74313288');
      g(10, 6, 7, 7, 0.12, '#ffdfac43');
    });
    c.restore();
  }
  function cap() {
    // Option B: Streamlined Deep-Sea composite cabin helmet with ear-pod micro-antenna, Asian Fleet crest & AF-1041 stencil
    const cut =
      'Q645 166 643 190 C611 190 582 206 574 233 C571 256 581 268 574 288 Q560 305 538 312 Q522 316 502 311';
    const d = 'M624 146 ' + cut + ' Q460 302 440 262 C414 206 441 148 488 125 C536 102 592 110 624 146Z';
    const p = paint(d, grad(466, 294, 588, 118, '#0c141f', '#1c2c3e', '#344c63', '#5f7a91'), '#070e17', 2.4);
    c.save();
    c.clip(p);
    // Clean sculpted composite shell specular reflection & dark lower bevel
    glaze(560, 122, 116, 56, 0.14, '#b8e3ef4a');
    glaze(548, 136, 76, 16, 0.16, '#e6f9ff34');
    glaze(444, 224, 96, 86, 0.05, '#03080fcc');
    glaze(536, 260, 74, 56, 0.12, '#040a12b8');
    // Sleek futuristic composite contour lines
    line('M466 296Q432 174 580 112', '#070f18c8', 3.2);
    line('M468 295Q435 175 582 113', '#a6cad658', 1.0);
    line('M428 192Q506 164 576 220', '#070f18b0', 2.6);
    line('M429 191Q507 163 577 219', '#d3ba8c78', 1.1);
    // Translucent cyan visor-rail groove along brow
    line('M574 128Q614 140 638 178', '#78d8e858', 2.2);
    c.restore();
    // Padded dark interior liner rim hugging temple & brow
    line('M624 146 ' + cut, '#09111b', 7.5);
    line('M624 146 ' + cut, '#243648', 3.6);
    line('M624 146 ' + cut, '#d3ba8cb0', 1.15);
    // Integrated sleek titanium acoustic pod + swept short micro-antenna
    c.save();
    c.translate(543, 248);
    c.rotate(-0.12);
    // Swept short comms micro-antenna rising cleanly off the rear-top mount of the ear pod
    paint('M-15 -14L-19 -20 -13 -22 -9 -16Z', '#192838', '#7596a8', 0.9);
    line('M-16 -20L-34 -50', '#070e16d0', 3.4);
    line('M-16 -20L-34 -50', grad(-16, -20, -34, -50, '#2c4154', '#8fb2c4', '#dcecf2'), 1.7);
    line('M-18 -23L-20 -26', '#d3ba8c', 2.4);
    dot(-34.5, -51, 2.0, '#c7e8f5');
    dot(-34.5, -51, 1.0, '#fff7dc');
    // Ear pod body
    oval(0, 0, 20, 24, grad(-16, 16, 14, -18, '#0b141f', '#213347', '#48637a'), '#060d15', 1.8);
    oval(0, 0, 14, 17, '#0d1824', '#d3ba8c99', 1.0);
    oval(0, 0, 7.5, 9.5, '#152536', '#7498ad66', 0.8);
    line('M-5 -2h10M-5 2h10', '#8bb4c755', 0.9);
    dot(0, 17.5, 1.7, '#ffcb7a');
    c.restore();
    // Asian Fleet gold twin-spear mark & AF-1041 hull stencil on helmet temple
    c.save();
    c.translate(534, 176);
    c.rotate(-0.24);
    paint('M0 -10L3.8 -1 7.2 4.5 4 5.4 1.8 1.2 0 8 -1.8 1.2 -4 5.4 -7.2 4.5 -3.8 -1Z', '#e4ca98');
    line('M-9 6Q0 1 9 6', '#9cd4e699', 1.0);
    c.font = 'bold 6.4px monospace';
    c.textAlign = 'center';
    c.fillStyle = '#e1cca2d8';
    c.fillText('AF-1041', 0, 15.5);
    c.restore();
  }
  // Draw the hair between neck and collar. Keep the root fixed under the rotating cap.
  const angle = 0.172;
  function looseHair(time, roots) {
    const prev = seed;
    seed = 3850;
    const sx = 576 - 63 * cos(angle) - 31 * sin(angle),
      sy = 242 - 63 * sin(angle) + 31 * cos(angle);
    const lift = -2;
    // A lush jet-black flowing volume ribbon + dense individual strands trailing gracefully underwater.
    function lock(level, width, tail, crest, bend, n) {
      const h = lift * 0.7 - angle * 29;
      // The wave reaches the tips later than the roots. Keep each lock coherent.
      const phase = time * 0.72 + tail * 0.043;
      const base = level + h + 3 * sin(phase);
      const drift = 10 * sin(phase - 0.9) + 4 * sin(time * 0.43);
      // Soft opaque jet-black body ribbon so the ponytail reads thick & lush instead of sparse lines
      {
        const cx = 452,
          cy = base,
          ex = 322,
          ey = tail + drift + h + (tail - 297) * 0.24,
          k = crest + 6 * sin(phase - 0.56) + h;
        const core = new Path2D();
        core.moveTo(sx + 6, sy);
        core.bezierCurveTo(sx + 4, sy + 22, 484, cy + bend, cx, cy);
        core.bezierCurveTo(cx - 42, cy - bend * 1.6, 386, k, ex, ey);
        core.bezierCurveTo(ex - 36, ey + 4, ex - 64, ey + 10 * sin(phase - 1.5), ex - 88, ey + 12 * sin(phase - 1.7));
        const cg = c.createLinearGradient(512, 0, ex - 88, 0);
        cg.addColorStop(0, '#020407dd');
        cg.addColorStop(0.55, '#030509b8');
        cg.addColorStop(0.84, '#05080d58');
        cg.addColorStop(1, '#05080d00');
        line(core, cg, width * 2.05);
      }
      for (let i = 0; i < n; i++) {
        const t = rnd(-1, 1),
          j = width * 1.25 * t,
          loose = i % 15 === 0,
          wisp = loose ? rnd(-9, 11) : rnd(-2.2, 2.2);
        const x = rnd(448, 458) + j * 0.31,
          y = base + j + wisp * 0.45;
        const ex = rnd(294, 344),
          ey = tail + drift + h + t * width * 0.95 + wisp + (tail - 297) * 0.26;
        const p = new Path2D();
        p.moveTo(sx + 7 + j * 0.85, sy + rnd(-3, 3));
        p.bezierCurveTo(sx + 6 + j * 0.9, sy + 22, 484, y + bend, x, y);

        const k = crest + 6 * sin(phase - 0.56) + h + j + wisp;
        p.bezierCurveTo(x - 42, y - bend * 1.7, 384, k, ex, ey);
        const length = 42 + 46 * (1 - t * t) + 26 * sin(i * 0.69 + tail);
        p.bezierCurveTo(
          ex + (ex - 384) * 0.55,
          ey + (ey - k) * 0.55,
          ex - length * 0.72,
          ey + 9 * sin(tail) + wisp,
          ex - length,
          ey + 10 * sin(phase - 1.6) + 11 * sin(tail) + j * 0.16,
        );

        c.save();
        const col = c.createLinearGradient(520, 0, ex - length, 0);
        const hi = i % 13 === 1;
        const fiber = hi ? '#3d5a6b' : loose ? '#030509' : i % 4 === 3 ? '#0a0f16' : '#020306';
        col.addColorStop(0, fiber + (hi ? '18' : 'f0'));
        col.addColorStop(0.45, fiber + (hi ? '52' : 'eb'));
        col.addColorStop(0.78, fiber + (hi ? '2c' : 'b8'));
        col.addColorStop(1, fiber + '00');
        line(p, col, loose ? rnd(0.2, 0.55) : hi ? rnd(0.18, 0.5) : rnd(0.55, 1.75));
        c.restore();
      }
    }
    if (!roots) {
      lock(313, 9, 326, 324, 6, 86);
      lock(310, 6, 304, 309, 9, 54);
      lock(304, 9, 348, 322, -1, 88);
      lock(301, 7, 312, 321, -4, 64);
      lock(296, 8, 282, 268, 11, 70);
      lock(304, 7, 306, 276, 8, 58);
      lock(298, 6, 266, 272, 7, 34);
      lock(294, 5, 284, 246, 12, 22);
      lock(290, 5, 256, 248, 9, 18);
      lock(305, 7, 356, 308, -4, 66);
      lock(297, 6, 328, 308, 1, 48);
      seed = prev;
      return;
    }
    function bundle(ax, ay, bx, by, x, y, w) {
      for (let i = 0; i < 54; i++) {
        const t = rnd(-1, 1) * w;
        let p = new Path2D();
        p.moveTo(sx + 4 + t, sy);
        p.bezierCurveTo(ax + t, ay - angle * 40, bx + t, by + rnd(-2, 2), x + t * 2, y + rnd(-3, 4));
        line(p, i % 4 ? '#0b0e15d9' : '#66666555', rnd(0.18, 0.84));
      }
    }
    bundle(513, 296, 491, 308, 474, 338, 8);
    bundle(505, 311, 496, 309, 448, 330, 5);
    bundle(500, 309, 475, 314, 445, 322, 8);
    for (let i = 0; i < 16; i++) {
      const d = rnd(-4, 16);
      line(
        'M' +
          (sx + 11 + d) +
          ' ' +
          sy +
          ' C' +
          (501 + d) +
          ' ' +
          (307 - angle * 36) +
          ' ' +
          (518 - d * 1.3) +
          ' 312 ' +
          (483 + d * 1.2) +
          ' ' +
          rnd(321, 339),
        i % 4 ? '#25161470' : '#0e161dc4',
        rnd(0.1, 0.41),
      );
    }
    seed = prev;
  }
  function survivor() {
    seed = 974;

    paint(
      'M441 295Q494 278 571 325L578 348Q473 349 441 295Z',
      grad(490, 302, 481, 332, '#263339', '#02060b', '#0f181e'),
      '#0a1215',
      1.5,
    );
    c.save();
    c.translate(576, 242);
    c.rotate(angle);
    c.translate(-576, -242);
    face(angle);
    c.restore();
    looseHair(0, true);
    c.drawImage(suitArt, 0, 0, 1000, 1700 / 1.8);
    c.save();
    c.translate(576, 242);
    c.rotate(angle);
    c.translate(-576, -242);
    c.translate(638, 302);
    c.scale(0.935, 0.94);
    c.translate(-640, -302);
    seed = 491;
    cap();
    c.restore();
  }
  let wall, bubbles, shafts, light;
  function caustics() {
    return layer(480, 480, () => {
      const m = c.createImageData(480, 480);
      for (let y = 0, k = 0; y < 480; y++)
        for (let x = 0; x < 480; x++, k += 4) {
          const v = x / 37,
            u = y / 24;
          const f = clouds(v, u + v * 0.37),
            g = clouds(v + 42, u * 0.68);
          let a = abs(f - 0.46);
          m.data[k] = 245;
          m.data[k + 1] = 208;
          m.data[k + 2] = 139;
          m.data[k + 3] = min(165, 340 * max(0, g - 0.37) * (0.65 * Math.exp(-a * 42) + 0.18 * Math.exp(-a * 10)));
        }
      c.putImageData(m, 0, 0);
    });
  }
  function make() {
    universe();
    fleet = [cruiser(0), cruiser(1)];
    wall = cabinWall();
    light = caustics();

    seed = 734;
    bubbles = Array.from({ length: 340 }, () => [
      rnd(-200, 1900),
      rnd(0, 1530),
      pow(random(), 4) * 8 + 0.58,
      rnd(0, 6),
      rnd(0.15, 1),
    ]);
    shafts = layer(1200, 980, () => {
      c.scale(0.66, 0.75);
      for (let j = 0; j < 140; j++) {
        const x = rnd(130, 1350),
          u = x - 330 + rnd(-150, 120),
          r = rnd(2, 46);
        c.globalAlpha = rnd(0.012, 0.1);
        paint(
          'M' + x + ' -90l' + r + ' 0L' + u + ' 1080l-' + r * 2 + ' 0Z',
          grad(x, 0, u, 900, '#bcffff', '#28768500'),
        );
      }
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = stops(c.createLinearGradient(0, 0, 0, 1150), ['#0000', '#000', '#000', '#0000']);
      c.fillRect(0, 0, 1900, 1350);
    });
  }
  function water(t, front) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const [x, y, r, p, a] of bubbles) {
      if (front !== r > 1.35) continue;
      const u = x + 15 * sin(0.51 * t + p) + 9 * cos(t * 0.19 + p),
        v = ((((y - (12 + r * 2.1) * t) % 1530) + 1530) % 1530) - 360;
      if (v > 1100 || v < -200) continue;
      c.globalAlpha = a * (u > 910 ? 0.28 : 1) * (0.82 + 0.18 * sin(t * 1.4 + p));
      if (!front) {
        dot(u, v, r, '#adcabbaa');
        continue;
      }
      const rx = r * (1 + 0.11 * sin(2 * t + p));
      oval(u, v, rx, r, '#b8f5ff0d', '#9bdfedaa', 0.95);
      dot(u + rx * 0.3, v - r * 0.64, r * 0.248, '#eeffff');
      dot(u - r * 0.45, v + r * 0.5, 0.45, '#d8a05c');
      halo(u, v, r * 2.1, r * 2.1, '#88ddee22');
    }
    c.restore();
  }
  function cabin(t) {
    const narrow = portrait;
    space(t, true);
    c.save();
    if (narrow) {
      c.translate(-140, -200);
    }
    ship(1125 + 62 * (1 - Math.exp(-t * 0.026)), 294 + cos(t * 0.07) * 7, 0.175, -0.16, t, 0);
    c.drawImage(wall, -400, -480);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'lighter';
    halo(614, 230, 593, 700, '#27788685');
    halo(440, 103, 530, 487, '#34869135');
    halo(317, 33, 184, 257, '#f9863333');
    halo(726, 52, 379, 454, '#68c9e021');
    c.globalAlpha = 0.52 + 0.08 * sin(0.4 * t);
    c.drawImage(shafts, 26 * sin(0.18 * t), -190, 1800, 1450);
    c.restore();
    water(t, false);
    c.save();
    c.translate(588 + 5 * sin(t * 0.39), 400 + 9 * sin(t * 0.46));
    if (narrow) c.translate(36, 57);
    c.rotate(0.022 * sin(0.38 * t));
    c.translate(-576, -455);
    looseHair(t, false);
    c.drawImage(subject, 0, 0, 1000, 900);

    // Rippling refracted light along the exposed surfaces
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.clip(
      new Path2D(
        'M432 380Q467 339 525 373L549 441 534 435 455 461Z M530 385L548 364 580 373 607 417 573 474 545 449Z M597 510L748 474 786 464 816 475 847 502 797 521 700 535 600 566Z M560 516L702 436Q776 392 804 464L759 464 674 477Z',
      ),
    );
    c.globalAlpha = 0.49 + 0.1 * sin(0.67 * t);
    c.drawImage(light, 279 + 34 * cos(0.24 * t), 100 + 27 * sin(0.38 * t), 690, 580);
    c.globalAlpha = 0.26;
    c.drawImage(light, 314 + 28 * sin(0.29 * t), 95 + 35 * cos(0.34 * t), 632, 626);
    c.restore();
    c.restore();
    c.save();
    c.globalCompositeOperation = 'screen';
    glaze(565, 102, 284, 229, 0.2, '#7bd9ef24');
    glaze(371, 292, 116, 124, 0.16, '#2662761d');
    c.restore();
    water(t, true);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 57; i++) {
      let p = i * 17.33,
        q = (t * (0.085 + 0.046 * sin(p)) + i * 0.712) % 1;
      let x = 698 + 29 * sin(p) + q * 106 + 31 * sin(7 * q + p) + 10 * sin(0.8 * t + p);
      let y = 387 - q * 516,
        r = (0.62 + 5.6 * pow((sin(p) + 1) / 2, 7)) * (0.66 + q);
      c.globalAlpha = 0.93 * sin(PI * q) ** 0.55;
      oval(x, y, r, r * 0.94, '#baf4ff12', '#c2f7ffac', 0.88);
      dot(x - r * 0.28, y - r * 0.58, r * 0.22, '#feffef');
      halo(x, y, r * 1.8, r * 1.7, '#a4eaff23');
    }
    c.restore();
    halo(469, 744, 647, 323, '#01081267');
  }
  function vignette() {
    const bg = c.createRadialGradient(W * 0.5, H * 0.416, min(W, H) * 0.24, W * 0.5, H * 0.48, max(W, H) * 0.68);
    bg.addColorStop(0, '#00030b00');
    bg.addColorStop(0.8, '#00030b66');
    bg.addColorStop(1, '#010307eb');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.46;
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
  }
  const suitArt = layer(1800, 1700, () => {
    c.scale(1.8, 1.8);
    pilot();
    cloth();
  });
  const subject = layer(1800, 1620, () => {
    c.scale(1.8, 1.8);
    survivor();
    c.globalCompositeOperation = 'source-atop';
    glaze(462, 157, 192, 213, 0.37, '#0c34491c');
    glaze(608, 236, 87, 146, -0.22, '#61929922');
    glaze(581, 268, 62, 108, 0.27, '#1539501c');
    glaze(552, 114, 99, 70, 0.15, '#b7e8e918');
    glaze(482, 242, 73, 115, 0.3, '#06223456');
    glaze(482, 182, 153, 8, -0.42, '#a2ddf016');
  });

  make();
  suitArt.width = suitArt.height = 1;
  return function drawFlight(leg, clock) {
    const w = film.clientWidth,
      h = film.clientHeight;
    if (!w || !h) return;
    const dpr = min(devicePixelRatio, 2, sqrt(2600000 / (w * h)));
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (film.width !== width || film.height !== height) {
      film.width = width;
      film.height = height;
    }
    portrait = w / h < 1.09;
    W = portrait ? max(965, (w / h) * 1050) : max(1250, (900 * w) / h);
    H = (W * h) / w;
    unit = width / W;
    c = ctx;
    c.save();
    c.scale(unit, unit);
    c.fillStyle = '#02070c';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W * 0.5, H * (portrait ? 0.443 : 0.484));
    const zoom = 1 + 0.046 * (0.5 - 0.5 * cos(clock * 0.18));
    c.scale(zoom, zoom);
    c.translate(-800, -420);
    if (leg) voyage(clock);
    else cabin(clock);
    c.restore();
    vignette();
    c.restore();
  };
}
