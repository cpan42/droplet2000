-- A verifier can change a score timestamp much later than a player picked
-- a name. Prefer the most recent callsign change, across all engines.
DELETE FROM callsigns WHERE nickname_lower IN (
  SELECT nickname_lower FROM (
    SELECT nickname_lower, ROW_NUMBER() OVER (
      PARTITION BY player_token_hash
      ORDER BY updated_at DESC, created_at DESC, nickname_lower
    ) AS choice FROM callsigns
  ) WHERE choice > 1
);
DROP INDEX idx_callsigns_player;
CREATE UNIQUE INDEX idx_callsigns_player ON callsigns(player_token_hash);

-- The name and score commit in one statement. A collision on nickname_lower
-- rolls back both changes, including any prior best saved by preserve_best.
CREATE TRIGGER callsign_on_first_score AFTER INSERT ON daily_entries
BEGIN
  INSERT INTO callsigns (player_token_hash, nickname_lower, nickname, created_at, updated_at)
  VALUES (NEW.player_token_hash, LOWER(NEW.nickname), NEW.nickname, NEW.created_at, NEW.created_at)
  ON CONFLICT(player_token_hash) DO UPDATE SET
    nickname_lower = excluded.nickname_lower, nickname = excluded.nickname, updated_at = excluded.updated_at
  WHERE callsigns.nickname <> excluded.nickname;
END;

-- A weaker run can rename the player too. Its score's updated_at may still
-- hold the previous replay's queue time. Verifier writes never set nickname.
CREATE TRIGGER callsign_on_resubmit AFTER UPDATE OF nickname ON daily_entries
BEGIN
  INSERT INTO callsigns (player_token_hash, nickname_lower, nickname, created_at, updated_at)
  VALUES (NEW.player_token_hash, LOWER(NEW.nickname), NEW.nickname, NEW.created_at, unixepoch() * 1000)
  ON CONFLICT(player_token_hash) DO UPDATE SET
    nickname_lower = excluded.nickname_lower, nickname = excluded.nickname, updated_at = excluded.updated_at
  WHERE callsigns.nickname <> excluded.nickname;
END;
