[English](./OBSERVABILITY.md) | [简体中文](./OBSERVABILITY.zh-CN.md)

# Observability, Structured Logs & Analytics Guide

`droplet2000.com` uses Cloudflare's native zero-ops observability stack — **Workers Observability (Logs + Traces)**, **Workers Analytics Engine (`droplet2000_metrics`)**, and **Cloudflare Web Analytics** — configured in [`wrangler.jsonc`](../wrangler.jsonc) and implemented in [`worker/telemetry.js`](../worker/telemetry.js).

## Privacy & Offline Red Lines

- **Offline standalone bundle (`dist/index.html`)**: Makes **zero network calls** (`sendGameplayMetric` is gated behind `window.__DROPLET_ONLINE__`, which is injected only in `--site` production builds).
- **Zero PII / Zero Secrets**: Logs and Analytics Engine points never record plaintext IP addresses, Turnstile tokens, `VERIFY_ADMIN_TOKEN`, `GITHUB_DISPATCH_TOKEN`, cookies, or user-identifiable browser fingerprints. Only coarse 2-letter `CF-IPCountry` codes and anonymous match/API aggregates are recorded.
- **Fail-Safe**: Every telemetry write is wrapped in `try/catch` and uses non-blocking `navigator.sendBeacon` / `env.ANALYTICS.writeDataPoint()` so telemetry can never block or break gameplay or API requests.

---

## 1. Signal Layers at a Glance

| Layer | Purpose | Retention (Free Tier) | Where to View |
| :--- | :--- | :--- | :--- |
| **D1 Permanent Daily Rollups (`metrics_daily`) & `/stats`** | Permanent Prometheus-style daily counter rollups (~30–60 rows/day) + all-time vault totals | **Permanent** (inside D1 5 GB free tier) | Private `https://droplet2000.com/stats` (gated by `STATS_ADMIN_TOKEN`) |
| **Workers Observability (Logs & Traces)** | Structured JSON business & error logs, HTTP status/latency, D1/fetch trace spans | 3 days (0.5 GB / day) | Cloudflare Dashboard → **Compute → Observability → Queries** |
| **Workers Analytics Engine (`droplet2000_metrics`, optional)** | 90-day SQL time-series dataset (forward-compatible when provisioned) | 90 days (when enabled) | Cloudflare **Analytics Engine SQL API** or Grafana |
| **Cloudflare Web Analytics** | Cookie-free frontend PV / UV, referrers, countries, Core Web Vitals | 6 months | Cloudflare Dashboard → **Analytics & Logs → Web Analytics** |
| **Real-Time CLI Tail** | Live streaming logs during debugging | Real-time | `wrangler tail droplet2000` |

### Private `/stats` Dashboard Setup
- Apply D1 migration [`migrations/0004_metrics_rollup.sql`](../migrations/0004_metrics_rollup.sql) (`wrangler d1 migrations apply droplet2000-db --remote`).
- Set a dedicated Cloudflare Worker secret: `wrangler secret put STATS_ADMIN_TOKEN` (if omitted, `/api/internal/stats` falls back to `VERIFY_ADMIN_TOKEN`).
- Open `/stats` (`X-Robots-Tag: noindex, nofollow`), enter the token once per browser session, and inspect 7D / 30D / 90D / ALL trends, Droplet vs Fleet rank distributions, country/device splits, errors, and top shared battles.

---

## 2. Structured Workers Logs Catalog

Every structured log emitted by [`worker/telemetry.js`](../worker/telemetry.js) is a flat JSON object indexed automatically by Cloudflare Workers Observability Query Builder.

### A. Business & Gameplay Events (`level: "info"`)

| `event` | Trigger | Key Indexed Fields |
| :--- | :--- | :--- |
| `match_start` | Player starts a match (`POST /api/metrics`) | `side` (`droplet`/`fleet`), `mode` (`daily`/`custom`/`challenge`), `lang` (`zh`/`en`), `device` (`desktop`/`mobile`), `country` |
| `match_end` | Player finishes a match (`POST /api/metrics`) | `side`, `mode`, `rank` (`SSS`–`D`), `score`, `destroyed`, `escaped`, `elapsedSec`, `avgDistKm`, `lang`, `device`, `country` |
| `replay_watch` | Player opens any replay (`POST /api/metrics`) | `side`, `mode` (`featured`/`daily`/`shared`/`local`/`coach`), `lang`, `device`, `country` |
| `daily_board_view` | Daily / All-Time 20 board loaded (`GET /api/daily`) | `side`, `mode` (`day`/`alltime`), `day`, `totalEntries`, `totalDays`, `country` |
| `daily_submit` | Score submitted to Daily Battle (`POST /api/daily/submit`) | `side`, `dailyKey`, `rank`, `score`, `destroyed`, `escaped`, `elapsedSec`, `avgDistKm`, `position`, `totalEntries`, `improved`, `isNewPlayer`, `shareCode`, `country` |
| `daily_verified` | 60Hz verifier finishes a batch (`POST /api/internal/verify-results`) | `updated`, `verifiedCount`, `rejectedCount`, `detail` (`all_clean`/`has_rejected`) |
| `verify_dispatch_triggered` | Worker triggers GitHub Actions instant verify | `repo` |
| `replay_shared` | Player generates/reuses a short URL (`POST /api/replays/share`) | `side`, `source` (`daily`/`shared`), `reused`, `rank`, `score`, `destroyed`, `escaped`, `seed`, `shareCode`, `country` |
| `share_page_open` | Someone or a social preview bot opens `/r/:code` | `side`, `source`, `rank`, `shareCode`, `seed`, `isBotPreview` (`true`/`false`), `detail` (`bot`/`human`), `country` |
| `replay_viewed` | Game fetches replay payload (`GET /api/replays/:code`) | `side`, `source`, `rank`, `shareCode`, `seed`, `country` |

