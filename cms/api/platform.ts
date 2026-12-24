import { z } from "zod";
import {
  brandSchema,
  codeSchema,
  countryForm,
  subdomain,
  countryPath,
  type Country,
  type Domain,
} from "../shared/countries";
import { digest, ensure, type Env } from "./auth";
import { makeCode } from "./recovery";
import { editionDB, schema } from "./edition-db";
import { mediaObject, type Tenant } from "./tenant";
import { project, slug, type Project, type User } from "../shared/model";
import { domainAction } from "./domains";

const sevenDays = 7 * 86400000;
const fieldEmail = z.email().max(254).toLowerCase();
export function isGlobal(t: Tenant, me: User) {
  return (
    t.central &&
    t.country.code === "ro" &&
    me.root &&
    me.ownerEmail === me.email
  );
}
export async function platformAction(env: Env, me: User, input: any) {
  const t = env.tenant!,
    root = t.registry;
  ensure(isGlobal(t, me));
  const q = (sql: string, ...args: any[]) => root.prepare(sql).bind(...args);
  if (input.action === "list") {
    const countries = (
      await q(
        "SELECT code,name,lang,active,version,sharing,created FROM countries ORDER BY code='ro' DESC,name",
      ).all<Country>()
    ).results;
    const hosts = (
      await q(
        "SELECT country,host,kind,enabled,details FROM country_domains",
      ).all<Domain>()
    ).results;
    return {
      countries,
      hosts,
      automatic: !!(env.DOMAIN_TOKEN && env.ZONE_ID && env.ACCOUNT_ID),
      saas: !!(env.SAAS_TOKEN && env.ZONE_ID && env.SAAS_TARGET),
      target: env.SAAS_TARGET,
      log: (
        await q(
          "SELECT event,country,created FROM platform_log ORDER BY seq DESC LIMIT 10",
        ).all()
      ).results,
    };
  }
  const code = codeSchema.parse(input.code);
  const audit = (event: string) =>
    q(
      "INSERT INTO platform_log(actor,country,event) VALUES(?,?,?)",
      me.email,
      code,
      event,
    );
  if (input.action === "domain") return domainAction(env, code, input, audit);
  ensure(code !== "ro", "Catalogul principal este protejat.");
  const db = editionDB(root, code);
  const p = (s: string, ...v: any[]) => db.prepare(s).bind(...v);
  if (input.action === "active") {
    const active = z.boolean().parse(input.active);
    await root.batch([
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM countries WHERE code=? AND version=?)",
        code,
        z.number().int().parse(input.version),
      ),
      q(
        "UPDATE countries SET active=?,version=version+1 WHERE code=?",
        +active,
        code,
      ),
      ...(!active
        ? [
            p("DELETE FROM member_sessions"),
            p("DELETE FROM account_recovery"),
            p("UPDATE members SET expires=0 WHERE token IS NOT NULL"),
          ]
        : []),
      audit(active ? "Reactivare" : "Suspendare"),
    ]);
    return { ok: true };
  }
  ensure(input.action === "create");
  const data = countryForm.parse(input);
  const email = fieldEmail.parse(input.email);
  ensure(
    email !== me.email,
    "Folosește adresa responsabilului local. Ai deja acces global.",
    400,
  );
  ensure(
    !(await q("SELECT 1 FROM countries WHERE code=?", code).first()),
    "Țară deja înregistrată.",
    409,
  );
  const token = makeCode();
  const copy = input.copy === true;
  const category = {
    id: "general",
    name:
      (
        {
          de: "Allgemein",
          it: "Generale",
          fr: "Général",
          ro: "General",
        } as Record<string, string>
      )[data.lang] || "General",
    en: "General",
    icon: "grid",
  };
  const settings = await q("SELECT categories FROM settings").first<{
    categories: string;
  }>();
  const groups = copy
    ? JSON.parse(settings!.categories).map((g: any) => ({
        ...g,
        name: data.lang === "ro" ? g.name : g.en,
        icon: g.icon.startsWith("upload-") ? "grid" : g.icon,
      }))
    : [category];
  const promotion = {
    enabled: false,
    projectId: "",
    appLabel: "Featured",
    en: "Featured",
    endsAt: null,
  };
  const statements = [
    q(
      "INSERT INTO countries(code,name,lang,recipient) VALUES(?,?,?,?)",
      code,
      data.name,
      data.lang,
      email,
    ),
    q(
      "INSERT INTO country_domains(host,country,kind) VALUES(?,?,'subdomain')",
      subdomain(code),
      code,
    ),
    ...schema.map((s) => db.prepare(s)),
    p(
      "INSERT INTO settings (id,categories,promotion) VALUES(1,?,?)",
      JSON.stringify(groups),
      JSON.stringify(promotion),
    ),
    p("INSERT INTO administrator (id,email) VALUES(1,?)", me.email),
    p(
      "INSERT INTO members(email,role,scope,assigned,token,expires) VALUES(?,'root','all','[]',?,?)",
      email,
      await digest(token),
      Date.now() + sevenDays,
    ),
    p(
      "INSERT INTO history(actor,action) VALUES(?,?)",
      me.email,
      "Catalog creat · " + data.name,
    ),
    audit("Creare · " + data.name),
  ];
  if (copy) {
    // Copy public snapshots only, with new authorship. Imported content starts unpublished.
    statements.push(
      q(
        "INSERT INTO country_" +
          code +
          "_projects(id,owner,position,draft) SELECT id,?,position,live FROM projects WHERE deleted=0 AND live IS NOT NULL",
        me.email,
      ),
    );
    statements.push(
      q(
        "INSERT INTO country_media(country,file,object_key) SELECT DISTINCT ?,v.value,coalesce((SELECT m.object_key FROM country_media m WHERE m.country='ro' AND m.file=v.value),v.value) FROM projects x,json_tree(x.live) v WHERE x.deleted=0 AND x.live IS NOT NULL AND v.key IN ('preview','coverImage','file') AND v.value LIKE 'upload-%' AND v.key!='preview'",
        code,
      ),
    );
    statements.push(
      q(
        "INSERT OR IGNORE INTO country_media(country,file,object_key) SELECT ?,json_extract(live,'$.preview')||'.webp',coalesce((SELECT m.object_key FROM country_media m WHERE m.country='ro' AND m.file=json_extract(live,'$.preview')||'.webp'),json_extract(live,'$.preview')||'.webp') FROM projects WHERE deleted=0 AND live IS NOT NULL AND json_extract(live,'$.preview') LIKE 'upload-%'",
        code,
      ),
    );
  }
  await root.batch(statements);
  return { token, code, path: countryPath(code) };
}
export async function saveProfile(env: Env, me: User, input: any) {
  ensure(me.root);
  const { registry: db, country } = env.tenant!;
  const { code } = country;
  const profile = brandSchema.parse(input.profile);
  const recipient = input.recipient ? fieldEmail.parse(input.recipient) : null;
  if (recipient && recipient !== country.recipient && recipient !== me.email) {
    ensure(
      await env.DB.prepare(
        "SELECT 1 FROM members WHERE token IS NULL AND email=? AND role='root'",
      )
        .bind(recipient)
        .first(),
      "Alege un superadministrator activ pentru notificări.",
      400,
    );
  }
  const sharing = z.boolean().parse(input.sharing);
  const name = countryForm.shape.name.parse(input.name);
  const lang = countryForm.shape.lang.parse(input.lang);
  ensure(
    code !== "ro" || lang === "ro",
    "Limba de bază a României este româna.",
    400,
  );
  const v = z.number().int().parse(input.version);
  await db.batch([
    db
      .prepare(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM countries WHERE code=? AND version=?)",
      )
      .bind(code, v),
    db
      .prepare(
        "UPDATE countries SET name=?,lang=?,profile=?,recipient=?,sharing=?,version=version+1 WHERE code=?",
      )
      .bind(name, lang, JSON.stringify(profile), recipient, +sharing, code),
    env.DB.prepare("INSERT INTO history(actor,action) VALUES(?,?)").bind(
      me.email,
      "Configurare țară · " + name,
    ),
  ]);
  return { ok: true };
}

