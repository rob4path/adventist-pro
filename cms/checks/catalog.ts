import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { project, ready, category, allowed } from "../shared/model";
import app from "../api/index";
import { homepage, page, catalog } from "../api/render.js";
import { requestReset } from "../api/recovery";
import { digest, type Env } from "../api/auth";
import { derivePassword } from "../shared/password";
function setup() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("database/migrations").sort())
    sql.exec(readFileSync("database/migrations/" + f, "utf8"));
  const DB = {
    prepare(statement: string) {
      const query = sql.prepare(statement);
      let args: any[] = [];
      return {
        bind(...values: any[]) {
          args = values;
          return this;
        },
        run() {
          return query.run(...args);
        },
        first() {
          return query.get(...args);
        },
        all() {
          return { results: query.all(...args) };
        },
      };
    },
    batch(stmts: any[]) {
      sql.exec("BEGIN");
      try {
        const results = stmts.map((s) => s.all());
        sql.exec("COMMIT");
        return results;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const root = "admin@example.test",
    origin = "http://127.0.0.1:8791";
  async function call(cmd: string, body?: object, email = root, status = 200) {
    const payload = body
      ? {
          revision: sql.prepare("select revision from settings").get()!
            .revision,
          ...body,
        }
      : null;
    const res = await app.request(
      origin + "/admin/api/" + cmd,
      payload
        ? {
            method: "POST",
            body: JSON.stringify(payload),
            headers: { Origin: origin, "Content-Type": "application/json" },
          }
        : {},
      { DB, LOCAL_DEMO: "1", SUPER_ADMIN: root, LOCAL_EMAIL: email },
    );
    const json: any = await res.json();
    assert.equal(
      res.status,
      status,
      cmd + " " + JSON.stringify(json).slice(0, 140),
    );
    return json;
  }
  const send = client({ DB, OWNER_PEPPER: crypto.randomUUID() });
  async function activate(token: string, email: string, status = 200) {
    const { salt } = await send("salt", { email });
    const proof = await derivePassword(crypto.randomUUID(), salt);
    await send("password", { token, email, proof }, status);
    return proof;
  }
  return { call, sql, DB, send, activate };
}
test("21 proiecte valide, 42 pagini, ambele indexuri de căutare", async () => {
  const { call } = setup();
  const s = await call("state");
  assert.equal(s.rows.length, 21);
  s.categories.forEach((g: any) => category.parse(g));
  for (const lang of ["ro", "en"]) {
    const list = s.rows.map((r: any) => project.parse(r.draft));
    const code = catalog(list, s.categories, s.promotion, lang);
    assert.ok(!code.includes("admin@example.test"));
    for (const p of list) {
      assert.equal(ready(p), undefined, p.id);
      assert.ok(page(p, s.categories, lang).includes('lang="' + lang + '"'));
      assert.ok(code.includes(p.id));
    }
  }
});
test("salvare, publicare, ordine, coș, restaurare și istoric", async () => {
  const { call, sql } = setup();
  const s = await call("state"),
    id = "proiect-test",
    data = { ...s.rows[0].draft, id, title: "Proiect test" };
  await call("save", { data, create: true });
  await call("save", { data, create: true }, undefined, 409);
  await call("save", { data, revision: s.revision }, undefined, 409);
  await call("publish", { data });
  await call("save", { data: { ...data, title: "Alt nume" } });
  for (const path of [
    "/catalog.js",
    "/en/catalog.js",
    "/proiecte/proiect-test/",
    "/en/proiecte/proiect-test/",
  ]) {
    const html = sql
      .prepare("select body from rendered where path=?")
      .get(path)!.body as string;
    assert.ok(html.includes("Proiect test") && !html.includes("Alt nume"));
  }
  assert.equal((await call("versions", { id })).versions.length, 3);
  const read = () => sql.prepare("select * from projects where id=?").get(id)!;
  assert.equal(JSON.parse(read().live as string).title, "Proiect test");
  const ids = (await call("state")).rows.map((r: any) => r.id).reverse();
  await call("sort", { ids });
  assert.equal((await call("state")).rows[0].id, id);
  await call("delete", { id });
  assert.equal(read().live, null);
  assert.ok(
    !sql
      .prepare("select * from rendered where path like '%proiect-test%'")
      .get(),
  );
  await call("restore", { id });
  assert.equal(read().deleted, 0);
  const version = (await call("state")).history.find(
    (e: any) => e.action === "Publicat · Proiect test",
  );
  assert.equal(
    (await call("version", { id, seq: version.seq })).data.title,
    data.title,
  );
});
test("invitație de unică folosință, rol restrâns, acces revocat", async () => {
  const { call, activate } = setup(),
    s = await call("state"),
    email = "editor@example.test",
    first = s.rows[0],
    other = s.rows[1];
  await call("role", {
    data: {
      id: "personalizat",
      name: "Personalizat",
      rights: ["edit", "sort"],
    },
  });
  const m = {
    email,
    scope: "assigned",
    assigned: [first.id, s.rows[2].id],
    role: "personalizat",
  };
  const { token } = await call("invite", { data: m });
  await call("state", undefined, email, 403);
  await activate(token, "alt@example.test", 403);
  await activate(token, email);
  await activate(token, email, 403);
  assert.equal((await call("state", undefined, email)).rows.length, 2);
  await call("save", { data: first.draft }, email);
  await call("save", { data: other.draft }, email, 403);
  await call("publish", { data: first.draft }, email, 403);
  await call("delete", { id: first.id }, email, 403);
  await call("role", { data: s.roles[0] }, email, 403);
  await call("sort", { ids: [first.id, other.id] }, email, 400);
  await call("sort", { ids: [s.rows[2].id, first.id] }, email);
  assert.equal((await call("state")).rows[1].id, other.id);
  await call("assign", { data: { ...m, role: "contributor", scope: "own" } });
  const data = { ...first.draft, id: "contributie" };
  await call("save", { data, create: true }, email);
  await call("save", { data }, email, 403);
  await call("publish", { data }, email, 403);
  await call("revoke", { email });
  await call("state", undefined, email, 403);
});
test("validare adrese și HTML, protecția paginii de administrare", async () => {
  const { call } = setup(),
    s = await call("state"),
    p = s.rows[0].draft;
  await call(
    "save",
    { data: { ...p, url: "javascript:alert(1)" } },
    undefined,
    400,
  );
  const { html } = await call("preview", {
    data: { ...p, title: "<i>Titlu</i>" },
  });
  assert.ok(html.includes("&lt;i&gt;Titlu&lt;/i&gt;"));
  const result = await app.request(
    "https://example.test/admin/api/state",
    {},
    { LOCAL_DEMO: "1", SUPER_ADMIN: "admin@example.test" },
  );
  assert.equal(result.status, 401);
});
test("Invitația creează ciorne alocate exclusiv și respectă permisiunile", async () => {
  const { call, sql, activate } = setup();
  const email = "nou@example.test",
    m = { email, scope: "assigned", assigned: [], role: "redactor" };
  const { token } = await call("invite", {
    data: m,
    titles: ["Proiect nou", "MyBible"],
  });
  await activate(token, email);
  const s = await call("state", undefined, email);
  assert.deepEqual(
    s.rows.map((r: any) => r.id),
    ["proiect-nou", "mybible-2"],
  );
  assert.ok(s.rows.every((r: any) => !r.live));
  await call(
    "save",
    { data: { ...s.rows[0].draft, title: "Ciornă modificată" } },
    email,
  );
  await call("delete", { id: "mybible-2" }, email, 403);
  await call("save", { data: (await call("state")).rows[0].draft }, email, 403);
  await call("invite", { data: m, titles: ["Dublură"] }, undefined, 400);
  assert.equal(
    sql.prepare("select count(*) n from projects where id='dublura'").get()!.n,
    0,
  );
  await call("assign", { data: m, titles: ["Alt proiect"] });
  assert.deepEqual(
    (await call("state", undefined, email)).rows.map((r: any) => r.id),
    ["alt-proiect"],
  );
});
test("Ordinea categoriilor se reflectă în ambele limbi", async () => {
  const { call, sql } = setup(),
    s = await call("state");
  await call("settings", {
    categories: s.categories.reverse(),
    promotion: s.promotion,
  });
  for (const path of ["/en/catalog.js", "/catalog.js"]) {
    const body = sql
      .prepare("select body from rendered where path=?")
      .get(path)!.body as string;
    assert.ok(body.indexOf("tineri") < body.indexOf("misiune"));
  }
});
function client(env: { DB: unknown; OWNER_PEPPER: string }) {
  const origin = "https://adventistpro-cms.techandfriends.ro";
  let cookie = "";
  const send = async (cmd: string, data?: object, status = 200) => {
    const res = await app.request(
      origin + "/admin/api/" + cmd,
      {
        method: data ? "POST" : "GET",
        headers: {
          Origin: origin,
          Cookie: cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      },
      env,
    );
    const json: any = await res.json();
    assert.equal(res.status, status, cmd + ": " + json.error);
    const next = res.headers.get("set-cookie");
    if (next && !next.includes("Max-Age=0")) cookie = next.split(";")[0];
    return json;
  };
  return send;
}
test("Parolă de administrator, link unic, sesiune persistentă și ieșire", async () => {
  const { sql, DB } = setup();
  const email = "admin@example.test",
    token = crypto.randomUUID() + crypto.randomUUID();
  const env = { DB, OWNER_PEPPER: crypto.randomUUID() };
  sql
    .prepare("INSERT INTO administrator VALUES(1,?,?,?)")
    .run(email, await digest(token), Date.now() + 60000);
  const send = client(env);
  assert.equal((await send("invitation", { token })).email, email);
  const { salt } = await send("salt", { email });
  const proof = await derivePassword(crypto.randomUUID(), salt);
  await send("password", { token, email: "invitat@example.test", proof }, 403);
  await send("password", { token, email, proof, remember: true });
  assert.ok((await send("state")).me.root);
  assert.ok(
    sql.prepare("SELECT expires FROM owner_sessions").get()!.expires >
      Date.now() + 29 * 86400000,
  );
  await send("password", { token, email, proof }, 403);
  await send("logout", {});
  await send("state", undefined, 401);
  await send(
    "password",
    { email, proof: await derivePassword("different", salt) },
    401,
  );
  await send("password", { email, proof });
  assert.equal((await send("state")).me.email, email);
  sql.exec("UPDATE owner_sessions SET expires=0");
  await send("state", undefined, 401);
});

test("Parola unui membru respectă proiectele alocate, expirarea și revocarea accesului", async () => {
  const { call, sql, send, activate } = setup();
  const email = "invitat@example.test";
  const first = (await call("state")).rows[0].id;
  const data = {
    email,
    role: "redactor",
    scope: "assigned",
    assigned: [first],
  };
  const expired = await call("invite", { data });
  sql.exec("UPDATE members SET expires=0");
  await send("invitation", expired, 403);
  await activate(expired.token, email, 403);
  const old = await call("invite", { data });
  const { token } = await call("invite", { data });
  await send("invitation", old, 403);
  assert.deepEqual(await send("invitation", { token }), { email });
  const proof = await activate(token, email);
  const state = await send("state");
  assert.equal(state.me.email, email);
  assert.equal(state.me.root, false);
  assert.equal(state.me.role, "redactor");
  assert.deepEqual(
    state.rows.map((r: any) => r.id),
    [first],
  );
  await send("invitation", { token }, 403);
  await send("password", { token, email, proof }, 403);
  await send("logout", {});
  await send("state", undefined, 401);
  const { salt } = await send("salt", { email });
  await send(
    "password",
    { email, proof: await derivePassword(crypto.randomUUID(), salt) },
    401,
  );
  await send("password", { email, proof, remember: true });
  assert.equal((await send("state")).me.email, email);
  await call("revoke", { email });
  await send("state", undefined, 401);
  await send("password", { email, proof }, 401);
  for (const table of ["member_sessions", "member_passwords"])
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM " + table).get()!.n, 0);
});

test("Pictogramele personalizate se salvează în ambele limbi și sunt validate", async () => {
  const { call, sql } = setup();
  const { categories, promotion, rows } = await call("state");
  const target = categories.find(
    (g: any) => g.id === rows[0].draft.categories[0],
  );
  for (const icon of [
    "lucide:book-open",
    "glyph:🎙️",
    "glyph:👩‍💻",
    "upload-" + crypto.randomUUID() + ".png",
  ]) {
    target.icon = icon;
    await call("settings", { categories, promotion });
    const saved = await call("state");
    assert.equal(
      saved.categories.find((g: any) => g.id === target.id).icon,
      icon,
    );
    for (const lang of ["ro", "en"]) {
      const path = lang === "ro" ? "/catalog.js" : "/en/catalog.js";
      const code = sql
        .prepare("SELECT body FROM rendered WHERE path=?")
        .get(path)!.body as string;
      assert.ok(code.includes(JSON.stringify(icon)));
      assert.ok(
        page(rows[0].draft, saved.categories, lang).includes(
          'data-icon="' + icon + '"',
        ),
      );
    }
  }
  for (const icon of [
    "lucide:no-such-icon",
    "glyph:ab",
    "glyph:<script>",
    "../test.webp",
    "https://example.com/image.png",
    '" onload="bad',
  ]) {
    target.icon = icon;
    await call("settings", { categories, promotion }, undefined, 400);
  }
  for (const name of ["book-open", "mic", "house"])
    assert.ok(
      readFileSync("dist/assets/symbols/" + name[0] + ".svg", "utf8").includes(
        'id="' + name + '"',
      ),
    );
  assert.ok(
    readFileSync("dist/assets/symbols/original.svg", "utf8").includes(
      'id="radio"',
    ),
  );
});

test("Invitația de super administrator acordă acces complet doar după activare", async () => {
  const { call, sql, send, activate } = setup();
  const owner = "admin@example.test",
    email = "coleg@example.test";
  sql.prepare("INSERT INTO administrator VALUES(1,?,NULL,NULL)").run(owner);
  const grant = {
    data: { email, role: "root", scope: "all", assigned: [] },
    confirmRoot: true,
  };
  await call("invite", { data: grant.data }, owner, 403);
  await call(
    "invite",
    { ...grant, data: { ...grant.data, scope: "own" } },
    owner,
    400,
  );
  await call(
    "invite",
    { ...grant, data: { ...grant.data, assigned: ["test"] } },
    owner,
    400,
  );
  await call("dropRole", { id: "root" }, owner, 403);
  await call(
    "role",
    { data: { id: "root", name: "Redenumit", rights: [] } },
    owner,
    403,
  );
  const old = await call("invite", grant);
  const { token } = await call("invite", grant);
  await send("invitation", old, 403);
  await call("state", undefined, email, 403);
  const proof = await activate(token, email);
  await send("invitation", { token }, 403);
  const s = await send("state");
  assert.equal(s.me.root, true);
  assert.equal(s.me.ownerEmail, owner);
  assert.equal(s.me.scope, "all");
  assert.equal(s.rows.length, 21);
  assert.ok(!s.members.some((m: any) => m.email === email));
  assert.ok(!s.roles.some((r: any) => r.id === "root"));
  for (const target of [email, owner.toUpperCase()]) {
    const data = { ...grant.data, email: target };
    await send("revoke", { email: target, revision: s.revision }, 403);
    await send("invite", { ...grant, data, revision: s.revision }, 403);
    await send(
      "assign",
      { data: { ...data, role: "admin" }, revision: s.revision },
      403,
    );
  }
  await send("role", {
    data: { id: "rol-nou", name: "Rol nou", rights: ["create"] },
    revision: s.revision,
  });
  const newState = await send("state");
  const third = { ...grant.data, email: "alt-coleg@example.test" };
  const pending = await send("invite", {
    ...grant,
    data: third,
    revision: newState.revision,
  });
  await call("revoke", { email: third.email });
  await send("invitation", pending, 403);
  await call("revoke", { email });
  await send("state", undefined, 401);
  await send("password", { email, proof }, 401);
  assert.ok((await call("state")).me.root);
});

test("Administratorul obișnuit nu poate invita superadministratori. Schimbarea nivelului închide sesiunile", async () => {
  const { call, send, activate } = setup();
  const email = "editor@example.test",
    owner = "admin@example.test";
  const admin = { email, role: "admin", scope: "all", assigned: [] };
  const root = { ...admin, role: "root" };
  const { token } = await call("invite", { data: admin });
  const proof = await activate(token, email);
  const state = await send("state");
  assert.equal(state.me.root, false);
  assert.equal(state.me.ownerEmail, undefined);
  assert.deepEqual(state.members, []);
  await send(
    "invite",
    {
      data: { ...root, email: "test@example.test" },
      confirmRoot: true,
      revision: state.revision,
    },
    403,
  );
  await send(
    "assign",
    { data: root, confirmRoot: true, revision: state.revision },
    403,
  );
  await call("assign", { data: root }, owner, 403);
  await call("assign", { data: root, confirmRoot: true });
  await send("state", undefined, 401);
  await send("password", { email, proof });
  assert.equal((await send("state")).me.root, true);
  await call("assign", { data: admin });
  await send("state", undefined, 401);
  await send("password", { email, proof });
  assert.equal((await send("state")).me.root, false);
});

async function propose(
  DB: unknown,
  payload: unknown,
  status = 202,
  origin = "https://adventistpro-cms.techandfriends.ro",
  limit?: unknown,
) {
  const res = await app.request(
    "https://adventistpro-cms.techandfriends.ro/api/proposals",
    {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    { DB, PROPOSAL_LIMIT: limit },
  );
  assert.equal(res.status, status, await res.text());
}
const exampleProposal = {
  kind: "submit",
  title: "MyBible",
  description: "Un proiect pentru familii.",
  links: [
    "example.test",
    "https://play.google.com/store/apps/details?id=exemplu",
    "https://apps.apple.com/ro/app/test/id123",
  ],
  email: "privat@example.test",
};
test("Propunere publică, deduplicare, acceptare în ciorne, publicare fără contactul privat", async () => {
  const { DB, call, sql, send } = setup();
  const before = await call("state");
  await propose(DB, exampleProposal);
  await propose(DB, exampleProposal);
  const state = await call("state");
  assert.equal(state.pendingProposals, 1);
  assert.equal(state.revision, before.revision);
  assert.equal(state.rows.length, before.rows.length);
  assert.ok(!JSON.stringify(state).includes(exampleProposal.email));
  await send("proposals", undefined, 401);
  const {
    items: [p],
  } = await call("proposals");
  assert.equal(p.data.email, exampleProposal.email);
  const decision = { id: p.id, category: state.categories[0].id };
  await call(
    "acceptProposal",
    { ...decision, category: "missing" },
    undefined,
    400,
  );
  const result = await call("acceptProposal", decision);
  assert.equal(result.project, "mybible-2");
  await call("acceptProposal", decision, undefined, 409);
  await call("rejectProposal", decision, undefined, 409);
  const after = await call("state");
  assert.equal(after.pendingProposals, 0);
  const row = after.rows.find((r: any) => r.id === result.project);
  assert.ok(!row.live);
  assert.deepEqual(row.draft.platforms, ["Web", "Android", "iOS"]);
  assert.equal(row.draft.url, "https://example.test/");
  assert.equal(row.draft.stores.iOS, exampleProposal.links[2]);
  assert.equal(row.draft.detail, exampleProposal.description);
  assert.ok(!JSON.stringify(row).includes(exampleProposal.email));
  assert.equal(
    (await call("proposals?status=accepted")).items[0].project,
    result.project,
  );
  await call("publish", { data: { ...row.draft, preview: "captura" } });
  for (const path of [
    "/catalog.js",
    "/en/catalog.js",
    "/proiecte/mybible-2/",
    "/en/proiecte/mybible-2/",
  ]) {
    const body = sql
      .prepare("SELECT body FROM rendered WHERE path=?")
      .get(path)!.body as string;
    assert.ok(body.includes("example.test"));
    assert.ok(!body.includes(exampleProposal.email));
  }
});
test("Revizuirea cere acces la toate proiectele. Respingerea nu creează proiecte", async () => {
  const { DB, call, activate } = setup();
  await propose(DB, {
    ...exampleProposal,
    kind: "recommend",
    email: undefined,
    links: ["https://apps.apple.com/ro/app/test/id123"],
  });
  const {
    items: [p],
  } = await call("proposals");
  const category = (await call("state")).categories[0].id;
  for (const role of ["editor", "admin"]) {
    const email = role + "-reviewer@example.test";
    const data = { email, role, scope: "own", assigned: [] };
    const { token } = await call("invite", { data });
    await activate(token, email);
    await call("proposals", undefined, email, 403);
    await call("proposals?id=" + p.id, undefined, email, 403);
    await call("acceptProposal", { id: p.id, category }, email, 403);
    await call("rejectProposal", { id: p.id }, email, 403);
    await call("assign", { data: { ...data, scope: "all" } });
    if (role === "editor") await call("proposals", undefined, email, 403);
    else {
      await call("proposals", undefined, email);
      await call("rejectProposal", { id: p.id }, email);
    }
  }
  assert.equal((await call("state")).rows.length, 21);
  assert.equal((await call("proposals?status=rejected")).items.length, 1);
  await call("acceptProposal", { id: p.id, category }, undefined, 409);
});
test("Formularul respinge linkuri invalide, spam și cereri din alte origini", async () => {
  const { DB, call } = setup();
  for (const patch of [
    { links: [] },
    { links: ["javascript:alert(1)"] },
    { links: ["http://example.test/"] },
    { links: ["https://test:password@example.test"] },
    { links: ["example.test", "https://example.test/"] },
    { website_check: "bot" },
    { email: "invalid" },
    { title: "   " },
    { description: "a".repeat(1501) },
  ]) {
    await propose(DB, { ...exampleProposal, ...patch }, 400);
  }
  await propose(DB, exampleProposal, 403, "https://example.test");
  await propose(DB, exampleProposal, 429, undefined, {
    limit: async () => ({ success: false }),
  });
  assert.equal((await call("state")).pendingProposals, 0);
});

test("Linkul de administrare apare o singură dată lângă Despre, în ambele limbi", async () => {
  const { call } = setup();
  const { rows, categories } = await call("state");
  for (const lang of ["ro", "en"]) {
    for (const body of [
      homepage(lang),
      page(rows[0].draft, categories, lang),
    ]) {
      assert.match(
        body,
        /<button class="about"[^>]*>[^<]+<\/button><a class="admin-link" href="\/admin\/">/,
      );
      assert.equal(body.split('class="admin-link"').length, 2);
      assert.ok(body.includes(lang === "ro" ? "Administrare" : "Admin"));
    }
  }
});

test("E-mailul este trimis numai pentru inserări noi și doar destinatarului configurat", async () => {
  const { DB, call, send } = setup();
  const messages: EmailMessageBuilder[] = [];
  const jobs: Promise<unknown>[] = [];
  const recipient = "reviewer@example.test";
  const origin = "https://adventistpro-cms.techandfriends.ro";
  const notify = async (patch: object = {}, status = 202, env: object = {}) => {
    const response = await app.request(
      origin + "/api/proposals",
      {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...exampleProposal,
          title: "Litera & <Test>\nNou",
          ...patch,
        }),
      },
      {
        DB,
        PROPOSAL_RECIPIENT: recipient,
        PROPOSAL_MAIL: {
          async send(message: EmailMessageBuilder) {
            messages.push(message);
          },
        },
        ...env,
      },
      {
        waitUntil: (job: Promise<unknown>) => jobs.push(job),
      } as ExecutionContext,
    );
    assert.equal(response.status, status);
  };
  await notify({ links: [] }, 400);
  await notify();
  await notify({ links: [...exampleProposal.links].reverse() });
  assert.equal(jobs.length, 1);
  await Promise.all(jobs);
  assert.equal(messages.length, 1);
  const msg = messages[0];
  const {
    items: [proposal],
  } = await call("proposals");
  assert.equal(msg.to, recipient);
  assert.ok(msg.text?.includes("/admin/proposals/" + proposal.id));
  assert.ok(msg.html?.includes("Litera &amp; &lt;Test&gt; Nou"));
  assert.ok(!JSON.stringify(msg).includes(exampleProposal.email));
  assert.ok(!JSON.stringify(msg).includes(exampleProposal.description));
  assert.ok(!JSON.stringify(msg).includes("play.google.com"));
  assert.equal(
    (await call("proposals?id=" + proposal.id)).item.id,
    proposal.id,
  );
  await send("proposals?id=" + proposal.id, undefined, 401);
  await call("proposals?id=999", undefined, undefined, 404);
  await notify({ title: "Local" }, 202, { LOCAL_DEMO: "1" });
  assert.equal(jobs.length, 1);
  await notify({ kind: "recommend" });
  assert.equal(messages.length, 2);
  assert.match(messages[1].html!, /Recomandare/);
});

test("Indisponibilitatea serviciului de e-mail nu pierde propunerea", async (t) => {
  const { DB, call } = setup();
  const log = t.mock.method(console, "error", () => {});
  const jobs: Promise<unknown>[] = [];
  const origin = "https://adventistpro-cms.techandfriends.ro";
  const res = await app.request(
    origin + "/api/proposals",
    {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(exampleProposal),
    },
    {
      DB,
      PROPOSAL_RECIPIENT: "admin@example.test",
      PROPOSAL_MAIL: {
        async send() {
          throw Error("E_TEST admin@example.test");
        },
      },
    },
    {
      waitUntil: (job: Promise<unknown>) => jobs.push(job),
    } as ExecutionContext,
  );
  assert.equal(res.status, 202);
  await Promise.all(jobs);
  assert.equal((await call("state")).pendingProposals, 1);
  assert.deepEqual(log.mock.calls[0].arguments, [
    "proposal_email_failed",
    1,
    "E_TEST",
  ]);
});

test("Revizuire fără publicare, două website-uri și recunoașterea automată a adreselor", async () => {
  const { DB, call, activate } = setup(),
    email = "review@example.test";
  const role = { id: "reviewer", name: "Verificare", rights: ["review"] };
  await call("role", { data: role }, undefined, 400);
  await call("role", {
    data: { ...role, rights: ["create", "edit", "review"] },
  });
  const data = { email, scope: "own", role: role.id, assigned: [] };
  const { token } = await call("invite", { data });
  await activate(token, email);
  await propose(DB, {
    ...exampleProposal,
    links: [
      "instagram.com/test",
      "first.example.test",
      "second.example.test",
      ...exampleProposal.links.slice(1),
    ],
  });
  await call("proposals", undefined, email, 403);
  await call("assign", { data: { ...data, scope: "all" } });
  const {
    items: [p],
  } = await call("proposals", undefined, email);
  const category = (await call("state")).categories[0].id;
  const { project } = await call(
    "acceptProposal",
    { id: p.id, category },
    email,
  );
  const row = (await call("state", undefined, email)).rows.find(
    (r: any) => r.id === project,
  );
  assert.equal(row.draft.url, "https://first.example.test/");
  assert.equal(row.draft.links[0].url, "https://second.example.test/");
  assert.equal(row.draft.social.instagram, "https://instagram.com/test");
  assert.equal(row.draft.stores.Android, exampleProposal.links[1]);
  assert.equal(row.draft.stores.iOS, exampleProposal.links[2]);
  await call(
    "publish",
    { data: { ...row.draft, preview: "captura" } },
    email,
    403,
  );
  await call("resetLink", { email: "other@example.test" }, email, 403);
});

test("Propuneri cu linkuri duplicate, magazine repetate sau domenii invalide", async () => {
  const { DB } = setup();
  for (const links of [
    ["www.example.org/?utm_medium=email", "https://example.org"],
    [exampleProposal.links[1], "play.google.com/store/apps/details?id=other"],
    ["https:example.org"],
    ["https://127.0.0.1/"],
    ["https://bad-.example.org"],
    Array.from({ length: 9 }, (_, i) => "example.org/" + i),
  ])
    await propose(DB, { ...exampleProposal, links }, 400);
});

test("Recuperare unică, expirare, închiderea sesiunilor și păstrarea proiectelor", async () => {
  const { call, activate, send, sql } = setup();
  const email = "account@example.test",
    id = (await call("state")).rows[0].id;
  const data = { email, scope: "assigned", role: "redactor", assigned: [id] };
  const { token } = await call("invite", { data });
  const proof = await activate(token, email);
  const { code } = await send("backup", { email, proof });
  const { salt } = await send("salt", { email });
  const next = await derivePassword(crypto.randomUUID(), salt);
  const reset = { email, code, proof: next };
  await send("reset", { ...reset, email: "other@example.test" }, 403);
  await send("reset", reset);
  await send("state", undefined, 401);
  await send("reset", reset, 403);
  await send("password", { email, proof }, 401);
  await send("password", { email, proof: next });
  const state = await send("state");
  assert.equal(state.me.role, data.role);
  assert.deepEqual(
    state.rows.map((r: any) => r.id),
    [id],
  );
  const { code: link } = await call("resetLink", { email });
  sql.prepare("UPDATE account_recovery SET expires=0 WHERE email=?").run(email);
  await send("reset", { email, code: link, proof }, 403);
  const { code: fresh } = await call("resetLink", { email });
  await call("assign", { data: { ...data, scope: "own" } });
  await send("reset", { email, proof, code: fresh }, 403);
  const { code: valid } = await call("resetLink", { email });
  await send("reset", { email, proof, code: valid });
  await send("state", undefined, 401);
  await send("reset", { email, proof, code: valid }, 403);
  await send("password", { email, proof });
  await send("changePassword", { email, proof, next });
  await send("state", undefined, 401);
  await send("password", { email, proof: next });
});

test("E-mail de recuperare doar pentru adresa activă, cu limită de retrimitere", async () => {
  const { DB, call, activate, send } = setup(),
    email = "confirmed@example.test";
  const messages: { to: string; text: string }[] = [];
  const env = {
    DB,
    PROPOSAL_MAIL: {
      async send(m: { to: string; text: string }) {
        messages.push(m);
      },
    },
  } as unknown as Env;
  const { token } = await call("invite", {
    data: { email, role: "redactor", scope: "own", assigned: [] },
  });
  await requestReset(env, email);
  await requestReset(env, "missing@example.test");
  assert.equal(messages.length, 0);
  await activate(token, email);
  await requestReset(env, email);
  await requestReset(env, email);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, email);
  const code = messages[0].text.split("#reset=")[1].split("\n")[0];
  const { salt } = await send("salt", { email });
  const proof = await derivePassword(crypto.randomUUID(), salt);
  await send("reset", { email, proof, code });
  await send("password", { email, proof });
});
