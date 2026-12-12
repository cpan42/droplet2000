-- Private feedback, newest first by the INTEGER PRIMARY KEY. One key per submission, not per visitor.
CREATE TABLE site_feedback (
  id INTEGER PRIMARY KEY,
  submission_id TEXT NOT NULL UNIQUE,
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 300),
  email TEXT CHECK (email IS NULL OR length(email) BETWEEN 3 AND 254),
  created_at INTEGER NOT NULL
);
