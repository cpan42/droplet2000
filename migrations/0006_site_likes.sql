-- Anonymous, one-way likes. Keep public reads constant-cost even as the site grows.
CREATE TABLE site_likes (
  token_hash TEXT PRIMARY KEY NOT NULL
) WITHOUT ROWID;

CREATE TABLE site_like_total (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total INTEGER NOT NULL DEFAULT 0
);
INSERT INTO site_like_total (id) VALUES (1);

-- Runs in the same transaction, only for a new token.
CREATE TRIGGER count_site_like AFTER INSERT ON site_likes
BEGIN
  UPDATE site_like_total SET total = total + 1 WHERE id = 1;
END;
