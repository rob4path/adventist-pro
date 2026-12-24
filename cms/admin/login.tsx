import { uiText } from "./locale";
import { site, currentPath } from "./base";
import { Recover } from "./account";
import { useEffect, useState } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { api, Button } from "./ui";
import { derivePassword } from "../shared/password";
export function Login({ token }: { token: string }) {
  const [invite, setInvite] = useState<{ email: string }>();
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [visible, show] = useState(false),
    [remember, keep] = useState(false);
  useEffect(() => {
    if (!token) return;
    api("invitation", { token })
      .then(setInvite)
      .catch((e) => fail(e.message));
  }, [token]);
  function finish() {
    history.replaceState(
      null,
      "",
      token ? site("/admin/") : location.pathname + location.search,
    );
    location.reload();
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email =
      invite?.email ?? String(data.get("email")).trim().toLowerCase();
    const password = String(data.get("password"));
    if (busy) return;
    if (token && Array.from(password).length < 15) {
      fail("Alege o parolă de cel puțin 15 caractere.");
      return;
    }
    wait(true);
    fail("");
    try {
      const { salt } = await api("salt", { email });
      const proof = await derivePassword(password, salt);
      await api("password", { token, email, proof, remember });
      finish();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  if (
    currentPath().startsWith("/admin/recover") ||
    location.hash.startsWith("#reset=")
  )
    return <Recover />;
  const activating = !!token;
  return (
    <div className="entry">
      <div className="panel stack">
        <div className="brand">
          <img src="/assets/semn.svg" alt="" />
          adventist<span>.pro</span>
        </div>
        <h1>
          {activating ? uiText("Activează contul") : uiText("Administrare")}
        </h1>
        {activating && !invite ? (
          !error && <p>{uiText("Verificăm invitația…")}</p>
        ) : (
          <form className="stack signin" onSubmit={submit}>
            {invite ? (
              <p className="text-center wrap-anywhere">{invite.email}</p>
            ) : (
              <label>
                E-mail
                <input
                  type="email"
                  autoComplete="username"
                  name="email"
                  required
                  placeholder={uiText("nume@exemplu.ro")}
                />
              </label>
            )}
            <div>
              <label htmlFor="pwd">
                {activating ? uiText("Alege o parolă") : uiText("Parolă")}
              </label>
              <div className="pw">
                <input
                  id="pwd"
                  type={visible ? "text" : "password"}
                  autoComplete={
                    activating ? "new-password" : "current-password"
                  }
                  name="password"
                  autoFocus={activating}
                  minLength={activating ? 15 : 1}
                  maxLength={256}
                  required
                />
                <Button
                  variant="ghost"
                  aria-label={
                    visible ? uiText("Ascunde parola") : uiText("Arată parola")
                  }
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              {activating && (
                <small>
                  {uiText(
                    "Cel puțin 15 caractere. Poți folosi o frază ușor de ținut minte.",
                  )}
                </small>
              )}
            </div>
            <label className="choice">
              <input
                type="checkbox"
                checked={remember}
                onChange={() => keep(!remember)}
              />
              {uiText("Rămân conectat 30 de zile pe acest dispozitiv")}
            </label>
            <Button variant="primary" type="submit" disabled={busy}>
              {busy
                ? uiText("Se verifică…")
                : activating
                  ? uiText("Activează contul și intră")
                  : uiText("Intră în cont")}
              <ArrowRight />
            </Button>
          </form>
        )}
        {error && <p role="alert">{uiText(error)}</p>}
        {token ? (
          <a href={site("/admin/")}>{uiText("Am deja cont")}</a>
        ) : (
          <a href={site("/admin/recover/")}>{uiText("Am uitat parola")}</a>
        )}
      </div>
    </div>
  );
}
