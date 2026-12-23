CREATE TABLE proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  data TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed TEXT,
  reviewer TEXT,
  project TEXT REFERENCES projects(id)
);
CREATE UNIQUE INDEX proposal_pending ON proposals(fingerprint) WHERE status='pending';
CREATE INDEX proposal_status ON proposals(status,id DESC);
