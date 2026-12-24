import { domains, mediaKey, resolve, originalSite } from "./tenant";
import {
  platformAction,
  isGlobal,
  library,
  importProject,
  saveProfile,
} from "./platform";
import { countryHtml, landing } from "./country-page";
import { halfHour, makeCode } from "./recovery";
import { asDraft, proposalsPage, submitProposal } from "./proposals";
import { canReview, type ProposalData } from "../shared/proposals";
import { emptyProject, slugify } from "../shared/model";
import { getCookie } from "hono/cookie";
import { password, sessionCookie } from "./password";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  allowed,
  applies,
  category,
  member,
  project,
  promotion,
  ready,
  role,
  slug,
  type Row,
  type User,
} from "../shared/model";
import { identity, user, digest, ensure, local, type Env } from "./auth";
import { serve } from "./public";
import { page, catalog } from "./render.js";
const app = new Hono<{ Bindings: Env }>();
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  if (e instanceof z.ZodError) {
    const first = e.issues[0];
    return c.json(
      { error: "Verifică " + first.path.join(" · ") + " — " + first.message },
      400,
    );
  }
  if (e instanceof SyntaxError) return c.json({ error: "Date invalide." }, 400);
  if (/stale=0|UNIQUE constraint/.test(e.message))
    return c.json(
      {
        error:
          "Date modificate între timp sau nume deja utilizat. Reîncarcă pagina.",
      },
      409,
    );
  console.error(e.message);
  return c.json({ error: "Operația nu a reușit." }, 500);
});
app.post("/api/proposals", bodyLimit({ maxSize: 24000 }), submitProposal);
app.use("/admin/api/*", bodyLimit({ maxSize: 2100000 }));
app.all("/admin/api/:command", async (c) => {
  c.header("Cache-Control", "private,no-store");
  const req = c.req.raw,
    env = c.env,
    cmd = c.req.param("command"),
    db = env.DB;
  const q = (sql: string, ...args: any[]) => db.prepare(sql).bind(...args);
  const writing = req.method === "POST";
  ensure(
    writing
      ? req.headers.get("Origin") === new URL(req.url).origin &&
          req.headers.get("Content-Type") ===
            (cmd === "uploadIcon"
              ? "image/png"
              : cmd === "upload"
                ? "image/webp"
                : "application/json")
      : req.method === "GET" && (cmd === "state" || cmd === "proposals"),
  );
  const cookie = sessionCookie(req, env);
  if (
    [
      "logout",
      "invitation",
      "salt",
      "password",
      "forgot",
      "reset",
      "backup",
      "changePassword",
    ].includes(cmd)
  )
    return password(c, cmd, cookie);
  const t = env.tenant!,
    country = t.country;
  const session = getCookie(c, cookie);
  let bridge = false;
  let email: string;
  if (!session && t.central && country.code !== "ro") {
    // The local country cookie always takes precedence. Only the authenticated
    // platform owner may cross into a country from the central host.
    const central = { ...env, tenant: undefined, DB: t.registry };
    email = await identity(
      req,
      central,
      getCookie(c, sessionCookie(req, central)),
    );
    const who = await user(central, email);
    ensure(who.root && who.email === who.ownerEmail);
    bridge = true;
  } else email = await identity(req, env, session);
  const me = await user(env, email);
  if (bridge) ensure(me.root && me.ownerEmail === email);
  if (cmd === "platform" || cmd === "profile" || cmd === "library") {
    ensure(writing);
    const data = await req.json();
    if (cmd === "platform") return c.json(await platformAction(env, me, data));
    if (cmd === "profile") return c.json(await saveProfile(env, me, data));
    ensure(allowed(me, "create"));
    return c.json(await library(env, data));
  }
  const conf = await q("SELECT * FROM settings").first<any>();
  const categories = JSON.parse(conf.categories),
    promo = JSON.parse(conf.promotion);
  const revision = conf.revision;
  const invalidate: string[] = [];
  const commit = async (
    statements: D1PreparedStatement[],
    action: string,
    id: string | null = null,
    snapshot: string | null = null,
  ) => {
    await db.batch([
      q(
        "INSERT INTO conflict SELECT 1 WHERE (SELECT revision FROM settings)<>?",
        revision,
      ),
      ...statements,
      q("UPDATE settings SET revision=revision+1"),
      q(
        "INSERT INTO history(actor,action,project,snapshot) VALUES(?,?,?,?)",
        email,
        action,
        id,
        snapshot,
      ),
    ]);
    if (invalidate.length && typeof caches !== "undefined") {
      const cache = (caches as unknown as { default: Cache }).default;
      c.executionCtx.waitUntil(
        Promise.all(
          invalidate.map((path) =>
            cache.delete(new URL(t.prefix + path, req.url).href),
          ),
        ),
      );
    }
  };

  const can = (right: Parameters<typeof allowed>[1], row?: Row) =>
    allowed(me, right, row);
  if (cmd === "proposals") {
    ensure(!writing && canReview(me));
    return c.json(await proposalsPage(req, db));
  }
  if (cmd === "upload" || cmd === "uploadIcon") {
    const isIcon = cmd === "uploadIcon";
    ensure(isIcon ? can("settings") : can("create") || can("edit"));
    const buf = await req.arrayBuffer();
    if (isIcon) {
      const png = new DataView(buf);
      ensure(
        buf.byteLength >= 33 &&
          buf.byteLength <= 131072 &&
          png.getUint32(0) === 0x89504e47 &&
          png.getUint32(4) === 0x0d0a1a0a &&
          png.getUint32(8) === 13 &&
          png.getUint32(12) === 0x49484452 &&
          png.getUint32(16) === 128 &&
          png.getUint32(20) === 128,
        "Pictograma trebuie să fie o imagine PNG de 128 × 128 px.",
        400,
      );
    } else {
      const sig = new TextDecoder().decode(buf.slice(0, 16));
      ensure(
        /^RIFF[\s\S]{4}WEBPVP8/.test(sig) && buf.byteLength <= 2000000,
        "Fișier WebP invalid sau peste 2 MB.",
        400,
      );
    }
    const file = "upload-" + crypto.randomUUID() + (isIcon ? ".png" : ".webp");
    await env.MEDIA.put(mediaKey(country.code, file), buf, {
      httpMetadata: { contentType: isIcon ? "image/png" : "image/webp" },
    });
    return c.json({ file });
  }
  if (cmd === "versions") {
    const { id } = (await req.json()) as { id: string };
    const target = await q(
      "SELECT owner,id FROM projects WHERE id=? AND deleted=0",
      slug.parse(id),
    ).first<Row>();
    ensure(target && can("edit", target));
    const versions = (
      await q(
        "SELECT seq,actor,action,project,created FROM history WHERE project=? AND snapshot IS NOT NULL ORDER BY seq DESC",
        target.id,
      ).all<any>()
    ).results;
    return c.json({
      versions: versions.map((e) =>
        me.root ? e : { ...e, actor: e.actor === email ? email : "Echipă" },
      ),
    });
  }
  const raw = (await q("SELECT * FROM projects ORDER BY position").all<any>())
    .results;
  const rows: Row[] = raw.map((r) => ({
    ...r,
    deleted: !!r.deleted,
    draft: JSON.parse(r.draft),
    live: !!r.live,
    changed: r.live !== r.draft,
  }));
  const visible = rows.filter(
    (r) => applies(me, r) && (!r.deleted || can("delete", r)),
  );
  if (cmd === "state") {
    const members = me.root
      ? (
          await q(
            "SELECT email,role,scope,assigned,expires,(SELECT issued FROM account_recovery WHERE email=members.email AND kind='email' AND issued>?) AS recoveryRequested FROM members WHERE email<>? ORDER BY email",
            Date.now() - 86400000,
            email,
          ).all<any>()
        ).results.map((m) => ({ ...m, assigned: JSON.parse(m.assigned) }))
      : [];
    const roles = me.root
      ? (
          await q("SELECT * FROM roles WHERE id<>'root'").all<any>()
        ).results.map((r) => ({
          ...r,
          rights: JSON.parse(r.rights),
        }))
      : [];
    const history = (
      await q(
        "SELECT seq,actor,action,project,created FROM history ORDER BY seq DESC LIMIT 100",
      ).all<any>()
    ).results
      .filter((e) => me.root || visible.some((r) => r.id === e.project))
      .map((e) =>
        me.root ? e : { ...e, actor: e.actor === email ? email : "Echipă" },
      );
    const pendingProposals = canReview(me)
      ? (await q(
          "SELECT count(*) AS n FROM proposals WHERE status='pending'",
        ).first<{ n: number }>())!.n
      : 0;
    return c.json({
      edition: {
        code: country.code,
        name: country.name,
        lang: country.lang,
        version: country.version,
        platform: isGlobal(t, me),
        bridge,
        url: t.canonical,
        domains: me.root ? await domains(t) : [],
        ...(me.root
          ? {
              profile: country.profile,
              sharing: country.sharing,
              recipient: country.recipient,
            }
          : {}),
      },
      pendingProposals,
      backupExpires:
        (
          await q(
            "SELECT expires FROM account_recovery WHERE email=? AND kind='backup' AND expires>?",
            email,
            Date.now(),
          ).first<{ expires: number }>()
        )?.expires ?? null,
      revision,
      rows: visible.map((r) =>
        me.root || r.owner === email ? r : { ...r, owner: "" },
      ),
      me,
      members,
      roles,
      categories,
      promotion: promo,
      history,
      local: local(req, env),
    });
  }
  // The public projection contains live data only. Commit it with the editorial change.
  function render(
    list: any[],
    id?: string,
    groups = categories,
    promotionData = promo,
  ) {
    const ops: D1PreparedStatement[] = [];
    const store = (path: string, body: string) => {
      invalidate.push(path);
      // Very large catalogs fall back to the on-demand renderer instead of exceeding D1's row limit.
      ops.push(
        body && new TextEncoder().encode(body).length < 1800000
          ? q("INSERT OR REPLACE INTO rendered VALUES(?,?)", path, body)
          : q("DELETE FROM rendered WHERE path=?", path),
      );
    };
    const item = list.find((p) => p.id === id);
    for (const lang of ["ro", "en"]) {
      const prefix = lang === "ro" ? "/" : "/en/";
      store(prefix + "catalog.js", catalog(list, groups, promotionData, lang));
      if (id)
        store(
          prefix + "proiecte/" + id + "/",
          item ? page(item, groups, lang) : "",
        );
    }
    return ops;
  }
  function published() {
    return raw
      .filter((r) => !r.deleted && r.live)
      .map((r) => JSON.parse(r.live));
  }
  const input = (await req.json()) as any;
  ensure(
    input?.revision === revision,
    "Un coleg a salvat între timp. Reîncarcă pagina înainte de a continua.",
    409,
  );
  const find = (id: string) => rows.find((p) => p.id === id);
  const row = find(input.id);
  const check = (ok: unknown, msg: string) => ensure(ok, msg, 400);
  if (cmd === "import") {
    ensure(can("create"));
    const { ops, p } = await importProject(
      t,
      input,
      email,
      new Set(rows.map((r) => r.id)),
      categories,
    );
    await commit(ops, "Import · " + p.title, p.id, JSON.stringify(p));
    return c.json({ project: p.id });
  }
  if (cmd === "acceptProposal" || cmd === "rejectProposal") {
    ensure(canReview(me));
    const id = z.number().int().positive().parse(input.id);
    const record = await q(
      "SELECT data FROM proposals WHERE id=? AND status='pending'",
      id,
    ).first<{ data: string }>();
    ensure(record, "Propunerea a fost deja verificată.", 409);
    const data: ProposalData = JSON.parse(record.data);
    const ops = [
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM proposals WHERE id=? AND status='pending')",
        id,
      ),
    ];
    let projectId: string | null = null;
    if (cmd === "acceptProposal") {
      const categoryId = slug.parse(input.category);
      check(
        categories.some((g: { id: string }) => g.id === categoryId),
        "Alege o categorie.",
      );
      const draft = asDraft(data, categoryId, new Set(rows.map((r) => r.id)));
      projectId = draft.id;
      const body = JSON.stringify(draft);
      ops.push(
        q(
          "INSERT INTO projects(id,owner,position,draft) VALUES(?,?,?,?)",
          draft.id,
          email,
          rows.length,
          body,
        ),
        q(
          "INSERT INTO history(actor,action,project,snapshot) VALUES(?,?,?,?)",
          email,
          "Ciornă · " + draft.title,
          draft.id,
          body,
        ),
      );
    }
    ops.push(
      q(
        "UPDATE proposals SET status=?,reviewer=?,reviewed=CURRENT_TIMESTAMP,project=? WHERE id=? AND status='pending'",
        projectId ? "accepted" : "rejected",
        email,
        projectId,
        id,
      ),
    );
    await commit(
      ops,
      (projectId ? "Propunere acceptată · " : "Propunere respinsă · ") +
        data.title,
      projectId,
    );
    return c.json({ ok: true, project: projectId });
  }
  if (["save", "publish", "preview"].includes(cmd)) {
    const p = project.parse(input.data),
      old = find(p.id);
    if (!old) ensure(input.create === true, "Proiectul nu există.", 404);
    if (input.create)
      ensure(!old, "Adresa este deja folosită. Alege alt identificator.", 409);
    if (old)
      ensure(
        !old.deleted &&
          (can("edit", old) ||
            (cmd === "publish" &&
              can("publish", old) &&
              JSON.stringify(project.parse(old.draft)) === JSON.stringify(p))),
      );
    else ensure(can("create"));
    check(
      p.categories.every((id) => categories.some((g: any) => g.id === id)),
      "Categorie necunoscută.",
    );
    if (cmd !== "save") {
      const warning = ready(p);
      check(!warning, warning || "");
    }
    if (cmd === "preview")
      return c.json({
        html: countryHtml(
          page(p, categories, input.lang === "en" ? "en" : "ro"),
          t,
          input.lang === "en",
          true,
        ).replace(
          '<base href="../../">',
          '<base href="' +
            t.prefix +
            (input.lang === "en" ? "/en/" : "/") +
            '">',
        ),
      });
    const publish = cmd === "publish";
    if (publish)
      ensure(can("publish", old || ({ id: p.id, owner: email } as Row)));
    p.domain = p.url ? new URL(p.url).hostname.replace(/^www\./, "") : "";
    const data = JSON.stringify(p);
    check(new TextEncoder().encode(data).length < 90000, "Proiect prea mare.");
    const query = old
      ? q(
          "UPDATE projects SET draft=?,live=CASE WHEN ? THEN ? ELSE live END,updated=CURRENT_TIMESTAMP WHERE id=?",
          data,
          +publish,
          data,
          p.id,
        )
      : q(
          "INSERT INTO projects(id,owner,position,draft,live) VALUES(?,?,?,?,?)",
          p.id,
          email,
          rows.length,
          data,
          publish ? data : null,
        );
    const ops = [query];
    if (publish) {
      const ordered = raw
        .map((r) =>
          r.id === p.id ? p : r.live && !r.deleted ? JSON.parse(r.live) : null,
        )
        .filter(Boolean);
      if (!old) ordered.push(p);
      ops.push(...render(ordered, p.id));
    }
    await commit(
      ops,
      (publish ? "Publicat · " : old ? "Ciornă · " : "Creat · ") + p.title,
      p.id,
      data,
    );
  } else if (["delete", "restore", "withdraw"].includes(cmd)) {
    ensure(row && can(cmd === "withdraw" ? "publish" : "delete", row));
    ensure(cmd === "restore" ? row.deleted : !row.deleted);
    const ops = [
      q(
        "UPDATE projects SET deleted=?,live=NULL,updated=CURRENT_TIMESTAMP WHERE id=?",
        +(cmd === "delete"),
        row.id,
      ),
    ];
    if (promo.projectId === row.id) {
      Object.assign(promo, { enabled: false, projectId: "" });
      ops.push(q("UPDATE settings SET promotion=?", JSON.stringify(promo)));
    }
    if (row.live)
      ops.push(
        ...render(
          published().filter((p) => p.id !== row.id),
          row.id,
        ),
      );
    await commit(
      ops,
      (cmd === "delete"
        ? "Șters"
        : cmd === "withdraw"
          ? "Retras"
          : "Restaurat ca ciornă") +
        " · " +
        row.draft.title,
      row.id,
      JSON.stringify(row.draft),
    );
  } else if (cmd === "version") {
    ensure(row && can("edit", row));
    const event = await q(
      "SELECT snapshot FROM history WHERE project=? AND seq=?",
      row.id,
      z.number().int().parse(input.seq),
    ).first<any>();
    ensure(event?.snapshot, "Versiune inexistentă.", 404);
    return c.json({ data: JSON.parse(event.snapshot) });
  } else if (cmd === "sort") {
    ensure(can("sort"));
    const ids = z.array(slug).parse(input.ids),
      current = visible.filter((r) => !r.deleted);
    check(
      ids.length === current.length &&
        new Set(ids).size === ids.length &&
        current.every((r) => ids.includes(r.id)),
      "Ordine invalidă.",
    );
    const positions = ids.map((id, i) => ({
      id,
      pos: raw.find((r) => r.id === current[i].id).position,
    }));
    const ranks = new Map(positions.map((o) => [o.id, o.pos]));
    const ordered = raw
      .slice()
      .sort(
        (a, b) =>
          (ranks.get(a.id) ?? a.position) - (ranks.get(b.id) ?? b.position),
      )
      .filter((r) => r.live && !r.deleted)
      .map((r) => JSON.parse(r.live));
    await commit(
      [
        q(
          "UPDATE projects SET position=json_extract(j.value,'$.pos') FROM json_each(?) j WHERE projects.id=json_extract(j.value,'$.id')",
          JSON.stringify(positions),
        ),
        ...render(ordered),
      ],
      "Ordine modificată",
    );
  } else if (cmd === "settings") {
    ensure(can("settings"));
    const groups = z.array(category).min(1).parse(input.categories),
      next = promotion.parse(input.promotion);
    const ids = new Set(groups.map((g) => g.id));
    check(ids.size === groups.length, "Identificatori dublați.");
    check(
      raw.every((r) =>
        [r.draft, r.live].every(
          (s) =>
            !s || JSON.parse(s).categories.every((id: string) => ids.has(id)),
        ),
      ),
      "Categoria încă este folosită de un proiect, inclusiv în coș.",
    );
    check(
      !next.enabled || find(next.projectId)?.live,
      "Alege un proiect publicat.",
    );
    await commit(
      [
        q(
          "UPDATE settings SET categories=?,promotion=?",
          JSON.stringify(groups),
          JSON.stringify(next),
        ),
        q("DELETE FROM rendered WHERE path LIKE '%/proiecte/%'"),
        ...render(published(), undefined, groups, next),
      ],
      "Categorii și promovare actualizate",
    );
  } else {
    ensure(me.root);
    const protectAccount = (target: string) => {
      ensure(target !== email, "Nu poți modifica propriul acces.");
      ensure(target !== me.ownerEmail, "Contul principal este protejat.");
    };
    if (cmd === "role") {
      const r = role.parse(input.data);
      ensure(r.id !== "root");
      check(
        !r.rights.includes("review") ||
          (r.rights.includes("create") && r.rights.includes("edit")),
        "Revizuirea necesită drept de creare și editare.",
      );
      check(
        !/^super[ -]*admin(istrator)?$/i.test(r.name),
        "Nume rezervat pentru super administratori.",
      );
      await commit(
        [
          q(
            "INSERT INTO roles VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,rights=excluded.rights",
            r.id,
            r.name,
            JSON.stringify(r.rights),
          ),
        ],
        "Rol salvat · " + r.name,
      );
    } else if (cmd === "dropRole") {
      const id = slug.parse(input.id);
      ensure(id !== "root");
      check(
        !(await q("SELECT 1 FROM members WHERE role=?", id).first()),
        "Rol atribuit unui membru.",
      );
      await commit([q("DELETE FROM roles WHERE id=?", id)], "Rol eliminat");
    } else if (cmd === "resetLink") {
      const target = z.email().toLowerCase().parse(input.email);
      protectAccount(target);
      const account = await q(
        "SELECT role FROM members WHERE email=? AND token IS NULL",
        target,
      ).first<{ role: string }>();
      ensure(
        account && (account.role !== "root" || me.email === me.ownerEmail),
        "Acest cont nu permite recuperarea asistată.",
      );
      const code = makeCode(),
        now = Date.now();
      await commit(
        [
          q(
            "DELETE FROM account_recovery WHERE email=? AND kind IN ('link','email')",
            target,
          ),
          q(
            "INSERT INTO account_recovery VALUES(?,'link',?,?,?)",
            target,
            await digest(code),
            now,
            now + halfHour,
          ),
        ],
        "Link de recuperare generat · " + target,
      );
      return c.json({ code });
    } else if (cmd === "revoke") {
      const target = z.email().toLowerCase().parse(input.email);
      protectAccount(target);
      await commit(
        [q("DELETE FROM members WHERE email=?", target)],
        "Acces revocat · " + target,
      );
    } else if (cmd === "invite" || cmd === "assign") {
      const m = member.parse(input.data);
      protectAccount(m.email);
      const fullAccess = m.role === "root";
      if (fullAccess) {
        ensure(
          input.confirmRoot === true,
          "Confirmă acordarea accesului complet.",
        );
        check(
          m.scope === "all" && !m.assigned.length,
          "Un super administrator are acces la toate proiectele.",
        );
      }
      const titles = z
        .array(z.string().trim().min(1).max(140))
        .max(12)
        .default([])
        .parse(input.titles);
      check(
        !titles.length || m.scope === "assigned",
        "Alege proiecte selectate pentru a crea ciorne.",
      );
      if (m.scope !== "assigned") m.assigned = [];
      m.assigned = [...new Set(m.assigned)];
      const extra: D1PreparedStatement[] = [];
      const used = new Set(rows.map((r) => r.id));
      const names = new Set<string>();
      for (const title of titles) {
        const base =
          slugify(title).slice(0, 82).replace(/-+$/, "") || "proiect";
        check(
          !names.has(title.toLowerCase()),
          "Ai introdus de două ori același titlu.",
        );
        names.add(title.toLowerCase());
        let id = base,
          n = 2;
        while (used.has(id)) id = base + "-" + n++;
        used.add(id);
        const draft = project.parse({
          ...emptyProject(categories[0].id),
          title,
          id,
        });
        const data = JSON.stringify(draft);
        extra.push(
          q(
            "INSERT INTO projects(id,owner,position,draft) VALUES(?,?,?,?)",
            id,
            email,
            used.size - 1,
            data,
          ),
          q(
            "INSERT INTO history(actor,action,project,snapshot) VALUES(?,?,?,?)",
            email,
            "Ciornă · " + title,
            id,
            data,
          ),
        );
        m.assigned.push(id);
      }
      check(
        m.scope !== "assigned" || m.assigned.length > 0,
        "Selectează cel puțin un proiect sau creează o ciornă.",
      );
      check(
        await q("SELECT 1 FROM roles WHERE id=?", m.role).first(),
        "Alege un rol.",
      );
      check(
        m.assigned.every((id) => used.has(id) && !find(id)?.deleted),
        "Proiect inexistent.",
      );
      const values = [m.role, m.scope, JSON.stringify(m.assigned), m.email];
      if (cmd === "invite") {
        check(
          !(await q(
            "SELECT 1 FROM members WHERE email=? AND token IS NULL",
            m.email,
          ).first()),
          "Membru deja activ.",
        );
        const token = crypto.randomUUID() + crypto.randomUUID();
        await commit(
          [
            ...extra,
            q(
              "INSERT OR REPLACE INTO members(role,scope,assigned,email,token,expires) VALUES (?,?,?,?,?,?)",
              ...values,
              await digest(token),
              Date.now() + 7 * 86400000,
            ),
          ],
          (fullAccess ? "Invitație super administrator · " : "Invitație · ") +
            m.email,
        );
        return c.json({ token });
      }
      const current = await q(
        "SELECT role FROM members WHERE email=? AND token IS NULL",
        m.email,
      ).first<{ role: string }>();
      ensure(current, "Membru inactiv.", 400);
      // A session opened before a promotion must never inherit full privileges.
      if ((current.role === "root") !== fullAccess)
        extra.push(q("DELETE FROM member_sessions WHERE email=?", m.email));
      await commit(
        [
          ...extra,
          q(
            "UPDATE members SET role=?,scope=?,assigned=? WHERE email=?",
            ...values,
          ),
        ],
        (fullAccess
          ? "Super administrator acordat · "
          : current.role === "root"
            ? "Super administrator retras · "
            : "Acces actualizat · ") + m.email,
      );
    } else throw new HTTPException(404);
  }
  return c.json({ ok: true });
});
// Static assets are served first. Nested admin URLs use the same SPA shell.
app.get("/admin/*", (c) => {
  if (
    !/^\/admin\/(?:projects|new|proposals|settings|team|activity|account|recover|countries|country|library)(?:\/[a-z0-9-]+)*\/?$/.test(
      c.req.path,
    )
  )
    return c.notFound();
  return c.env.ASSETS.fetch(new URL("/admin/", c.req.url));
});
app.all("*", (c) =>
  serve(c.req.raw, c.env, c.executionCtx as ExecutionContext),
);
const gateway = new Hono<{ Bindings: Env }>();
gateway.onError((e, c) =>
  e instanceof HTTPException
    ? c.json({ error: e.message }, e.status)
    : c.json({ error: "Catalog indisponibil temporar." }, 500),
);
gateway.all("*", async (c) => {
  const req = c.req.raw;
  const { url, scoped, tenant } = await resolve(req, c.env);
  const path = url.pathname;
  if (req.method === "GET" || req.method === "HEAD") {
    if (
      (tenant.prefix && new URL(req.url).pathname === tenant.prefix) ||
      ["/admin", "/en", "/propune", "/en/propune"].includes(path)
    )
      return c.redirect(
        tenant.prefix + path + (path === "/" ? "" : "/") + url.search,
        308,
      );
    if (path === "/admin/") return scoped.ASSETS.fetch(url);
    if (["/", "/en/", "/propune/", "/en/propune/"].includes(path)) {
      if (originalSite(tenant)) return scoped.ASSETS.fetch(url);
      return landing(tenant, path);
    }
    if (tenant.prefix && /^\/assets\/(?!projects\/upload-)/.test(path))
      return scoped.ASSETS.fetch(url);
  }
  let ctx;
  try {
    ctx = c.executionCtx;
  } catch {
    /* local request tests */
  }
  return app.fetch(tenant.prefix ? new Request(url, req) : req, scoped, ctx);
});
export default gateway;
