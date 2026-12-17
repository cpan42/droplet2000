export function breakoutChart(canvas, scene) {
  const tau = Math.PI * 2,
    cos = Math.cos,
    sin = Math.sin;
  function rng(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  function dot(c, x, y, r, col) {
    c.beginPath();
    c.fillStyle = col;
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function line(c, x, y, u, v, col, w = 0.65) {
    c.beginPath();
    c.strokeStyle = col;
    c.lineWidth = w;
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function light(c, x, y, r, col, aspect = 1) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(
      0.23,
      col.slice(0, 7) +
        Math.floor(parseInt(col.slice(7), 16) * 0.46)
          .toString(16)
          .padStart(2, '0'),
    );
    g.addColorStop(1, col.slice(0, 7) + '00');
    c.save();
    c.translate(x, y);
    c.scale(1, aspect);
    c.translate(-x, -y);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  function star(c, x, y, r, warm = true) {
    const col = warm ? '#ffcc83' : '#aad9ff';
    light(c, x, y, r * 12, col + '39');
    light(c, x, y, r * 4, col + 'a2');
    light(c, x, y, r * 16, col + 'a3', 0.032);
    light(c, x, y, r * 0.4, col + 'ab', 14);
    dot(c, x, y, r * 0.78, '#fff9de');
  }
  function dust(c, dead) {
    const random = rng(19679),
      n = () => random() + random() + random() - 1.5;
    c.fillStyle = '#05070b';
    c.fillRect(-400, -300, 800, 600);
    c.globalCompositeOperation = 'lighter';
    c.save();
    c.rotate(-0.57);
    for (let i = 0; i < 350; i++) {
      const x = n() * 435,
        y = n() * 105 + 65 * sin(x * 0.012) - 55;
      light(c, x, y, 25 + random() * 136, i % 9 ? '#54739f05' : '#9472580a', 0.48);
    }
    for (let i = 0; i < 4300; i++) {
      const x = (random() - 0.5) * 1080,
        y = i % 2 ? (random() - 0.5) * 1000 : n() * 102 + 65 * sin(x * 0.012) - 55;
      const r = 0.14 + random() ** 6 * 1.14;
      c.globalAlpha = 0.15 + random() * 0.54;
      dot(c, x, y, r, i % 5 ? '#b4c3d3' : '#f2d6ac');
      if (r > 1.15) light(c, x, y, 6, '#a8d6ff70');
    }
    c.restore();
    // The scattered remains of the initial rectangular formation.
    c.save();
    c.rotate(-0.26);
    light(c, 0, 0, 160, '#f8702429', 0.53);
    for (let i = 0; i < 440; i++) {
      let x = n() * 102,
        y = n() * 27 + Math.sin(x * 0.04) * 6;
      light(c, x, y, 6 + random() * 37, i % 5 ? '#b84e1c0c' : '#c0805311', 0.45);
    }
    for (let i = 0; i < 1850; i++) {
      const x = (random() - 0.5) * 210 + n() * 45,
        y = (random() - 0.5) * 45 + n() * n() * 45;
      c.globalAlpha = (1 - Math.min(1, Math.abs(x) / 156)) * (0.12 + random() * 0.88);
      const size = 0.6 + random() ** 4 * 4;
      line(
        c,
        x,
        y,
        x + size,
        y + n() * size * 0.48,
        random() < 0.3 ? '#ffb05f' : '#a96445',
        0.34 + random() * 0.89,
      );
      if (i % 45 === 0) star(c, x, y, random() * 1.85);
    }
    c.restore();
    c.globalCompositeOperation = 'source-over';
    for (const r of [66, 131, 196]) {
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.lineWidth = 0.8;
      c.strokeStyle = r === 196 ? '#c8b48f77' : '#b8aa902e';
      c.setLineDash(r === 196 ? [3, 6] : [1, 5]);
      c.stroke();
    }
    c.setLineDash([]);
    for (let i = 0; i < 180; i++) {
      const a = (i * tau) / 180,
        d = i % 15 === 0 ? 11 : i % 5 === 0 ? 6 : 2.8;
      line(
        c,
        cos(a) * 201,
        sin(a) * 201,
        cos(a) * (201 + d),
        sin(a) * (201 + d),
        i % 15 ? '#dcc49e50' : '#f5d6a377',
        0.9,
      );
      if (i % 45 === 0) line(c, cos(a) * 145, sin(a) * 145, cos(a) * 191, sin(a) * 191, '#f4c77d35');
    }
    c.font = '12px monospace';
    c.textAlign = 'center';
    c.fillStyle = '#caba9eae';
    for (let i = 0; i < 4; i++) {
      const a = -tau / 4 + (tau * i) / 4;
      c.fillText(i * 90 + '°', cos(a) * 234, sin(a) * 229 + 5);
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = a * 337,
          y = b * 249;
        line(c, x, y, x - 14 * a, y, '#beac8866');
        line(c, x, y, x, y - 14 * b, '#beac8866');
      }
    if (dead) {
      c.fillStyle = '#07060944';
      c.fillRect(-370, -280, 740, 560);
    }
  }

  const w = 720,
    h = 530,
    dpr = 2;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const bg = document.createElement('canvas');
  bg.width = canvas.width;
  bg.height = canvas.height;
  const b = bg.getContext('2d');
  b.setTransform(2, 0, 0, 2, w, h);
  dust(b, !scene.ships.length);
  const c = canvas.getContext('2d');
  c.setTransform(2, 0, 0, 2, w, h);
  const many = scene.ships.length > 30;
  function draw(active, group = -1) {
    c.drawImage(bg, -w / 2, -h / 2, w, h);
    c.globalCompositeOperation = 'lighter';
    for (const s of scene.ships) {
      const selected = active === s;
      const dim = active ? !selected : group >= 0 && s.fleet !== group;
      const r = dim ? 0.12 : selected ? 1 : many && !s.isHero ? 0.68 : 1;

      const { x, y, ax, ay } = s;
      const a = Math.atan2(y - ay, x - ax),
        length = Math.hypot(x - ax, y - ay);
      const size = selected ? 1.38 : s.isHero ? 1.18 : many ? 0.39 : 0.88;
      c.save();
      c.globalAlpha = r;
      c.translate(ax, ay);
      c.rotate(a);
      const tint = s.isHero ? '#ffd789' : ['#ffda91', '#adf4da', '#b3d8ff'][s.fleet];
      for (const [width, opacity] of [
        [17, '0a'],
        [8, '17'],
        [3.4, '40'],
        [1.4, 'dd'],
      ]) {
        const g = c.createLinearGradient(0, 0, length, 0);
        g.addColorStop(0, tint + '00');
        g.addColorStop(0.38, tint + (width > 2 ? '08' : '33'));
        g.addColorStop(1, tint + opacity);
        line(c, 0, 0, length, 0, g, width * size);
      }
      c.translate(length, 0);
      c.rotate(-a);
      star(c, 0, 0, size * 3.5, s.fleet !== 2 || s.isHero);
      if (s.isHero || selected) {
        c.beginPath();
        c.strokeStyle = '#f6d087bb';
        c.lineWidth = 1;
        c.arc(0, 0, selected ? 14 : 10, 0, tau);
        c.stroke();
      }
      c.restore();
    }
    c.globalCompositeOperation = 'source-over';
    const mark = active
      ? [active]
      : many
        ? scene.ships.filter(s => s.isHero)
        : scene.ships.filter(s => s.isHero || s.index === 0 || s.index === scene.ships.length - 1);
    const labels = [];
    for (const s of mark) {
      const { x, y } = s;
      c.font = '18px "Songti SC",serif';
      const len = Math.min(220, c.measureText(s.name).width);
      const sign = (x > 0 ? 1 : -1) * (Math.abs(x) + len > 304 ? -1 : 1);
      const v = y > 190 || (y < 0 && y > -206 && !(x < -90 && y < -114)) ? -1 : 1;
      const left = x + sign * 41 - (sign > 0 ? 0 : len),
        top = y + v * 24;
      if (labels.some(l => left < l.right + 5 && left + len > l.left - 5 && Math.abs(l.top - top) < 24))
        continue;
      labels.push({ left, right: left + len, top });
      line(c, x + sign * 9, y + v * 8, x + sign * 23, y + v * 24, '#eacf9888', 1);
      line(c, x + sign * 23, y + v * 24, x + sign * 35, y + v * 24, '#eacf9888', 1);
      c.textAlign = sign > 0 ? 'left' : 'right';
      c.shadowColor = '#000';
      c.shadowBlur = 6;
      c.strokeStyle = '#06080bcd';
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeText(s.name, x + sign * 41, y + v * 24 + 6, 220);
      c.fillStyle = '#f3dbac';
      c.fillText(s.name, x + sign * 41, y + v * 24 + 6, 220);
      c.shadowBlur = 0;
    }
    if (!scene.ships.length) {
      c.fillStyle = '#d8c5b2';
      c.font = '19px "Songti SC",serif';
      c.textAlign = 'center';
      c.fillText(scene.lang === 'en' ? 'No breakout signals' : '未收到突围信号', 0, 110);
    }
  }
  const hit = e => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * w,
      y = ((e.clientY - rect.top) / rect.height - 0.5) * h;
    let dist = 22,
      result = null;
    for (const s of scene.ships) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < dist) {
        dist = d;
        result = s;
      }
    }
    return result;
  };
  return { draw, hit };
}
