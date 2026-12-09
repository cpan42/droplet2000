[English](./OBSERVABILITY.md) | [简体中文](./OBSERVABILITY.zh-CN.md)

# 可观测性、结构化日志与业务指标指南

`droplet2000.com` 接入了 Cloudflare 原生零运维可观测性体系 —— **Workers Observability（结构化日志 + 链路追踪）**、**Workers Analytics Engine（`droplet2000_metrics` 时序指标库）** 与 **Cloudflare Web Analytics**，配置位于 [`wrangler.jsonc`](../wrangler.jsonc)，埋点实现位于 [`worker/telemetry.js`](../worker/telemetry.js)。

## 隐私与离线红线

- **离线单文件包（`dist/index.html`）零外联**：前端埋点 `sendGameplayMetric` 严格受 `window.__DROPLET_ONLINE__` 门控（仅 `--site` 线上构建注入），离线包维持 100% 零网络请求。
- **零 PII / 零密钥泄漏**：日志与指标绝不记录明文 IP、Turnstile Token、`VERIFY_ADMIN_TOKEN`、`GITHUB_DISPATCH_TOKEN`、Cookie 或浏览器指纹；仅记录两位国家码（`CF-IPCountry`）及匿名战局/接口聚合字段。
- **零侵入兜底**：所有埋点均经 `try/catch` 隔离并使用非阻塞 `navigator.sendBeacon` / `env.ANALYTICS.writeDataPoint()`，任何遥测异常均不会影响对局体验或 API 响应。

---

## 1. 三层可观测能力总览

| 信号层 | 用途 | 免费额度与留存 | 查看位置 |
| :--- | :--- | :--- | :--- |
| **D1 永久日聚合表（`metrics_daily`）+ `/stats` 私密看板** | 类似 Prometheus 按天分桶的原地累加计数器（每天仅 ~30–60 行）+ 全历史 D1 战局库统计 | **永久留存**（复用免费 5 GB D1） | 私密页面 `https://droplet2000.com/stats`（需 `STATS_ADMIN_TOKEN` 口令解锁） |
| **Workers Observability（日志与追踪）** | 结构化 JSON 业务/错误日志、接口状态码与延迟、D1/外调链路追踪 | 3 天留存（0.5 GB / 天） | Cloudflare 控制台 → **Compute → Observability → Queries** |
| **Workers Analytics Engine（可选扩展）** | 90 天 SQL 时序库（代码前向兼容，账号开通后一行开启） | 90 天（开通后） | Cloudflare **Analytics Engine SQL API** 或 Grafana |
| **Cloudflare Web Analytics** | 无 Cookie 前端 PV/UV、来源渠道、国家分布、Core Web Vitals | 6 个月留存 | Cloudflare 控制台 → **Analytics & Logs → Web Analytics** |
| **终端实时日志流** | 排障时实时看线上结构化日志 | 实时 | `wrangler tail droplet2000` |

### 私密 `/stats` 看板说明
- D1 迁移表：[`migrations/0004_metrics_rollup.sql`](../migrations/0004_metrics_rollup.sql)，通过 `(day, metric, dim)` 联合主键原地 `cnt = cnt + 1` 累加，不存逐条明细。
- 权限保护：`/stats` 响应带 `X-Robots-Tag: noindex, nofollow` 且不内嵌任何数据；数据接口 `GET /api/internal/stats?days=30` 需携带 `Authorization: Bearer <STATS_ADMIN_TOKEN>`（未单独配置时回退至 `VERIFY_ADMIN_TOKEN`）。
- 看板内容：支持 `7D / 30D / 90D / ALL` 切换，一屏展示开局/完局/提交/分享/短链真人打开/报错趋势图、水滴 vs 人类评级分布、中英文与桌面/手机占比、国家 Top 15、报错与 60Hz 验算统计、以及全历史最热门分享战局 Top 10。

---

## 2. 结构化 Workers 日志清单

[`worker/telemetry.js`](../worker/telemetry.js) 输出的所有日志均为扁平 JSON，Cloudflare Workers Observability Query Builder 会自动为每个字段建索引，可直接筛选、分组与画趋势图。

### A. 核心业务与玩法事件（`level: "info"`）

