import { useEffect, useState } from "react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { Eye, EyeOff, Fingerprint, ArrowRight } from "lucide-react";
import { api, Button } from "./ui";
import { derivePassword } from "../shared/password";
export function Login({ token }: { token: string }) {
  const [invite, setInvite] = useState<{ email: string; owner: number }>();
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
    history.replaceState(null, "", "/admin/");
    location.reload();
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email")).trim().toLowerCase();
    const password = String(data.get("password"));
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
  async function passkey() {
    wait(true);
    fail("");
    try {
      if (!window.PublicKeyCredential)
        throw Error("Deschide această pagină în Safari sau Chrome.");
      const { options } = await api("options", { token });
      const response = token
        ? await startRegistration({ optionsJSON: options })
        : await startAuthentication({ optionsJSON: options });
      await api("verify", { response });
      finish();
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Autentificarea nu s-a încheiat. Încearcă din nou.",
      );
      wait(false);
    }
  }
  const owner = !!invite?.owner;
  return (
    <div className="entry">
      <div className="panel stack">
        <div className="brand">
          <img src="/assets/semn.svg" alt="" />
          adventist<span>.pro</span>
        </div>
        <h1>
          {token
            ? owner
              ? "Alege o parolă"
              : "Activează accesul"
            : "Administrare"}
        </h1>
        {token && !invite ? (
          !error && <p>Verificăm invitația…</p>
        ) : (
          <>
            {!token || owner ? (
              <form className="stack signin" onSubmit={submit}>
                <label>
                  E-mail
                  <input
                    type="email"
                    autoComplete="username"
                    name="email"
                    required
                    readOnly={owner}
                    defaultValue={invite?.email}
                    placeholder="nume@exemplu.ro"
                  />
                </label>
                <div>
                  <label htmlFor="pwd">
                    {owner ? "Parola nouă" : "Parolă"}
                  </label>
                  <div className="pw">
                    <input
                      id="pwd"
                      type={visible ? "text" : "password"}
                      autoComplete={owner ? "new-password" : "current-password"}
                      name="password"
                      autoFocus={owner}
                      minLength={owner ? 15 : 1}
                      maxLength={256}
                      required
                    />
                    <Button
                      variant="ghost"
                      aria-label={visible ? "Ascunde parola" : "Arată parola"}
                      onClick={() => show(!visible)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                  {owner && (
                    <small>
                      Cel puțin 15 caractere. Poți folosi o frază ușor de ținut
                      minte.
                    </small>
                  )}
                </div>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={() => keep(!remember)}
                  />
                  Rămân conectat 30 de zile pe acest dispozitiv
                </label>
                <Button variant="primary" type="submit" disabled={busy}>
                  {busy
                    ? "Se verifică…"
                    : owner
                      ? "Salvează și intră"
                      : "Intră în cont"}
                  <ArrowRight />
                </Button>
              </form>
            ) : (
              <p>
                Salvează o cheie de acces pentru {invite?.email} folosind Touch
                ID, Face ID sau PIN.
              </p>
            )}
            <Button
              variant={token && !owner ? "primary" : "ghost"}
              disabled={busy}
              onClick={passkey}
            >
              <Fingerprint />
              {token ? "Creează un passkey" : "Intră cu passkey"}
            </Button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {token && <a href="/admin/">Am deja cont</a>}
      </div>
    </div>
  );
}
