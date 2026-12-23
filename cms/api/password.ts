import { setCookie } from "hono/cookie";
import { z } from "zod";
import type { Context } from "hono";
import { digest, ensure, type Env } from "./auth";
import { policy, sessionCookie } from "./passkeys";
const utf8 = new TextEncoder();
const encode = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)));
const invalid = "Adresa sau parola nu este corectă.";
const expired =
  "Linkul nu mai este valabil. Dacă ai activat deja contul, intră cu parola sau cu passkey.";
export async function password(
  c: Context<{ Bindings: Env }>,
  cmd: string,
  input: any,
) {
  const { DB, OWNER_PEPPER } = c.env;
  ensure(OWNER_PEPPER, "Autentificarea cu parolă este indisponibilă.", 403);
  const q = (sql: string, ...args: any[]) => DB.prepare(sql).bind(...args);
  const token = input.token
    ? await digest(z.string().length(72).parse(input.token))
    : null;
  if (cmd === "invitation") {
    ensure(token, expired);
    const target = await q(
      "SELECT email,1 AS owner FROM administrator WHERE token=? AND expires>? UNION ALL SELECT email,0 AS owner FROM members WHERE token=? AND expires>?",
      token,
      Date.now(),
      token,
      Date.now(),
    ).first();
    ensure(target, expired);
    return c.json(target);
  }
  const email = z.email().max(254).parse(input.email).toLowerCase();
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(OWNER_PEPPER),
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
  const proof = z
    .string()
    .regex(/^[A-Za-z0-9+/]{43}=$/)
    .parse(input.proof);
  const message = utf8.encode("password-v1:" + email + ":" + proof);
  const ops: D1PreparedStatement[] = [];
  if (token) {
    ensure(
      await q(
        "SELECT id FROM administrator WHERE id=1 AND email=? AND token=? AND expires>?",
        email,
        token,
        Date.now(),
      ).first(),
      expired,
    );
    const verifier = encode(await crypto.subtle.sign("HMAC", key, message));
    ops.push(
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM administrator WHERE id=1 AND email=? AND token=? AND expires>?)",
        email,
        token,
        Date.now(),
      ),
      q("INSERT INTO owner_password VALUES(1,?)", verifier),
      q("UPDATE administrator SET token=NULL,expires=NULL WHERE id=1"),
      q(
        "INSERT INTO history(actor,action) VALUES(?,?)",
        email,
        "Acces activat cu parolă",
      ),
    );
  } else {
    const record = await q(
      "SELECT verifier FROM owner_password p JOIN administrator a ON p.owner=a.id WHERE a.email=? AND a.token IS NULL",
      email,
    ).first<{ verifier: string }>();
    const mac = record
      ? Uint8Array.from(atob(record.verifier), (v) => v.charCodeAt(0))
      : new Uint8Array(32);
    const match = await crypto.subtle.verify("HMAC", key, mac, message);
    ensure(record && match, invalid, 401);
    ops.push(
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM owner_password WHERE owner=1 AND verifier=?)",
        record.verifier,
      ),
    );
  }
  const session = crypto.randomUUID() + crypto.randomUUID();
  const seconds = input.remember === true ? 30 * 86400 : 43200;
  ops.push(
    q("DELETE FROM owner_sessions WHERE expires<=?", Date.now()),
    q(
      "INSERT INTO owner_sessions VALUES(?,1,?)",
      await digest(session),
      Date.now() + seconds * 1000,
    ),
  );
  await DB.batch(ops);
  setCookie(c, sessionCookie, session, {
    ...policy,
    ...(input.remember === true ? { maxAge: seconds } : {}),
  });
  return c.json({ ok: true });
}
