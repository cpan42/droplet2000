-- Preserve the first confirmed Hall of Fame appearance even if the player
-- is offline or a better submission later replaces a ranked entry.
CREATE TABLE IF NOT EXISTS arena_honors (
  player_token_hash TEXT PRIMARY KEY,
  earned_at INTEGER NOT NULL
);

-- Seed the current verified boards. Historical positions before this
-- migration were never stored. Match orderByClause in worker/daily.js.
INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
SELECT player_token_hash, unixepoch() * 1000
FROM daily_entries
WHERE engine_ver = 'V4.8' AND player_side = 'droplet' AND verify_status = 'verified'
ORDER BY escaped ASC, score DESC, avg_dist_km ASC, elapsed_sec ASC, created_at ASC
LIMIT 20;

-- All new entries start pending. Recheck both promotions and vacancies.
CREATE TRIGGER IF NOT EXISTS arena_top_droplet
AFTER UPDATE OF verify_status ON daily_entries
WHEN NEW.player_side = 'droplet' AND OLD.verify_status <> NEW.verify_status
  AND (OLD.verify_status = 'verified' OR NEW.verify_status = 'verified')
BEGIN
  INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
  SELECT player_token_hash, NEW.updated_at
  FROM daily_entries
  WHERE engine_ver = NEW.engine_ver AND player_side = 'droplet' AND verify_status = 'verified'
  ORDER BY escaped ASC, score DESC, avg_dist_km ASC, elapsed_sec ASC, created_at ASC
  LIMIT 20;
END;

INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
SELECT player_token_hash, unixepoch() * 1000
FROM daily_entries
WHERE engine_ver = 'V4.8' AND player_side = 'fleet' AND verify_status = 'verified'
ORDER BY escaped DESC, score DESC, elapsed_sec ASC, created_at ASC
LIMIT 20;

-- All new entries start pending. Recheck both promotions and vacancies.
CREATE TRIGGER IF NOT EXISTS arena_top_fleet
AFTER UPDATE OF verify_status ON daily_entries
WHEN NEW.player_side = 'fleet' AND OLD.verify_status <> NEW.verify_status
  AND (OLD.verify_status = 'verified' OR NEW.verify_status = 'verified')
BEGIN
  INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
  SELECT player_token_hash, NEW.updated_at
  FROM daily_entries
  WHERE engine_ver = NEW.engine_ver AND player_side = 'fleet' AND verify_status = 'verified'
  ORDER BY escaped DESC, score DESC, elapsed_sec ASC, created_at ASC
  LIMIT 20;
END;
