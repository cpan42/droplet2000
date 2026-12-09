-- D1 Migration 0004: Permanent Daily Metrics Rollup Counter Table (~30-60 rows/day)
-- Powers the private /stats dashboard with zero extra storage bloat or third-party dependencies.

CREATE TABLE IF NOT EXISTS metrics_daily (
  day      TEXT    NOT NULL, -- UTC YYYY-MM-DD
  metric   TEXT    NOT NULL, -- match_start | match_end | replay_watch | daily_board_view | daily_submit | daily_verified | replay_shared | share_page_open | replay_viewed | error | client | geo
  dim      TEXT    NOT NULL, -- dimension value (e.g. droplet, droplet:SSS, zh:desktop, US, turnstile_failed:403)
  cnt      INTEGER NOT NULL DEFAULT 0,
  sum1     INTEGER NOT NULL DEFAULT 0, -- score (match_end) or verifiedCount (daily_verified)
  sum2     INTEGER NOT NULL DEFAULT 0, -- escaped (match_end) or rejectedCount (daily_verified)
  sum3     INTEGER NOT NULL DEFAULT 0, -- elapsedSec (match_end)
  PRIMARY KEY (day, metric, dim)
);

CREATE INDEX IF NOT EXISTS idx_metrics_daily_metric_day
  ON metrics_daily (metric, day DESC);
