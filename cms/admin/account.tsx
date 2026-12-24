import { uiText } from "./locale";
import { site } from "./base";
import { roleSummary, scopeLabel } from "./roles";
import { useEffect, useState, type FormEvent } from "react";
import {
  KeyRound,
  Copy,
  ShieldCheck,
  Check,
  Minus,
  ArrowLeft,
} from "lucide-react";
import {
  labels,
  rights,
  allowed,
  type State,
  type Right,
} from "../shared/model";
import { api, Button } from "./ui";
import { derivePassword } from "../shared/password";

export function Permissions({ effective }: { effective: Right[] }) {
  return (
    <div className="permission-grid">
      {rights.map((k) => {
        const yes = effective.includes(k);
        return (
          <span key={k} className={yes ? "permitted" : ""}>
            {yes ? <Check /> : <Minus />}{" "}
            <span className="sr-only">{yes ? "Permis" : "Fără acces"}</span>
            {labels[k]}
          </span>
        );
      })}
    </div>
  );
}

export function CopyPrivate({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const [status, set] = useState("");
  return (
    <div className="stack">
      <label>
        {label}
        <input readOnly value={value} onFocus={(e) => e.target.select()} />
      </label>
      <Button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copiat");
          } catch {
            set("Selectează textul pentru a-l copia manual.");
          }
        }}
      >
        <Copy />
        {uiText("Copiază")}
      </Button>
      <small aria-live="polite">{status}</small>
    </div>
  );
}
function NewPassword() {
  return (
    <>
      <label>
        {uiText("Parolă nouă")}
        <input
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={15}
          maxLength={256}
          required
        />
        <small>Cel puțin 15 caractere. Poți folosi o frază.</small>
      </label>
      <label>
        {uiText("Confirmă parola nouă")}
        <input
          type="password"
          name="confirm"
          required
          autoComplete="new-password"
        />
      </label>
    </>
  );
}
async function proofFor(form: FormData, salt: string) {
  const next = String(form.get("next"));
  if (Array.from(next).length < 15)
    throw Error("Alege o parolă de cel puțin 15 caractere.");
  if (next !== form.get("confirm")) throw Error("Parolele nu coincid.");
  return derivePassword(next, salt);
}