| `event` | 触发时机 | 核心可检索字段 |
| :--- | :--- | :--- |
| `match_start` | 玩家开局（`POST /api/metrics`） | `side`（`droplet`/`fleet`）、`mode`（`daily`/`custom`/`challenge`）、`lang`（`zh`/`en`）、`device`（`desktop`/`mobile`）、`country` |
| `match_end` | 玩家打完结算（`POST /api/metrics`） | `side`、`mode`、`rank`（`SSS`–`D`）、`score`、`destroyed`、`escaped`、`elapsedSec`、`avgDistKm`、`lang`、`device`、`country` |
| `replay_watch` | 玩家观看任意战局回放（`POST /api/metrics`） | `side`、`mode`（`featured`/`daily`/`shared`/`local`/`coach`）、`lang`、`device`、`country` |
| `daily_board_view` | 打开每日战局 / 历史 20 强榜单（`GET /api/daily`） | `side`、`mode`（`day`/`alltime`）、`day`、`totalEntries`、`totalDays`、`country` |
| `daily_submit` | 每日战局提交成绩上榜（`POST /api/daily/submit`） | `side`、`dailyKey`、`rank`、`score`、`destroyed`、`escaped`、`elapsedSec`、`avgDistKm`、`position`、`totalEntries`、`improved`、`isNewPlayer`、`shareCode`、`country` |
| `daily_verified` | 60Hz 确定性验算器回写一批结果（`POST /api/internal/verify-results`） | `updated`、`verifiedCount`、`rejectedCount`、`detail`（`all_clean`/`has_rejected`） |
| `verify_dispatch_triggered` | Worker 成功异步触发 GitHub Actions 即时验算 | `repo` |
| `replay_shared` | 玩家生成或复用分享短链（`POST /api/replays/share`） | `side`、`source`（`daily`/`shared`）、`reused`、`rank`、`score`、`destroyed`、`escaped`、`seed`、`shareCode`、`country` |
| `share_page_open` | 有人或社交卡片爬虫打开 `/r/:code` | `side`、`source`、`rank`、`shareCode`、`seed`、`isBotPreview`（`true`/`false`）、`detail`（`bot`/`human`）、`country` |
| `replay_viewed` | 前端拉取分享战局录像播放（`GET /api/replays/:code`） | `side`、`source`、`rank`、`shareCode`、`seed`、`country` |

### B. 重要报错与风控事件（`level: "warn"` / `"error"`）

| `event` | 级别 | HTTP 状态 | 触发场景与排障字段 |
| :--- | :---: | :---: | :--- |
| `worker_unhandled_error` | `error` | `500` | `/api/*` 或 `/r/:code` 未捕获异常（`route`、`method`、`path`、`error`） |
| `db_unavailable` | `error` | `503` | `env.DB` 绑定缺失（`route`） |
| `share_alloc_failed` | `error` | `503` | 分享短码碰撞重试耗尽（`route`、`side`） |
| `turnstile_failed` | `warn` | `403` | 每日战局提交 Turnstile 拦截（`reason`：`missing_token`、`siteverify_rejected:...`、`action_mismatch`、`hostname_mismatch`、`siteverify_http_*`、`siteverify_exception:*`） |
| `rate_limited` | `warn` | `429` | 触发分钟限流或单 IP 每日 50 次分享配额（`route`、`detail`：`submit_min`/`share_min`/`share_day`/`metrics`、`count`、`limit`） |
| `validation_failed` | `warn` | `400`/`413` | 非法 JSON、超 24KB 包体、版本不匹配或 `DDR1:` 守恒校验失败（`route`、`detail`、`error`） |
| `callsign_taken` | `warn` | `409` | 自定义英文代号已被他人占用（`side`、`detail`：`dailyKey`） |
| `verify_auth_failed` | `warn` | `401` | `/api/internal/*` 内部鉴权失败（`route`） |
| `verify_dispatch_failed` | `warn` | `4xx`/`5xx` | 触发 GitHub `workflow_dispatch` 失败（`status`、`reason`、`error`） |
| `share_not_found` | `warn` | `404` | 访问不存在的 `/r/:code` 或 `/api/replays/:code`（`route`、`detail`） |
| `daily_replay_not_found` | `warn` | `404` | 访问不存在的 `/api/daily/replay/:id` |

---

## 3. 可选扩展：Analytics Engine 数据表结构（`droplet2000_metrics`）

> **说明**：[`worker/telemetry.js`](../worker/telemetry.js) 已完整兼容 `env.ANALYTICS` 写入；由于部分 Cloudflare 免费版账号默认未开通 Analytics Engine 权限（部署报 `[10089]`），[`wrangler.jsonc`](../wrangler.jsonc) 中默认将其注释为可选扩展，**Workers Observability 结构化日志与链路追踪**已 100% 在线采集全部 10 类业务事件与 11 类报错事件。未来账号开通 Analytics Engine 后，在 `wrangler.jsonc` 取消注释即可自动启用 90 天 SQL 时序留存。

