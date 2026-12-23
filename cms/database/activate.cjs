// Initial setup only. The activation token stays on this Mac, outside Git and dist.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const { randomUUID, createHash } = require("node:crypto");
const email = require("zod").z.email().parse(process.argv[2]).toLowerCase();
const ticket = randomUUID() + randomUUID();
const hash = createHash("sha256").update(ticket).digest("hex");
const url =
  "https://adventistpro-cms.techandfriends.ro/admin/#invite=" + ticket;
fs.mkdirSync(".private", { mode: 0o700, recursive: true });
const html =
  '<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Adventist Pro · Activare</title><body style="font:17px/1.6 system-ui;background:#0d171b;color:#eff8f8;max-width:480px;margin:12vh auto;padding:24px"><h1>Adventist Pro</h1><p>Activează accesul de super administrator în Safari sau Chrome. Confirmă crearea cheii de acces pe dispozitivul tău.</p><p><a style="display:inline-block;background:#87dbd4;color:#0d171b;padding:12px 20px;border-radius:12px;text-decoration:none" rel="noreferrer" href="' +
  url +
  '">Activează accesul →</a></p><p style="color:#aec2c2">Link privat, valabil 7 zile și o singură utilizare. Nu distribui acest fișier. După activare folosește pagina de administrare.</p></body></html>';
fs.writeFileSync(".private/Activare.html", html, { mode: 0o600, flag: "wx" });
const cmd =
  "INSERT INTO administrator (id,email,token,expires) VALUES (1,'" +
  email.replaceAll("'", "''") +
  "','" +
  hash +
  "'," +
  (Date.now() + 604800000) +
  ")";
execFileSync(
  "node_modules/.bin/wrangler",
  ["d1", "execute", "DB", "--remote", "--command", cmd, "--json"],
  { stdio: ["ignore", "pipe", "ignore"] },
);
console.log("Activarea inițială a fost pregătită.");
