import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { project, ready, category, allowed } from "../shared/model";
import app from "../api/index";
import { page, catalog } from "../api/render.js";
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
  return { call, sql, DB };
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
  const { call } = setup(),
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
  await call("accept", { token }, "alt@example.test", 403);
  await call("accept", { token }, email);
  await call("accept", { token }, email, 403);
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
  const { call, sql } = setup();
  const email = "nou@example.test",
    m = { email, scope: "assigned", assigned: [], role: "redactor" };
  const { token } = await call("invite", {
    data: m,
    titles: ["Proiect nou", "MyBible"],
  });
  await call("accept", { token }, email);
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
import {
  generateKeyPairSync,
  sign,
  randomBytes,
  createHash,
} from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { digest } from "../api/auth";
test("WebAuthn cu un autentificator de test, sesiune, ieșire și reautentificare", async () => {
  const { sql, DB } = setup();
  const email = "owner@example.test",
    token = crypto.randomUUID() + crypto.randomUUID();
  sql
    .prepare("INSERT INTO administrator VALUES(1,?,?,?)")
    .run(email, await digest(token), Date.now() + 60000);
  const host = "adventistpro-cms.techandfriends.ro",
    origin = "https://" + host;
  let cookie = "";
  const send = async (cmd: string, data?: any, status = 200) => {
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
      { DB },
    );
    const body: any = await res.json();
    assert.equal(
      res.status,
      status,
      cmd + ": " + JSON.stringify(body).slice(0, 120),
    );
    for (const item of res.headers.getSetCookie())
      if (!item.includes("Max-Age=0")) cookie = item.split(";")[0];
    return body;
  };
  const hash = (v: string | Buffer) => createHash("sha256").update(v).digest();
  const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
  const client = (type: string, challenge: string) =>
    Buffer.from(
      JSON.stringify({ type, challenge, origin, crossOrigin: false }),
    );
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pub = publicKey.export({ format: "jwk" });
  const publicData = isoCBOR.encode(
    new Map<any, any>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(pub.x!, "base64url")],
      [-3, Buffer.from(pub.y!, "base64url")],
    ]),
  );
  const raw = randomBytes(32),
    id = b64(raw);
  const reg = await send("options", { token });
  const authData = Buffer.concat([
    hash(host),
    Buffer.from([69, 0, 0, 0, 0]),
    Buffer.alloc(16),
    Buffer.from([0, 32]),
    raw,
    publicData,
  ]);
  const attestationObject = isoCBOR.encode(
    new Map<any, any>([
      ["fmt", "none"],
      ["authData", authData],
      ["attStmt", new Map()],
    ]),
  );
  const base = {
    id,
    rawId: id,
    type: "public-key",
    clientExtensionResults: {},
  };
  await send("verify", {
    response: {
      ...base,
      response: {
        clientDataJSON: b64(client("webauthn.create", reg.options.challenge)),
        attestationObject: b64(attestationObject),
      },
    },
  });
  assert.ok((await send("state")).me.root);
  await send("options", { token }, 403);
  await send("logout", {});
  await send("state", undefined, 401);
  const auth = await send("options", {}),
    bytes = client("webauthn.get", auth.options.challenge);
  const authenticatorData = Buffer.concat([
    hash(host),
    Buffer.from([5, 0, 0, 0, 1]),
  ]);
  const signature = sign(
    "sha256",
    Buffer.concat([authenticatorData, hash(bytes)]),
    privateKey,
  );
  await send("verify", {
    response: {
      ...base,
      response: {
        clientDataJSON: b64(bytes),
        authenticatorData: b64(authenticatorData),
        signature: b64(signature),
      },
    },
  });
  assert.equal((await send("state")).me.email, email);
});
import { derivePassword } from "../shared/password";
test("Parolă de administrator, link unic, sesiune persistentă și ieșire", async () => {
  const { sql, DB } = setup();
  const email = "admin@example.test",
    token = crypto.randomUUID() + crypto.randomUUID();
  const env = { DB, OWNER_PEPPER: crypto.randomUUID() };
  sql
    .prepare("INSERT INTO administrator VALUES(1,?,?,?)")
    .run(email, await digest(token), Date.now() + 60000);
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
