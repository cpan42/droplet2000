-- Opt-in, transient page-local sequences. No joins to arena or lifetime stats.
CREATE TABLE IF NOT EXISTS visit_timeline (
  sid TEXT NOT NULL,
  seq INTEGER NOT NULL,
  received INTEGER NOT NULL,
  source TEXT NOT NULL,
  client TEXT NOT NULL,
  country TEXT NOT NULL,
  events TEXT NOT NULL,
  PRIMARY KEY (sid, seq)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS visit_timeline_recent ON visit_timeline(received DESC, sid);
