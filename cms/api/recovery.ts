import { digest, type Env } from "./auth";
export const halfHour = 30 * 60 * 1000;
export const makeCode = () => crypto.randomUUID() + crypto.randomUUID();

// Process requests off the response path. Never expose account existence to callers.
export async function requestReset(env: Env, email: string) {
  const now = Date.now(),
    code = makeCode();
  const inserted = await env.DB.prepare(
    `
   INSERT INTO account_recovery(email,kind,hash,issued,expires)
   SELECT ?,'email',?,?,? WHERE EXISTS (
     SELECT 1 FROM members m JOIN member_passwords p ON p.email=m.email WHERE m.email=? AND m.token IS NULL
     UNION ALL SELECT 1 FROM administrator a JOIN owner_password p ON p.owner=a.id WHERE a.email=? AND a.token IS NULL
   )
   ON CONFLICT(email,kind) DO UPDATE SET hash=excluded.hash,issued=excluded.issued,expires=excluded.expires
   WHERE account_recovery.issued<? RETURNING issued`,
  )
    .bind(
      email,
      await digest(code),
      now,
      now + halfHour,
      email,
      email,
      now - 300000,
    )
    .first();
  if (!inserted || !env.PROPOSAL_MAIL || env.LOCAL_DEMO === "1") return;
  // Only the active account's own address can receive a reset token.
  try {
    await env.PROPOSAL_MAIL.send({
      from: {
        name: "Adventist Pro",
        email: "notificari@adventistpro-cms.techandfriends.ro",
      },
      to: email,
      subject: "Resetarea parolei · Adventist Pro",
      text:
        "Ai cerut schimbarea parolei pentru Adventist Pro. Folosește linkul privat în următoarele 30 de minute. Funcționează o singură dată.\n\n" +
        (env.tenant?.origin ?? "https://adventistpro-cms.techandfriends.ro") +
        "/admin/recover/#reset=" +
        code +
        "\n\nDacă nu ai făcut această cerere, ignoră mesajul. Parola rămâne neschimbată.",
    });
  } catch {
    // Workers Free only sends to verified recipients. Keep the request visible for assisted recovery.
    console.warn("reset_email_unavailable");
  }
}
