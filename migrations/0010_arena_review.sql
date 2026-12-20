-- Keep the latest disputed recording private, including when an earlier
-- certified score is restored or the player submits another attempt.
CREATE TABLE daily_reviews AS SELECT * FROM daily_entries WHERE 0;
CREATE UNIQUE INDEX review_entry ON daily_reviews(id);
CREATE UNIQUE INDEX review_hash ON daily_reviews(replay_hash);

DROP TRIGGER restore_best;
CREATE TRIGGER restore_best AFTER UPDATE OF verify_status ON daily_entries
WHEN OLD.verify_status = 'pending' AND NEW.verify_status IN ('review', 'rejected')
BEGIN
  INSERT OR REPLACE INTO daily_reviews
    SELECT * FROM daily_entries WHERE id = NEW.id AND NEW.verify_status = 'review';

  UPDATE daily_entries
  SET (country, rank, score, destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
       exact_ticks, action_count, replay_ddr1, replay_hash) =
      (SELECT country, rank, score, destroyed, escaped, over_g_escaped, avg_dist_km, elapsed_sec,
              exact_ticks, action_count, replay_ddr1, replay_hash
       FROM daily_prior WHERE id = OLD.id || '_pb'),
      verify_status = 'verified', verify_error = ''
  WHERE id = OLD.id AND EXISTS (SELECT 1 FROM daily_prior WHERE id = OLD.id || '_pb');
  DELETE FROM daily_prior WHERE id = OLD.id || '_pb';

  -- A provisional leader dropping out can move an ordinary score into
  -- the top ten. Use the same tie breakers as the corresponding daily board.
  UPDATE daily_entries SET verify_status = 'pending', updated_at = NEW.updated_at
  WHERE verify_status = 'listed' AND id IN (
    SELECT id FROM daily_entries
    WHERE engine_ver = NEW.engine_ver AND daily_key = NEW.daily_key
      AND player_side = NEW.player_side AND verify_status IN ('pending','verified','listed')
    ORDER BY CASE WHEN player_side = 'fleet' THEN -escaped ELSE escaped END,
      score DESC, CASE WHEN player_side = 'droplet' THEN avg_dist_km END,
      elapsed_sec, created_at, id
    LIMIT 10
  );
END;
