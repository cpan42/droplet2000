// 3-Second "Calligraphy of Destruction" Replay, Pivotal Snapshots & 1080x1440 Star-Map Share Poster (V2.0)

import { reportChart } from '../render/reportChart.js';
import { reportScene } from '../core/fleetReport.js';
import { reportRank, reportStats, reportComparison, formatClock } from './settlement.js';
import { platform } from '../core/platform.js';

const CARD_MONO = '"SF Mono", ui-monospace, Menlo, Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace';
const CARD_SERIF_ZH = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
const CARD_SERIF_EN = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif';
const CARD_SANS_ZH = '"PingFang SC", "Hiragino Sans GB", -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const CARD_SANS_EN = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Segoe UI", "Noto Sans", sans-serif';

export function buildSharePosterCanvas(summary, t, demo = false) {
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

  const isEn = t.lang === 'en';
  const cardSerif = isEn ? CARD_SERIF_EN : CARD_SERIF_ZH;
  const cardSans = isEn ? CARD_SANS_EN : CARD_SANS_ZH;

  const sideTag = summary.playerSide === 'droplet' ? t.t('playDroplet') : t.t('playFleet');
  ctx.fillStyle = 'rgba(232, 229, 222, 0.42)';
  ctx.font = `400 22px ${CARD_MONO}`;
  spacing(isEn ? 2 : 6);
  ctx.fillText(t.t('title'), M, 112);
  ctx.textAlign = 'right';
  const sideInk = getComputedStyle(document.documentElement)
    .getPropertyValue(summary.playerSide === 'fleet' ? '--fleet-ink' : '--droplet-ink').trim();
  ctx.fillStyle = sideInk;
  ctx.fillText((demo ? 'AI · ' : '') + `${sideTag}  #${summary.seedCode}`, W - M, 112, W * .56);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(232, 229, 222, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 140);
  ctx.lineTo(W - M, 140);
  ctx.stroke();

  const rankInfo = reportRank(summary, t);

  ctx.fillStyle = '#f5f8fb';
  ctx.font = `400 150px ${cardSerif}`;
  spacing(0);
  ctx.fillText(summary.rank, M - 6, 312);
  const rankW = ctx.measureText(summary.rank).width;

  const textX = M + rankW + 40;
  const textWidth = W - M - textX;
  ctx.fillStyle = '#e8e5de';
  ctx.font = `400 ${isEn ? 32 : 40}px ${cardSerif}`;
  spacing(isEn ? 0 : 4);
  wrapText(ctx, rankInfo.title, textX, 212, textWidth, 39);
  ctx.fillStyle = 'rgba(232, 229, 222, 0.72)';
  ctx.font = `400 23px ${cardSans}`;
  spacing(isEn ? 1 : 3);
  const scoreLabel = t.t('statScore');
  ctx.fillText(scoreLabel, textX, 312);
  const scoreX = textX + ctx.measureText(scoreLabel).width + 24;
  ctx.fillStyle = sideInk;
  ctx.font = `500 54px ${CARD_MONO}`;
  spacing(1);
  ctx.fillText(summary.score.toLocaleString(), scoreX, 312, W - M - scoreX);

  spacing(0);
  const artRect = { x: M, y: 372, w: W - M * 2, h: 640 };
  const chart = document.createElement('canvas');
  reportChart(chart, reportScene(summary, t.lang)).draw();
  ctx.drawImage(chart, artRect.x, artRect.y, artRect.w, artRect.h);
  ctx.strokeStyle = 'rgba(232, 229, 222, 0.12)';
  ctx.strokeRect(artRect.x + 0.5, artRect.y + 0.5, artRect.w - 1, artRect.h - 1);

  const yStats = 1080;
  const cols = reportStats(summary, t).slice(0, 4);
  const colW = (W - M * 2) / cols.length;
  cols.forEach((c, idx) => {
    const cx = M + idx * colW;
    ctx.fillStyle = 'rgba(232, 229, 222, 0.4)';
    ctx.font = `400 19px ${cardSans}`;
    spacing(isEn ? 1 : 4);
    ctx.fillText(c.label, cx, yStats, colW - 12);
    ctx.fillStyle = '#e8e5de';
    ctx.font = `300 46px ${CARD_MONO}`;
    spacing(0);
    ctx.fillText(c.value, cx, yStats + 58, colW - 12);
  });

  const histLine = reportComparison(summary, t);

  ctx.fillStyle = 'rgba(212, 87, 60, 0.7)';
  ctx.fillRect(M, 1182, 2, 30);
  ctx.fillStyle = 'rgba(232, 229, 222, 0.7)';
  ctx.font = `400 23px ${cardSans}`;
  spacing(isEn ? 0 : 1);
  ctx.fillText(histLine, M + 22, 1206, W - 2 * M - 22);

  ctx.fillStyle = 'rgba(232, 229, 222, 0.82)';
  ctx.font = `400 27px ${cardSerif}`;
  spacing(isEn ? 0.5 : 2);
  wrapText(ctx, rankInfo.quote, M, 1266, W - M * 2, 42);

  const footnote = summary.playerSide === 'droplet'
    ? t.t('casualtyNoteDroplet', { n: summary.vaporizedCrew.toLocaleString() })
    : t.t('casualtyNoteFleet', { n: summary.rescuedCrew.toLocaleString() });
  ctx.fillStyle = 'rgba(217, 179, 168, 0.75)';
  ctx.font = `400 20px ${cardSerif}`;
  spacing(isEn ? 0 : 1);
  ctx.fillText(footnote, M, 1366, W - M * 2);

  ctx.fillStyle = 'rgba(232, 229, 222, 0.3)';
  ctx.font = `400 17px ${CARD_MONO}`;
  spacing(isEn ? 1.5 : 4);
  ctx.fillText(t.t('disclaimer'), M, H - 40);
  ctx.textAlign = 'right';
  ctx.fillText('DROPLET2000.COM', W - M, H - 40);
  ctx.textAlign = 'left';

  return canvas;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  let line = '';
  let cy = y;
  const parts = /[a-z]/i.test(text) ? text.split(/( +)/) : Array.from(text);
  for (const part of parts) {
    const test = line + part;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, cy);
      line = part.trimStart();
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

export function buildShareCopy(summary, t, demo = false) {
  const oppositeSide = summary.playerSide === 'droplet' ? 'fleet' : 'droplet';
  const url = platform.buildChallengeUrl({
    seed: summary.seedCode,
    side: oppositeSide,
    target: summary.score,
  });

  const score = summary.score.toLocaleString();
  const fleet = summary.playerSide === 'fleet';
  const result = demo ? 'AI · ' + reportComparison(summary, t) : fleet
    ? t.t('challengeFleetResult', { n: summary.escaped })
    : t.t('challengeDropletResult', { n: summary.destroyed, time: formatClock(summary.elapsedSec) });
  const invitation = t.t(fleet ? 'challengeAsDroplet' : 'challengeAsFleet');
  return [`${t.t('title')} · ${summary.rank} · ${score} ${t.t('scoreUnit')}`, result, invitation, url].join('\n');
}
