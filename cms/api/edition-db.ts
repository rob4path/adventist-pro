import { codeSchema } from "../shared/countries";
// A closed namespace per edition. Only source-controlled SQL enters this adapter.
// Identifiers are qualified before binding. Values (including project text) never enter SQL.
const names =
  /\b(settings|projects|roles|members|history|rendered|administrator|owner_password|owner_sessions|member_passwords|member_sessions|proposals|account_recovery|timeline|proposal_pending|proposal_status|member_recovery_cleanup|member_recovery_permission_change|owner_recovery_cleanup|member_session_email|member_session_expiry|owner_session_expiry)\b/g;
export function qualify(code: string, sql: string) {
  codeSchema.parse(code);
  if (code === "ro") return sql;
  return sql
    .split(/('(?:''|[^'])*')/)
    .map((part, i) =>
      i % 2 ? part : part.replace(names, "country_" + code + "_$1"),
    )
    .join("");
}
export function editionDB(db: D1Database, code: string): D1Database {
  if (code === "ro") return db;
  codeSchema.parse(code);
  return {
    prepare: (sql: string) => db.prepare(qualify(code, sql)),
    batch: <T>(stmts: D1PreparedStatement[]) => db.batch<T>(stmts),
  } as D1Database;
}
// New editions have independent unique constraints, foreign keys, sessions, and audit history.
// "conflict" is a shared CHECK constraint used to abort stale transactions, never a data source.
export const schema = [
  "CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 1, categories TEXT NOT NULL, promotion TEXT NOT NULL)",
  "CREATE TABLE projects (id TEXT PRIMARY KEY, owner TEXT NOT NULL, position INTEGER NOT NULL, draft TEXT NOT NULL, live TEXT, deleted INTEGER DEFAULT 0, updated TEXT DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, rights TEXT NOT NULL)",
  "CREATE TABLE members (email TEXT PRIMARY KEY, role TEXT NOT NULL REFERENCES roles(id), scope TEXT NOT NULL, assigned TEXT NOT NULL, token TEXT UNIQUE, expires INTEGER)",
  "CREATE TABLE history (seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, project TEXT, snapshot TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX timeline ON history(project, seq DESC)",
  "CREATE TABLE rendered (path TEXT PRIMARY KEY, body TEXT NOT NULL)",
  "CREATE TABLE administrator (id INTEGER PRIMARY KEY CHECK(id=1), email TEXT UNIQUE NOT NULL, token TEXT UNIQUE, expires INTEGER)",
  "CREATE TABLE owner_password (owner INTEGER PRIMARY KEY REFERENCES administrator(id) ON DELETE CASCADE,verifier TEXT NOT NULL)",
  "CREATE TABLE owner_sessions (hash TEXT PRIMARY KEY,owner INTEGER NOT NULL REFERENCES owner_password(owner) ON DELETE CASCADE, expires INTEGER NOT NULL)",
  "CREATE TABLE member_passwords (email TEXT PRIMARY KEY NOT NULL REFERENCES members(email) ON DELETE CASCADE,verifier TEXT NOT NULL)",
  "CREATE TABLE member_sessions (hash TEXT PRIMARY KEY NOT NULL,email TEXT NOT NULL REFERENCES member_passwords(email) ON DELETE CASCADE,expires INTEGER NOT NULL)",
  "CREATE INDEX member_session_email ON member_sessions(email)",
  "CREATE INDEX member_session_expiry ON member_sessions(expires)",
  "CREATE TABLE proposals (id INTEGER PRIMARY KEY AUTOINCREMENT,data TEXT NOT NULL,fingerprint TEXT NOT NULL,status TEXT DEFAULT 'pending' NOT NULL CHECK(status IN ('pending','accepted','rejected')),created TEXT DEFAULT CURRENT_TIMESTAMP,reviewed TEXT,reviewer TEXT,project TEXT REFERENCES projects(id))",
  "CREATE UNIQUE INDEX proposal_pending ON proposals(fingerprint) WHERE status='pending'",
  "CREATE INDEX proposal_status ON proposals(status,id DESC)",
  "CREATE TABLE account_recovery (email TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('email','link','backup')),hash TEXT NOT NULL UNIQUE,issued INTEGER NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(email,kind))",
  "CREATE TRIGGER member_recovery_cleanup AFTER DELETE ON members BEGIN DELETE FROM account_recovery WHERE email=OLD.email; END",
  "CREATE TRIGGER member_recovery_permission_change AFTER UPDATE OF role,scope,assigned ON members BEGIN DELETE FROM account_recovery WHERE email=OLD.email AND (kind!='backup' OR (OLD.role <> NEW.role AND 'root' IN (OLD.role, NEW.role))); END",
  "INSERT INTO roles VALUES ('admin','Administrator','[\"create\",\"edit\",\"publish\",\"delete\",\"sort\",\"settings\",\"review\"]'),('editor','Editor','[\"edit\",\"publish\"]'),('author','Autor','[\"create\",\"edit\"]'),('contributor','Contributor','[\"create\"]'),('redactor','Redactor','[\"edit\"]'),('root','Super administrator','[]')",
];
