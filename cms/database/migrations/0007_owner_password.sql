CREATE TABLE owner_password (
  owner INTEGER PRIMARY KEY REFERENCES administrator(id) ON DELETE CASCADE,
  verifier TEXT NOT NULL
);
CREATE TABLE owner_sessions (
  hash TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES owner_password(owner) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX owner_session_expiry ON owner_sessions(expires);
