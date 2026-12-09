-- D1 Migration 0005: Rolling 24-Hour Minute-Bucket Hot Metrics Table (auto-pruned, < 200 KB)
-- Powers 15M / 30M / 1H / 6H / 24H fine-grained telemetry views on stats.droplet2000.com.

CREATE TABLE IF NOT EXISTS metrics_minute (
  bucket_min INTEGER NOT NULL, -- Math.floor(nowMs / 60_000)
  metric     TEXT    NOT NULL, -- match_start | match_end | daily_submit | replay_shared | share_page_open_human | share_page_open_bot | error_5xx | error_4xx
  cnt        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_min, metric)
);

CREATE INDEX IF NOT EXISTS idx_metrics_minute_bucket
  ON metrics_minute (bucket_min DESC);