### B. Error & Security Events (`level: "warn"` or `"error"`)

| `event` | Level | HTTP Status | Trigger & Diagnostic Fields |
| :--- | :---: | :---: | :--- |
| `worker_unhandled_error` | `error` | `500` | Uncaught exception in `/api/*` or `/r/:code` (`route`, `method`, `path`, `error`) |
| `db_unavailable` | `error` | `503` | Missing `env.DB` binding (`route`) |
| `share_alloc_failed` | `error` | `503` | Share code collision retries exhausted (`route`, `side`) |
| `turnstile_failed` | `warn` | `403` | Daily submit Turnstile rejected (`reason`: `missing_token`, `siteverify_rejected:...`, `action_mismatch`, `hostname_mismatch`, `siteverify_http_*`, `siteverify_exception:*`) |
| `rate_limited` | `warn` | `429` | Per-minute or daily IP quota exceeded (`route`, `detail`: `submit_min`/`share_min`/`share_day`/`metrics`, `count`, `limit`) |
| `validation_failed` | `warn` | `400`/`413` | Invalid JSON, oversized body, engine mismatch, or invalid `DDR1:` replay (`route`, `detail`, `error`) |
| `callsign_taken` | `warn` | `409` | Custom English callsign already owned by another player (`side`, `detail`: `dailyKey`) |
| `verify_auth_failed` | `warn` | `401` | Invalid Bearer token on `/api/internal/*` (`route`) |
| `verify_dispatch_failed` | `warn` | `4xx`/`5xx` | GitHub `workflow_dispatch` trigger failed (`status`, `reason`, `error`) |
| `share_not_found` | `warn` | `404` | Unknown or expired `/r/:code` or `/api/replays/:code` (`route`, `detail`) |
| `daily_replay_not_found` | `warn` | `404` | Unknown `/api/daily/replay/:id` |

---

## 3. Optional Workers Analytics Engine Schema (`droplet2000_metrics`)

> **Note**: [`worker/telemetry.js`](../worker/telemetry.js) automatically writes to `env.ANALYTICS` whenever the `analytics_engine_datasets` binding is uncommented in [`wrangler.jsonc`](../wrangler.jsonc). On Cloudflare Free accounts that have not been provisioned for Analytics Engine (error `[10089]`), the binding stays commented out while **Workers Observability Structured Logs + Traces** remain 100% active for all 10 business events and 11 error events.

All metrics written via `env.ANALYTICS.writeDataPoint()` follow one locked schema so every SQL query stays consistent across the full 90-day retention window:

| Column | Meaning | Example Values |
| :--- | :--- | :--- |
| `index1` | Event name (sampling key) | `match_start`, `match_end`, `replay_watch`, `daily_board_view`, `daily_submit`, `daily_verified`, `replay_shared`, `share_page_open`, `replay_viewed`, `error` |
| `blob1` | Event name | Same as `index1` |
| `blob2` | Player side | `droplet`, `fleet`, `''` |
| `blob3` | Mode / source / error route | `daily`, `custom`, `challenge`, `day`, `alltime`, `shared`, `featured`, `local`, `coach`, `/api/daily/submit` |
| `blob4` | Match rank | `SSS`, `S`, `A`, `B`, `C`, `D`, `''` |
| `blob5` | Country (`CF-IPCountry`) | `US`, `CN`, `JP`, `DE`, `''` |
| `blob6` | Detail tag | `zh:desktop`, `en:mobile`, `new`, `improved`, `reused:daily`, `human`, `bot`, `share_day` |
| `blob7` | Outcome / error reason | `ok`, `turnstile_failed`, `rate_limited`, `validation_failed`, `callsign_taken`, `not_found`, `unhandled_error` |
| `double1` | Primary value | Match `score`, HTTP `status` (when `blob1='error'`), or `entries` / `updated` count |
| `double2` | Escaped ships / verified count | `escaped` (matches/submits/shares) or `verifiedCount` (`daily_verified`) |
| `double3` | Destroyed ships / rejected count | `destroyed` (matches/submits/shares) or `rejectedCount` (`daily_verified`) |
| `double4` | Match duration (seconds) | `elapsedSec` |
| `double5` | Droplet path efficiency | `avgDistKm` |

