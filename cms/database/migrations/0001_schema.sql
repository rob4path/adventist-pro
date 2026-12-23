CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 1, categories TEXT NOT NULL, promotion TEXT NOT NULL);
CREATE TABLE projects (id TEXT PRIMARY KEY, owner TEXT NOT NULL, position INTEGER NOT NULL, draft TEXT NOT NULL, live TEXT, deleted INTEGER DEFAULT 0, updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, rights TEXT NOT NULL);
CREATE TABLE members (email TEXT PRIMARY KEY, role TEXT NOT NULL REFERENCES roles(id), scope TEXT NOT NULL, assigned TEXT NOT NULL, token TEXT UNIQUE, expires INTEGER);
CREATE TABLE history (seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, project TEXT, snapshot TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX timeline ON history(project, seq DESC);
-- Abort an entire D1 batch if the optimistic revision check fails.
CREATE TABLE conflict (stale INTEGER CHECK(stale=0));
INSERT INTO roles VALUES ('admin','Administrator','["create","edit","publish","delete","sort","settings"]'),('editor','Editor','["edit","publish"]'),('author','Autor','["create","edit"]'),('contributor','Contributor','["create"]');
