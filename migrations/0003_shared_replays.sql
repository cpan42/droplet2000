-- Short shareable battle URLs (/r/<code>) for both Daily Battle entries and on-demand personal battle shares.

ALTER TABLE daily_entries ADD COLUMN share_code TEXT;

UPDATE daily_entries
SET share_code = LOWER(SUBSTR(REPLACE(id, '-', ''), 1, 8))
WHERE share_code IS NULL OR share_code = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_entries_share_code
  ON daily_entries (share_code)
  WHERE share_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS shared_replays (
  share_code TEXT PRIMARY KEY,
  engine_ver TEXT NOT NULL,
  seed TEXT NOT NULL,
  player_side TEXT NOT NULL CHECK (player_side IN ('droplet', 'fleet')),
  nickname TEXT NOT NULL,
  rank TEXT NOT NULL,
  score INTEGER NOT NULL,
  destroyed INTEGER NOT NULL,
  escaped INTEGER NOT NULL,
  over_g_escaped INTEGER NOT NULL DEFAULT 0,
  avg_dist_km INTEGER NOT NULL DEFAULT 0,
  elapsed_sec INTEGER NOT NULL,
  exact_ticks INTEGER NOT NULL,
  action_count INTEGER NOT NULL,
  replay_ddr1 TEXT NOT NULL,
  replay_hash TEXT NOT NULL UNIQUE,
  views INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shared_replays_created
  ON shared_replays (created_at DESC);
