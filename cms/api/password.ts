import { makeCode, requestReset } from "./recovery";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
import type { Context } from "hono";
import { digest, ensure, identity, local, type Env } from "./auth";
export function sessionCookie(req: Request, env: Env) {
  const code = env.tenant?.country.code;
  return (
    (local(req, env) ? "dev-adventist-session" : "__Host-adventist-session") +
    (code && code !== "ro" ? "-" + code : "")
  );
}
const utf8 = new TextEncoder();
const encode = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)));
const invalid = "Adresa sau parola nu este corectă.";
const expired =
  "Linkul nu mai este valabil. Dacă ai activat deja contul, intră cu parola. Altfel, cere o invitație nouă.";
export async function password(
  c: Context<{ Bindings: Env }>,
  cmd: string,
  cookie: string,
) {
  const { DB, AUTH_LIMIT, PASSWORD_LIMIT } = c.env;
  const demo = local(c.req.raw, c.env);
  ensure(demo || (!!c.env.tenant && new URL(c.req.url).protocol === "https:"));
  const ip = { key: c.req.header("cf-connecting-ip") || "local" };
  if (
    (AUTH_LIMIT && !(await AUTH_LIMIT.limit(ip)).success) ||
    (["password", "forgot", "reset", "backup", "changePassword"].includes(
      cmd,
    ) &&
      PASSWORD_LIMIT &&
      !(await PASSWORD_LIMIT.limit(ip)).success)
  )
    return c.json(
      { error: "Prea multe încercări. Revino într-un minut." },
      429,
    );
  const q = (sql: string, ...args: any[]) => DB.prepare(sql).bind(...args);
  const policy = {
    path: "/",
    httpOnly: true,
    secure: !demo,
    sameSite: "Strict" as const,
  };
  if (cmd === "logout") {
    const hash = await digest(getCookie(c, cookie) || "");
    await DB.batch([
      q("DELETE FROM member_sessions WHERE hash=?", hash),
      q("DELETE FROM owner_sessions WHERE hash=?", hash),
    ]);
    deleteCookie(c, cookie, policy);
    return c.json({ ok: true });
  }
  const pepper = demo ? "localhost-demo-only" : c.env.OWNER_PEPPER;
  ensure(pepper, "Autentificarea cu parolă este indisponibilă.", 403);
  const input = z.record(z.string(), z.unknown()).parse(await c.req.json());
  const token = input.token
    ? await digest(z.string().length(72).parse(input.token))
    : null;
  const invitation = async (hash: string) => {
    const now = Date.now();
    const target = await q(
      "SELECT email,1 AS owner FROM administrator WHERE token=? AND expires>? UNION ALL SELECT email,0 AS owner FROM members WHERE token=? AND expires>? AND email NOT IN (SELECT email FROM administrator)",
      hash,
      now,
      hash,
      now,
    ).first<{ email: string; owner: number }>();
    ensure(target, expired);
    return target;
  };
  if (cmd === "invitation") {
    ensure(token, expired);
    return c.json({ email: (await invitation(token)).email });
  }
  const email = z.email().max(254).parse(input.email).toLowerCase();
  if (cmd === "forgot") {
    c.executionCtx.waitUntil(
      requestReset(c.env, email).catch(() =>
        console.error("reset_request_failed"),
      ),
    );
    return c.json({ ok: true }, 202);
  }
  if (cmd !== "password") ensure(!token);
  if (cmd === "backup" || cmd === "changePassword")
    ensure((await identity(c.req.raw, c.env, getCookie(c, cookie))) === email);
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(
      c.env.tenant && c.env.tenant.country.code !== "ro"
        ? pepper + ":" + c.env.tenant.country.code
        : pepper,
    ),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  // Give every address an indistinguishable per-account salt, even for nonexistent accounts.
  if (cmd === "salt")
    return c.json({
      salt: encode(
        await crypto.subtle.sign("HMAC", key, utf8.encode("salt-v1:" + email)),
      ),
    });
  const proofSchema = z.string().regex(/^[A-Za-z0-9+/]{43}=$/);
  const proof = proofSchema.parse(input.proof);
  const message = utf8.encode("password-v1:" + email + ":" + proof);
  const ops: D1PreparedStatement[] = [];
  let owner: boolean;
  if (cmd === "reset") {
    const value = z.string().length(72).parse(input.code);
    const hash = await digest(value);
    const recovery = await q(
      "SELECT EXISTS(SELECT 1 FROM administrator WHERE email=?) AS owner FROM account_recovery WHERE email=? AND hash=? AND expires>?",
      email,
      email,
      hash,
      Date.now(),
    ).first<{ owner: number }>();
    ensure(
      recovery,
      "Codul, adresa sau linkul de recuperare nu este valid. Verifică datele și termenul de expirare.",
    );
    owner = !!recovery.owner;
    ops.push(
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM account_recovery WHERE hash=? AND email=? AND expires>?)",
        hash,
        email,
        Date.now(),
      ),
    );
  } else if (token) {
    const target = await invitation(token);
    ensure(target.email === email, expired);
    owner = !!target.owner;
    const verifier = encode(await crypto.subtle.sign("HMAC", key, message));
    // Check and consume the same invitation atomically with issuing the session.
    const table = owner ? "administrator" : "members";
    ops.push(
      q(
        `INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE email=? AND token=? AND expires>?)`,
        email,
        token,
        Date.now(),
      ),
      owner
        ? q("INSERT INTO owner_password VALUES(1,?)", verifier)
        : q(
            "INSERT INTO member_passwords(email,verifier) VALUES(?,?)",
            email,
            verifier,
          ),
      q(`UPDATE ${table} SET token=NULL,expires=NULL WHERE email=?`, email),
      q("UPDATE settings SET revision=revision+1"),
      q(
        "INSERT INTO history(actor,action) VALUES(?,?)",
        email,
        "Acces activat cu parolă",
      ),
    );
  } else {
    const record = await q(
      "SELECT verifier,1 AS owner FROM owner_password p JOIN administrator a ON p.owner=a.id WHERE a.email=? AND a.token IS NULL UNION ALL SELECT verifier,0 AS owner FROM member_passwords p JOIN members m ON m.email=p.email WHERE m.email=? AND m.token IS NULL AND m.email NOT IN (SELECT email FROM administrator)",
      email,
      email,
    ).first<{ verifier: string; owner: number }>();
    const mac = record
      ? Uint8Array.from(atob(record.verifier), (v) => v.charCodeAt(0))
      : new Uint8Array(32);
    const match = await crypto.subtle.verify("HMAC", key, mac, message);
    ensure(record && match, invalid, 401);
    owner = !!record.owner;
    ops.push(
      owner
        ? q(
            "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM owner_password WHERE owner=1 AND verifier=?)",
            record.verifier,
          )
        : q(
            "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM member_passwords WHERE email=? AND verifier=?)",
            email,
            record.verifier,
          ),
    );
  }
  if (cmd === "backup") {
    const code = makeCode(),
      now = Date.now(),
      expires = now + 365 * 86400000;
    await DB.batch([
      ...ops,
      q(
        "INSERT OR REPLACE INTO account_recovery VALUES(?,'backup',?,?,?)",
        email,
        await digest(code),
        now,
        expires,
      ),
      q(
        "INSERT INTO history(actor,action) VALUES(?,?)",
        email,
        "Cod de recuperare generat",
      ),
    ]);
    return c.json({ code, expires });
  }
  if (cmd === "reset" || cmd === "changePassword") {
    const next = cmd === "reset" ? proof : proofSchema.parse(input.next);
    ensure(cmd === "reset" || next !== proof, "Alege o parolă diferită.", 400);
    const verifier = encode(
      await crypto.subtle.sign(
        "HMAC",
        key,
        utf8.encode("password-v1:" + email + ":" + next),
      ),
    );
    await DB.batch([
      ...ops,
      owner
        ? q("UPDATE owner_password SET verifier=? WHERE owner=1", verifier)
        : q(
            "UPDATE member_passwords SET verifier=? WHERE email=?",
            verifier,
            email,
          ),
      owner
        ? q("DELETE FROM owner_sessions WHERE owner=1")
        : q("DELETE FROM member_sessions WHERE email=?", email),
      q("DELETE FROM account_recovery WHERE email=?", email),
      q(
        "INSERT INTO history(actor,action) VALUES(?,?)",
        email,
        cmd === "reset" ? "Parolă resetată" : "Parolă schimbată",
      ),
    ]);
    deleteCookie(c, cookie, policy);
    return c.json({ ok: true });
  }
  const session = crypto.randomUUID() + crypto.randomUUID();
  const seconds = input.remember === true ? 30 * 86400 : 43200;
  const hash = await digest(session);
  const expires = Date.now() + seconds * 1000;
  ops.push(
    q("DELETE FROM owner_sessions WHERE expires<=?", Date.now()),
    q("DELETE FROM member_sessions WHERE expires<=?", Date.now()),
    owner
      ? q("INSERT INTO owner_sessions VALUES(?,1,?)", hash, expires)
      : q("INSERT INTO member_sessions VALUES(?,?,?)", hash, email, expires),
  );
  await DB.batch(ops);
  setCookie(c, cookie, session, {
    ...policy,
    ...(input.remember === true ? { maxAge: seconds } : {}),
  });
  return c.json({ ok: true });
}
