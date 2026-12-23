CREATE TABLE member_passwords (
  email TEXT PRIMARY KEY NOT NULL REFERENCES members(email) ON DELETE CASCADE,
  verifier TEXT NOT NULL
);
CREATE TABLE member_sessions (
  hash TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL REFERENCES member_passwords(email) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX member_session_expiry ON member_sessions(expires);
CREATE INDEX member_session_email ON member_sessions(email);
