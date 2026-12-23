import { HTTPException } from "hono/http-exception";
import { rights, type User } from "../shared/model";
export type Env = {
  DB: D1Database;
  AUTH_LIMIT?: RateLimit;
  OWNER_PEPPER?: string;
  PASSWORD_LIMIT?: RateLimit;
  ASSETS: Fetcher;
  MEDIA: R2Bucket;

  SUPER_ADMIN?: string;
  LOCAL_EMAIL?: string;
  LOCAL_DEMO?: string;
};
export function ensure(
  ok: unknown,
  message = "Nu ai permisiunea necesară.",
  status: 400 | 403 | 404 | 409 | 401 = 403,
): asserts ok {
  if (!ok) throw new HTTPException(status, { message });
}
export function local(req: Request, env: Env) {
  return (
    env.LOCAL_DEMO === "1" &&
    new URL(req.url).origin === "http://127.0.0.1:8791"
  );
}
export async function identity(req: Request, env: Env, session?: string) {
  if (!session && local(req, env)) return env.LOCAL_EMAIL || env.SUPER_ADMIN!;
  ensure(session, "Autentifică-te pentru a continua.", 401);
  const hash = await digest(session),
    now = Date.now();
  const entry = await env.DB.prepare(
    "SELECT m.email FROM member_sessions s JOIN members m ON m.email=s.email WHERE s.hash=? AND s.expires>? AND m.token IS NULL AND NOT EXISTS (SELECT 1 FROM administrator a WHERE a.email=m.email) UNION ALL SELECT a.email FROM owner_sessions s JOIN administrator a ON a.id=s.owner WHERE s.hash=? AND s.expires>? AND a.token IS NULL",
  )
    .bind(hash, now, hash, now)
    .first<{ email: string }>();
  ensure(entry, "Sesiunea a expirat.", 401);
  return entry.email;
}
export async function user(env: Env, email: string): Promise<User> {
  if (
    email &&
    (env.LOCAL_DEMO === "1"
      ? email === env.SUPER_ADMIN?.toLowerCase()
      : !!(await env.DB.prepare(
          "SELECT 1 FROM administrator WHERE email=? AND token IS NULL",
        )
          .bind(email)
          .first()))
  )
    return {
      email,
      root: true,
      rights,
      scope: "all",
      name: "Super admin",
      role: "root",
      assigned: [],
    };
  const u = await env.DB.prepare(
    "SELECT email,role,scope,assigned,name,rights FROM members JOIN roles ON role=roles.id WHERE email=? AND token IS NULL",
  )
    .bind(email)
    .first<any>();
  ensure(u, "Contul nu are acces activ.");
  return {
    ...u,
    assigned: JSON.parse(u.assigned),
    rights: JSON.parse(u.rights),
    root: false,
  };
}
export async function digest(token: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(buf), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