> **Sampling rule**: Always aggregate counts with `SUM(_sample_interval)` and weighted averages with `SUM(doubleX * _sample_interval) / SUM(_sample_interval)`.

---

## 4. Cloudflare Dashboard Setup (Recommended Panels)

### A. Workers Observability Query Builder (No SQL Needed — Works Immediately)

Open **Cloudflare Dashboard → Workers & Pages → `droplet2000` → Observability → Investigate (Query Builder)** and save these 6 views:

1. **Errors & Security Alerts (24h)**
   - **Filter**: `$metadata.message` or JSON field `level` IN (`warn`, `error`)
   - **Visualize**: `COUNT`, **Group By**: `event`, `status`, `reason`
2. **Unhandled 5xx & Crashes**
   - **Filter**: `level = "error"` OR `$workers.outcome != "ok"`
   - **Visualize**: `COUNT`, **Group By**: `route`, `event`
3. **Gameplay Funnel (Start → Finish → Daily Submit → Share)**
   - **Filter**: `event` IN (`match_start`, `match_end`, `daily_submit`, `replay_shared`)
   - **Visualize**: `COUNT` (Timeseries), **Group By**: `event`
4. **Faction Pick Rate & Rank Distribution**
   - **Filter**: `event = "match_end"`
   - **Visualize**: `COUNT`, **Group By**: `side`, `rank`
5. **Share Short Link Traffic (Human vs Social Card Bots)**
   - **Filter**: `event` IN (`share_page_open`, `replay_viewed`)
   - **Visualize**: `COUNT`, **Group By**: `event`, `detail` (`human` vs `bot`), `mode` (`daily` vs `shared`)
6. **60Hz Anti-Cheat Verifier Health**
   - **Filter**: `event` IN (`daily_verified`, `verify_dispatch_failed`)
   - **Visualize**: `COUNT`, **Group By**: `event`, `detail`

### B. Analytics Engine 90-Day SQL Queries

Run via `POST https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/analytics_engine/sql` (with an API Token carrying `Account Analytics: Read`):

```sql
-- 1. Daily Match Starts, Completions, Daily Submits & Shares (Last 30 Days)
SELECT
  toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day,
  blob1 AS event,
  SUM(_sample_interval) AS total
FROM droplet2000_metrics
WHERE timestamp >= NOW() - INTERVAL '30' DAY
  AND blob1 IN ('match_start', 'match_end', 'daily_submit', 'replay_shared', 'share_page_open')
GROUP BY day, event
ORDER BY day DESC, total DESC;
```

```sql
-- 2. Faction Pick Rate, Rank Distribution & Average Score (Last 30 Days)
SELECT
  blob2 AS side,
  blob4 AS rank,
  SUM(_sample_interval) AS matches,
  ROUND(SUM(double1 * _sample_interval) / SUM(_sample_interval)) AS avg_score,
  ROUND(SUM(double2 * _sample_interval) / SUM(_sample_interval), 1) AS avg_escaped,
  ROUND(SUM(double4 * _sample_interval) / SUM(_sample_interval)) AS avg_sec
FROM droplet2000_metrics
WHERE timestamp >= NOW() - INTERVAL '30' DAY
  AND blob1 = 'match_end'
GROUP BY side, rank
ORDER BY side, matches DESC;
```

```sql
-- 3. Error & Security Blocks Breakdown (Last 7 Days)
SELECT
  blob3 AS route,
  blob7 AS reason,
  blob6 AS detail,
  double1 AS http_status,
  SUM(_sample_interval) AS hits
FROM droplet2000_metrics
WHERE timestamp >= NOW() - INTERVAL '7' DAY
  AND blob1 = 'error'
GROUP BY route, reason, detail, http_status
ORDER BY hits DESC;
```

```sql
-- 4. Share Link Viral Opens: Human vs Social Preview Crawlers (Last 30 Days)
SELECT
  blob3 AS source,
  blob6 AS visitor_type,
  SUM(_sample_interval) AS opens
FROM droplet2000_metrics
WHERE timestamp >= NOW() - INTERVAL '30' DAY
  AND blob1 = 'share_page_open'
GROUP BY source, visitor_type
ORDER BY opens DESC;
```

```sql
-- 5. Player Geography & Language/Device Split (Last 30 Days)
SELECT
  blob5 AS country,
  blob6 AS lang_device,
  SUM(_sample_interval) AS matches
FROM droplet2000_metrics
WHERE timestamp >= NOW() - INTERVAL '30' DAY
  AND blob1 = 'match_start'
GROUP BY country, lang_device
ORDER BY matches DESC
LIMIT 25;
```

---

## 5. Live Terminal Debugging

Stream live production logs directly from your terminal:

```bash
# All live events
wrangler tail droplet2000 --format pretty

# Only warnings & errors
wrangler tail droplet2000 --status error
```
