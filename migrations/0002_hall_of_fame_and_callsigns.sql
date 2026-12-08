-- Hall of Fame (All-Time Top 20) composite indexes + globally unique commander callsigns table.

CREATE INDEX IF NOT EXISTS idx_daily_alltime_droplet
  ON daily_entries (
    engine_ver,
    player_side,
    verify_status,
    escaped ASC,
    score DESC,
    avg_dist_km ASC,
    elapsed_sec ASC,
    created_at ASC
  );

CREATE INDEX IF NOT EXISTS idx_daily_alltime_fleet
  ON daily_entries (
    engine_ver,
    player_side,
    verify_status,
    escaped DESC,
    score DESC,
    elapsed_sec ASC,
    created_at ASC
  );

CREATE TABLE IF NOT EXISTS callsigns (
  nickname_lower TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  player_token_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_callsigns_player
  ON callsigns (player_token_hash);

INSERT OR IGNORE INTO callsigns (nickname_lower, nickname, player_token_hash, created_at, updated_at)
SELECT LOWER(nickname), nickname, player_token_hash, MIN(created_at), MAX(updated_at)
FROM daily_entries
GROUP BY LOWER(nickname);
