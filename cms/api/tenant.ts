import {
  brandSchema,
  platformHost,
  type Country,
  type Domain,
} from "../shared/countries";
import { editionDB } from "./edition-db";
import { local, type Env } from "./auth";
import { HTTPException } from "hono/http-exception";
export type Tenant = {
  country: Country;
  prefix: string;
  origin: string;
  canonical: string;
  central: boolean;
  registry: D1Database;
};
export const parseCountry = (r: Country) => ({
  ...r,
  profile: brandSchema.parse(JSON.parse(String(r.profile))),
});
export function originalSite({ country, central }: Tenant) {
  return (
    central &&
    country.code === "ro" &&
    country.name === "România" &&
    !Object.values(country.profile).some(Boolean)
  );
}
export async function resolve(req: Request, env: Env) {
  const url = new URL(req.url);
  const central = local(req, env) || url.origin === "https://" + platformHost;
  const parts = url.pathname.match(/^\/c\/([a-z]{2})(?=\/|$)/);
  const missing = () => {
    throw new HTTPException(404, { message: "Catalog indisponibil." });
  };
  if (!env.DB) throw new HTTPException(401);
  if (parts && (!central || parts[1] === "ro")) return missing();
  const prefix = parts?.[0] ?? "";
  const registry = env.DB;
  const row = central
    ? await registry
        .prepare("SELECT * FROM countries WHERE code=? AND active=1")
        .bind(parts?.[1] ?? "ro")
        .first<Country>()
    : url.protocol === "https:" && !url.port
      ? await registry
          .prepare(
            "SELECT c.* FROM countries c JOIN country_domains d ON d.country=c.code WHERE d.host=? AND d.enabled=1 AND c.active=1",
          )
          .bind(url.hostname)
          .first<Country>()
      : null;
  if (!row) return missing();
  const country = parseCountry(row),
    code = country.code;
  const host =
    code !== "ro" || !central
      ? await registry
          .prepare(
            "SELECT host FROM country_domains WHERE country=? AND enabled=1 ORDER BY kind LIMIT 1",
          )
          .bind(code)
          .first<Domain>()
      : null;
  const canonical = host ? "https://" + host.host : url.origin + prefix;
  const tenant: Tenant = {
    country,
    prefix,
    central,
    registry,
    origin: url.origin + prefix,
    canonical,
  };
  url.pathname = url.pathname.slice(prefix.length) || "/";
  const scoped: Env = {
    ...env,
    tenant,
    DB: editionDB(registry, code),
    PROPOSAL_RECIPIENT:
      country.recipient ?? (code === "ro" ? env.PROPOSAL_RECIPIENT : undefined),
  };
  if (country.recipient && url.pathname === "/api/proposals") {
    const authorized = await scoped.DB.prepare(
      "SELECT 1 FROM members WHERE token IS NULL AND role='root' AND email=? UNION ALL SELECT 1 FROM administrator WHERE token IS NULL AND email=?",
    )
      .bind(country.recipient, country.recipient)
      .first();
    if (!authorized) scoped.PROPOSAL_RECIPIENT = undefined;
  }
  return { url, scoped, tenant };
}
export function mediaKey(code: string, file: string) {
  return code === "ro" ? file : "countries/" + code + "/" + file;
}
export async function mediaObject(t: Tenant, file: string) {
  const key = await t.registry
    .prepare("SELECT object_key FROM country_media WHERE country=? AND file=?")
    .bind(t.country.code, file)
    .first<{ object_key: string }>();
  return key?.object_key ?? mediaKey(t.country.code, file);
}
export async function domains(t: Tenant) {
  return (
    await t.registry
      .prepare(
        "SELECT host,kind,country,enabled,details FROM country_domains WHERE country=?",
      )
      .bind(t.country.code)
      .all<Domain>()
  ).results;
}
