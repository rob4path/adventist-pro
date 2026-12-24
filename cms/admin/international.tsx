import { uiText } from "./locale";
import { useEffect, useState } from "react";
import {
  Plus,
  Globe2,
  ExternalLink,
  ArrowRight,
  Globe,
  Import,
  Palette,
  Link2,
  Check,
  Pause,
  Play,
} from "lucide-react";
import {
  languages,
  countryPath,
  subdomain,
  type Country,
  type Domain,
  type Language,
  type Profile,
} from "../shared/countries";
import { allowed, type State, type Project } from "../shared/model";
import { projectPath, type Go } from "./routes";
import { Button, Field, Modal, api, type Run } from "./ui";
import { CopyPrivate } from "./account";
import { useConfirm } from "./confirm";
type Props = { state: State; run: Run; go: Go; section: string };
type Platform = {
  countries: Country[];
  hosts: Domain[];
  automatic: boolean;
  saas: boolean;
  target?: string;
  log: { event: string; country: string; created: string }[];
};
const languageList = Object.entries(languages).map(([id, name]) => (
  <option key={id} value={id}>
    {name}
  </option>
));
const failure = (e: unknown) =>
  e instanceof Error ? e.message : "Nu am putut salva.";
export default function International(props: Props) {
  if (props.section === "Țări") return <Countries />;
  if (props.section === "Identitate") return <Identity {...props} />;
  return <Library {...props} />;
}
function Countries() {
  const [platform, set] = useState<Platform>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [create, open] = useState(false),
    [domain, manage] = useState<Country>(),
    [invite, show] = useState(""),
    [host, changeHost] = useState(""),
    [query, search] = useState("");
  const [code, change] = useState(""),
    [name, rename] = useState(""),
    [lang, language] = useState<Language>("de"),
    [email, address] = useState(""),
    [copy, seed] = useState(false);
  const ask = useConfirm();
  const load = () => api("platform", { action: "list" }).then(set);
  useEffect(() => {
    load().catch((e) => fail(failure(e)));
  }, []);
  const close = () => {
    if (busy) return;
    open(false);
    manage(undefined);
    show("");
    fail("");
  };
  const domainFor = (cc: string, kind: string) =>
    platform?.hosts.find((h) => h.country === cc && h.kind === kind);
  async function perform(data: any) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await api("platform", data);
      if (result.token) {
        show(location.origin + result.path + "/admin/#invite=" + result.token);
        open(false);
        if (platform?.automatic)
          try {
            await api("platform", {
              action: "domain",
              kind: "subdomain",
              code: data.code,
            });
          } catch {
            fail(
              "Țara este creată. Reîncearcă activarea subdomeniului din Domenii.",
            );
          }
      }
      await load();
    } catch (e) {
      fail(failure(e));
    } finally {
      wait(false);
    }
  }
  const custom = domain && domainFor(domain.code, "custom");
  const own = domain && domainFor(domain.code, "subdomain");
  const alert = error && <p role="alert">{error}</p>;
  return (
    <div className="international">
      <div className="bar">
        <div>
          <h1>{uiText("Țări")}</h1>
          <p>
            Administrare globală ·{" "}
            {platform?.countries.filter((c) => c.active).length ?? 0} cataloage
            active
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            fail("");
            change("");
            rename("");
            address("");
            seed(false);
            language("de");
            open(true);
          }}
        >
          <Plus />
          Adaugă o țară
        </Button>
      </div>
      {!create && !domain && !invite && alert}
      <div className="panel stack">
        <input
          type="search"
          aria-label="Caută o țară"
          placeholder="Caută după țară sau cod…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {platform?.countries
          .filter((c) =>
            (c.name + " " + c.code)
              .toLowerCase()
              .includes(query.toLowerCase().trim()),
          )
          .map((c) => {
            const path = countryPath(c.code);
            const live = ["custom", "subdomain"]
              .map((k) => domainFor(c.code, k))
              .find((d) => d?.enabled);
            return (
              <section className="country-row" key={c.code}>
                <div className="bar">
                  <div className="country-name">
                    <span>{c.code.toUpperCase()}</span>
                    <div>
                      <h3>{c.name}</h3>
                      <small>
                        {languages[c.lang]}
                        {c.lang !== "en" ? " · English" : ""}
                        {c.sharing ? " · În bibliotecă" : ""}
                      </small>
                    </div>
                  </div>
                  <span className={"badge " + (c.active ? "live" : "draft")}>
                    {c.active ? "Activ" : "Suspendat"}
                  </span>
                </div>
                {!!c.active && (
                  <a
                    className="site-link"
                    href={live ? "https://" + live.host + "/" : path + "/"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink />
                    {live?.host || location.host + path}
                  </a>
                )}
                <div className="actions">
                  {!!c.active && (
                    <>
                      <Button asChild>
                        <a href={path + "/admin/"}>
                          Administrează <ArrowRight />
                        </a>
                      </Button>
                      <Button
                        onClick={() => {
                          fail("");
                          manage(c);
                          changeHost(domainFor(c.code, "custom")?.host || "");
                        }}
                      >
                        <Globe />
                        Domenii
                      </Button>
                      <Button asChild variant="ghost">
                        <a href={path + "/admin/team/"}>{uiText("Echipă")}</a>
                      </Button>
                    </>
                  )}
                  {c.code !== "ro" && (
                    <Button
                      disabled={busy}
                      variant="ghost"
                      onClick={() =>
                        ask({
                          kind: c.active ? "archive" : "restore",
                          title:
                            (c.active
                              ? "Suspenzi accesul pentru "
                              : "Reactivezi ") +
                            c.name +
                            "?",
                          description: c.active
                            ? "Catalogul și panoul local devin indisponibile. Sesiunile se închid, iar invitațiile și codurile expiră. Proiectele se păstrează."
                            : "Catalogul redevine public. Membrii activi se pot autentifica din nou.",
                          label: c.active ? "Suspendă" : "Reactivează",
                          onConfirm: () =>
                            perform({
                              action: "active",
                              code: c.code,
                              active: !c.active,
                              version: c.version,
                            }),
                        })
                      }
                    >
                      {c.active ? <Pause /> : <Play />}
                      {c.active ? "Suspendă" : "Reactivează"}
                    </Button>
                  )}
                </div>
              </section>
            );
          })}
      </div>
      {!!platform?.log.length && (
        <details className="panel">
          <summary>Activitate globală</summary>
          {platform.log.map((l, i) => (
            <p key={i}>
              {l.country.toUpperCase()} · {l.event}
              <small>{l.created} UTC</small>
            </p>
          ))}
        </details>
      )}
      {create && (
        <Modal close={close} title="Adaugă o țară">
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              perform({ action: "create", code, name, email, lang, copy });
            }}
          >
            <div className="cols">
              <label>
                {uiText("Țară")}
                <input
                  required
                  maxLength={64}
                  value={name}
                  placeholder="Germania"
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <label>
                Cod din două litere
                <input
                  required
                  maxLength={2}
                  pattern="[a-z]{2}"
                  placeholder="de"
                  value={code}
                  onChange={(e) => {
                    const cc = e.target.value.toLowerCase().trim();
                    change(cc);
                    if (Object.hasOwn(languages, cc)) language(cc as Language);
                  }}
                />
              </label>
            </div>
            <label>
              {uiText("Limba principală")}
              <select
                value={lang}
                onChange={(e) => language(e.target.value as Language)}
              >
                {languageList}
              </select>
            </label>
            <label>
              E-mailul superadministratorului local
              <input
                required
                type="email"
                placeholder="admin@example.org"
                value={email}
                onChange={(e) => address(e.target.value)}
              />
            </label>
            <div className="choices">
              {[false, true].map((value) => (
                <button
                  type="button"
                  className="pick"
                  aria-pressed={copy === value}
                  key={String(value)}
                  onClick={() => seed(value)}
                >
                  <span>
                    <strong>
                      {value ? "Copiază din România" : "Catalog gol"}
                    </strong>
                    <small>
                      {value
                        ? "Doar categoriile și proiectele publicate, copiate ca ciorne."
                        : "Începi cu o categorie generală."}
                    </small>
                  </span>
                  {value === copy && <Check />}
                </button>
              ))}
            </div>
            <div className="recap">
              <strong>
                {location.host}/c/{code || "de"}/
              </strong>
              <p>
                Adresa este disponibilă imediat. Vei primi un link privat de
                activare pentru administrator. Tu îl trimiți.
              </p>
            </div>
            {alert}
            <Button
              type="submit"
              variant="primary"
              disabled={busy || code === "ro"}
            >
              <Plus />
              Creează țara și invitația
            </Button>
          </form>
        </Modal>
      )}
      {invite && (
        <Modal close={close} title="Catalog creat">
          <div className="stack">
            <strong>
              {name} · {email}
            </strong>
            <p>
              Trimite acest link doar persoanei desemnate. Permite acces complet
              în {name} și expiră în 7 zile. Nu s-a trimis un e-mail automat.
            </p>
            <CopyPrivate label="Invitație privată" value={invite} />
            {alert}
            <Button variant="primary" onClick={close}>
              Gata
            </Button>
          </div>
        </Modal>
      )}
      {domain && (
        <Modal close={close} title={"Domenii · " + domain.name}>
          <div className="stack international">
            <div className="recap">
              <strong>Adresă inclusă</strong>
              <a
                className="site-link"
                href={countryPath(domain.code) + "/"}
                target="_blank"
                rel="noreferrer"
              >
                {location.host + countryPath(domain.code)}/ <ExternalLink />
              </a>
            </div>
            {domain.code !== "ro" && (
              <div className="stack">
                <h3>Subdomeniu</h3>
                <span>{subdomain(domain.code)}</span>
                <small>
                  {own?.enabled
                    ? own.details
                    : platform?.automatic
                      ? "Poți crea adresa în Cloudflare."
                      : "Rezervat. Pentru activare configurează domeniul Worker în Cloudflare."}
                </small>
                {!own?.enabled && platform?.automatic && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      perform({
                        action: "domain",
                        kind: "subdomain",
                        code: domain.code,
                      })
                    }
                  >
                    Activează subdomeniul
                  </Button>
                )}
              </div>
            )}
            <div className="stack">
              <h3>Domeniu propriu</h3>
              <Field
                label="Adresă fără https://"
                disabled={!!custom}
                value={host}
                placeholder="www.exemplu.de"
                onChange={changeHost}
              />
              {custom && (
                <div className="recap">
                  <strong>
                    {custom.enabled ? "Activ" : uiText("În așteptare")}
                  </strong>
                  <p className="dns-record">{custom.details}</p>
                </div>
              )}
              {!platform?.saas && (
                <small>
                  Cloudflare for SaaS nu este configurat. Poți rezerva adresa.
                  Nu modifica încă DNS-ul.
                </small>
              )}
              <div className="actions">
                <Button
                  variant="primary"
                  disabled={
                    busy || !host.trim() || (!!custom && !platform?.saas)
                  }
                  onClick={() =>
                    perform({
                      action: "domain",
                      kind: "custom",
                      host: host.trim(),
                      code: domain.code,
                    })
                  }
                >
                  <Link2 />
                  {custom
                    ? "Verifică domeniul"
                    : platform?.saas
                      ? "Conectează domeniul"
                      : "Rezervă domeniul"}
                </Button>
                {custom && (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      ask({
                        kind: "revoke",
                        title: "Deconectezi domeniul?",
                        description:
                          "Adresa inclusă va rămâne disponibilă. Actualizează separat DNS-ul domeniului extern.",
                        label: "Deconectează",
                        onConfirm: () =>
                          perform({
                            action: "domain",
                            kind: "custom",
                            host,
                            code: domain.code,
                            disconnect: true,
                          }),
                      })
                    }
                  >
                    Deconectează
                  </Button>
                )}
              </div>
            </div>
            {alert}
          </div>
        </Modal>
      )}
    </div>
  );
}
function Identity({ state, run }: Props) {
  const c = state.edition;
  const [profile, patch] = useState(c.profile!),
    [name, rename] = useState(c.name),
    [lang, setLang] = useState(c.lang),
    [sharing, share] = useState(!!c.sharing),
    [recipient, notify] = useState(c.recipient || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [en, select] = useState(false);
  const field = (k: keyof Profile, label: string, area = false) => (
    <Field
      key={k}
      label={label}
      area={area}
      value={profile[k]}
      onChange={(value) => patch({ ...profile, [k]: value })}
    />
  );
  const upload = async (file: File) => {
    wait(true);
    fail("");
    try {
      if (
        file.size > 5000000 ||
        !["image/png", "image/webp", "image/jpeg"].includes(file.type)
      )
        throw Error("Alege o imagine PNG, JPG sau WebP sub 5 MB.");
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const scale = 128 / Math.max(image.width, image.height),
        w = image.width * scale,
        h = image.height * scale;
      canvas
        .getContext("2d")!
        .drawImage(image, (128 - w) / 2, (128 - h) / 2, w, h);
      image.close();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error("Imagine indisponibilă.");
      const { file: logo } = await api("uploadIcon", blob);
      patch({ ...profile, logo });
    } catch (e) {
      fail(failure(e));
    } finally {
      wait(false);
    }
  };
  const save = async () => {
    wait(true);
    fail("");
    try {
      await run(
        "profile",
        { name, lang, sharing, recipient, profile, version: c.version },
        uiText("Identitate actualizată"),
      );
    } catch (e) {
      fail(failure(e));
    } finally {
      wait(false);
    }
  };
  return (
    <div className="international">
      <div className="bar">
        <h1>
          {uiText("Identitate")} · {c.name}
        </h1>
        <Button asChild>
          <a href={c.url + "/"} target="_blank" rel="noreferrer">
            <ExternalLink />
            {uiText("Vezi catalogul")}
          </a>
        </Button>
      </div>
      <p>
        {uiText(
          "Setările se aplică numai acestei țări. Câmpurile opționale goale folosesc valorile implicite.",
        )}
      </p>
      <div className="panel stack">
        <h2>
          <Palette /> {uiText("Aspect și limbă")}
        </h2>
        <div className="cols">
          <Field label={uiText("Țară")} value={name} onChange={rename} />
          <label>
            {uiText("Limba principală")}
            <select
              disabled={c.code === "ro"}
              value={lang}
              onChange={(e) => {
                select(false);
                setLang(e.target.value as Language);
              }}
            >
              {languageList}
            </select>
          </label>
          {field("name", uiText("Nume public"))}
          <label>
            {uiText("Culoare principală")}
            <div className="actions">
              <input
                type="color"
                aria-label="Culoare"
                value={profile.color || "#7ad2cb"}
                onChange={(e) => patch({ ...profile, color: e.target.value })}
              />
              <Button
                variant="ghost"
                onClick={() => patch({ ...profile, color: "" })}
              >
                {uiText("Implicită")}
              </Button>
            </div>
          </label>
        </div>
        <div className="actions">
          {profile.logo && (
            <img
              width="48"
              height="48"
              alt=""
              src={site("/assets/projects/" + profile.logo)}
            />
          )}
          <label className="upload">
            {uiText("Logo și favicon")}
            <input
              type="file"
              className="sr-only"
              accept="image/png,image/webp,image/jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file);
              }}
            />
          </label>
          {profile.logo && (
            <Button onClick={() => patch({ ...profile, logo: "" })}>
              {uiText("Elimină logo")}
            </Button>
          )}
        </div>
      </div>
      <div className="panel stack">
        <div className="bar">
          <h2>{uiText("Texte publice")}</h2>
          <div className="actions">
            <button
              className="chip"
              aria-pressed={!en}
              onClick={() => select(false)}
            >
              {languages[lang]}
            </button>
            {lang !== "en" && (
              <button
                className="chip"
                aria-pressed={en}
                onClick={() => select(true)}
              >
                English
              </button>
            )}
          </div>
        </div>
        {field(en ? "headlineEn" : "headline", uiText("Titlu principal"))}
        {field(en ? "descriptionEn" : "description", uiText("Prezentare"))}
        {field(en ? "aboutEn" : "about", uiText("Despre proiect"), true)}
        {field(en ? "legalEn" : "legal", uiText("Informații legale"))}
        {field(
          en ? "seoEn" : "seo",
          uiText("Descriere pentru motoarele de căutare"),
        )}
      </div>
      <div className="panel stack">
        <h2>{uiText("Notificări și colaborare")}</h2>
        <Field
          label={uiText("E-mail pentru propuneri")}
          type="email"
          value={recipient}
          onChange={notify}
        />
        <small>
          {uiText(
            "Alege un superadministrator local activ, cu adresă verificată în Cloudflare.",
          )}{" "}
          {c.code === "ro"
            ? "Lasă gol pentru destinatarul inițial."
            : uiText("Lasă gol pentru a opri notificările.")}
        </small>
        <label className="choice">
          <input
            type="checkbox"
            checked={sharing}
            onChange={(e) => share(e.target.checked)}
          />
          {uiText("Include proiectele publicate în biblioteca internațională")}
        </label>
        <small>
          {uiText(
            "Alte țări pot importa copii independente. Ciornele, propunerile și datele de contact rămân private. Dezactivarea oprește importurile viitoare.",
          )}
        </small>
      </div>
      {error && <p role="alert">{error}</p>}
      <Button variant="primary" disabled={busy} onClick={save}>
        <Check />
        {uiText("Salvează identitatea")}
      </Button>
    </div>
  );
}
import { site } from "./base";
function Library({ state, run, go }: Props) {
  const [list, set] = useState<{
      sources: Country[];
      items: Pick<Project, "id" | "title" | "summary">[];
      source: string;
    }>(),
    [category, choose] = useState(state.categories[0].id),
    [q, search] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [done, finish] = useState("");
  const load = async (source?: string) => {
    fail("");
    wait(true);
    try {
      set(await api("library", { source }));
      search("");
    } catch (e) {
      fail(failure(e));
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const ask = useConfirm();
  const add = async (project: string) => {
    const { project: id } = await run(
      "import",
      { project, source: list!.source, category },
      uiText("Proiect importat ca ciornă"),
    );
    if (allowed(state.me, "edit", { id, owner: state.me.email }))
      go(projectPath(id));
    else finish("Ciornă creată. Un editor o poate verifica în Proiecte.");
  };
  return (
    <div className="international">
      <h1>{uiText("Bibliotecă internațională")}</h1>
      <p>
        {uiText(
          "Importă un proiect publicat de o altă țară. Copia păstrează textele sursă și imaginile. Tradu și verifică proiectul înainte de publicare.",
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      {done && <p>{done}</p>}
      {list &&
        (!list.sources.length ? (
          <div className="panel stack">
            <Globe2 />
            <h3>{uiText("Nu sunt încă proiecte partajate")}</h3>
            <p>
              {uiText(
                "Fiecare țară decide din Identitate dacă participă la bibliotecă.",
              )}
            </p>
          </div>
        ) : (
          <div className="panel stack">
            <div className="cols">
              <label>
                {uiText("Țara sursă")}
                <select
                  value={list.source}
                  disabled={busy}
                  onChange={(e) => load(e.target.value)}
                >
                  {list.sources.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {uiText("Categoria locală")}
                <select
                  value={category}
                  onChange={(e) => choose(e.target.value)}
                >
                  {state.categories.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Field
              label={uiText("Caută un proiect")}
              value={q}
              onChange={search}
            />
            {list.items
              .filter((p) =>
                p.title.toLowerCase().includes(q.trim().toLowerCase()),
              )
              .map((p) => (
                <section className="country-row" key={p.id}>
                  <div className="bar">
                    <h3>{p.title}</h3>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        ask({
                          kind: "accept",
                          title: uiText("Importă proiectul?"),
                          description:
                            p.title +
                            " · " +
                            uiText(
                              "Importă un proiect publicat de o altă țară. Copia păstrează textele sursă și imaginile. Tradu și verifică proiectul înainte de publicare.",
                            ),
                          label: uiText("Importă ciorna"),
                          onConfirm: () => add(p.id),
                        })
                      }
                    >
                      <Import />
                      {uiText("Importă")}
                    </Button>
                  </div>
                  <p>{p.summary}</p>
                </section>
              ))}
            {!list.items.length && (
              <p>{uiText("Acest catalog nu are proiecte publicate.")}</p>
            )}
          </div>
        ))}
    </div>
  );
}
