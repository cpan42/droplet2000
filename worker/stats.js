// Private D1 Permanent Metrics & Vault Dashboard (/stats + GET /api/internal/stats).
// Zero external dependencies/CDNs; protected by STATS_ADMIN_TOKEN (falls back to VERIFY_ADMIN_TOKEN).

import { utcDateKey, timingSafeEqualStrings } from './validate.js';
import { jsonResponse } from './daily.js';
import { getRequestCountry, recordErrorEvent } from './telemetry.js';

const RANK_ORDER = ['SSS', 'S', 'A', 'B', 'C', 'D'];

async function authorizeStats(request, env) {
  const expected = String(env.STATS_ADMIN_TOKEN || env.VERIFY_ADMIN_TOKEN || '').trim();
  if (!expected) return false;
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const provided = auth.slice(7).trim();
  return timingSafeEqualStrings(provided, expected);
}

function buildDayRange(days, nowMs) {
  const out = [];
  const baseDayMs = Math.floor(nowMs / 86_400_000) * 86_400_000;
  for (let i = days - 1; i >= 0; i--) {
    out.push(utcDateKey(baseDayMs - i * 86_400_000));
  }
  return out;
}

// GET /api/internal/stats?days=30
export async function handleInternalStats(request, env, url, nowMs = Date.now(), ctx = null) {
  if (!(await authorizeStats(request, env))) {
    recordErrorEvent(env, {
      ctx,
      nowMs,
      level: 'warn',
      event: 'stats_auth_failed',
      route: '/api/internal/stats',
      status: 401,
      reason: 'unauthorized',
      country: getRequestCountry(request),
    });
    return jsonResponse({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawDays = String(url.searchParams.get('days') || '30').toLowerCase();
  const isAll = rawDays === 'all';
  const days = isAll ? 365 : Math.max(1, Math.min(365, Math.floor(Number(rawDays) || 30)));
  const toDay = utcDateKey(nowMs);
  const fromDay = isAll ? '2000-01-01' : utcDateKey(nowMs - (days - 1) * 86_400_000);

  const [rollupRes, dailyCounts, callsignCount, sharedTotals, topSharedRes] = await Promise.all([
    env.DB.prepare(
      `SELECT day, metric, dim, cnt, sum1, sum2, sum3
       FROM metrics_daily
       WHERE day >= ?1
       ORDER BY day ASC`
    )
      .bind(fromDay)
      .all()
      .catch(() => ({ results: [] })),

    env.DB.prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN verify_status = 'verified' THEN 1 ELSE 0 END) AS verified,
         SUM(CASE WHEN verify_status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN verify_status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
         COUNT(DISTINCT daily_key) AS active_days
       FROM daily_entries`
    )
      .first()
      .catch(() => null),

    env.DB.prepare(`SELECT COUNT(*) AS cnt FROM callsigns`)
      .first()
      .catch(() => null),

    env.DB.prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(views), 0) AS total_views FROM shared_replays`)
      .first()
      .catch(() => null),

    env.DB.prepare(
      `SELECT share_code, seed, player_side, nickname, rank, score, destroyed, escaped, views, created_at
       FROM shared_replays
       ORDER BY views DESC, created_at DESC
       LIMIT 10`
    )
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const rows = rollupRes?.results || [];
  const dayBuckets = new Map();
  if (!isAll && days <= 90) {
    for (const d of buildDayRange(days, nowMs)) {
      dayBuckets.set(d, {
        day: d,
        matchStart: 0,
        matchEnd: 0,
        dailySubmit: 0,
        replayShared: 0,
        shareOpensHuman: 0,
        errors: 0,
      });
    }
  }
  const ensureDay = (d) => {
    if (!dayBuckets.has(d)) {
      dayBuckets.set(d, {
        day: d,
        matchStart: 0,
        matchEnd: 0,
        dailySubmit: 0,
        replayShared: 0,
        shareOpensHuman: 0,
        errors: 0,
      });
    }
    return dayBuckets.get(d);
  };

  const kpis = {
    matchStart: 0,
    matchEnd: 0,
    completionRate: 0,
    dailyBoardViews: 0,
    dailySubmits: 0,
    replayWatches: 0,
    replayShared: 0,
    shareOpensHuman: 0,
    shareOpensBot: 0,
    replayViews: 0,
    errors5xx: 0,
    errors4xx: 0,
  };

  const mkFaction = () => ({
    starts: 0,
    ends: 0,
    sumScore: 0,
    sumEscaped: 0,
    sumSec: 0,
    ranks: Object.fromEntries(RANK_ORDER.map((r) => [r, 0])),
  });
  const factions = { droplet: mkFaction(), fleet: mkFaction() };
  const clients = { zh: 0, en: 0, desktop: 0, mobile: 0 };
  const countryMap = new Map();
  const errorMap = new Map();
  const verifier = { updated: 0, verified: 0, rejected: 0 };

  for (const r of rows) {
    const cnt = Number(r.cnt || 0);
    const sum1 = Number(r.sum1 || 0);
    const sum2 = Number(r.sum2 || 0);
    const sum3 = Number(r.sum3 || 0);
    const dim = String(r.dim || '');
    const bucket = ensureDay(r.day);

    switch (r.metric) {
      case 'match_start': {
        kpis.matchStart += cnt;
        bucket.matchStart += cnt;
        const side = dim.split(':')[0];
        if (factions[side]) factions[side].starts += cnt;
        break;
      }
      case 'match_end': {
        kpis.matchEnd += cnt;
        bucket.matchEnd += cnt;
        const [side, rank] = dim.split(':');
        if (factions[side]) {
          factions[side].ends += cnt;
          factions[side].sumScore += sum1;
          factions[side].sumEscaped += sum2;
          factions[side].sumSec += sum3;
          if (Object.prototype.hasOwnProperty.call(factions[side].ranks, rank)) {
            factions[side].ranks[rank] += cnt;
          }
        }
        break;
      }
      case 'daily_board_view':
        kpis.dailyBoardViews += cnt;
        break;
      case 'daily_submit':
        kpis.dailySubmits += cnt;
        bucket.dailySubmit += cnt;
        break;
      case 'daily_verified':
        verifier.updated += cnt;
        verifier.verified += sum1;
        verifier.rejected += sum2;
        break;
      case 'replay_watch':
        kpis.replayWatches += cnt;
        break;
      case 'replay_shared':
        kpis.replayShared += cnt;
        bucket.replayShared += cnt;
        break;
      case 'share_page_open':
        if (dim.endsWith(':bot')) {
          kpis.shareOpensBot += cnt;
        } else {
          kpis.shareOpensHuman += cnt;
          bucket.shareOpensHuman += cnt;
        }
        break;
      case 'replay_viewed':
        kpis.replayViews += cnt;
        break;
      case 'client': {
        const [lang, dev] = dim.split(':');
        if (lang === 'zh') clients.zh += cnt;
        else if (lang === 'en') clients.en += cnt;
        if (dev === 'desktop') clients.desktop += cnt;
        else if (dev === 'mobile') clients.mobile += cnt;
        break;
      }
      case 'geo':
        countryMap.set(dim, (countryMap.get(dim) || 0) + cnt);
        break;
      case 'error': {
        bucket.errors += cnt;
        const status = Number(dim.split(':')[1] || 0);
        if (status >= 500) kpis.errors5xx += cnt;
        else kpis.errors4xx += cnt;
        errorMap.set(dim, (errorMap.get(dim) || 0) + cnt);
        break;
      }
      default:
        break;
    }
  }

  kpis.completionRate = kpis.matchStart > 0 ? Math.round((kpis.matchEnd / kpis.matchStart) * 1000) / 10 : 0;

  const finalizeFaction = (f) => ({
    starts: f.starts,
    ends: f.ends,
    avgScore: f.ends > 0 ? Math.round(f.sumScore / f.ends) : 0,
    avgEscaped: f.ends > 0 ? Math.round((f.sumEscaped / f.ends) * 10) / 10 : 0,
    avgSec: f.ends > 0 ? Math.round(f.sumSec / f.ends) : 0,
    ranks: f.ranks,
  });

  const dailySeries = [...dayBuckets.values()].sort((a, b) => a.day.localeCompare(b.day));
  const countries = [...countryMap.entries()]
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);
  const errors = [...errorMap.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  return jsonResponse({
    window: { days: isAll ? 'all' : days, fromDay: dailySeries[0]?.day || fromDay, toDay, generatedAt: nowMs },
    kpis,
    dailySeries,
    factions: {
      droplet: finalizeFaction(factions.droplet),
      fleet: finalizeFaction(factions.fleet),
    },
    clients,
    countries,
    errors,
    verifier,
    vault: {
      dailyTotal: Number(dailyCounts?.total || 0),
      dailyVerified: Number(dailyCounts?.verified || 0),
      dailyPending: Number(dailyCounts?.pending || 0),
      dailyRejected: Number(dailyCounts?.rejected || 0),
      dailyDays: Number(dailyCounts?.active_days || 0),
      callsigns: Number(callsignCount?.cnt || 0),
      sharedReplays: Number(sharedTotals?.cnt || 0),
      sharedViews: Number(sharedTotals?.total_views || 0),
      topShared: (topSharedRes?.results || []).map((r) => ({
        shareCode: r.share_code,
        seed: r.seed,
        side: r.player_side,
        nickname: r.nickname,
        rank: r.rank,
        score: r.score,
        destroyed: r.destroyed,
        escaped: r.escaped,
        views: Number(r.views || 0),
        createdAt: r.created_at,
      })),
    },
  });
}

// GET /stats — Self-contained Cold Silence private telemetry dashboard (zero external assets, noindex)
export function handleStatsPage() {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>Telemetry · DOOMSDAY: THE DROPLET</title>
<style>
  :root{--bg:#07090c;--panel:#0c0f14;--hair:rgba(230,226,216,.13);--hair2:rgba(230,226,216,.26);--ink:#e6e2d8;--ink2:#9e9a90;--ink3:#6a6760;--brass:#d6b874;--ember:#d96b52;--slate:#7ca7c7;--sage:#7fb39c;--mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;--serif:Georgia,"Songti SC","Noto Serif SC",serif;}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh}
  a{color:var(--brass);text-decoration:none}a:hover{text-decoration:underline}
  .wrap{max-width:1180px;margin:0 auto;padding:24px 20px 56px}
  .top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--hair);padding-bottom:16px;margin-bottom:22px}
  .brand h1{margin:0;font:400 22px/1.2 var(--serif);letter-spacing:.08em}
  .brand p{margin:4px 0 0;color:var(--ink3);font:11px var(--mono);letter-spacing:.12em;text-transform:uppercase}
  .ctrls{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
  .btn{background:transparent;border:1px solid var(--hair);color:var(--ink2);font:12px var(--mono);padding:6px 11px;cursor:pointer;letter-spacing:.06em}
  .btn:hover{border-color:var(--hair2);color:var(--ink)}
  .btn.active{border-color:var(--brass);color:var(--brass);background:rgba(214,184,116,.08)}
  .btn.primary{background:var(--ink);color:var(--bg);border-color:var(--ink)}
  .gate{max-width:420px;margin:12vh auto 0;padding:28px;border:1px solid var(--hair2);background:var(--panel)}
  .gate h2{margin:0 0 8px;font:400 18px var(--serif)}
  .gate p{margin:0 0 16px;color:var(--ink2);font-size:12.5px}
  .gate input{width:100%;padding:9px 11px;background:#05070a;border:1px solid var(--hair2);color:var(--ink);font:13px var(--mono);margin-bottom:12px}
  .err{color:var(--ember);font:12px var(--mono);margin-top:8px}
  .hidden{display:none!important}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:20px}
  .card{border:1px solid var(--hair);background:var(--panel);padding:14px 16px}
  .card .lbl{font:10.5px var(--mono);color:var(--ink3);letter-spacing:.12em;text-transform:uppercase}
  .card .val{font:500 24px/1.25 var(--mono);margin-top:6px;color:var(--ink)}
  .card .sub{font:11px var(--mono);color:var(--ink2);margin-top:4px}
  .card.warn .val{color:var(--ember)}
  .card.gold .val{color:var(--brass)}
  .section{border:1px solid var(--hair);background:var(--panel);padding:16px 18px;margin-bottom:16px}
  .sec-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:12px;border-bottom:1px solid var(--hair);padding-bottom:8px}
  .sec-head h2{margin:0;font:400 14px var(--serif);letter-spacing:.08em}
  .sec-head span{font:11px var(--mono);color:var(--ink3)}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  @media(max-width:820px){.grid2{grid-template-columns:1fr}}
  .legend{display:flex;flex-wrap:wrap;gap:14px;font:11px var(--mono);color:var(--ink2);margin-bottom:8px}
  .dot{display:inline-block;width:8px;height:8px;margin-right:5px;vertical-align:middle}
  svg.chart{width:100%;height:210px;display:block}
  table{width:100%;border-collapse:collapse;font:12px var(--mono)}
  th,td{text-align:left;padding:7px 6px;border-bottom:1px solid var(--hair)}
  th{color:var(--ink3);font-weight:400;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase}
  td.num,th.num{text-align:right}
  .bar-row{display:grid;grid-template-columns:46px 1fr 56px;align-items:center;gap:10px;margin:6px 0;font:12px var(--mono)}
  .bar-track{height:8px;background:rgba(230,226,216,.07);position:relative}
  .bar-fill{height:100%;background:var(--brass)}
  .bar-fill.slate{background:var(--slate)}
  .bar-fill.sage{background:var(--sage)}
  .empty{color:var(--ink3);font:12px var(--mono);padding:14px 0;text-align:center}
</style>
</head>
<body>
<div class="wrap">
  <div id="gate" class="gate">
    <h2>DOOMSDAY · Telemetry Access</h2>
    <p>Enter your Cloudflare Worker stats token to query permanent D1 daily rollups and vault aggregates.</p>
    <form id="auth-form">
      <input id="inp-token" type="password" autocomplete="off" placeholder="STATS_ADMIN_TOKEN" required />
      <button class="btn primary" type="submit" style="width:100%">Unlock Dashboard</button>
    </form>
    <div id="auth-err" class="err hidden"></div>
  </div>

  <div id="dash" class="hidden">
    <div class="top">
      <div class="brand">
        <h1>DOOMSDAY: THE DROPLET · TELEMETRY</h1>
        <p id="meta-line">D1 PERMANENT DAILY ROLLUP</p>
      </div>
      <div class="ctrls">
        <button class="btn range-btn" data-days="7">7D</button>
        <button class="btn range-btn active" data-days="30">30D</button>
        <button class="btn range-btn" data-days="90">90D</button>
        <button class="btn range-btn" data-days="all">ALL</button>
        <button id="btn-refresh" class="btn">Refresh</button>
        <button id="btn-lock" class="btn">Lock</button>
      </div>
    </div>

    <div id="kpis" class="kpis"></div>

    <div class="section">
      <div class="sec-head">
        <h2>DAILY ACTIVITY TREND</h2>
        <span id="trend-sub">UTC DAYS</span>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:#e6e2d8"></i>Match Start</span>
        <span><i class="dot" style="background:#d6b874"></i>Match End</span>
        <span><i class="dot" style="background:#7fb39c"></i>Daily Submit</span>
        <span><i class="dot" style="background:#7ca7c7"></i>Human /r/ Opens</span>
        <span><i class="dot" style="background:#d96b52"></i>Errors</span>
      </div>
      <div id="trend-chart"></div>
    </div>

    <div class="grid2">
      <div class="section">
        <div class="sec-head"><h2>THE DROPLET · RANKS</h2><span id="droplet-meta"></span></div>
        <div id="droplet-ranks"></div>
      </div>
      <div class="section">
        <div class="sec-head"><h2>JOINT FLEET · RANKS</h2><span id="fleet-meta"></span></div>
        <div id="fleet-ranks"></div>
      </div>
    </div>

    <div class="grid2">
      <div class="section">
        <div class="sec-head"><h2>AUDIENCE &amp; GEOGRAPHY</h2><span id="client-meta"></span></div>
        <div id="geo-table"></div>
      </div>
      <div class="section">
        <div class="sec-head"><h2>ERRORS &amp; SECURITY BLOCKS</h2><span id="verifier-meta"></span></div>
        <div id="err-table"></div>
      </div>
    </div>

    <div class="section">
      <div class="sec-head"><h2>ALL-TIME D1 VAULT &amp; TOP SHARED BATTLES</h2><span id="vault-meta"></span></div>
      <div id="vault-table"></div>
    </div>
  </div>
</div>
<script>
(() => {
  const STORE_KEY = 'droplet2000_stats_token';
  let activeDays = '30';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (n) => Number(n || 0).toLocaleString();
  const fmtClock = (s) => String(Math.floor((s||0)/60)).padStart(2,'0') + ':' + String(Math.floor((s||0)%60)).padStart(2,'0');

  function getToken() { return sessionStorage.getItem(STORE_KEY) || ''; }
  function setToken(t) { if (t) sessionStorage.setItem(STORE_KEY, t); else sessionStorage.removeItem(STORE_KEY); }

  function renderChart(series) {
    if (!series || series.length === 0) return '<div class="empty">No daily rollup rows in this window yet.</div>';
    const W = 1000, H = 200, padL = 40, padR = 14, padT = 12, padB = 26;
    const iw = W - padL - padR, ih = H - padT - padB;
    const maxY = Math.max(1, ...series.map((d) => Math.max(d.matchStart, d.matchEnd, d.dailySubmit, d.shareOpensHuman, d.errors)));
    const xOf = (i) => padL + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
    const yOf = (v) => padT + ih - (v / maxY) * ih;
    const poly = (key, color, w = 1.8) => {
      const pts = series.map((d, i) => xOf(i).toFixed(1) + ',' + yOf(d[key] || 0).toFixed(1)).join(' ');
      return '<polyline fill="none" stroke="' + color + '" stroke-width="' + w + '" points="' + pts + '" />';
    };
    const gridLines = [0, 0.5, 1].map((f) => {
      const y = (padT + ih - f * ih).toFixed(1);
      const v = Math.round(maxY * f);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(230,226,216,0.09)" />' +
             '<text x="' + (padL - 6) + '" y="' + (Number(y) + 4) + '" fill="#6a6760" font-size="10" text-anchor="end" font-family="monospace">' + v + '</text>';
    }).join('');
    const step = Math.max(1, Math.ceil(series.length / 8));
    const labels = series.map((d, i) => ((i % step === 0 && (series.length - 1 - i) >= Math.ceil(step * 0.6)) || i === series.length - 1)
      ? '<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 6) + '" fill="#6a6760" font-size="10" text-anchor="middle" font-family="monospace">' + esc(d.day.slice(5)) + '</text>'
      : ''
    ).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '">' + gridLines +
      poly('matchStart', '#e6e2d8', 2) +
      poly('matchEnd', '#d6b874', 1.8) +
      poly('dailySubmit', '#7fb39c', 1.6) +
      poly('shareOpensHuman', '#7ca7c7', 1.6) +
      poly('errors', '#d96b52', 1.5) + labels + '</svg>';
  }

  function renderRanks(f, fillCls) {
    const order = ['SSS', 'S', 'A', 'B', 'C', 'D'];
    const total = Math.max(1, f.ends || 0);
    return order.map((rk) => {
      const c = Number(f.ranks?.[rk] || 0);
      const pct = Math.round((c / total) * 100);
      return '<div class="bar-row"><span>' + rk + '</span><div class="bar-track"><div class="bar-fill ' + fillCls + '" style="width:' + pct + '%"></div></div><span style="text-align:right">' + fmt(c) + '</span></div>';
    }).join('');
  }

  function renderData(d) {
    const k = d.kpis, v = d.vault;
    $('meta-line').textContent = 'WINDOW ' + d.window.fromDay + ' -> ' + d.window.toDay + ' UTC · GENERATED ' + new Date(d.window.generatedAt).toISOString().slice(11, 19) + ' UTC';
    $('kpis').innerHTML = [
      ['MATCHES STARTED', fmt(k.matchStart), 'Completed ' + fmt(k.matchEnd) + ' (' + k.completionRate + '%)', ''],
      ['DAILY SUBMITS', fmt(k.dailySubmits), 'Board views ' + fmt(k.dailyBoardViews), 'gold'],
      ['SHARE LINKS', fmt(k.replayShared), 'Replays watched ' + fmt(k.replayWatches), ''],
      ['SHORT LINK OPENS', fmt(k.shareOpensHuman), 'Social preview bots ' + fmt(k.shareOpensBot), ''],
      ['ALL-TIME VAULT', fmt(v.dailyVerified) + ' / ' + fmt(v.sharedReplays), 'Verified daily / Shared links', 'gold'],
      ['ERRORS (5XX / 4XX)', fmt(k.errors5xx) + ' / ' + fmt(k.errors4xx), '5xx server / 4xx blocks', k.errors5xx > 0 ? 'warn' : ''],
    ].map(([l, val, sub, cls]) => '<div class="card ' + cls + '"><div class="lbl">' + l + '</div><div class="val">' + val + '</div><div class="sub">' + sub + '</div></div>').join('');

    $('trend-sub').textContent = d.dailySeries.length + ' UTC DAYS';
    $('trend-chart').innerHTML = renderChart(d.dailySeries);

    const fd = d.factions.droplet, ff = d.factions.fleet;
    $('droplet-meta').textContent = 'Starts ' + fmt(fd.starts) + ' · Ends ' + fmt(fd.ends) + ' · Avg ' + fmt(fd.avgScore) + ' · ' + fd.avgEscaped + ' esc · ' + fmtClock(fd.avgSec);
    $('droplet-ranks').innerHTML = renderRanks(fd, '');
    $('fleet-meta').textContent = 'Starts ' + fmt(ff.starts) + ' · Ends ' + fmt(ff.ends) + ' · Avg ' + fmt(ff.avgScore) + ' · ' + ff.avgEscaped + ' esc · ' + fmtClock(ff.avgSec);
    $('fleet-ranks').innerHTML = renderRanks(ff, 'slate');

    $('client-meta').textContent = 'ZH ' + fmt(d.clients.zh) + ' · EN ' + fmt(d.clients.en) + ' · DESK ' + fmt(d.clients.desktop) + ' · MOB ' + fmt(d.clients.mobile);
    $('geo-table').innerHTML = d.countries.length
      ? '<table><thead><tr><th>Country</th><th class="num">Matches</th></tr></thead><tbody>' + d.countries.map((c) => '<tr><td>' + esc(c.country) + '</td><td class="num">' + fmt(c.count) + '</td></tr>').join('') + '</tbody></table>'
      : '<div class="empty">No country rollups in this window yet.</div>';

    $('verifier-meta').textContent = '60Hz Verifier: ' + fmt(d.verifier.verified) + ' ok / ' + fmt(d.verifier.rejected) + ' rej';
    $('err-table').innerHTML = d.errors.length
      ? '<table><thead><tr><th>Event : Status</th><th class="num">Hits</th></tr></thead><tbody>' + d.errors.map((e) => '<tr><td>' + esc(e.key) + '</td><td class="num">' + fmt(e.count) + '</td></tr>').join('') + '</tbody></table>'
      : '<div class="empty">Zero errors recorded in this window.</div>';

    $('vault-meta').textContent = 'Daily: ' + fmt(v.dailyTotal) + ' (' + fmt(v.dailyVerified) + '✓ · ' + fmt(v.dailyPending) + ' pending · ' + fmt(v.dailyRejected) + ' rej) · ' + fmt(v.callsigns) + ' callsigns · ' + fmt(v.sharedViews) + ' shared views';
    $('vault-table').innerHTML = v.topShared.length
      ? '<table><thead><tr><th>Link</th><th>Side</th><th>Callsign</th><th>Rank</th><th class="num">Score</th><th class="num">Esc</th><th class="num">Views</th></tr></thead><tbody>' +
        v.topShared.map((s) => '<tr><td><a href="/r/' + esc(s.shareCode) + '" target="_blank">/r/' + esc(s.shareCode) + '</a></td><td>' + esc(s.side) + '</td><td>' + esc(s.nickname) + '</td><td>' + esc(s.rank) + '</td><td class="num">' + fmt(s.score) + '</td><td class="num">' + fmt(s.escaped) + '</td><td class="num">' + fmt(s.views) + '</td></tr>').join('') +
        '</tbody></table>'
      : '<div class="empty">No shared custom battles stored yet.</div>';
  }

  async function loadStats(tok) {
    const res = await fetch('/api/internal/stats?days=' + encodeURIComponent(activeDays), {
      headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' },
    });
    if (res.status === 401) {
      setToken('');
      $('dash').classList.add('hidden');
      $('gate').classList.remove('hidden');
      $('auth-err').textContent = 'Invalid access token (401 Unauthorized).';
      $('auth-err').classList.remove('hidden');
      return false;
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    $('auth-err').classList.add('hidden');
    $('gate').classList.add('hidden');
    $('dash').classList.remove('hidden');
    renderData(data);
    return true;
  }

  $('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const tok = $('inp-token').value.trim();
    if (!tok) return;
    setToken(tok);
    try { await loadStats(tok); } catch (err) {
      $('auth-err').textContent = String(err.message || err);
      $('auth-err').classList.remove('hidden');
    }
  });
  document.querySelectorAll('.range-btn').forEach((b) => {
    b.addEventListener('click', () => {
      activeDays = b.dataset.days;
      document.querySelectorAll('.range-btn').forEach((x) => x.classList.toggle('active', x === b));
      if (getToken()) loadStats(getToken());
    });
  });
  $('btn-refresh').addEventListener('click', () => { if (getToken()) loadStats(getToken()); });
  $('btn-lock').addEventListener('click', () => {
    setToken('');
    $('inp-token').value = '';
    $('dash').classList.add('hidden');
    $('gate').classList.remove('hidden');
  });

  if (getToken()) loadStats(getToken());
})();
</script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
