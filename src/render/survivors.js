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
  function screw(x, y, r) {
    dot(x, y, r * 1.27, '#02080c');
    dot(x, y, r, grad(x, y - r, x + 0.5 * r, y + r, '#717675', '#293638', '#0a1416', '#424d49'));
    dot(x, y, r * 0.54, '#060b0e');
    line('M' + (x - r * 0.54) + ' ' + y + 'h' + r * 1.08, '#131d20', r * 0.24);
  }
  function rib(x, y, w, h, base, edge = '#1c292e') {
    c.fillStyle = '#02080dd9';
    c.fillRect(x - 3, y - 1, w + 6, h + 5);
    c.fillStyle = base;
    c.fillRect(x, y, w, h);
    c.strokeStyle = edge;
    c.lineWidth = 1.6;
    c.strokeRect(x, y, w, h);
    c.fillStyle = '#c9d8bc4a';
    c.fillRect(x + 1, y, w - 2, 1);
    c.fillRect(x, y + 1, 0.66, h - 2);
  }
  function hull() {
    seed = 86;
    const metal = (x, w) => grad(x, 0, x + w, 3, '#0d171d', '#384344', '#172228', '#0a1219', '#131f24');
    c.fillStyle = grad(-180, 380, 630, 270, '#030608', '#152229', '#071119', '#16232a');
    c.fillRect(-440, -490, 2440, 1910);
    // Longitudinal channels, bundled supply lines and cross ties
    for (let i = 0; i < 14; i++) {
      c.save();
      c.translate(i * 64 - 196, -450);
      c.transform(1, 0, -0.1, 1, 0, 0);
      const w = rnd(26, 53);
      rib(0, 0, w, 1748, metal(0, w));
      for (let k = 0; k < 12; k++) {
        const y = k * 151;
        rib(-3, y, w + 6, 19, grad(0, y, 0, y + 18, '#131e22', '#455255', '#0e191d'));
        screw(w * 0.5, y + 9, 4);
      }
      c.restore();
    }
    // Recessed life support manifold along the left bulkhead
    c.save();
    c.translate(175, 312);
    c.rotate(-0.135);
    rib(-171, -114, 284, 628, metal(-160, 277));
    rib(-135, -78, 198, 549, '#070f15');
    for (let i = 0; i < 7; i++) {
      const x = -120 + i * 25;
      let w = 10 + 8 * (i % 2);
      const d = 'M' + x + ' -127v' + (214 - i * 15) + 'q0 32 23 52l' + (28 + 3 * i) + ' 34q17 13 17 44v337';
      line(d, '#02070c', w + 5);
      line(d, i % 3 ? '#202d31' : '#40332a', w);
      c.save();
      c.translate(-w * 0.26, 0);
      line(d, '#8c989657', 1.8);
      c.setLineDash([1.5, 5.4]);
      line(d, '#050d11aa', w * 0.74);
      c.restore();
    }
    for (let y of [-23, 238, 380]) {
      rib(-143, y, 251, 27, grad(0, y, 0, y + 27, '#475659', '#162329', '#12191e'));
      for (let i = 0; i < 6; i++) screw(-129 + 44 * i, y + 13, 4.1);
    }
    c.restore();
    // Slim data plate, cable glands and the fluid control assembly
    c.save();
    c.translate(186, 363);
    c.rotate(-0.135);
    rib(0, 0, 125, 198, grad(0, 0, 124, 190, '#3f4b48', '#19252b', '#0d1a20'));
    for (let x of [8, 117]) for (let y of [8, 190]) screw(x, y, 3);
    rib(13, 16, 99, 68, '#07151b');
    c.font = '8px monospace';
    c.fillStyle = '#92a495';
    c.fillText('DEEP SEA   /   04', 21, 30);
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i < 13 ? '#77a194' : '#1c2f31';
      c.fillRect(22 + i * 5, 42, 3, 9);
      c.fillStyle = '#3d5a5c';
      c.fillRect(22 + i * 5, 56, 2, 3);
    }
    for (let i = 0; i < 3; i++) {
      let x = 27 + i * 35;
      dot(x, 98, 6, '#040911');
      dot(x, 98, 3, i === 0 ? '#efab54' : '#38524b');
      if (!i) halo(x, 98, 21, 16, '#ff9a4448');
      screw(x, 125, 8);
      let d =
        'M' +
        x +
        ' 156C' +
        (x + 9) +
        ' 250 ' +
        (x + 14) +
        ' 230 ' +
        (x - 42) +
        ' 350S' +
        (x + 80) +
        ' 478 ' +
        (x + 60) +
        ' 615';
      line(d, '#02070c', 22);
      line(d, '#182124', 16);
      c.save();
      c.translate(-4, 0);
      line(d, '#87958c56', 2.5);
      c.restore();
      rib(x - 12, 144, 24, 27, metal(x - 12, 24));
      for (let k = 0; k < 4; k++) line('M' + (x - 13) + ' ' + (151 + k * 5) + 'h26', '#0b1316', 2.3);
    }
    c.restore();
    // Indirect lighting in the ceiling recess
    c.save();
    c.translate(160, 103);
    c.rotate(-0.96);
    rib(-100, -42, 352, 83, grad(0, -42, 0, 42, '#192027', '#35404a', '#081018'));
    rib(-75, -29, 294, 57, '#090e11');
    for (let i = 0; i < 11; i++) {
      const x = i * 25 - 62;
      rib(x, -20, 15, 39, '#66331c', '#371d14');
      c.fillStyle = '#ffb45e';
      c.fillRect(x + 3, -15, 8, 30);
      c.fillStyle = '#ffe6ad';
      c.fillRect(x + 5, -13, 4, 26);
      halo(x + 7, 0, 27, 65, '#ff924550');
    }
    halo(64, 0, 242, 98, '#e779302f');
    c.restore();
  }
  function cabinWall() {
    return layer(2400, 1860, () => {
      c.translate(400, 480);
      hull();
      seed = 65;
      const x = 1020,
        y = 359;
      c.save();
      c.translate(x, y);
      c.scale(0.96, 0.965);
      const metal = grad(
        -511,
        -280,
        464,
        413,
        '#0a171a',
        '#344548',
        '#636760',
        '#182931',
        '#404745',
        '#111a21',
        '#07131b',
      );
      const steel = grad(-444, 290, 500, -250, '#233539', '#121b1e', '#776451', '#354546', '#152028');
      for (let [r, w, col] of [
        [663, 136, '#03090f'],
        [673, 85, metal],
        [658, 56, '#0b1017'],
        [633, 6, '#526169'],
        [618, 23, steel],
        [593, 32, '#0a1219'],
        [567, 46, metal],
        [548, 11, '#02070c'],
        [537, 9, steel],
        [526, 16, '#010812'],
        [517, 3, '#526161'],
        [509, 12, metal],
        [502, 4, '#0a1317'],
        [499, 2, '#8cafa8'],
      ])
        oval(0, 0, r, r, null, col, w);
      for (let r of [507, 512, 529, 534, 546, 558, 572, 587, 606, 618, 652, 686]) {
        oval(0, 0, r, r, null, '#03080bbf', 1.8);
        oval(0, 0, r + 1.5, r + 1.5, null, '#90a2974a', 1);
      }
      for (let i = 0; i < 120; i++) {
        c.rotate(TAU / 120);
        if (i % 10 === 0) {
          rib(542, -33, 121, 66, grad(542, -30, 552, 31, '#303b40', '#637170', '#151c20', '#344043'));
          rib(559, -22, 75, 44, '#0b1217');
          for (let k = 0; k < 7; k++) {
            rib(566 + k * 9, -18, 4, 36, steel, '#334243');
          }
          screw(550, 0, 5);
          screw(649, 0, 8);
        } else {
          screw(564, 0, i % 2 ? 5 : 3.3);
          screw(614, 0, 3.5);
          if (i % 2 === 1) line('M581 -5v10', '#8394908f', 1.2);
          if (i % 5 === 0) {
            line('M544 0h48M622 0h85', '#040b10', 4);
            line('M544 3h44M624 3h82', '#78837c', 0.8);
          }
        }
        if (i % 2) line('M515 -4v8', '#01070a', 1.6);
        if ([6, 15, 39, 67, 75, 93, 106, 115].includes(i)) {
          rib(516, -51, 32, 102, '#061317');
          for (let k = 0; k < 4; k++) {
            const y = -40 + 21 * k;
            c.fillStyle = '#925122';
            c.fillRect(525, y, 11, 18);
            c.fillStyle = '#ffce85';
            c.fillRect(528, y + 1, 5, 16);
          }
          halo(532, 0, 39, 78, '#ff922b99');
          halo(530, 0, 117, 160, '#dd702432');
        }
      }
      c.globalCompositeOperation = 'destination-out';
      dot(0, 0, 497, 'black');
      c.globalCompositeOperation = 'source-over';
      // The thick inner bevel reflects the cabin lights on the inner pane.
      const glass = c.createRadialGradient(0, 0, 375, 0, 0, 498);
      glass.addColorStop(0, '#19383c00');
      glass.addColorStop(0.83, '#21373b30');
      glass.addColorStop(0.98, '#010915ab');
      glass.addColorStop(1, '#296e7861');
      dot(0, 0, 498, glass);
      for (let i = 0; i < 1800; i++) {
        const a = rnd(0, TAU),
          r = 498 - 121 * random() ** 3;
        dot(r * cos(a), r * sin(a), rnd(0.18, 1.3), '#8cbabd2b');
      }
      c.restore();
      glaze(239, 85, 370, 87, -0.96, '#ff912437');
      glaze(312, 323, 280, 481, 0, '#02090f77');
      glaze(948, 856, 925, 215, -0.08, '#01040aaf');
      const m = c.getImageData(0, 0, 2400, 1860),
        d = m.data;
      for (let j = 0, k = 0; j < 1860; j++)
        for (let i = 0; i < 2400; i++, k += 4) {
          if (!d[k + 3]) continue;
          const f =
            (random() - 0.5) * 13 +
            (noise(i * 0.016, j * 0.016) - 0.5) * 11 +
            (noise(i * 0.11, j * 0.11) - 0.5) * 8;
          for (let a = k; a < k + 3; a++) d[a] += f * min(0.9, d[a] * 0.016);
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
    const suit = (x, y, u, v) => grad(x, y, u, v, '#050e15', '#111f24', '#293738', '#686c62');
    function seam(d, w = 2) {
      line(d, '#01080dbd', w + 3);
      line(d, spec, w * 0.53);
    }
    function ribs(x, y, angle, n, width, spacing) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      for (let i = 0; i < n; i++) {
        let d = 'M0 0q' + width * 0.46 + ' 12 ' + width + ' 1';
        line(d, '#020a10', spacing);
        line(d, '#526e74a0', 1.6);
        c.translate(0, spacing);
      }
      c.restore();
    }
    function leg(far) {
      c.save();
      if (far) {
        c.translate(55, -79);
        c.rotate(0.066);
      }
      // Boot and calf
      paint(
        'M602 729Q615 706 659 727L706 780Q711 794 764 804C794 815 787 842 774 850L713 846 621 811 568 795 562 770Z',
        suit(662, 811, 694, 748),
        shadow,
        4,
      );
      paint('M560 774L716 833 783 836 781 855 714 856 609 816 562 811 551 792Z', '#030a10', '#25343a', 2);
      line('M661 730L704 781Q706 795 759 804', spec, 2);
      seam('M610 719L662 786 649 801M677 815L718 795');
      paint(
        'M695 458Q735 425 784 447C850 477 828 539 791 583L718 683 673 751Q626 764 585 717L625 641 673 531Z',
        suit(655, 539, 806, 610),
        shadow,
        4,
      );
      ribs(622, 656, 0.48, 6, 92, 8);
      paint(
        'M657 602L718 517 794 551 726 669 673 645Z',
        grad(667, 602, 781, 630, '#07131d', '#1b333d', '#3b5861'),
        shadow,
        4,
      );
      seam('M689 630L755 540M707 641L770 545');
      paint('M734 461L790 452Q830 462 830 511L808 557 752 553 724 521Z', suit(729, 506, 833, 510), shadow, 3);
      line('M789 451Q838 470 829 514L810 552', cold, 2.4);
      line('M785 588L733 675 712 699', spec, 2);
      // Thigh and knee
      paint(
        'M381 562Q439 547 506 539Q574 532 638 479L706 435C738 414 781 422 797 466Q811 497 775 534L700 610 586 686C542 719 437 687 399 633Z',
        suit(585, 667, 533, 489),
        shadow,
        5,
      );
      paint('M528 558L659 471 723 563 604 648 579 635Z', suit(608, 635, 668, 494), '#051016', 3);
      seam('M562 562L650 498 693 555 612 618Z');
      line('M633 486L705 435Q763 403 795 458', cold, 3);
      line('M705 438Q764 411 784 453', '#c4f9ef', 1.5);
      line('M692 458L729 505M686 461L721 510', '#d3a66e99', 5);
      if (far) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = '#03111c88';
        c.fillRect(380, 375, 550, 580);
      }
      c.restore();
    }
    leg(true);
    // Neck and undersuit
    paint(
      'M467 299Q499 342 572 350L615 429Q628 448 597 506L571 566 489 651 370 582 387 429Z',
      suit(404, 477, 608, 421),
      shadow,
      3,
    );
    line('M573 352Q593 405 614 424', cold, 3);
    ribs(495, 355, 0.22, 6, 76, 7);
    // Soft pack, collars and torso
    paint('M421 326Q369 333 344 400L323 499 331 561 366 575 428 420 458 373Z', '#071118', '#3d5055', 2);
    seam('M336 500L358 397Q371 343 421 337');
    line('M351 412L342 457', copper, 5);
    paint(
      'M456 318C428 326 403 330 388 390L357 479C322 575 373 653 454 681L541 634 516 533 552 418 528 361Z',
      suit(358, 435, 555, 474),
      shadow,
      4,
    );
    seam('M402 394Q349 562 421 618M388 460L380 508 400 527M404 579L460 599');
    paint('M418 335L439 292Q495 334 576 340L583 369Q493 359 418 335Z', suit(485, 346, 501, 301), shadow, 3);
    line('M437 296Q482 330 577 341', '#b0dae0', 3);
    line('M432 308Q505 346 577 350', '#050b12', 8);
    line('M479 326L511 339', copper, 3);
    leg(false);
    // Forearm wrapping across bent legs
    paint(
      'M422 400C431 345 517 345 540 392L557 471 578 506C627 512 681 490 742 480L766 540Q664 585 562 592C511 597 488 550 460 497L426 442Z',
      suit(538, 547, 610, 389),
      shadow,
      4,
    );
    paint(
      'M430 382Q467 341 520 369Q553 384 544 443L468 469 429 436Z',
      grad(432, 420, 527, 358, '#0a161e', '#263436', '#74786c'),
      shadow,
      3,
    );
    line('M429 382Q461 343 515 367Q540 376 545 406', '#edc38c9e', 2.6);
    seam('M452 464L527 437 534 408M479 478L544 454');
    c.save();
    c.translate(481, 401);
    c.rotate(-0.32);
    // Embroidered shoulder patch, stitched over the sleeve.
    const plate = 'M-27 -19H27V19H-27Z';
    paint(plate, grad(-23, 12, 20, -20, '#110f0e', '#3a2921', '#665249'), '#0b1518', 1.65);
    paint('M-24 -16H24V16H-24Z', grad(-23, 15, 23, -19, '#411914', '#8c3021', '#aa422d'));
    function star(x, y, r) {
      c.save();
      c.translate(x, y);
      c.rotate(r > 4 ? 0 : Math.atan2(-8 - y, -16 - x) + PI * 0.5);
      let p = new Path2D();
      for (let a = 0; a < 10; a++) {
        const d = a % 2 ? 0.38 * r : r;
        p.lineTo(d * sin((a * PI) / 5), -d * cos((a * PI) / 5));
      }
      p.closePath();
      paint(p, '#ffcf69');
      c.restore();
    }
    star(-16, -8, 4.9);
    star(-8, -12.8, 1.6);
    star(-4.8, -9.6, 1.6);
    star(-4.8, -4.8, 1.6);
    star(-8, -1.6, 1.6);
    c.setLineDash([1.3, 1.3]);
    line('M-25.5 -17.5H25.5V17.5H-25.5Z', '#ffe7b476', 0.55);
    c.setLineDash([]);
    for (let i = -15; i < 16; i += 1.4) line('M-23 ' + i + 'h46', '#08070955', 0.55);
    paint('M-23 22H23V33H-23Z', '#0e1a1b', '#414947', 0.65);
    c.font = 'bold 7px monospace';
    c.fillStyle = '#bcba9b';
    c.fillText('C H I N A', -19, 30);
    c.restore();
    ribs(481, 485, -0.45, 7, 67, 8);
    paint('M594 512L689 488 711 563 600 583 582 539Z', suit(659, 575, 645, 496), '#09151b', 3);
    line('M593 511L703 485', '#a8dfda', 2);
    seam('M616 519L679 505 690 552 621 568Z');
    for (let i = 0; i < 5; i++) line('M' + (637 + i * 8) + ' 527l4 17', '#8dafa944', 3);
    ribs(700, 492, -0.29, 8, 73, 8);
    // Thin gauntlet and fingers draped over the knee
    paint(
      'M738 483Q785 451 812 473L846 500Q852 513 842 514L826 503L844 525Q846 534 837 536L822 521 834 541Q836 548 828 550L815 536 820 550Q815 559 808 550L789 528 758 537Z',
      grad(791, 540, 812, 463, '#07151c', '#273c42', '#779392'),
      shadow,
      3,
    );
    seam('M790 496L820 520M802 486L826 504M779 507L812 534', 1.2);
    line('M750 477Q786 453 812 474L846 500', cold, 2);
    paint('M726 479L745 473 768 543 747 552Z', '#142128', '#677c7b', 2);
    line('M740 487L748 510', copper, 4);
    // Occlusion where the limbs overlap, pressed folds, and textile weave.
    c.save();
    c.globalCompositeOperation = 'source-atop';
    for (const d of [
      [562, 638, 187, 67, -0.46],
      [783, 568, 62, 31, 0.42],
      [397, 441, 42, 155, 0.25],
      [477, 356, 97, 22, 0.22],
      [543, 484, 57, 22, 1.19],
      [721, 511, 65, 15, 1.28],
      [626, 588, 130, 19, -0.22],
      [473, 631, 117, 62, 0.12],
      [644, 717, 73, 34, 0.58],
    ])
      glaze(...d, '#020610c5');
    for (const [x, y, r, h, a] of [
      [412, 557, 75, 20, 0.3],
      [441, 570, 47, 19, -0.6],
      [433, 588, 57, 22, 0.56],
      [407, 552, 48, 12, 0.1],
      [453, 623, 42, 17, -0.8],
      [495, 643, 77, 16, -0.6],
      [490, 654, 80, 14, -0.37],
      [553, 619, 55, 12, -0.6],
      [531, 576, 43, 12, 0.49],
      [567, 576, 38, 19, -1.35],
      [548, 560, 31, 10, -1.25],
      [583, 563, 38, 10, -1.2],
      [736, 450, 42, 9, 0.48],
      [738, 435, 57, 7, 0.12],
      [740, 650, 43, 15, -1.3],
      [732, 635, 29, 8, 0.52],
      [673, 577, 48, 9, -0.8],
      [624, 771, 36, 13, 0.3],
      [646, 769, 33, 14, -0.5],
      [450, 381, 38, 9, -0.8],
      [459, 365, 38, 6, -0.3],
      [482, 373, 34, 8, -0.26],
      [589, 419, 36, 8, 0.9],
      [581, 395, 33, 8, 0.69],
      [490, 455, 37, 11, -0.21],
      [512, 449, 29, 8, -0.44],
      [497, 463, 28, 9, -0.6],
      [453, 433, 24, 6, 0.72],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      glaze(0, 1, r, h, 0, '#030810d0');
      glaze(3, -h * 0.46, r * 0.85, h * 0.5, 0.015, '#a4987e25');
      glaze(3, -h * 0.45, r * 0.48, h * 0.11, 0.015, '#cbbe9914');
      c.restore();
    }
    for (const [x, y, rot] of [
      [812, 485, 0.68],
      [807, 499, 0.67],
      [801, 511, 0.7],
      [795, 524, 0.9],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      glaze(5, -1, 24, 6, 0, '#a6a4936e');
      glaze(5, 5, 25, 5, 0, '#040814b5');
      for (let n = -2; n <= 2; n++) line('M' + n * 2 + ' -5q-1 4 0 9', '#01091277', 0.8);
      c.restore();
    }
    for (let i = 0; i < 1350; i++) {
      const x = rnd(343, 825),
        y = rnd(350, 790);
      line('M' + x + ' ' + y + 'l' + rnd(0.3, 3) + ' -1', i % 3 ? '#04091080' : '#dbdbc532', 0.45);
    }
    c.restore();
    // Equipment pack and retaining straps
    c.save();
    c.translate(363, 408);
    c.rotate(0.285);
    paint(
      'M-23 -44L-16 -56H10L17 -46V64L6 80H-21Z',
      grad(-22, 0, 16, 0, '#090e12', '#455053', '#202e32', '#0d171b'),
      '#0e1416',
      2,
    );
    for (let i = 0; i < 10; i++) {
      const y = i * 6 - 40;
      line('M-15 ' + y + 'h23', '#050d14', 3.9);
      line('M-14 ' + (y + 1.6) + 'h21', '#697779', 0.65);
    }
    paint('M-16 29H8V55H-16Z', '#101619', '#4d5450', 1);
    for (let j = 0; j < 3; j++) {
      c.fillStyle = j ? '#635335' : '#ffcc7e';
      c.fillRect(-12, 35 + j * 6, 14, 2);
    }
    c.restore();
    for (let j = 0; j < 2; j++) {
      let d =
        'M' +
        (447 + j * 9) +
        ' 325C' +
        (403 + j * 15) +
        ' 321 ' +
        (367 + j * 9) +
        ' 418 ' +
        (378 + j * 9) +
        ' 493Q386 521 375 559';
      line(d, '#081015', 10);
      line(d, '#293337', 6);
      line(d, '#536362', 1.2);
      c.setLineDash([1, 3]);
      line(d, '#070c10aa', 6);
      c.setLineDash([]);
    }
    for (const [x, y, r] of [
      [477, 329, 0.34],
      [535, 347, 0.2],
      [714, 512, 1.2],
      [669, 554, -0.23],
      [725, 624, -1.08],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(r);
      paint(
        'M-11 -5H10L12 1L8 6H-10Z',
        grad(0, -5, 0, 6, '#aaada2', '#38464b', '#111820', '#384344'),
        '#0c1517',
        1.2,
      );
      line('M-6 -1h12', '#131a1f', 3.8);
      dot(-8, 0, 1, '#c6c9b4');
      dot(8, 0, 1, '#868365');
      c.restore();
    }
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
        const skin = y < 310 || (y < 338 && x > 573);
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
    const pal = ['#131a21', '#223249', '#385575'];
    const cut =
      'Q639 170 640 192 C605 194 574 212 569 238 C569 263 583 271 578 289 Q568 305 552 314 Q544 319 525 315';
    let d = 'M620 153 ' + cut + ' Q471 302 446 266 C411 212 437 155 481 132 C521 109 579 115 620 153Z';
    let p = paint(d, grad(496, 296, 572, 126, ...pal), pal[0], 3.6);
    c.save();
    c.clip(p);
    paint('M448 287 Q426 176 545 118 Q487 182 518 221 L497 344 452 328Z', '#081019a3');
    let g = glaze;
    g(542, 119, 101, 74, 0, '#b7cdd340');
    g(434, 214, 97, 89, 0, '#07121aa4');
    g(520, 247, 79, 60, 0.1, '#02090dd5');
    for (let j = 0; j < 18; j++) {
      let x = rnd(430, 576),
        y = rnd(148, 286),
        a = rnd(-1.1, 1.1);
      g(x, y, 26, 4, a, '#0a121b24');
      g(x + 2, y - 4, 24, 4, a, '#cbdfd813');
    }
    for (let x = 355; x < 673; x += 1.13) {
      let path = 'M' + x + ' 105q' + ((x - 520) * 0.27 - 23) + ' 92 22 221';
      line(path, '#040b1240', 0.55);
      c.setLineDash([0.51, 0.92]);
      line(path, '#bbc5bf40', 0.24);
      c.setLineDash([]);
    }
    function seam(path, w = 4) {
      line(path, '#07101872', w + 1);
      line(path, '#77838250', w - 1);
      c.setLineDash([1.16, 1.3]);
      line(path, '#dbd2b383', 0.55);
      c.setLineDash([]);
    }
    seam('M464 310Q403 160 570 104', 5);
    seam('M553 112Q475 164 518 234');
    seam('M424 188Q500 157 566 238');
    {
      let path = 'M446 296Q516 277 532 224Q547 163 601 127';
      line(path, '#161e279f', 18);
      line(path, '#abaf9f64', 14);
      seam(path, 3);
    }
    line(d, '#091018b8', 13);
    line(d, pal[1], 9);
    c.setLineDash([1.6, 1.1]);
    line(d, '#cecfb487', 1.55);
    c.setLineDash([]);
    g(469, 271, 99, 63, 0.4, '#050d18aa');
    c.restore();
    c.save();
    c.translate(536, 250);
    c.rotate(-0.12);
    {
      const r = 26;
      oval(0, 0, r + 2, 30, '#07121a', '#687575', 0.6);
      oval(0, 0, r, 28, grad(-19, 20, 16, -24, pal[0], pal[1], pal[2]), '#01070c', 1.6);
      c.setLineDash([1.7, 1.65]);
      oval(0, 0, r - 3, 25, null, '#dccaa77d', 0.76);
      c.setLineDash([]);
      {
        oval(0, 0, 16, 19, '#131b21', '#626968', 0.8);
        for (let x = -12; x <= 12; x += 3)
          for (let y = -15; y <= 15; y += 3) if (x * x + 0.76 * y * y < 174) dot(x, y, 0.76, '#020710');
      }
      dot(0, 21, 1.25, '#d5ac6f');
    }
    c.restore();
    {
      c.save();
      c.translate(533, 184);
      c.rotate(-0.29);
      paint('M-16 -8h32v16h-32Z', '#261d1a', '#a28b66', 0.56);
      paint('M-14 -6h28v12h-28Z', '#69291f');
      dot(-9, -1, 2.45, '#e5b367');
      for (let j = 0; j < 4; j++) dot(-5 + sin(j * 1.09) * 1.8, -4 + j * 2.1, 0.69, '#ffcf75');
      c.restore();
    }
  }
  // Draw the hair between neck and collar. Keep the root fixed under the rotating cap.
  const angle = 0.172;
  function looseHair(time, roots) {
    const prev = seed;
    seed = 3850;
    const sx = 576 - 63 * cos(angle) - 31 * sin(angle),
      sy = 242 - 63 * sin(angle) + 31 * cos(angle);
    const lift = -2;
    glaze(436, 277, 87, 50, -0.1, '#67a8a826');
    // A strand follows the nape first, then its free end bends out over the shoulder.
    function lock(level, width, tail, crest, bend, n) {
      const h = lift * 0.7 - angle * 29;
      // The wave reaches the tips later than the roots. Keep each lock coherent.
      const phase = time * 0.72 + tail * 0.043;
      const base = level + h + 3 * sin(phase);
      const drift = 10 * sin(phase - 0.9) + 4 * sin(time * 0.43);
      for (let i = 0; i < n; i++) {
        const t = rnd(-1, 1),
          j = width * t,
          loose = i % 13 === 0,
          wisp = loose ? rnd(-8, 10) : rnd(-1.8, 1.8);
        const x = rnd(450, 457) + j * 0.31,
          y = base + j + wisp * 0.4;
        const ex = rnd(313, 352),
          ey = tail + drift + h + t * width * 0.62 + wisp + (tail - 297) * 0.24;
        const p = new Path2D();
        p.moveTo(sx + 7 + j, sy + rnd(-3, 3));
        p.bezierCurveTo(sx + 6 + j, sy + 22, 484, y + bend, x, y);

        const k = crest + 6 * sin(phase - 0.56) + h + j + wisp;
        p.bezierCurveTo(x - 42, y - bend * 1.7, 388, k, ex, ey);
        const length = 30 + 38 * (1 - t * t) + 24 * sin(i * 0.69 + tail);
        p.bezierCurveTo(
          ex + (ex - 388) * 0.6,
          ey + (ey - k) * 0.6,
          ex - length * 0.7,
          ey + 8 * sin(tail) + wisp,
          ex - length,
          ey + 9 * sin(phase - 1.6) + 10 * sin(tail) + j * 0.15,
        );

        c.save();
        const col = c.createLinearGradient(520, 0, ex - length, 0);
        const fiber = i % 5 === 1 ? '#6d8999' : loose ? '#070d18' : i % 4 === 3 ? '#131c24' : '#060c12';
        col.addColorStop(0, fiber + (i % 5 === 1 ? '13' : 'dd'));
        col.addColorStop(0.39, fiber + (i % 5 === 1 ? '74' : 'd9'));
        col.addColorStop(0.7, fiber + (i % 5 === 1 ? '45' : 'a6'));
        col.addColorStop(1, fiber + '00');
        line(p, col, loose ? rnd(0.11, 0.39) : i % 5 === 1 ? rnd(0.13, 0.44) : rnd(0.34, 1.16));
        c.restore();
      }
    }
    if (!roots) {
      lock(311, 7, 319, 320, 6, 66);
      lock(309, 4, 301, 307, 9, 39);
      lock(302, 7, 339, 317, -1, 67);
      lock(301, 5, 305, 319, -4, 46);
      lock(296, 6, 283, 269, 11, 53);
      lock(304, 5, 306, 276, 8, 45);
      lock(298, 4, 270, 277, 7, 17);
      lock(296, 3, 290, 245, 12, 6);
      lock(292, 3, 263, 254, 9, 4);
      lock(303, 5, 337, 301, -3, 47);
      lock(296, 4, 320, 304, 1, 31);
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
    ship(1090 + 62 * (1 - Math.exp(-t * 0.026)), 343 + cos(t * 0.07) * 7, 0.175, -0.16, t, 0);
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
    glaze(462, 157, 192, 213, 0.37, '#0c344940');
    glaze(608, 236, 87, 146, -0.22, '#61929925');
    glaze(581, 268, 62, 108, 0.27, '#1539501e');
    glaze(552, 114, 99, 70, 0.15, '#b7e8e937');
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