export async function library(env: Env, input: any) {
  const t = env.tenant!,
    registry = t.registry;
  const sources = (
    await registry
      .prepare(
        "SELECT code,name,lang FROM countries WHERE sharing=1 AND active=1 AND code<>? ORDER BY name",
      )
      .bind(t.country.code)
      .all<Country>()
  ).results;
  const code = input.source ? codeSchema.parse(input.source) : sources[0]?.code;
  if (!code) return { sources, items: [] };
  ensure(sources.some((r) => r.code === code));
  const from = editionDB(registry, code);
  const projects = (
    await from
      .prepare(
        "SELECT id, json_extract(live,'$.title') AS title,json_extract(live,'$.summary') AS summary FROM projects WHERE live IS NOT NULL AND deleted=0 ORDER BY position",
      )
      .all()
  ).results;
  return { sources, items: projects, source: code };
}
export async function importProject(
  t: Tenant,
  input: any,
  owner: string,
  existing: Set<string>,
  groups: { id: string }[],
) {
  const source = codeSchema.parse(input.source);
  const category = slug.parse(input.category);
  ensure(source !== t.country.code && groups.some((g) => g.id === category));
  ensure(
    await t.registry
      .prepare(
        "SELECT 1 FROM countries WHERE code=? AND sharing=1 AND active=1",
      )
      .bind(source)
      .first(),
    "Catalog indisponibil pentru import.",
  );
  const db = editionDB(t.registry, source);
  const live = await db
    .prepare(
      "SELECT live FROM projects WHERE id=? AND deleted=0 AND live IS NOT NULL",
    )
    .bind(slug.parse(input.project))
    .first<{ live: string }>();
  ensure(live, "Proiect indisponibil.", 404);
  const p: Project = project.parse(JSON.parse(live.live));
  const base = p.id.slice(0, 81).replace(/-+$/, "");
  for (let i = 2; existing.has(p.id); i++) p.id = base + "-" + i;
  p.categories = [category];
  const files = [
    p.preview + ".webp",
    p.coverImage,
    ...(p.mobileScreenshots || []).map((s) => s.file),
  ].filter((s): s is string => !!s && s.startsWith("upload-"));
  const ops = [
    t.registry
      .prepare(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM countries WHERE code=? AND sharing=1 AND active=1)",
      )
      .bind(source),
    db
      .prepare(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id=? AND live=? AND deleted=0)",
      )
      .bind(input.project, live.live),
  ];
  for (const file of new Set(files)) {
    const key = await mediaObject(
      { ...t, country: { ...t.country, code: source } },
      file,
    );
    ops.push(
      t.registry
        .prepare("INSERT OR IGNORE INTO country_media VALUES(?,?,?)")
        .bind(t.country.code, file, key),
    );
  }
  ops.push(
    editionDB(t.registry, t.country.code)
      .prepare("INSERT INTO projects(id,owner,position,draft) VALUES(?,?,?,?)")
      .bind(p.id, owner, existing.size, JSON.stringify(p)),
  );
  return { ops, p };
}
