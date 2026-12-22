-- Preserve verification on upgrade. Only an explicit 'false' disables it.
CREATE TABLE IF NOT EXISTS runtime_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  CHECK (key <> 'turnstile_enabled' OR value IN ('true', 'false'))
);
INSERT OR IGNORE INTO runtime_settings (key, value) VALUES ('turnstile_enabled', 'true');