所有通过 `env.ANALYTICS.writeDataPoint()` 写入的数据点严格遵循统一字段映射，便于 90 天内直接写 SQL 统计：

| 字段 | 含义 | 示例值 |
| :--- | :--- | :--- |
| `index1` | 事件名（采样索引键） | `match_start`, `match_end`, `replay_watch`, `daily_board_view`, `daily_submit`, `daily_verified`, `replay_shared`, `share_page_open`, `replay_viewed`, `error` |
| `blob1` | 事件名 | 同 `index1` |
| `blob2` | 玩家阵营 | `droplet`, `fleet`, `''` |
| `blob3` | 模式 / 来源 / 报错路由 | `daily`, `custom`, `challenge`, `day`, `alltime`, `shared`, `featured`, `local`, `coach`, `/api/daily/submit` |
| `blob4` | 战局评级 | `SSS`, `S`, `A`, `B`, `C`, `D`, `''` |
| `blob5` | 国家码（`CF-IPCountry`） | `US`, `CN`, `JP`, `DE`, `''` |
| `blob6` | 细粒度标签 | `zh:desktop`, `en:mobile`, `new`, `improved`, `reused:daily`, `human`, `bot`, `share_day` |
| `blob7` | 结果 / 报错原因 | `ok`, `turnstile_failed`, `rate_limited`, `validation_failed`, `callsign_taken`, `not_found`, `unhandled_error` |
| `double1` | 核心数值 | 得分 `score`、报错时的 HTTP `status`、或榜单条目数 / 验算条数 |
| `double2` | 逃逸舰数 / 验算通过数 | `escaped` 或 `verifiedCount`（`daily_verified`） |
| `double3` | 歼灭舰数 / 验算拒绝数 | `destroyed` 或 `rejectedCount`（`daily_verified`） |
| `double4` | 单局时长（秒） | `elapsedSec` |
| `double5` | 水滴均舰航程（km） | `avgDistKm` |

> **采样聚合规范**：计数请使用 `SUM(_sample_interval)`，均值请使用加权公式 `SUM(doubleX * _sample_interval) / SUM(_sample_interval)`。

---

## 4. Cloudflare Dashboard 推荐看板配置

### A. Workers Observability Query Builder（零 SQL，立即可用）

进入 **Cloudflare 控制台 → Workers & Pages → `droplet2000` → Observability → Investigate（Query Builder）**，按以下 6 组条件保存为常用查询：

1. **报错与风控总览（24h）**
   - **筛选**：`level` IN (`warn`, `error`)
   - **统计**：`COUNT`，**分组**：`event`、`status`、`reason`
2. **严重 5xx / 未捕获异常监控**
   - **筛选**：`level = "error"` OR `$workers.outcome != "ok"`
   - **统计**：`COUNT`，**分组**：`route`、`event`
3. **核心玩法与转化漏斗（开局 → 完局 → 每日提交 → 生成分享）**
   - **筛选**：`event` IN (`match_start`, `match_end`, `daily_submit`, `replay_shared`)
   - **统计**：`COUNT`（时序折线），**分组**：`event`
4. **双阵营选择比与评级分布**
   - **筛选**：`event = "match_end"`
   - **统计**：`COUNT`，**分组**：`side`、`rank`
5. **分享短链传播效果（真人打开 vs 社交卡片爬虫）**
   - **筛选**：`event` IN (`share_page_open`, `replay_viewed`)
   - **统计**：`COUNT`，**分组**：`event`、`detail`（`human` / `bot`）、`mode`（`daily` / `shared`）
6. **60Hz 反作弊验算健康度**
   - **筛选**：`event` IN (`daily_verified`, `verify_dispatch_failed`)
   - **统计**：`COUNT`，**分组**：`event`、`detail`

### B. Analytics Engine 90 天趋势 SQL 模板

通过 `POST https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/analytics_engine/sql`（需具备 `Account Analytics: Read` 权限的 API Token）即可直接查询：

```sql
-- 1. 最近 30 天每日开局、完局、每日提交、分享生成与短链打开趋势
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
-- 2. 最近 30 天双阵营评级分布、均分、均逃逸与均局时长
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
-- 3. 最近 7 天报错与风控拦截明细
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
-- 4. 最近 30 天分享链接打开：真人 vs 社交预览爬虫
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
-- 5. 最近 30 天全球玩家地区、语言与设备（桌面/手机）分布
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

## 5. 终端实时日志流排障

```bash
# 查看所有实时结构化日志
wrangler tail droplet2000 --format pretty

# 仅过滤异常请求
wrangler tail droplet2000 --status error
```
