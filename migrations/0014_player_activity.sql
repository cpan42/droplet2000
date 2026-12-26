-- Optional, bounded browser cohorts. No page traces, identity, network or arena tokens.
-- Row zero is the visit. Positive ordinals are cumulative match snapshots.
CREATE TABLE player_activity (
  player_key TEXT NOT NULL,
  page_key TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  first_ms INTEGER NOT NULL,
  last_ms INTEGER NOT NULL,
  side TEXT,
  mode TEXT,
  seconds INTEGER NOT NULL DEFAULT 0,
  outcome TEXT,
  rank TEXT,
  score INTEGER,
  escaped INTEGER,
  build TEXT NOT NULL,
  sid TEXT,
  PRIMARY KEY (player_key,page_key,ordinal)
) WITHOUT ROWID;
CREATE INDEX player_expiry ON player_activity(expires);
CREATE INDEX player_session ON player_activity(sid) WHERE sid IS NOT NULL;
