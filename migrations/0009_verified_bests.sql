-- Keep exactly one prior certified run while a better run is pending.
-- The daily board follows the provisional best. The hall continues to
-- show and play the verified recording until the replacement passes.
CREATE TABLE daily_prior AS SELECT * FROM daily_entries WHERE 0;
CREATE UNIQUE INDEX prior_entry ON daily_prior(id);
CREATE UNIQUE INDEX prior_replay ON daily_prior(replay_hash);

CREATE VIEW daily_verified AS
  SELECT * FROM daily_entries WHERE verify_status = 'verified'
  UNION ALL SELECT * FROM daily_prior;

CREATE TRIGGER preserve_best BEFORE UPDATE OF verify_status ON daily_entries
WHEN OLD.verify_status = 'verified' AND NEW.verify_status = 'pending'
BEGIN
  INSERT INTO daily_prior SELECT * FROM daily_entries WHERE id = OLD.id;
  -- A separate playback id prevents the hall from playing the pending run.
  -- Omit the live daily link while it would point at a different recording.
  UPDATE daily_prior SET id = OLD.id || '_pb', share_code = NULL WHERE id = OLD.id;
END;

CREATE TRIGGER retire_best BEFORE UPDATE OF verify_status ON daily_entries
WHEN OLD.verify_status = 'pending' AND NEW.verify_status = 'verified'
BEGIN
  DELETE FROM daily_prior WHERE id = OLD.id || '_pb';
END;

CREATE TRIGGER restore_best AFTER UPDATE OF verify_status ON daily_entries
WHEN OLD.verify_status = 'pending' AND NEW.verify_status = 'rejected'
  AND EXISTS (SELECT 1 FROM daily_prior WHERE id = OLD.id || '_pb')
BEGIN
  UPDATE daily_entries
  SET (country, rank, score, destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
       exact_ticks, action_count, replay_ddr1, replay_hash) =
      (SELECT country, rank, score, destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
              exact_ticks, action_count, replay_ddr1, replay_hash
       FROM daily_prior WHERE id = OLD.id || '_pb'),
      verify_status = 'verified', verify_error = ''
  WHERE id = OLD.id;
  DELETE FROM daily_prior WHERE id = OLD.id || '_pb';
END;

-- A provisional replacement must not open a temporary top-20 vacancy.
DROP TRIGGER arena_top_droplet;
CREATE TRIGGER IF NOT EXISTS arena_top_droplet
AFTER UPDATE OF verify_status ON daily_entries
WHEN NEW.player_side = 'droplet' AND OLD.verify_status <> NEW.verify_status
  AND (OLD.verify_status = 'verified' OR NEW.verify_status = 'verified')
BEGIN
  INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
  SELECT player_token_hash, NEW.updated_at
  FROM daily_verified
  WHERE engine_ver = NEW.engine_ver AND player_side = 'droplet' AND verify_status = 'verified'
  ORDER BY escaped ASC, score DESC, avg_dist_km ASC, elapsed_sec ASC, created_at ASC
  LIMIT 20;
END;

DROP TRIGGER arena_top_fleet;
CREATE TRIGGER IF NOT EXISTS arena_top_fleet
AFTER UPDATE OF verify_status ON daily_entries
WHEN NEW.player_side = 'fleet' AND OLD.verify_status <> NEW.verify_status
  AND (OLD.verify_status = 'verified' OR NEW.verify_status = 'verified')
BEGIN
  INSERT OR IGNORE INTO arena_honors (player_token_hash, earned_at)
  SELECT player_token_hash, NEW.updated_at
  FROM daily_verified
  WHERE engine_ver = NEW.engine_ver AND player_side = 'fleet' AND verify_status = 'verified'
  ORDER BY escaped DESC, score DESC, elapsed_sec ASC, created_at ASC
  LIMIT 20;
END;
