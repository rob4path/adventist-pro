import { password } from "./password";
import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import { z } from "zod";
import { ensure, digest, type Env } from "./auth";
const rpID = "adventistpro-cms.techandfriends.ro";
const expectedOrigin = "https://" + rpID;
const challengeCookie = "__Host-adventist-challenge";
export const sessionCookie = "__Host-adventist-session";
export const policy = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "Strict" as const,
};
const random = () => crypto.randomUUID() + crypto.randomUUID();
const invalid = "Linkul nu mai este valabil. Cere o invitație nouă.";
export async function passkey(c: Context<{ Bindings: Env }>, cmd: string) {
  const db = c.env.DB;
  if (
    c.env.AUTH_LIMIT &&
    !(
      await c.env.AUTH_LIMIT.limit({
        key: c.req.header("cf-connecting-ip") || "local",
      })
    ).success
  )
    return c.json(
      { error: "Prea multe încercări. Revino într-un minut." },
      429,
    );
  ensure(new URL(c.req.url).origin === expectedOrigin);
  const q = (sql: string, ...args: any[]) => db.prepare(sql).bind(...args);
  const now = Date.now();
  if (cmd === "logout") {
    const hash = await digest(getCookie(c, sessionCookie) || "");
    await db.batch([
      q("DELETE FROM sessions WHERE hash=?", hash),
      q("DELETE FROM owner_sessions WHERE hash=?", hash),
    ]);
    deleteCookie(c, sessionCookie, policy);
    return c.json({ ok: true });
  }
  const input = await c.req.json<any>();
  if (["invitation", "salt", "password"].includes(cmd)) {
    if (
      cmd === "password" &&
      c.env.PASSWORD_LIMIT &&
      !(
        await c.env.PASSWORD_LIMIT.limit({
          key: c.req.header("cf-connecting-ip") || "local",
        })
      ).success
    )
      return c.json(
        { error: "Ai încercat de mai multe ori. Revino într-un minut." },
        429,
      );
    return password(c, cmd, input);
  }
  const invite = async (hash: string) => {
    const t = await q(
      "SELECT email,1 AS root FROM administrator WHERE token=? AND expires>? UNION ALL SELECT email,0 AS root FROM members WHERE token=? AND expires>?",
      hash,
      Date.now(),
      hash,
      Date.now(),
    ).first<{ email: string; root: number }>();
    ensure(t, invalid);
    return t;
  };
  if (cmd === "options") {
    const ticket = input.token
      ? await digest(z.string().length(72).parse(input.token))
      : null;
    const target = ticket ? await invite(ticket) : null;
    const options = target
      ? await generateRegistrationOptions({
          rpID,
          rpName: "Adventist Pro",
          userName: target.email,
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
          attestationType: "none",
        })
      : await generateAuthenticationOptions({
          rpID,
          userVerification: "required",
        });
    const nonce = random();
    await db.batch([
      q("DELETE FROM challenges WHERE expires<=?", now),
      q("DELETE FROM sessions WHERE expires<=?", now),
      q(
        "INSERT INTO challenges VALUES(?,?,?,?)",
        await digest(nonce),
        options.challenge,
        ticket,
        now + 300000,
      ),
    ]);
    setCookie(c, challengeCookie, nonce, { ...policy, maxAge: 300 });
    return c.json({ options });
  }
  const nonce = getCookie(c, challengeCookie);
  ensure(nonce, "Reia autentificarea.", 401);
  const challenge = await q(
    "DELETE FROM challenges WHERE hash=? AND expires>? RETURNING challenge,invitation",
    await digest(nonce),
    now,
  ).first<{ invitation: string | null; challenge: string }>();
  ensure(challenge, "Cererea a expirat. Încearcă din nou.", 401);
  deleteCookie(c, challengeCookie, policy);
  const expected = {
    expectedChallenge: challenge.challenge,
    expectedOrigin,
    expectedRPID: rpID,
    requireUserVerification: true,
  };
  const response = input.response;
  const id = z.string().min(1).max(2048).parse(response?.id);
  const ops: D1PreparedStatement[] = [];
  if (challenge.invitation) {
    const ticket = challenge.invitation;
    const { root, email } = await invite(ticket);
    const reg = await verifyRegistrationResponse({
      ...expected,
      response,
    }).catch(() => null);
    ensure(
      reg?.verified && reg.registrationInfo,
      "Cheia nu a putut fi înregistrată.",
      401,
    );
    const key = reg.registrationInfo.credential;
    ensure(key.id === id);
    const table = root ? "administrator" : "members";
    ops.push(
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM " +
          table +
          " WHERE email=? AND token=? AND expires>?)",
        email,
        ticket,
        Date.now(),
      ),
      q(
        "UPDATE " + table + " SET token=NULL,expires=NULL WHERE email=?",
        email,
      ),
      q(
        "INSERT INTO passkeys VALUES(?,?,?,?)",
        id,
        email,
        key.publicKey,
        key.counter,
      ),
      q("UPDATE settings SET revision=revision+1"),
      q(
        "INSERT INTO history(actor,action) VALUES(?,?)",
        email,
        "Acces activat cu passkey",
      ),
    );
  } else {
    const key = await q(
      "SELECT publicKey,counter FROM passkeys WHERE id=?",
      id,
    ).first<{ publicKey: number[]; counter: number }>();
    ensure(key, "Cheia nu este activă.", 401);
    const auth = await verifyAuthenticationResponse({
      ...expected,
      response,
      credential: {
        id,
        publicKey: new Uint8Array(key.publicKey),
        counter: key.counter,
      },
    }).catch(() => null);
    ensure(auth?.verified, "Autentificare nereușită.", 401);
    ops.push(
      q(
        "INSERT INTO conflict SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM passkeys WHERE id=? AND counter=?)",
        id,
        key.counter,
      ),
      q(
        "UPDATE passkeys SET counter=? WHERE id=?",
        auth.authenticationInfo.newCounter,
        id,
      ),
    );
  }
  const session = random();
  ops.push(
    q(
      "INSERT INTO sessions VALUES(?,?,?)",
      await digest(session),
      id,
      now + 12 * 3600000,
    ),
  );
  await db.batch(ops);
  setCookie(c, sessionCookie, session, { ...policy, maxAge: 43200 });
  return c.json({ ok: true });
}
