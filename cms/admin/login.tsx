import { useState } from "react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { Fingerprint, KeyRound } from "lucide-react";
import { api, Button } from "./ui";
export function Login({ token }: { token: string }) {
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function enter() {
    wait(true);
    fail("");
    try {
      if (!window.PublicKeyCredential)
        throw Error(
          "Deschide această pagină în Safari sau Chrome pentru a folosi un passkey.",
        );
      const { options } = await api("options", { token });
      const response = token
        ? await startRegistration({ optionsJSON: options })
        : await startAuthentication({ optionsJSON: options });
      await api("verify", { response });
      history.replaceState(null, "", "/admin/");
      location.reload();
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Autentificarea nu s-a încheiat. Încearcă din nou în Safari sau Chrome.",
      );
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
        <div className="key">
          <Fingerprint />
        </div>
        <h1>{token ? "Activează accesul" : "Administrare"}</h1>
        <p>
          {token
            ? "Salvează o cheie de acces pe dispozitivul tău. Vei putea reveni folosind Touch ID, Face ID sau PIN-ul dispozitivului."
            : "Folosește cheia de acces salvată pe dispozitiv sau în managerul tău de parole."}
        </p>
        <Button variant="primary" disabled={busy} onClick={enter}>
          <KeyRound />
          {busy
            ? "Confirmă pe dispozitiv…"
            : token
              ? "Creează un passkey"
              : "Intră cu passkey"}
        </Button>
        {error && <p role="alert">{error}</p>}
        {token ? (
          <a href="/admin/">Am deja o cheie de acces</a>
        ) : (
          <small>
            Prima vizită? Deschide linkul privat primit de la administrator.
          </small>
        )}
      </div>
    </div>
  );
}
