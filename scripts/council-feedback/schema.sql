CREATE TABLE IF NOT EXISTS suggestions (
  receipt TEXT PRIMARY KEY CHECK (length(receipt) = 64),
  topic TEXT NOT NULL CHECK (topic IN ('events','academic','correction','other')),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 800),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS suggestions_created ON suggestions(created_at);
