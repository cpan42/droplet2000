import { ShipState } from '../core/world.js';

export function reportChart(canvas, scene) {
  const { hunt } = scene;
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
  function embers(c, n, random) {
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
    if (!hunt) embers(c, n, random);
    c.globalCompositeOperation = 'source-over';
    for (const r of [66, 131, 196]) {
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.lineWidth = 0.8;
      c.strokeStyle = (hunt ? '#9ecbe6' : '#c8b48f') + (r === 196 ? '77' : '2e');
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
        (hunt ? '#bfe0f8' : '#dcc49e') + (i % 15 ? '50' : '77'),
        0.9,
      );
      if (i % 45 === 0) line(c, cos(a) * 145, sin(a) * 145, cos(a) * 191, sin(a) * 191, hunt ? '#aacfe935' : '#f4c77d35');
    }
    c.font = '12px monospace';
    c.textAlign = 'center';
    c.fillStyle = hunt ? '#c1e5fbba' : '#caba9eae';
    for (let i = 0; i < 4; i++) {
      const a = -tau / 4 + (tau * i) / 4;
      c.fillText(i * 90 + '°', cos(a) * 234, sin(a) * 229 + 5);
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const x = a * 337,
          y = b * 249;
        line(c, x, y, x - 14 * a, y, hunt ? '#a1d5f566' : '#beac8866');
        line(c, x, y, x, y - 14 * b, hunt ? '#a1d5f566' : '#beac8866');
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
  dust(b, !hunt && !scene.ships.length);
  const c = canvas.getContext('2d');
  c.setTransform(2, 0, 0, 2, w, h);
  const many = scene.ships.length > 30;
  function wakes(active, group) {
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
  }
  let markers, targets;
  const fateColor = { sunk: '#ffac86', escaped: '#bbe6ff', lost: '#c2a3ee' };
  function draw(active, group = -1, snapshot = null, progress = 1) {
    c.drawImage(bg, -w / 2, -h / 2, w, h);
    markers = group < 0 ? scene.ships : scene.ships.filter(s => s.fleet === group);
    targets = [];
    if (hunt) {
      const tick = snapshot?.tick ?? (hunt.dropletVertices.at(-1)?.tick || 0) * progress;
      markers = scene.ships.filter(s => s.tick <= tick);
      drawHunt(tick, snapshot, active);
    } else wakes(active, group);
    const mark = active
      ? [active]
      : hunt ? markers.filter(s => Math.abs(s.x) > 65 || Math.abs(s.y) > 90)
      : many
        ? markers.filter(s => s.isHero)
        : markers.filter(s => s.isHero || s.index === 0 || s.index === scene.ships.length - 1);
    for (const s of mark) {
      const { x, y } = s;
      c.font = '18px "Songti SC",serif';
      // Place hunt labels outside the route, leaving the central turns visible.
      const limit = hunt ? 124 : 220;
      const len = Math.min(limit, c.measureText(s.name).width);
      const sign = (x > 0 ? 1 : -1) * (!hunt && Math.abs(x) + len > 304 ? -1 : 1);
      const v = y > 190 || (y < 0 && y > -206 && !(x < -90 && y < -114)) ? -1 : 1;
      const tx = hunt ? sign * 211 : x + sign * 41;
      const left = tx - (sign > 0 ? 0 : len);
      const top = hunt ? Math.min(190, Math.max(-175, y + v * 24)) : y + v * 24;
      if (targets.some(l => left < l.right + 5 && left + len > l.left - 5 && Math.abs(l.top - top) < 24))
        continue;
      targets.push({ left, right: left + len, top, ship: s });
      const ink = hunt ? fateColor[s.fate] + '99' : '#eacf9888';
      line(c, x + sign * 9, y + v * 8, x + sign * 23, top, ink, 1);
      line(c, x + sign * 23, top, tx - sign * 6, top, ink, 1);
      c.textAlign = sign > 0 ? 'left' : 'right';
      c.shadowColor = '#000';
      c.shadowBlur = 6;
      c.strokeStyle = '#06080bcd';
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeText(s.name, tx, top + 6, limit);
      c.fillStyle = hunt ? fateColor[s.fate] : '#f3dbac';
      c.fillText(s.name, tx, top + 6, limit);
      c.shadowBlur = 0;
    }
    if (!hunt && !scene.ships.length) {
      c.fillStyle = '#d8c5b2';
      c.font = '19px "Songti SC",serif';
      c.textAlign = 'center';
      c.fillText(scene.lang === 'en' ? 'No breakout signals' : '未收到突围信号', 0, 110);
    }
  }
  // Plot recorded turns and impacts on the 3,200 km ring. Snapshots stop
  // exactly at the selected tick, including the final partial segment.
  function drawHunt(tick, snapshot, active) {
    const scale = 196 / 3200;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const e of hunt.killEvents) {
      if (e.tick > tick) break;
      const x = e.x * scale, y = e.y * scale;
      c.fillStyle = e.isSpearCut ? '#fff0c6' : e.isFusion ? '#e7603890' : '#c65c4360';
      c.fillRect(x - .75, y - .75, 1.5, 1.5);
      if (e.isSpearCut || e.isHero) light(c, x, y, 13, '#ff69378c');
      else if (e.tick % 7 === 0) light(c, x, y, 18, '#b53b200f', .6);
    }
    for (const e of hunt.escapeEvents) {
      if (e.tick > tick) break;
      c.setLineDash(e.overGDead ? [3, 3] : []);
      line(c, e.x0 * scale, e.y0 * scale, e.x1 * scale, e.y1 * scale,
        e.overGDead ? '#ae96cf90' : '#a3d8f966', 1);
    }
    c.setLineDash([]);
    if (snapshot) for (const [x, y, st] of snapshot.ships) {
      if (st === ShipState.DESTROYED || st === ShipState.ESCAPED) continue;
      dot(c, x * scale, y * scale, 1.2, st === ShipState.DEEP_SEA_READY ? '#efc76c'
        : st === ShipState.DEEP_SEA_PREP ? '#4fd8ff' : st === ShipState.AHEAD_FOUR ? '#fff' : '#b8cbe577');
    }
    const tail = new Path2D();
    c.beginPath();
    let last;
    for (const v of hunt.dropletVertices) {
      if (v.tick > tick) break;
      c.lineTo(v.x * scale, v.y * scale);
      if (v.tick >= tick - 600) tail.lineTo(v.x * scale, v.y * scale);
      last = v;
    }
    if (snapshot) {
      last = { x: snapshot.dropletX, y: snapshot.dropletY };
      c.lineTo(last.x * scale, last.y * scale);
      tail.lineTo(last.x * scale, last.y * scale);
    }
    c.lineJoin = 'round';
    for (const [width, color] of [[5, '#398ccd13'], [2, '#4aa7e62b'], [0.92, '#ccedff9e']]) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    c.strokeStyle = '#b3eaff90';
    c.stroke(tail);
    if (last) star(c, last.x * scale, last.y * scale, snapshot ? 4 : 2.6, false);
    c.globalCompositeOperation = 'source-over';
    c.textAlign = 'right';
    c.font = '15px sans-serif';
    let y = -225;
    for (const [fate, zh, en] of [['sunk', '名舰摧毁', 'Destroyed'], ['escaped', '名舰逃逸', 'Escaped'], ['lost', '名舰过载', 'Over-G']]) {
      if (!markers.some(s => s.fate === fate)) continue;
      c.fillStyle = fateColor[fate];
      c.fillText((scene.lang === 'en' ? en : zh) + '  ○', 322, y);
      y += 20;
    }
    for (const s of markers) {
      const r = active === s ? 12 : 6;
      star(c, s.x, s.y, r / 3, s.fate === 'sunk');
      c.strokeStyle = fateColor[s.fate];
      c.lineWidth = 1;
      c.beginPath();
      c.arc(s.x, s.y, r, 0, tau);
      c.stroke();
    }
    c.restore();
  }
  const hit = e => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * w,
      y = ((e.clientY - rect.top) / rect.height - 0.5) * h;
    for (const label of targets) {
      if (x >= label.left && x <= label.right && Math.abs(y - label.top) < 12) return label.ship;
    }
    let dist = 22,
      result = null;
    for (const s of markers) {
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
