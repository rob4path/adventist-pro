import type { Tenant } from "./tenant";
import { HTTPException } from "hono/http-exception";
import { rights, type User } from "../shared/model";
export type Env = {
  DB: D1Database;
  tenant?: Tenant;
  ZONE_ID?: string;
  ACCOUNT_ID?: string;
  SAAS_TARGET?: string;
  SAAS_TOKEN?: string;
  DOMAIN_TOKEN?: string;
  AUTH_LIMIT?: RateLimit;
  PROPOSAL_LIMIT?: RateLimit;
  PROPOSAL_MAIL?: SendEmail;
  PROPOSAL_RECIPIENT?: string;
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
  if (
    !session &&
    local(req, env) &&
    (!env.tenant || env.tenant.country.code === "ro")
  )
    return env.LOCAL_EMAIL || env.SUPER_ADMIN!;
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
  const owner =
    env.LOCAL_DEMO === "1" && (!env.tenant || env.tenant.country.code === "ro")
      ? { email: env.SUPER_ADMIN?.toLowerCase(), pending: 0 }
      : await env.DB.prepare(
          "SELECT email, token IS NOT NULL AS pending FROM administrator WHERE id=1",
        ).first<{ email: string; pending: number }>();
  const administrator = (): User => ({
    email,
    ownerEmail: owner?.email,
    root: true,
    rights,
    scope: "all",
    name: "Super administrator",
    role: "root",
    assigned: [],
  });
  if (email && email === owner?.email && !owner.pending) return administrator();
  const u = await env.DB.prepare(
    "SELECT email,role,scope,assigned,name,rights FROM members JOIN roles ON role=roles.id WHERE email=? AND token IS NULL",
  )
    .bind(email)
    .first<any>();
  ensure(u, "Contul nu are acces activ.");
  if (u.role === "root" && u.scope === "all") return administrator();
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
