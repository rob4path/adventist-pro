-- Existing unprefixed catalog and accounts stay in place as Romania.
CREATE TABLE countries (
 code TEXT PRIMARY KEY CHECK(code GLOB '[a-z][a-z]'),
 name TEXT NOT NULL, lang TEXT NOT NULL, profile TEXT NOT NULL DEFAULT '{}',
 active INTEGER NOT NULL DEFAULT 1, sharing INTEGER NOT NULL DEFAULT 0,
 recipient TEXT, version INTEGER NOT NULL DEFAULT 1,
 created TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO countries(code,name,lang) VALUES('ro','România','ro');
CREATE TABLE country_domains (
 host TEXT PRIMARY KEY, country TEXT NOT NULL REFERENCES countries(code),
 kind TEXT NOT NULL CHECK(kind IN ('subdomain','custom')),
 enabled INTEGER NOT NULL DEFAULT 0, remote TEXT, proof TEXT, details TEXT,
 UNIQUE(country,kind)
);
CREATE TABLE country_media (
 country TEXT NOT NULL REFERENCES countries(code), file TEXT NOT NULL,
 object_key TEXT NOT NULL, PRIMARY KEY(country,file)
);
CREATE TABLE platform_log (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL,
 country TEXT NOT NULL, event TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP
);
