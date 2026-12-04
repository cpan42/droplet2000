// 3-Second "Calligraphy of Destruction" Replay, Pivotal Snapshots & 1080x1440 Star-Map Share Poster (V2.0)

import { ShipState } from '../core/world.js';
import { platform } from '../core/platform.js';

export function drawCalligraphyArt(ctx, replay, rect, progress = 1.0, snapshot = null, lang = 'zh') {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = '#04070f';
  ctx.fillRect(x, y, w, h);

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const scale = Math.min(w, h) / 7400;

  ctx.strokeStyle = 'rgba(100, 195, 240, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 3500 * scale, 0, Math.PI * 2);
  ctx.stroke();

  const toCanvas = (wx, wy) => ({ px: cx + wx * scale, py: cy + wy * scale });

  if (snapshot) {
    for (let i = 0; i < snapshot.ships.length; i++) {
      const [sx, sy, st] = snapshot.ships[i];
      const { px, py } = toCanvas(sx, sy);
      ctx.fillStyle = st === ShipState.DESTROYED ? 'rgba(180, 40, 40, 0.45)'
        : st === ShipState.AHEAD_FOUR ? '#80f4ff'
        : st === ShipState.ESCAPED ? '#40c4ff'
        : (st === ShipState.DEEP_SEA_PREP || st === ShipState.DEEP_SEA_READY) ? '#2979ff'
        : 'rgba(215, 230, 245, 0.65)';
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
    const dp = toCanvas(snapshot.dropletX, snapshot.dropletY);
    ctx.strokeStyle = '#ff4d4f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dp.px, dp.py, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dp.px, dp.py, 4, 0, Math.PI * 2);
    ctx.fill();

    const verts = replay.dropletVertices.filter((v) => v.tick <= snapshot.tick);
    if (verts.length > 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const v0 = toCanvas(verts[0].x, verts[0].y);
      ctx.moveTo(v0.px, v0.py);
      for (let i = 1; i < verts.length; i++) {
        const vi = toCanvas(verts[i].x, verts[i].y);
        ctx.lineTo(vi.px, vi.py);
      }
      ctx.stroke();
    }

    ctx.font = '600 13px ui-monospace, Menlo, sans-serif';
    ctx.fillStyle = '#ffd740';
    ctx.fillText(`T=${(snapshot.tick / 60).toFixed(1)}s  |  Kills ${snapshot.destroyed}  |  Escaped ${snapshot.escaped}`, x + 14, y + 24);
    ctx.restore();
    return;
  }

  const maxTick = Math.max(1, (replay.dropletVertices[replay.dropletVertices.length - 1]?.tick || 1) * progress);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Cinnabar kill stamps
  const kills = replay.killEvents;
  for (let i = 0; i < kills.length; i++) {
    const k = kills[i];
    if (k.tick > maxTick) break;
    const { px, py } = toCanvas(k.x, k.y);
    ctx.fillStyle = k.isSpearCut ? 'rgba(128, 244, 255, 0.90)' : k.isFusion ? 'rgba(225, 55, 45, 0.42)' : 'rgba(150, 45, 45, 0.25)';
    const r = k.isSpearCut ? 4.4 : k.isFusion ? 2.5 : 1.7;
    ctx.fillRect(px - r * 0.5, py - r * 0.5, r, r);
  }

  // Ice-blue living escape beams & spectral violet Over-G dead ghost-ship beams
  const escapes = replay.escapeEvents;
  let labeled = 0;
  for (let i = 0; i < escapes.length; i++) {
    const e = escapes[i];
    if (e.tick > maxTick) break;
    const p0 = toCanvas(e.x0, e.y0);
    const p1 = toCanvas(e.x1, e.y1);
    const grad = ctx.createLinearGradient(p0.px, p0.py, p1.px, p1.py);
    if (e.overGDead) {
      grad.addColorStop(0, 'rgba(192, 132, 252, 0.14)');
      grad.addColorStop(1, '#c084fc');
    } else {
      grad.addColorStop(0, 'rgba(64, 196, 255, 0.12)');
      grad.addColorStop(1, e.isHero ? '#ffffff' : '#40e0ff');
    }
    ctx.save();
    if (e.overGDead) ctx.setLineDash([4, 3]);
    ctx.strokeStyle = grad;
    ctx.lineWidth = e.isHero ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(p0.px, p0.py);
    ctx.lineTo(p1.px, p1.py);
    ctx.stroke();
    ctx.restore();

    if ((e.isHero || e.overGDead || labeled < 2) && progress > 0.75) {
      if (!e.overGDead) labeled++;
      ctx.font = '600 11px ui-monospace, Menlo, sans-serif';
      ctx.fillStyle = e.overGDead ? '#d8b4fe' : '#a8f4ff';
      const prefix = e.overGDead ? '☠ ' : '↗ ';
      ctx.fillText(`${prefix}${lang === 'en' ? e.nameEn : e.nameZh}`, Math.min(x + w - 95, Math.max(x + 8, p1.px - 22)), Math.min(y + h - 10, Math.max(y + 18, p1.py - 6)));
    }
  }

  // Silver-white Droplet Postman polyline
  const verts = replay.dropletVertices;
  if (verts.length > 1) {
    ctx.strokeStyle = 'rgba(235, 248, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const v0 = toCanvas(verts[0].x, verts[0].y);
    ctx.moveTo(v0.px, v0.py);
    for (let i = 1; i < verts.length; i++) {
      const v = verts[i];
      if (v.tick > maxTick) break;
      const vi = toCanvas(v.x, v.y);
      ctx.lineTo(vi.px, vi.py);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

export function buildSharePosterCanvas(summary, t) {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#040814');
  bg.addColorStop(1, '#090d1b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(110, 210, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  ctx.fillStyle = '#7fd8ff';
  ctx.font = '700 28px ui-monospace, Menlo, sans-serif';
  ctx.fillText(t.t('title'), 68, 98);

  const sideTag = summary.playerSide === 'droplet' ? t.t('playDroplet') : t.t('playFleet');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd740';
  ctx.fillText(`${sideTag} · #${summary.seedCode}`, W - 68, 98);
  ctx.textAlign = 'left';

  const rankMap = summary.playerSide === 'droplet' ? t.dict().ranksDroplet : t.dict().ranksFleet;
  const rankInfo = rankMap[summary.rank] || rankMap.D;

  ctx.fillStyle = summary.rank === 'SSS' || summary.rank === 'S' ? '#ffd740' : '#ffffff';
  ctx.font = '800 78px ui-monospace, Menlo, sans-serif';
  ctx.fillText(summary.rank, 68, 200);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(rankInfo.title, 250, 180);

  ctx.fillStyle = '#8cc8e8';
  ctx.font = '600 28px ui-monospace, Menlo, sans-serif';
  ctx.fillText(`${t.t('statScore')}: ${summary.score.toLocaleString()}`, 250, 224);

  const artRect = { x: 68, y: 266, w: W - 136, h: 660 };
  drawCalligraphyArt(ctx, summary.replay, artRect, 1.0, null, t.lang);
  ctx.strokeStyle = 'rgba(110, 210, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(artRect.x, artRect.y, artRect.w, artRect.h);

  const yStats = 995;
  const cols = [
    { label: t.t('statKills'), value: `${summary.destroyed}/${summary.totalShips}` },
    { label: t.t('statEscapes'), value: `${summary.escaped}` },
    { label: t.t('statMaxChain'), value: `×${summary.maxChain}` },
    { label: t.t('statSpearCuts'), value: `${summary.spearCuts}` },
  ];
  const colW = (W - 136) / cols.length;
  cols.forEach((c, idx) => {
    const cx = 68 + idx * colW;
    ctx.fillStyle = '#7aa4bd';
    ctx.font = '600 22px ui-monospace, Menlo, sans-serif';
    ctx.fillText(c.label, cx, yStats);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px ui-monospace, Menlo, sans-serif';
    ctx.fillText(c.value, cx, yStats + 52);
  });

  const ratio = summary.escaped >= 2 ? `${Math.round((summary.escaped / 2) * 100)}%` : `${summary.escaped}/2`;
  const histLine = summary.playerSide === 'fleet'
    ? t.t('historyCompareFleet', { e: summary.escaped, ratio })
    : t.t('historyCompareDroplet', { k: summary.destroyed, total: summary.totalShips });

  ctx.fillStyle = '#40e0ff';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(histLine, 68, 1130);

  ctx.fillStyle = '#d9e8f5';
  ctx.font = 'italic 26px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapText(ctx, rankInfo.quote, 68, 1195, W - 136, 38);

  const footnote = summary.playerSide === 'droplet'
    ? t.t('casualtyNoteDroplet', { n: summary.vaporizedCrew.toLocaleString() })
    : t.t('casualtyNoteFleet', { n: summary.rescuedCrew.toLocaleString() });
  ctx.fillStyle = 'rgba(255, 130, 120, 0.85)';
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(footnote, 68, 1310);

  ctx.fillStyle = 'rgba(130, 165, 190, 0.72)';
  ctx.font = '500 20px ui-monospace, Menlo, sans-serif';
  ctx.fillText(`${t.t('disclaimer')}  |  SEED #${summary.seedCode}`, 68, 1378);

  return canvas;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  let line = '';
  let cy = y;
  for (let i = 0; i < text.length; i++) {
    const test = line + text[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, cy);
      line = text[i];
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

export function buildShareCopy(summary, t) {
  const oppositeSide = summary.playerSide === 'droplet' ? 'fleet' : 'droplet';
  const url = platform.buildChallengeUrl({
    seed: summary.seedCode,
    side: oppositeSide,
    target: summary.score,
  });

  const totalCells = 30;
  const killedCells = Math.round((summary.destroyed / summary.totalShips) * totalCells);
  const escapedCells = Math.min(totalCells - killedCells, Math.max(summary.escaped > 0 ? 1 : 0, Math.round((summary.escaped / summary.totalShips) * totalCells)));
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    if (i < killedCells) cells.push('🟥');
    else if (i < killedCells + escapedCells) cells.push('🟦');
    else cells.push('⬛');
  }
  const gridText = `${cells.slice(0, 10).join('')}\n${cells.slice(10, 20).join('')}\n${cells.slice(20, 30).join('')}`;

  const rankMap = summary.playerSide === 'droplet' ? t.dict().ranksDroplet : t.dict().ranksFleet;
  const rankTitle = (rankMap[summary.rank] || rankMap.D).title;

  if (t.lang === 'en') {
    if (summary.playerSide === 'droplet') {
      return `【DOOMSDAY: THE DROPLET】#${summary.seedCode}\nI purged ${summary.destroyed}/${summary.totalShips} warships (Max Chain ×${summary.maxChain}) · Rank [${summary.rank} · ${rankTitle}]\n${gridText}\nHow many ships can YOU save on this exact seed?\n${url}`;
    }
    return `【DOOMSDAY: THE DROPLET】#${summary.seedCode}\nCanon saved 2 ships — I led ${summary.escaped} warships out at Ahead Four! Rank [${summary.rank} · ${rankTitle}]\n${gridText}\nThink you can purge them all as The Droplet?\n${url}`;
  }

  if (summary.playerSide === 'droplet') {
    return `【末日之战：水滴】#${summary.seedCode}\n我指挥水滴 5 分钟歼灭 ${summary.destroyed}/${summary.totalShips} 艘战舰（最高连穿×${summary.maxChain}），评级【${summary.rank} · ${rankTitle}】！\n${gridText}\n同一颗种子，换你指挥人类舰队能救出几艘？\n${url}`;
  }
  return `【末日之战：水滴】#${summary.seedCode}\n原著仅逃出 2 艘——我掩护 ${summary.escaped} 艘战舰进入前进四逃入深空！评级【${summary.rank} · ${rankTitle}】！\n${gridText}\n同一颗种子，换你扮演水滴来围猎试试？\n${url}`;
}
