import { z } from "zod";
import { ensure, type Env } from "./auth";
import { platformHost, subdomain, type Domain } from "../shared/countries";
const hostName = z
  .hostname()
  .toLowerCase()
  .refine(
    (host) =>
      host.includes(".") &&
      !host.endsWith(".") &&
      !host.endsWith(".techandfriends.ro") &&
      host !== "techandfriends.ro" &&
      host !== platformHost &&
      !/\.\d+$/.test(host),
    "Alege un domeniu extern, fără protocol sau cale.",
  );
async function cloudflare(
  token: string,
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("https://api.cloudflare.com/client/v4/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
  });
  const json: any = await res.json();
  ensure(
    res.ok && json.success,
    "Cloudflare nu a permis operația. Verifică domeniul, serviciul și permisiunile. Cod " +
      (json.errors?.[0]?.code ?? res.status),
    400,
  );
  return json.result;
}
export async function domainAction(
  env: Env,
  code: string,
  input: any,
  audit: (e: string) => D1PreparedStatement,
) {
  const registry = env.tenant!.registry;
  const kind = z.enum(["subdomain", "custom"]).parse(input.kind);
  ensure(
    await registry
      .prepare("SELECT code FROM countries WHERE code=? AND active=1")
      .bind(code)
      .first(),
  );
  const record = await registry
    .prepare("SELECT * FROM country_domains WHERE country=? AND kind=?")
    .bind(code, kind)
    .first<Domain>();
  const host =
    kind === "subdomain" ? subdomain(code) : hostName.parse(input.host);
  ensure(
    !record || record.host === host,
    "Există deja o adresă pentru această țară. Deconecteaz-o înainte de a o schimba.",
    409,
  );
  if (input.disconnect === true) {
    ensure(kind === "custom" && record);
    if (record.remote) {
      ensure(
        env.SAAS_TOKEN && env.ZONE_ID,
        "Lipsește configurarea Cloudflare for SaaS.",
        400,
      );
      await cloudflare(
        env.SAAS_TOKEN,
        "zones/" + env.ZONE_ID + "/custom_hostnames/" + record.remote,
        undefined,
        "DELETE",
      );
    }
    await registry.batch([
      registry
        .prepare("DELETE FROM country_domains WHERE country=? AND host=?")
        .bind(code, host),
      audit("Deconectare · " + host),
    ]);
    return { ok: true };
  }
  if (!record)
    await registry
      .prepare("INSERT INTO country_domains(host,kind,country) VALUES(?,?,?)")
      .bind(host, kind, code)
      .run();
  let enabled = false,
    remote = record?.remote,
    details = "";
  if (kind === "subdomain") {
    ensure(
      env.DOMAIN_TOKEN && env.ACCOUNT_ID && env.ZONE_ID,
      "Subdomeniul este rezervat. Conectarea automată necesită configurarea Cloudflare Workers.",
      400,
    );
    const api = "accounts/" + env.ACCOUNT_ID + "/workers/domains";
    const list = await cloudflare(env.DOMAIN_TOKEN, api + "?hostname=" + host);
    const current = list.find((x: any) => x.hostname === host);
    ensure(
      !current || current.service === "adventist-pro-cms",
      "Subdomeniu deja utilizat.",
      409,
    );
    const result =
      current ||
      (await cloudflare(
        env.DOMAIN_TOKEN,
        api,
        {
          hostname: host,
          zone_id: env.ZONE_ID,
          service: "adventist-pro-cms",
          environment: "production",
          override_existing_origin: false,
        },
        "PUT",
      ));
    ensure(result.hostname === host && result.service === "adventist-pro-cms");
    remote = result.id;
    enabled = true;
    details =
      "Asociat cu Workerul. Certificatul HTTPS poate fi în curs de emitere.";
  } else if (env.SAAS_TOKEN && env.ZONE_ID && env.SAAS_TARGET) {
    const api = "zones/" + env.ZONE_ID + "/custom_hostnames";
    const result = remote
      ? await cloudflare(env.SAAS_TOKEN, api + "/" + remote)
      : await cloudflare(env.SAAS_TOKEN, api, {
          hostname: host,
          ssl: { method: "http", type: "dv" },
        });
    ensure(result.hostname === host && result.id);
    enabled = result.status === "active" && result.ssl?.status === "active";
    remote = result.id;
    const proof = result.ownership_verification;
    details = [
      "CNAME  " + host + " → " + env.SAAS_TARGET,
      proof?.name && proof?.value
        ? "TXT  " + proof.name + " → " + proof.value
        : "",
      "Domeniu · " +
        result.status +
        " / HTTPS · " +
        (result.ssl?.status || "în așteptare"),
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    ensure(!remote, "Verificarea serviciului este indisponibilă.", 400);
    details =
      "Adresă rezervată. Conectarea necesită Cloudflare for SaaS. Păstrează DNS-ul actual până la afișarea instrucțiunilor.";
  }
  await registry.batch([
    registry
      .prepare(
        "UPDATE country_domains SET enabled=?,remote=?,details=? WHERE country=? AND host=?",
      )
      .bind(+enabled, remote ?? null, details, code, host),
    audit("Configurare domeniu · " + host),
  ]);
  return { ok: true, enabled, details };
}
