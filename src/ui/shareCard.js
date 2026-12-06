// 3-Second "Calligraphy of Destruction" Replay, Pivotal Snapshots & 1080x1440 Star-Map Share Poster (V2.0)

import { ShipState } from '../core/world.js';
import { platform } from '../core/platform.js';

const CARD_MONO = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';
const CARD_SERIF = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
const CARD_SANS = '"PingFang SC", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';

function formatCardClock(sec) {
  const v = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

export function drawCalligraphyArt(ctx, replay, rect, progress = 1.0, snapshot = null, lang = 'zh') {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = '#050506';
  ctx.fillRect(x, y, w, h);

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const scale = Math.min(w, h) / 7400;

  ctx.strokeStyle = 'rgba(232, 229, 222, 0.16)';
  ctx.setLineDash([2, 6]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 3500 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const toCanvas = (wx, wy) => ({ px: cx + wx * scale, py: cy + wy * scale });

  if (snapshot) {
    for (let i = 0; i < snapshot.ships.length; i++) {
      const [sx, sy, st] = snapshot.ships[i];
      const { px, py } = toCanvas(sx, sy);
      ctx.fillStyle = st === ShipState.DESTROYED ? 'rgba(212, 87, 60, 0.4)'
        : st === ShipState.AHEAD_FOUR ? '#ffffff'
        : st === ShipState.ESCAPED ? '#9fb9cc'
        : (st === ShipState.DEEP_SEA_PREP || st === ShipState.DEEP_SEA_READY) ? '#7fa3c4'
        : 'rgba(232, 229, 222, 0.5)';
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
    const dp = toCanvas(snapshot.dropletX, snapshot.dropletY);
    ctx.strokeStyle = 'rgba(245, 248, 251, 0.8)';
    ctx.lineWidth = 1;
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

    ctx.font = `400 13px ${CARD_MONO}`;
    ctx.fillStyle = 'rgba(232, 229, 222, 0.7)';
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
    ctx.fillStyle = k.isSpearCut ? 'rgba(255, 255, 255, 0.9)' : k.isFusion ? 'rgba(212, 87, 60, 0.5)' : 'rgba(190, 70, 48, 0.26)';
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
      grad.addColorStop(0, 'rgba(169, 148, 200, 0.12)');
      grad.addColorStop(1, '#a994c8');
    } else {
      grad.addColorStop(0, 'rgba(159, 185, 204, 0.1)');
      grad.addColorStop(1, e.isHero ? '#ffffff' : '#9fb9cc');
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
      ctx.font = `400 11px ${CARD_MONO}`;
      ctx.fillStyle = e.overGDead ? '#a994c8' : 'rgba(232, 229, 222, 0.8)';
      const prefix = e.overGDead ? '† ' : '↗ ';
      ctx.fillText(`${prefix}${lang === 'en' ? e.nameEn : e.nameZh}`, Math.min(x + w - 95, Math.max(x + 8, p1.px - 22)), Math.min(y + h - 10, Math.max(y + 18, p1.py - 6)));
    }
  }

  // Silver-white Droplet Postman polyline
  const verts = replay.dropletVertices;
  if (verts.length > 1) {
    ctx.strokeStyle = 'rgba(245, 248, 251, 0.82)';
    ctx.lineWidth = 1.2;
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
  const spacing = (px) => { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; };
  const M = 84;

  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, W, H);

  const sideTag = summary.playerSide === 'droplet' ? t.t('playDroplet') : t.t('playFleet');
  ctx.fillStyle = 'rgba(232, 229, 222, 0.42)';
  ctx.font = `400 22px ${CARD_MONO}`;
  spacing(6);
  ctx.fillText(t.t('title'), M, 112);
  ctx.textAlign = 'right';
  ctx.fillText(`${sideTag}  #${summary.seedCode}`, W - M, 112);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(232, 229, 222, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 140);
  ctx.lineTo(W - M, 140);
  ctx.stroke();

  const rankMap = summary.playerSide === 'droplet' ? t.dict().ranksDroplet : t.dict().ranksFleet;
  const rankInfo = rankMap[summary.rank] || rankMap.D;

  ctx.fillStyle = '#f5f8fb';
  ctx.font = `400 150px ${CARD_SERIF}`;
  spacing(0);
  ctx.fillText(summary.rank, M - 6, 312);
  const rankW = ctx.measureText(summary.rank).width;

  ctx.fillStyle = '#e8e5de';
  ctx.font = `400 40px ${CARD_SERIF}`;
  spacing(4);
  wrapText(ctx, rankInfo.title, M + rankW + 40, 236, W - M * 2 - rankW - 40, 52);
  ctx.fillStyle = 'rgba(232, 229, 222, 0.42)';
  ctx.font = `400 24px ${CARD_MONO}`;
  spacing(4);
  ctx.fillText(`${t.t('statScore')}  ${summary.score.toLocaleString()}`, M + rankW + 40, 312);

  const artRect = { x: M, y: 372, w: W - M * 2, h: 640 };
  drawCalligraphyArt(ctx, summary.replay, artRect, 1.0, null, t.lang);
  ctx.strokeStyle = 'rgba(232, 229, 222, 0.12)';
  ctx.strokeRect(artRect.x + 0.5, artRect.y + 0.5, artRect.w - 1, artRect.h - 1);

  const yStats = 1080;
  const cols = [
    { label: t.t('statKills'), value: `${summary.destroyed}/${summary.totalShips}` },
    { label: t.t('statEscapes'), value: `${summary.escaped}` },
    { label: t.t('statMaxChain'), value: `×${summary.maxChain}` },
    { label: t.t('statSpearCuts'), value: `${summary.spearCuts}` },
  ];
  const colW = (W - M * 2) / cols.length;
  cols.forEach((c, idx) => {
    const cx = M + idx * colW;
    ctx.fillStyle = 'rgba(232, 229, 222, 0.4)';
    ctx.font = `400 19px ${CARD_SANS}`;
    spacing(4);
    ctx.fillText(c.label, cx, yStats);
    ctx.fillStyle = '#e8e5de';
    ctx.font = `300 46px ${CARD_MONO}`;
    spacing(0);
    ctx.fillText(c.value, cx, yStats + 58);
  });

  const ratio = summary.escaped >= 2 ? `${Math.round((summary.escaped / 2) * 100)}%` : `${summary.escaped}/2`;
  const histLine = summary.playerSide === 'fleet'
    ? t.t('historyCompareFleet', { e: summary.escaped, ratio })
    : t.t('historyCompareDroplet', { k: summary.destroyed, total: summary.totalShips, time: formatCardClock(summary.elapsedSec) });

  ctx.fillStyle = 'rgba(212, 87, 60, 0.7)';
  ctx.fillRect(M, 1182, 2, 30);
  ctx.fillStyle = 'rgba(232, 229, 222, 0.7)';
  ctx.font = `400 23px ${CARD_SANS}`;
  spacing(1);
  ctx.fillText(histLine, M + 22, 1206);

  ctx.fillStyle = 'rgba(232, 229, 222, 0.82)';
  ctx.font = `400 27px ${CARD_SERIF}`;
  spacing(2);
  wrapText(ctx, rankInfo.quote, M, 1266, W - M * 2, 42);

  const footnote = summary.playerSide === 'droplet'
    ? t.t('casualtyNoteDroplet', { n: summary.vaporizedCrew.toLocaleString() })
    : t.t('casualtyNoteFleet', { n: summary.rescuedCrew.toLocaleString() });
  ctx.fillStyle = 'rgba(217, 179, 168, 0.75)';
  ctx.font = `400 20px ${CARD_SERIF}`;
  spacing(1);
  ctx.fillText(footnote, M, 1366);

  ctx.fillStyle = 'rgba(232, 229, 222, 0.3)';
  ctx.font = `400 17px ${CARD_MONO}`;
  spacing(4);
  ctx.fillText(t.t('disclaimer'), M, H - 40);
  ctx.textAlign = 'right';
  ctx.fillText('DROPLET2000.COM', W - M, H - 40);
  ctx.textAlign = 'left';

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
      return `【DOOMSDAY: THE DROPLET】#${summary.seedCode}\nI purged ${summary.destroyed}/${summary.totalShips} warships in ${formatCardClock(summary.elapsedSec)} (Max Chain ×${summary.maxChain}) · Rank [${summary.rank} · ${rankTitle}]\n${gridText}\nHow many ships can YOU save on this exact seed?\n${url}`;
    }
    return `【DOOMSDAY: THE DROPLET】#${summary.seedCode}\nCanon saved 2 ships — I led ${summary.escaped} warships out at Ahead Four! Rank [${summary.rank} · ${rankTitle}]\n${gridText}\nThink you can purge them all as The Droplet?\n${url}`;
  }

  if (summary.playerSide === 'droplet') {
    return `【末日之战：水滴】#${summary.seedCode}\n我指挥水滴用时 ${formatCardClock(summary.elapsedSec)} 歼灭 ${summary.destroyed}/${summary.totalShips} 艘战舰（最高连穿×${summary.maxChain}），评级【${summary.rank} · ${rankTitle}】！\n${gridText}\n同一颗种子，换你指挥人类舰队能救出几艘？\n${url}`;
  }
  return `【末日之战：水滴】#${summary.seedCode}\n原著仅逃出 2 艘——我掩护 ${summary.escaped} 艘战舰进入前进四逃入深空！评级【${summary.rank} · ${rankTitle}】！\n${gridText}\n同一颗种子，换你扮演水滴来围猎试试？\n${url}`;
}
