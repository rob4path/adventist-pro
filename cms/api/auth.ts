import { createRemoteJWKSet, jwtVerify } from "jose";
import { HTTPException } from "hono/http-exception";
import { rights, type User } from "../shared/model";
export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  MEDIA: R2Bucket;
  ACCESS_ISSUER?: string;
  ACCESS_AUD?: string;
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
    new URL(req.url).origin === "http://127.0.0.1:8791" &&
    !env.ACCESS_ISSUER
  );
}
let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
export async function identity(req: Request, env: Env) {
  if (local(req, env)) return env.LOCAL_EMAIL || env.SUPER_ADMIN!;
  const issuer = env.ACCESS_ISSUER,
    audience = env.ACCESS_AUD;
  const jwt = req.headers.get("Cf-Access-Jwt-Assertion");
  ensure(
    issuer &&
      /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) &&
      audience &&
      jwt,
    "Autentificare Cloudflare Access necesară.",
    401,
  );
  keys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
  const result = await jwtVerify(jwt, keys, {
    issuer,
    audience,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "email", "sub"],
  }).catch(() => null);
  ensure(
    result && typeof result.payload.email === "string",
    "Sesiune invalidă.",
    401,
  );
  return result.payload.email.toLowerCase();
}
export async function user(env: Env, email: string): Promise<User> {
  if (email && email === env.SUPER_ADMIN?.toLowerCase())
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
