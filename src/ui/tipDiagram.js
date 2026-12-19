import { BRAKE_WINDOW_SECONDS } from '../core/world.js';
import { GRADE_COLORS } from '../render/renderer.js';

// Diagrams use the battle's own ship silhouettes, selection brackets and grade palette.
export function drawTipDiagram(canvas, renderer, { art: id, data }, t, thumbnail = false) {
  const g = canvas.getContext('2d');
  const white = GRADE_COLORS.S, gold = '#d6b874', blue = '#4fd8ff', signalGold = '#f7ca4f', signalRed = '#ff5a43', fleetBlue = '#8fa8c0', gray = '#979ca3';
  const tau = 2 * Math.PI;
  g.save();
  g.scale(canvas.width / 420, canvas.height / 180);
  g.clearRect(0, 0, 420, 180);

  function line(x, y, u, v, color, width = 1) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.stroke();
  }
  function label(str, x, y, color = white, size = 14) {
    if (thumbnail) return;
    g.font = size + 'px "SF Mono", ui-monospace, Menlo, Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace';
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(str, x, y);
  }
  function glow(x, y, color, radius) {
    const light = g.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    g.fillStyle = light;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function ring(x, y, radius, color, frac = 1, width = 1) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(x, y, radius, -tau / 4, tau * (frac - .25));
    g.stroke();
  }
  function ship(x, y, w, state = 'normal', fleet = 0, reverse = false) {
    if (reverse) { g.save(); g.translate(2 * x, 0); g.scale(-1, 1); }
    g.drawImage(renderer.shipSprites[fleet][state], x - w * .485, y - w * .2125, w, w * .425);
    if (reverse) g.restore();
  }
  function group(x, y, cols, rows) {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      ship(x + (i - (cols - 1) / 2) * 27, y + (j - (rows - 1) / 2) * 25, 25, 'normal', 2);
    }
  }
  function exhaust(x, y, color, state) {
    const trail = g.createLinearGradient(x - 90, y, x - 12, y);
    trail.addColorStop(0, color + '00');
    trail.addColorStop(1, color);
    line(x - 90, y, x - 12, y, trail, 4);
    ship(x, y, 66, state, 1);
  }
  function box(x, y, w, h, grade = 'S') {
    const color = GRADE_COLORS[grade] || grade;
    g.fillStyle = color + '0b';
    g.fillRect(x, y, w, h);
    renderer.strokeBracketFrame(g, { minX: x, minY: y, maxX: x + w, maxY: y + h, w, h }, color, 1);
  }
  function droplet(x, y, tail = 70) {
    const streak = g.createLinearGradient(x - tail, y, x, y);
    streak.addColorStop(0, '#f5f8fb00');
    streak.addColorStop(1, white);
    line(x - tail, y, x, y, streak, 3);
    glow(x, y, '#f5f8fb99', 21);
    ring(x, y, 2.5, white, 1, 5);
  }
  function launch(x, y, progress, ready = false) {
    const color = ready ? signalGold : blue;
    glow(x, y, color + '28', 70);
    g.fillStyle = color + (ready ? '21' : '1c');
    g.beginPath();
    g.arc(x, y, 36, 0, tau);
    g.fill();
    ring(x, y, 36, color + '57', 1, 2);
    ring(x, y, 36, color, progress, 3);
    ship(x, y, 56, ready ? 'deepSeaReady' : 'deepSeaPrep', 2);
  }
  function arrow(x, y) {
    line(x - 16, y, x + 16, y, gray);
    line(x + 10, y - 5, x + 16, y, gray);
    line(x + 10, y + 5, x + 16, y, gray);
  }

  // Sparse registration marks keep the diagrams legible over the dark field.
  glow(210, 90, '#819bb014', 220);
  g.fillStyle = '#dbe8ff29';
  for (let x = 10; x < 420; x += 20) {
    for (let y = 10; y < 180; y += 20) g.fillRect(x, y, 1, 1);
  }

  if (thumbnail && id === 'rings') g.translate(0, 12);
  switch (id) {
    case 'probe': {
      // A mirrored hull with a narrow glint against the night side.
      glow(232, 87, '#d6edff26', 136);
      const hull = g.createLinearGradient(0, 43, 0, 137);
      for (const [at, color] of [[0, '#fff'], [.1, '#9baebd'], [.29, '#f6fbff'], [.45, '#506372'],
        [.49, '#101822'], [.72, '#06090d'], [.91, '#47586a'], [1, '#dae7f7']]) hull.addColorStop(at, color);
      g.beginPath();
      g.moveTo(92, 90);
      g.bezierCurveTo(154, 85, 213, 43, 260, 43);
      g.bezierCurveTo(324, 43, 324, 137, 260, 137);
      g.bezierCurveTo(213, 137, 154, 95, 92, 90);
      g.fillStyle = hull;
      g.fill();
      g.strokeStyle = '#c4d7ec';
      g.stroke();
      g.clip();
      glow(285, 60, '#ffffffce', 36);
      glow(281, 88, '#7799bb52', 55);
      ring(255, 88, 47, '#e7f3ff77', .5, 3);
      line(256, 63, 305, 63, '#ffffff9f');
      line(284, 48, 284, 78, '#ffffff9f');
      glow(284, 63, '#ffffff', 10);
      break;
    }
    case 'phases':
      group(61, 76, 3, 3);
      for (let i = 0; i < 8; i++) {
        ship(156 + Math.cos(i * 2.4) * 31, 76 + Math.sin(i * 2.4) * 36, 20, 'normal', 2);
        glow(351 + Math.cos(i * 2.4) * 22, 76 + Math.sin(i * 2.4) * 23, '#d6814b52', 34);
      }
      launch(254, 76, .74);
      for (const [i, phase] of ['I', 'II', 'III', 'IV'].entries()) label(phase, 61 + i * 97, 141, gold, 17);
      break;
    case 'collision':
      ship(153, 87, 116, 'normal', 0);
      ship(265, 87, 116, 'normal', 2, true);
      glow(210, 87, '#ff723ae0', 58);
      glow(210, 87, '#ffecc7', 21);
      for (let i = 0; i < 17; i++) {
        const dx = Math.cos(i * 2.4), dy = Math.sin(i * 2.4);
        line(210 + dx * 18, 87 + dy * 18, 210 + dx * 38, 87 + dy * 50, '#ffba76a0');
      }
      break;
    case 'core':
      ship(233, 90, 260, 'normal', 2);
      ring(181, 90, 34, gold, 1, 2);
      glow(181, 90, '#ff9d3fdf', 51);
      droplet(181, 90, 165);
      break;
    case 'blind':
      group(100, 86, 5, 4);
      group(320, 86, 5, 4);
      for (const x of [73, 100, 127]) {
        g.fillStyle = '#0b0e10';
        g.fillRect(x - 13, 65, 26, 17);
        glow(x, 73, '#e472474d', 22);
      }
      droplet(347, 73, 104);
      arrow(210, 86);
      label('≤ 15 s', 210, 56, gold, 16);
      break;
    case 'scatter':
      group(92, 90, 5, 4);
      arrow(198, 90);
      for (let i = 0; i < 20; i++) {
        g.save();
        g.translate(310, 90);
        g.rotate(i * 2.4);
        g.translate(27 + i * 2.2, 0);
        line(-23, 0, -7, 0, '#a9cbf339');
        ship(0, 0, 24, 'normal', i % 3);
        g.restore();
      }
      break;
    case 'boats':
      if (data) {
        exhaust(98, 78, white, 'aheadFour');
        exhaust(228, 78, '#b498cf', 'overGDead');
        label('+1', 98, 134, white, 18);
        label('†', 228, 134, '#b498cf', 23);
        label(t('获救人数', 'Crew'), 350, 134, blue, 16);
      } else {
        ship(104, 90, 91, 'abandoned', 1);
        g.setLineDash([5, 5]);
        ring(104, 90, 51, gray);
        ring(93, 90, 237, gray);
        g.setLineDash([]);
      }
      for (let i = -2; i <= 2; i++) {
        const x = data ? 350 + i * 13 : 288 - i * i * 13;
        const y = data ? 78 + i % 2 * 14 : 90 + i * 29;
        line(data ? x - 13 : 161, data ? y : 90 + i * 8, x, y, '#bddaee50');
        glow(x, y, '#b8dcff7f', 9);
        ring(x, y, 1, white, 1, 2);
      }
      break;
    case 'path':
    case 'dragon': {
      const hot = id === 'dragon';
      const color = hot ? '#ffce86' : blue;
      if (!hot) box(54, 26, 312, 128);
      for (let row = 0; row < 3; row++) {
        const y = 51 + row * 39;
        const end = row === 1 ? 80 : 340;
        for (let i = 0; i <= 8; i++) {
          const x = 80 + i * 32.5;
          if (hot && (row < 2 || i < 5)) {
            glow(x, y, '#f481374f', 33);
            glow(x, y, '#ffcb78aa', 10);
          } else ship(x, y, 27, 'normal', 2);
        }
        const stop = row === 2 ? 221 : end;
        if (hot) line(420 - end, y, stop, y, '#f3ac494d', 8);
        line(420 - end, y, stop, y, color, hot ? 3 : 1);
        if (row < 2) line(end, y, end, y + 39, color, hot ? 3 : 1);
      }
      droplet(221, 129, 100);
      if (hot) {
        glow(222, 129, '#ffd591c4', 47);
        label('Space', 210, 19, gold, 16);
      }
      break;
    }
    case 'chain':
      for (const x of [78, 210, 342]) {
        ship(x, 87, 76, 'normal', 0);
        glow(x, 87, '#ffba6e99', 41);
        ring(x, 87, 10, gold);
        if (x < 342) {
          line(x, 87, x + 132, 87, white, 2);
          label('≤ 2.2 s', x + 66, 54, gold, 16);
        }
      }
      droplet(342, 87);
      break;
    case 'fleetStatus':
      ['#c9b48c', fleetBlue, '#8fb5a6'].forEach((color, i) => {
        const x = 84 + i * 126;
        label([t('亚洲', 'Asia'), t('北美', 'N. America'), t('欧洲', 'Europe')][i], x, 47, color, 16);
        line(x - 56, 72, x + 56, 72, '#ffffff30', 6);
        line(x - 56, 72, x - 56 + [84, 56, 28][i], 72, color, 6);
        label([600, 325, 138][i], x, 98, white, 18);
        label(t('逃 ', 'E:') + [28, 61, 48][i], x, 126, blue, 15);
      });
      break;
    case 'ranks':
      droplet(88, 56);
      ship(87, 123, 60, 'normal', 2);
      label(t('歼灭 ≥ 1880', 'Kills ≥ 1880'), 179, 56, white, 15);
      label(t('逃逸 ≤ 2', 'Escapes ≤ 2'), 302, 56, gold, 15);
      line(48, 89, 372, 89, '#ffffff33');
      label(t('逃逸 ≥ 120', 'Escapes ≥ 120'), 233, 123, blue, 17);
      break;
    case 'timeline':
      line(43, 96, 377, 96, gray);
      for (let i = 0; i <= 30; i++) {
        const x = 45 + i * 11;
        line(x, 96, x, i % 5 ? 100 : 108, gray);
      }
      for (const x of [100, 210, 320]) {
        line(x, 72, x, 116, gold, 2);
        glow(x, 96, '#ffbd5855', 24);
        ring(x, 96, 4, gold, 1, 3);
      }
      droplet(100, 47, 50);
      exhaust(210, 47, white, 'aheadFour');
      ship(320, 47, 60, 'hero');
      break;
    case 'priority':
      box(28, 33, 364, 114);
      exhaust(102, 87, white, 'aheadFour');
      launch(210, 87, .42, true);
      launch(321, 87, .72);
      for (const [i, x] of [102, 210, 321].entries()) label('0' + (i + 1), x, 163, gray);
      break;
    case 'pan':
      group(210, 90, 10, 3);
      g.setLineDash([5, 6]);
      g.strokeStyle = gray;
      g.strokeRect(44, 31, 123, 118);
      g.setLineDash([]);
      box(253, 31, 123, 118);
      arrow(210, 46);
      break;
    case 'keys':
      data.forEach((str, i) => {
        const x = 84 + i * 126;
        box(x - 48, 62, 96, 56, i === 2 ? 'S' : 'B');
        label(str, x, 91, i === 1 ? gold : white, 19);
        if (i < 2) arrow(x + 63, 90);
      });
      break;
    case 'bars':
      data.forEach(([name, value, fraction], i) => {
        const y = 90 + (i - (data.length - 1) / 2) * Math.min(54, 144 / data.length);
        const color = GRADE_COLORS[name] || (i === 0 ? gold : blue);
        label(name, 70, y, color, 16);
        line(135, y, 302, y, '#ffffff18', 6);
        line(135, y, 135 + 167 * fraction, y, color, 6);
        label(value, 356, y, white, 16);
      });
      break;
    case 'states': {
      const [a, pa, left, b, pb, right, key] = data;
      function signal(x, type, value, text) {
        const shade = { violet: '#b498cf', red: signalRed, flight: white, gold: signalGold, blue, stall: signalGold }[type];
        if (type === 'gold' || type === 'blue' || type === 'stall') {
          launch(x, 75, value, type === 'gold');
          if (type === 'stall') {
            g.setLineDash([4, 5]);
            ring(x, 75, 43, signalGold, 1, 2.2);
            g.setLineDash([]);
          }
        } else {
          exhaust(x, 75, shade, type === 'violet' ? 'overGDead' : type === 'red' ? 'redHot' : 'aheadFour');
        }
        label(text, x, 143, shade, 17);
      }
      signal(111, a, pa, left);
      signal(317, b, pb, right);
      if (key) {
        arrow(210, 75);
        if (key !== '→') label(key, 210, 48, gold, 18);
      }
      break;
    }
    case 'slow':
    case 'quick':
    case 'range': {
      const range = id === 'range';
      const slow = id === 'slow';
      droplet(94, 90);
      if (range) {
        ring(94, 90, 211, blue + '88');
        line(108, 90, 280, 90, blue);
        label(data, 166, 68, blue, 15);
      } else if (slow) {
        label('0.28×', 170, 88, gold, 19);
      } else {
        ring(280, 90, 54, gold + '55');
        ring(280, 90, 61, gold + '33');
      }
      if (id === 'quick' && !data) launch(280, 90, .73);
      else group(280, 90, 4, 2);
      box(210, 49, 140, 82);
      if (slow) ring(350, 131, 8, gold, 1, 2);
      break;
    }
    case 'auto':
    case 'route':
    case 'decoy': {
      const decoy = id === 'decoy';
      const dashed = id === 'auto' ? 98 : id === 'route' ? 322 : -1;
      for (const x of [98, 322]) {
        if (x === dashed) {
          g.setLineDash([6, 5]);
          g.strokeStyle = gray;
          g.strokeRect(x - 69, 54, 138, 72);
          g.setLineDash([]);
        } else if (decoy && x === 98) box(16, 40, 164, 100, 'C');
        else box(x - 69, 54, 138, 72);
        group(x, 90, 5, 2);
      }
      if (decoy) {
        label('C', 98, 22, GRADE_COLORS.C, 17);
        label('S', 322, 35, white, 17);
        droplet(195, 90, -46);
      } else {
        if (id === 'auto') label('0.78×', 98, 32, gray, 17);
        else if (data !== '→') label(data, 210, 57, gold, 16);
        arrow(210, 90);
      }
      break;
    }
    case 'burst':
    case 'martyrs':
    case 'debris': {
      const debris = id === 'debris';
      const martyrs = id === 'martyrs';
      for (let i = 0; i < 16; i++) {
        const x = 210 + Math.cos(i * 2.4) * (i * 5);
        const y = 90 + Math.sin(i * 2.4) * (i * 3);
        glow(x, y, debris ? '#c1b29f32' : '#f181403b', 29);
        if (debris) line(x, y, x + 4, y - 1, gray, 2);
      }
      if (debris) {
        exhaust(318, 90, white, 'aheadFour');
        label('100%', 71, 89, white, 17);
        label('62%', 316, 53, gold, 17);
      } else {
        for (const x of [65, 355]) {
          for (const y of [43, 75, 107, 139]) {
            line(x, y, 210, 90, martyrs ? '#e5664288' : '#f7d19e44');
            ship(x, y, 37, martyrs ? 'redHot' : 'normal', 1, martyrs && x > 210);
          }
        }
        droplet(210, 90);
        label(data || 'Space', 210, 26, gold, 16);
        if (!martyrs) ring(210, 90, 49, gold + '88');
      }
      break;
    }
    case 'capacity':
      group(210, 90, 10, 4);
      box(63, 26, 294, 128, 'C');
      box(127, 38, 166, 104);
      label('24', 210, 19, white, 16);
      break;
    case 'slots':
      for (let i = 0; i < 4; i++) {
        const x = 69 + 94 * i;
        const active = i < (data || 3);
        if (active) {
          box(x - 36, 56, 72, 68);
          ship(x, 90, 50, !data && i === 2 ? 'normal' : 'deepSeaPrep', 2);
        } else ring(x, 90, 25, '#ffffff33');
        label(!data && i === 2 ? 'AUTO' : '0' + (i + 1), x, 33, active ? gold : gray, 15);
      }
      break;
    case 'mapOrder':
    case 'map':
    case 'radar':
    case 'zoom': {
      g.setLineDash([4, 4]);
      ring(210, 90, 73, gray);
      g.setLineDash([]);
      for (let i = 0; i < 62; i++) {
        const r = 13 + (i * 37 % 52);
        const x = 210 + Math.cos(i * 2.4) * r;
        const y = 90 + Math.sin(i * 2.4) * r;
        ring(x, y, 1, [blue, gold, '#8fb5a6'][i % 3], 1, 1.7);
      }
      if (id === 'zoom') {
        line(210, 90, 283, 90, gold);
        label('3,200 km', 343, 90, gold, 16);
      } else if (id === 'mapOrder') {
        ring(251, 74, 18, gold, 1, 2);
        ring(251, 74, 27, gold + '55');
        arrow(311, 74);
        box(336, 46, 64, 56);
        group(368, 74, 2, 2);
      } else if (id === 'map') {
        box(211, 43, 64, 41);
        arrow(317, 64);
        group(369, 64, 2, 2);
      } else {
        for (const x of [166, 254]) ring(x, x === 166 ? 123 : 57, 15, blue, 1, 2);
        label(data, 210, 90, white, 22);
        if (data === 'E') ring(210, 90, 49, blue + '99');
      }
      break;
    }
    case 'scope':
      box(37, 38, 136, 104);
      droplet(109, 90, 60);
      ship(143, 90, 37);
      droplet(286, 90, 55);
      ship(348, 90, 82);
      label('2×', 321, 42, gold, 19);
      arrow(207, 90);
      break;
    case 'fleets':
      for (const [x, fleet, name, n] of [[80, 0, t('亚洲','Asia'), 800], [210, 2, t('北美','N. America'), 650], [340, 1, t('欧洲','Europe'), 550]]) {
        ship(x, 80, 108, 'normal', fleet);
        label(name, x, 32, white, 15);
        label(n, x, 137, ['#c9b48c', '#8fb5a6', fleetBlue][fleet], 17);
      }
      break;
    case 'heroes':
      ship(110, 81, 98, 'hero', 1);
      ship(310, 81, 98, 'hero', 0);
      label(t('量子号','Quantum'), 110, 34, gold, 16);
      label(t('青铜时代号','Bronze Age'), 310, 34, gold, 16);
      label('1.18×', 110, 136, blue, 17);
      label('1.18×', 310, 136, blue, 17);
      break;
    case 'strip':
      for (const [y, h, grade, speed] of [[45, 28, 'S', '1.30×'], [121, 72, 'C', '0.90×']]) {
        const color = GRADE_COLORS[grade] || grade;
        box(24, y - h / 2, 272, h, grade);
        for (let i = 0; i < 12; i++) ship(39 + i * 22, y, 21);
        label(grade, 323, y, color, 21);
        label(speed, 367, y, color, 16);
      }
      break;
    case 'grade':
      label(t('框内速度', 'Speed inside the box'), 210, 29, gray);
      for (const [i, grade] of [...'SABC'].entries()) {
        const x = 63 + i * 98;
        box(x - 35, 54, 70, 52, grade);
        label(grade, x, 81, GRADE_COLORS[grade], 23);
        label(['1.24×', '1.12×', '1.00×', '0.90×'][i], x, 130, GRADE_COLORS[grade], 16);
        if (grade === 'S') label('1.30×', x, 151, white, 16);
      }
      break;
    case 'rings':
    case 'fill': {
      const filling = id === 'fill';
      launch(108, 77, .45);
      arrow(210, 77);
      launch(312, 77, filling ? .73 : .87, !filling);
      if (filling) label('E', 210, 50, gold, 18);
      label(filling ? '45%' : t('深海注液', 'Filling'), 108, 141, blue, 16);
      label(filling ? '73%' : t('即将点火', 'Ignition'), 312, 141, filling ? blue : signalGold, 16);
      break;
    }
    case 'chase':
    case 'crit': {
      const crit = id === 'crit';
      droplet(104, 87, 102);
      g.setLineDash([5, 5]);
      line(116, 87, 243, 87, '#f5f8fb88');
      if (!crit) ring(133, 87, 245, gray);
      g.setLineDash([]);
      line(235, 87, 302, 87, '#98bcdc66', 6);
      line(242, 87, 302, 87, white, 1.5);
      ship(319, 87, 64, 'aheadFour', 1);
      if (crit) {
        line(104, 52, 319, 52, gold);
        for (const x of [104, 319]) line(x, 47, x, 57, gold);
        label('200–2,200 km', 211, 32, gold, 16);
        label('30%   →   2×  ·  2.2 s', 210, 141, white, 17);
      } else {
        box(278, 59, 82, 56);
        label(t('逃逸线', 'Escape ring'), 301, 29, gray);
        label(t('Q  冲刺', 'Q  Dash'), 183, 64, gold, 16);
        arrow(185, 111);
      }
      break;
    }
    case 'abandoned':
      g.setLineDash([5, 5]);
      ring(106, 76, 36, gray);
      g.setLineDash([]);
      ship(106, 76, 57, 'abandoned', 1);
      label(t('弃舰', 'Abandoned'), 106, 141, gray, 16);
      launch(314, 76, .9, true);
      label(t('优先拦截', 'Intercept first'), 314, 141, gold, 16);
      droplet(222, 76, 62);
      break;
    case 'breakout':
    case 'split':
    case 'last': {
      const lone = id === 'last';
      const split = id === 'split';
      if (!split) droplet(102, 88);
      for (const x of split ? [92, 328] : [290]) {
        box(x - 64, 51, 128, 74);
        if (lone) ship(x, 88, 72, 'deepSeaPrep', 1);
        else for (let i = 0; i < 8; i++) ship(x - 42 + i % 4 * 28, i < 4 ? 75 : 101, 26, 'deepSeaPrep', 1);
        label(split ? (x === 92 ? '01' : '02') : lone ? 'S   1.34×' : 'S   1.24×', x, 29, white, 16);
        line(x - 64, 132, x + 64, 132, blue + '33', 2);
        line(x - 64, 132, x + (x === 92 ? 40 : -12), 132, blue, 2);
      }
      if (split) droplet(224, 88, 52);
      break;
    }
    case 'salvo':
    case 'cloud': {
      const salvo = id === 'salvo';
      if (salvo) {
        exhaust(337, 89, signalRed, 'aheadFour');
        box(295, 63, 84, 52, signalRed);
        label(BRAKE_WINDOW_SECONDS + ' s', 337, 41, signalRed, 16);
        for (const y of [27, 89, 151]) {
          ship(74, y, 46, 'normal', 2);
          line(98, y, 207, 89, blue + '77');
          line(147, y + (89 - y) * .45, 172, y + (89 - y) * .68, blue, 2.5);
        }
      } else {
        launch(337, 89, .87, true);
        for (let i = 0; i < 12; i++) glow(207 + Math.cos(i * 4) * 32, 89 + Math.sin(i * 4) * 31, '#d695653d', 39);
        ring(207, 89, 56, gold + '99');
      }
      droplet(207, 89);
      label(salvo ? 'Q' : 'Space', 207, 21, gold, 16);
      label(salvo ? '32%  ·  2.6 s' : '4 s', 207, 160, white, 15);
      break;
    }
  }
  g.restore();
}
