-- Daily Battle schema for Cloudflare D1 (SQLite)
-- Migration 0001: daily_entries (Best-Only per player/day/side), daily_stats, daily_rate_limits

CREATE TABLE IF NOT EXISTS daily_entries (
  id TEXT PRIMARY KEY,
  engine_ver TEXT NOT NULL,
  daily_key TEXT NOT NULL,
  seed TEXT NOT NULL,
  player_side TEXT NOT NULL,
  player_token_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  rank TEXT NOT NULL,
  score INTEGER NOT NULL,
  destroyed INTEGER NOT NULL,
  escaped INTEGER NOT NULL,
  over_g_escaped INTEGER NOT NULL DEFAULT 0,
  avg_dist_km INTEGER NOT NULL DEFAULT 0,
  elapsed_sec INTEGER NOT NULL,
  exact_ticks INTEGER NOT NULL DEFAULT 0,
  action_count INTEGER NOT NULL,
  replay_ddr1 TEXT NOT NULL,
  replay_hash TEXT NOT NULL,
  verify_status TEXT NOT NULL DEFAULT 'pending',
  verify_error TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (engine_ver, daily_key, player_side, player_token_hash)
);

CREATE INDEX IF NOT EXISTS idx_daily_droplet
  ON daily_entries (engine_ver, daily_key, player_side, verify_status, escaped ASC, score DESC, avg_dist_km ASC, elapsed_sec ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_daily_fleet
  ON daily_entries (engine_ver, daily_key, player_side, verify_status, escaped DESC, score DESC, elapsed_sec ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_daily_verify_queue
  ON daily_entries (verify_status, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_replay_hash
  ON daily_entries (replay_hash);

CREATE TABLE IF NOT EXISTS daily_stats (
  engine_ver TEXT NOT NULL,
  daily_key TEXT NOT NULL,
  player_side TEXT NOT NULL,
  submissions INTEGER NOT NULL DEFAULT 0,
  unique_players INTEGER NOT NULL DEFAULT 0,
  sum_escaped INTEGER NOT NULL DEFAULT 0,
  sum_score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (engine_ver, daily_key, player_side)
);

CREATE TABLE IF NOT EXISTS daily_rate_limits (
  key_hash TEXT NOT NULL,
  window_min INTEGER NOT NULL,
  cnt INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_hash, window_min)
);