export function Recover() {
  const [token] = useState(() =>
    location.hash.startsWith("#reset=") ? location.hash.slice(7) : "",
  );
  const [codeMode, toggle] = useState(!!token),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [sent, done] = useState(false),
    [success, complete] = useState(false);
  useEffect(() => {
    if (token) history.replaceState(null, "", site("/admin/recover/"));
  }, [token]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim().toLowerCase();
    wait(true);
    fail("");
    try {
      if (!codeMode) {
        await api("forgot", { email });
        done(true);
        return;
      }
      const { salt } = await api("salt", { email });
      await api("reset", {
        email,
        code: token || String(form.get("code")).trim(),
        proof: await proofFor(form, salt),
      });
      complete(true);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="entry">
      <div className="panel stack">
        <div className="brand">
          <img src="/assets/semn.svg" alt="" />
          adventist<span>.pro</span>
        </div>
        <h1>
          {success
            ? "Parolă resetată"
            : codeMode
              ? "Alege o parolă nouă"
              : "Recuperează contul"}
        </h1>
        {success ? (
          <p>
            Toate sesiunile au fost închise. Intră cu parola nouă și generează
            un nou cod de recuperare.
          </p>
        ) : (
          <form className="stack" onSubmit={submit}>
            <p>
              {token
                ? "Folosește adresa contului pentru care ai primit acest link."
                : codeMode
                  ? "Introdu codul de unică folosință salvat din Contul meu."
                  : "Introdu adresa contului pentru a cere un link privat de resetare."}
            </p>
            <label>
              E-mail
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
              />
            </label>
            {codeMode && (
              <>
                {!token && (
                  <label>
                    {uiText("Cod de recuperare")}
                    <input
                      name="code"
                      required
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                )}
                <NewPassword />
              </>
            )}
            {sent && !codeMode && (
              <p aria-live="polite">
                Dacă adresa are un cont activ și este verificată în Cloudflare,
                vei primi un link valabil 30 de minute. Verifică și Spam. Dacă
                nu primești mesajul, folosește codul salvat sau cere ajutor unui
                superadministrator.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <Button
              type="submit"
              variant="primary"
              disabled={busy || (sent && !codeMode)}
            >
              {busy
                ? "Se verifică…"
                : codeMode
                  ? "Resetează parola"
                  : sent
                    ? "Cerere înregistrată"
                    : "Solicită linkul"}
            </Button>
            {!token && (
              <Button
                disabled={busy}
                onClick={() => {
                  toggle(!codeMode);
                  fail("");
                }}
              >
                {codeMode ? "Solicită un link" : "Am un cod de recuperare"}
              </Button>
            )}
          </form>
        )}
        <Button asChild variant="ghost">
          <a href={site("/admin/#login")}>
            <ArrowLeft /> Înapoi la autentificare
          </a>
        </Button>
      </div>
    </div>
  );
}

export function Account({ state }: { state: State }) {
  const { me } = state;
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [backup, show] = useState(""),
    [change, toggle] = useState(false);
  const [expires, update] = useState(state.backupExpires);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const target = e.currentTarget,
      form = new FormData(target);
    wait(true);
    fail("");
    show("");
    try {
      const email = me.email;
      const { salt } = await api("salt", { email });
      const proof = await derivePassword(String(form.get("current")), salt);
      if (change) {
        await api("changePassword", {
          email,
          proof,
          next: await proofFor(form, salt),
        });
        location.replace(site("/admin/#login"));
      } else {
        const result = await api("backup", { email, proof });
        target.reset();
        show(result.code);
        update(result.expires);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h1>{uiText("Contul meu")}</h1>
      <p>{me.email}</p>
      <div className="cols account">
        <section className="panel stack">
          <h2>
            <ShieldCheck /> {me.name}
          </h2>
          <p>{scopeLabel(me)}</p>
          <p>
            {roleSummary(
              rights.filter((k) => allowed(me, k)),
              me.root,
            )}
          </p>
          {me.scope === "assigned" && (
            <small>
              {state.rows
                .filter((x) => !x.deleted)
                .map((x) => x.draft.title)
                .join(" · ")}
            </small>
          )}
          <Permissions effective={rights.filter((k) => allowed(me, k))} />
          {!me.root && (
            <small>
              Pentru acces suplimentar, contactează un superadministrator.
            </small>
          )}
        </section>
        <section className="panel stack">
          <h2>
            <KeyRound /> Acces și recuperare
          </h2>
          {state.local && me.email === me.ownerEmail ? (
            <p>
              Contul demonstrativ local nu are parolă. Testează cu un membru
              activat.
            </p>
          ) : (
            <>
              <div className="actions">
                {["Cod de recuperare", "Schimbă parola"].map((item, i) => (
                  <button
                    className="chip"
                    key={item}
                    disabled={busy}
                    aria-pressed={change === !!i}
                    onClick={() => {
                      toggle(!!i);
                      fail("");
                      show("");
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <p>
                {change
                  ? "Schimbarea parolei închide toate sesiunile și invalidează codurile de recuperare."
                  : "Păstrează codul într-un manager de parole. Este valabil un an, o singură dată. Un cod nou îl înlocuiește pe cel vechi."}
              </p>
              {!change && expires && (
                <small>
                  Cod activ până la{" "}
                  {new Date(expires).toLocaleDateString("ro-RO")}
                </small>
              )}
              {backup ? (
                <div className="recap">
                  <CopyPrivate
                    value={backup}
                    label="Cod privat · se afișează o singură dată"
                  />
                  <Button onClick={() => show("")}>Am salvat codul</Button>
                </div>
              ) : (
                <form key={String(change)} className="stack" onSubmit={submit}>
                  <label>
                    {uiText("Parola actuală")}
                    <input
                      type="password"
                      name="current"
                      required
                      autoComplete="current-password"
                    />
                  </label>
                  {change && <NewPassword />}
                  {error && <p role="alert">{error}</p>}
                  <Button variant="primary" type="submit" disabled={busy}>
                    {busy
                      ? "Se verifică…"
                      : change
                        ? "Schimbă parola și ieși din cont"
                        : expires
                          ? "Generează alt cod"
                          : "Generează codul"}
                  </Button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
