CREATE TABLE administrator (id INTEGER PRIMARY KEY CHECK(id=1), email TEXT UNIQUE NOT NULL, token TEXT UNIQUE, expires INTEGER);
CREATE TABLE passkeys (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, publicKey BLOB NOT NULL, counter INTEGER NOT NULL);
CREATE TABLE sessions (hash TEXT PRIMARY KEY, credential TEXT NOT NULL REFERENCES passkeys(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE challenges (hash TEXT PRIMARY KEY, challenge TEXT NOT NULL, invitation TEXT, expires INTEGER NOT NULL);
CREATE INDEX challenge_expiry ON challenges(expires);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TRIGGER revoke_key AFTER DELETE ON members BEGIN
 DELETE FROM passkeys WHERE email=OLD.email;
END;
