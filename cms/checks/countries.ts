import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { digest } from "../api/auth";
import app from "../api/index";
import { derivePassword } from "../shared/password";
import { platformHost } from "../shared/countries";
import { resolve, originalSite } from "../api/tenant";
import { qualify } from "../api/edition-db";
const origin = "https://" + platformHost;
async function setup() {
  const sql = new DatabaseSync(":memory:");
  for (const file of readdirSync("database/migrations").sort())
    sql.exec(readFileSync("database/migrations/" + file, "utf8"));
  const db = {
    prepare(source: string) {
      let args: any[] = [];
      return {
        bind(...v: any[]) {
          args = v;
          return this;
        },
        all() {
          return { results: sql.prepare(source).all(...args) };
        },
        first() {
          return sql.prepare(source).get(...args);
        },
        run() {
          return sql.prepare(source).run(...args);
        },
      };
    },
    batch(items: any[]) {
      sql.exec("BEGIN");
      try {
        const results = items.map((x) => x.all());
        sql.exec("COMMIT");
        return results;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const owner = crypto.randomUUID();
  sql
    .prepare(
      "INSERT INTO administrator(id,email) VALUES(1,'owner@example.org')",
    )
    .run();
  sql.prepare("INSERT INTO owner_password VALUES(1,'test')").run();
  sql
    .prepare("INSERT INTO owner_sessions VALUES(?,1,?)")
    .run(await digest(owner), Date.now() + 3600000);
  const env = { DB: db, OWNER_PEPPER: crypto.randomUUID() };
  function client(prefix = "", cookie = "", host = origin) {
    const send = async (cmd: string, data?: object, status = 200) => {
      const response = await app.request(
        host + prefix + "/admin/api/" + cmd,
        {
          headers: {
            Origin: host,
            Cookie: cookie,
            "Content-Type": "application/json",
          },
          method: data ? "POST" : "GET",
          body: data ? JSON.stringify(data) : undefined,
        },
        env,
      );
      const item: any = await response.json();
      assert.equal(response.status, status, cmd + " " + item.error);
      const next = response.headers.get("set-cookie");
      if (next) cookie = next.split(";")[0];
      return item;
    };
    return { send, cookie: () => cookie };
  }
  const root = (code = "ro") =>
    client(
      code === "ro" ? "" : "/c/" + code,
      "__Host-adventist-session=" + owner,
    ).send;
  const make = async (code: string, copy = false) =>
    root()("platform", {
      action: "create",
      code,
      name: "Country " + code,
      lang: code,
      email: "local@example.org",
      copy,
    });
  return { sql, env, client, root, make };
}

test("Administratorul global creează țări. Sesiunile, rolurile și invitațiile rămân locale", async () => {
  const { client, root, make, sql } = await setup();
  const { token } = await make("de", true);
  await make("fr");
  const de = client("/c/de"),
    fr = client("/c/fr");
  const email = "local@example.org";
  await fr.send("invitation", { token }, 403);
  const { salt } = await de.send("salt", { email });
  assert.notEqual(salt, (await fr.send("salt", { email })).salt);
  const proof = await derivePassword(crypto.randomUUID(), salt);
  await de.send("password", { token, email, proof });
  const state = await de.send("state");
  assert.ok(state.me.root && !state.edition.platform);
  assert.equal(state.rows.length, 21);
  assert.ok(state.rows.every((x: any) => !x.live));
  assert.equal((await root("fr")("state")).rows.length, 0);
  assert.equal(
    (await root()("state")).rows.filter((x: any) => x.live).length,
    21,
  );
  assert.ok((await root("de")("state")).edition.bridge);
  await de.send("platform", { action: "list" }, 403);
  await client("/c/fr", de.cookie().replace("-de=", "-fr=")).send(
    "state",
    undefined,
    401,
  );
  await client("", de.cookie().replace("-de=", "=")).send(
    "state",
    undefined,
    401,
  );
  await root()("platform", {
    action: "active",
    code: "de",
    active: false,
    version: 1,
  });
  await de.send("state", undefined, 404);
  await root()("platform", {
    action: "active",
    code: "de",
    active: true,
    version: 2,
  });
  await de.send("state", undefined, 401);
  assert.equal(
    sql.prepare("SELECT count(*) n FROM country_de_projects").get()!.n,
    21,
  );
  assert.ok(
    JSON.parse(
      String(
        sql
          .prepare("SELECT rights FROM country_de_roles WHERE id='admin'")
          .get()!.rights,
      ),
    ).includes("settings"),
  );
  assert.throws(() => qualify("de;", "SELECT * FROM projects"));
});
test("Domeniile neconfirmate nu primesc trafic. Un superadministrator obișnuit nu poate deschide panoul global", async () => {
  const { root, make, client, sql } = await setup();
  await make("it");
  const host = "www.country.example.org";
  const data = { action: "domain", kind: "custom", host, code: "it" };
  const saved = await root()("platform", data);
  assert.equal(saved.enabled, false);
  const custom = client("", "", "https://" + host);
  await custom.send("state", undefined, 404);
  sql.prepare("UPDATE country_domains SET enabled=1 WHERE host=?").run(host);
  await custom.send("state", undefined, 401);
  await client("/c/it", "", "https://" + host).send("state", undefined, 404);
  const member = crypto.randomUUID();
  sql.exec(
    "INSERT INTO members(email,role,scope,assigned) VALUES('other@example.org','root','all','[]');INSERT INTO member_passwords VALUES('other@example.org','demo')",
  );
  sql
    .prepare("INSERT INTO member_sessions VALUES(?,'other@example.org',?)")
    .run(await digest(member), Date.now() + 60000);
  const cookie = "__Host-adventist-session=" + member;
  await client("", cookie).send("platform", { action: "list" }, 403);
  await client("/c/it", cookie).send("state", undefined, 403);
  await root()("platform", { ...data, host: "https://other.example.org" }, 400);
});
test("Biblioteca partajează doar versiunea publică. Profilurile, propunerile și istoricul sunt independente", async () => {
  const { root, make, env } = await setup();
  await make("de");
  const de = root("de");
  const state = await de("state");
  assert.equal((await de("library", {})).sources.length, 0);
  const ro = await root()("state"),
    row = ro.rows[0];
  const title = row.draft.title;
  await root()("save", {
    data: { ...row.draft, title: "Private draft" },
    revision: ro.revision,
  });
  await root()("profile", { ...ro.edition, sharing: true });
  assert.ok(originalSite((await resolve(new Request(origin), env)).tenant));
  await de(
    "import",
    {
      source: "it",
      category: "general",
      project: row.id,
      revision: state.revision,
    },
    403,
  );
  const list = await de("library", { source: "ro" });
  assert.ok(list.items.some((x: any) => x.title === title));
  const action = {
    source: "ro",
    category: "general",
    project: row.id,
    revision: state.revision,
  };
  const result = await de("import", action);
  assert.equal(result.project, row.id);
  const own = await de("state");
  assert.equal(own.rows[0].draft.title, title);
  assert.equal(own.rows[0].live, false);
  assert.equal(own.rows[0].draft.categories[0], "general");
  await de("profile", {
    ...own.edition,
    profile: {
      name: "Test <script>",
      headline: "Willkommen",
      about: "</script><img src=x>",
    },
    sharing: false,
  });
  const home = await (await app.request(origin + "/c/de/", {}, env)).text();
  assert.ok(home.includes("Willkommen") && home.includes('href="/c/de/en/"'));
  assert.ok(
    !home.includes("</script><img src=x>") && !home.includes("Test <script>"),
  );
  const res = await app.request(
    origin + "/c/de/api/proposals",
    {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "submit",
        title: "test",
        links: ["example.org"],
        description: "test",
      }),
    },
    env,
  );
  assert.equal(res.status, 202);
  assert.equal((await de("state")).pendingProposals, 1);
  assert.equal((await root()("state")).pendingProposals, 0);
});

test("Un responsabil neactivat sau retrogradat nu primește notificări", async () => {
  const { env, sql, make } = await setup();
  await make("de");
  const recipient = async () =>
    (await resolve(new Request(origin + "/c/de/api/proposals"), env)).scoped
      .PROPOSAL_RECIPIENT;
  assert.equal(await recipient(), undefined);
  sql.exec("UPDATE country_de_members SET token=NULL");
  assert.equal(await recipient(), "local@example.org");
  sql.exec("UPDATE country_de_members SET role='editor'");
  assert.equal(await recipient(), undefined);
});
