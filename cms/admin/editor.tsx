import { uiText } from "./locale";
import { site } from "./base";
import { languages } from "../shared/countries";
import { Translator } from "./translator";
import { recognize } from "../shared/links.js";
import { discardChanges, useConfirm } from "./confirm";
import React, { useState } from "react";
import {
  ArrowLeft,
  Languages,
  Plus,
  Trash2,
  Eye,
  ImagePlus,
  X,
  Save,
  Check,
} from "lucide-react";
import { allowed, type Project, type State, type Row } from "../shared/model";
import { api, Button, Field, Modal, slugify, toggle, type Run } from "./ui";
import { emptyProject } from "../shared/model";
const ImagePanels = React.lazy(() => import("./images"));
const empty = (state: State) => emptyProject(state.categories[0].id);
async function optimize(file: File) {
  if (
    !["image/webp", "image/jpeg", "image/png"].includes(file.type) ||
    file.size > 16000000
  )
    throw Error("Alege o imagine JPG, PNG sau WebP sub 16 MB.");
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.84),
  );
  // Safari can return a PNG when the requested WebP encoder is unavailable.
  if (blob?.type !== "image/webp") {
    const { default: encode } = await import("@jsquash/webp/encode.js");
    const pixels = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height);
    blob = new Blob([await encode(pixels, { quality: 84 })], {
      type: "image/webp",
    });
  }
  if (blob.size > 2000000)
    throw Error("Imagine prea mare. Alege o imagine mai mică.");
  return {
    ...(await api("upload", blob)),
    width: canvas.width,
    height: canvas.height,
  };
}
export function Editor({
  tab,
  lang,
  language,
  show,
  state,
  row,
  run,
  close,
  onDirtyChange,
}: {
  tab: string;
  lang: "ro" | "en";
  language: (value: "ro" | "en") => void;
  show: (tab: string) => void;
  state: State;
  row?: Row;
  run: Run;
  close: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const ask = useConfirm();
  const [p, set] = useState<Project>(row?.draft || empty(state)),
    [translate, openTranslator] = useState(false),
    [notice, announce] = useState(""),
    [html, preview] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [custom, manual] = useState(false);
  React.useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => announce(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const dirty =
    JSON.stringify(p) !== JSON.stringify(row?.draft || empty(state));
  React.useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, onDirtyChange]);
  const [versions, historyList] = useState<State["history"]>([]);
  React.useEffect(() => {
    if (row && tab === "Istoric")
      api("versions", { id: row.id })
        .then((result) => historyList(result.versions))
        .catch((e) => fail(e.message));
  }, [tab, row]);
  const patch = (data: Partial<Project>) => set((old) => ({ ...old, ...data }));
  const captureUrl =
    (field: "Web" | "Android" | "iOS") =>
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      const item = recognize(e.clipboardData.getData("text"));
      if (
        !item ||
        (e.currentTarget.selectionEnd ?? 0) -
          (e.currentTarget.selectionStart ?? 0) !==
          e.currentTarget.value.length
      )
        return;
      const type = item.type;
      e.preventDefault();
      fail("");
      if (type === "Android" || type === "iOS") {
        if (field !== type && p.stores?.[type]) {
          fail(
            "Există deja un link pentru acest magazin. Modifică-l în câmpul său.",
          );
          return;
        }
        const platforms = p.platforms.filter(
          (k) => !(k === "Web" && !p.url && !row),
        );
        patch({
          stores: { ...p.stores, [type]: item.href },
          platforms: Array.from(new Set([...platforms, type])),
        });
        document.getElementById("project-url-" + type)?.focus();
      } else if (
        type === "facebook" ||
        type === "instagram" ||
        type === "youtube"
      ) {
        if (p.social?.[type]) {
          fail("Există deja o adresă pentru această rețea în Linkuri.");
          return;
        }
        patch({ social: { ...p.social, [type]: item.href } });
        show("Linkuri");
      } else if (field === "Web") {
        patch({
          url: item.href,
          platforms: p.platforms.some((k) => k === "Web" || k === "Email")
            ? p.platforms
            : [...p.platforms, "Web"],
        });
      } else fail("Folosește câmpul Site pentru această adresă.");
    };
  const local = lang === "en" ? p.en : p;
  const update = (data: Partial<Project["en"]>) =>
    lang === "en" ? patch({ en: { ...p.en, ...data } }) : patch(data);
  const vocabulary = lang === "en" ? "enTerms" : "roTerms";
  const upload = (
    label: string,
    cb: (i: { file: string; width: number; height: number }) => void,
  ) => (
    <label className="upload">
      <ImagePlus />
      {label}
      <input
        className="sr-only"
        type="file"
        disabled={busy}
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          wait(true);
          fail("");
          try {
            cb(await optimize(file));
          } catch (e) {
            fail(String(e));
          } finally {
            wait(false);
          }
        }}
      />
    </label>
  );
  const save = async (cmd: string) => {
    wait(true);
    fail("");
    try {
      const result = await run(
        cmd,
        { data: p, lang, create: !row },
        cmd === "preview"
          ? ""
          : cmd === "publish"
            ? "Proiect publicat"
            : "Ciornă salvată",
      );
      if (result.html) preview(result.html);
      else close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  };
  const back = () => {
    if (!dirty) close();
    else ask(discardChanges(close));
  };
  const screens = p.mobileScreenshots || [],
    links = p.links || [];
  const picture = (file: string | undefined) =>
    file ? (
      <img className="picture" alt="" src={site("/assets/projects/") + file} />
    ) : null;
  return (
    <>
      <div className="bar editor-bar">
        <Button variant="ghost" onClick={back}>
          <ArrowLeft /> {uiText("Proiecte")}
        </Button>
        <div className="actions">
          <Button disabled={busy} onClick={() => save("preview")}>
            <Eye /> {uiText("Previzualizare")}
          </Button>
          <Button disabled={busy} onClick={() => save("save")}>
            <Save /> {uiText("Salvează ciorna")}
          </Button>
          {allowed(
            state.me,
            "publish",
            row || { owner: state.me.email, id: p.id },
          ) && (
            <Button
              disabled={busy}
              variant="primary"
              onClick={() => save("publish")}
            >
              <Check /> {uiText("Publică")}
            </Button>
          )}
        </div>
      </div>
      <h1>{row ? p.title || "Editare proiect" : uiText("Proiect nou")}</h1>
      <div className="tabs editor-tabs">
        {[
          "Prezentare",
          "Imagini",
          "Conținut",
          "Linkuri",
          "Căutare",
          ...(row ? ["Istoric"] : []),
        ].map((name) => (
          <button
            key={uiText(name)}
            aria-current={tab === name}
            disabled={busy}
            onClick={() => show(name)}
          >
            {uiText(name)}
          </button>
        ))}
      </div>
      {notice && (
        <div className="translation-note" role="status">
          {notice}
          <Button
            aria-label={uiText("Închide")}
            variant="ghost"
            onClick={() => announce("")}
          >
            <X />
          </Button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset className="panel stack" disabled={busy}>
        {tab === "Prezentare" && (
          <>
            <div className="cols">
              <Field
                label={uiText("Numele proiectului")}
                value={p.title}
                onChange={(title) =>
                  patch({
                    title,
                    ...(!row && !custom ? { id: slugify(title) } : {}),
                  })
                }
              />
              <Field
                label={uiText("Adresă permanentă · /proiecte/")}
                disabled={!!row}
                value={p.id}
                onChange={(id) => {
                  manual(true);
                  patch({ id });
                }}
              />
            </div>
            <h3>{uiText("Categorii")}</h3>
            <div className="actions">
              {state.categories.map((c) => (
                <button
                  key={c.id}
                  className="chip"
                  aria-pressed={p.categories.includes(c.id)}
                  onClick={() =>
                    patch({ categories: toggle(p.categories, c.id) })
                  }
                >
                  {c.name}
                </button>
              ))}
            </div>
            <h3>{uiText("Platforme")}</h3>
            <div className="actions">
              {(["Web", "Android", "iOS", "Email"] as const).map((x) => (
                <button
                  key={x}
                  className="chip"
                  aria-pressed={p.platforms.includes(x)}
                  onClick={() => patch({ platforms: toggle(p.platforms, x) })}
                >
                  {x}
                </button>
              ))}
            </div>
            <Field
              id="project-url-Web"
              onPaste={captureUrl("Web")}
              label={uiText("Site sau newsletter")}
              placeholder="https://"
              value={p.url}
              onChange={(url) => patch({ url: url || undefined })}
            />
            <div className="cols">
              {(["Android", "iOS"] as const).map((k) => (
                <Field
                  key={k}
                  id={"project-url-" + k}
                  onPaste={captureUrl(k)}
                  label={k === "iOS" ? "App Store" : "Google Play"}
                  placeholder="https://"
                  value={p.stores?.[k]}
                  onChange={(url) =>
                    patch({ stores: { ...p.stores, [k]: url || undefined } })
                  }
                />
              ))}
            </div>
            <p>
              {uiText(
                "La lipire, adresele magazinelor de aplicații și rețelelor sociale ajung automat în câmpurile potrivite. Poți salva o ciornă înainte să completezi toate secțiunile.",
              )}
            </p>
          </>
        )}
        {state.edition.lang !== "en" &&
          ["Conținut", "Căutare"].includes(tab) && (
            <div className="actions">
              {(["ro", "en"] as const).map((l) => (
                <button
                  key={l}
                  className="chip"
                  aria-pressed={lang === l}
                  onClick={() => language(l)}
                >
                  {l === "ro" ? languages[state.edition.lang] : "English"}
                </button>
              ))}
              <Button
                className="translate-button"
                onClick={() => openTranslator(true)}
              >
                <Languages />
                {uiText("Traducere cu AI")}
              </Button>
              <small>
                {uiText(
                  "Textele lipsă în engleză preiau versiunea principală.",
                )}
              </small>
            </div>
          )}
        {tab === "Conținut" && (
          <>
            <Field
              label={uiText("Rezumat pentru card")}
              area
              value={local.summary}
              onChange={(summary) => update({ summary })}
            />
            <Field
              label={uiText("Descriere")}
              area
              value={local.detail}
              onChange={(detail) => update({ detail })}
            />
            <Field
              label={uiText("Text alternativ pentru imagine")}
              value={local.previewAlt}
              onChange={(previewAlt) => update({ previewAlt })}
            />
            <Field
              label={uiText("Titlul ghidului")}
              value={local.guideTitle}
              onChange={(guideTitle) => update({ guideTitle })}
            />
            {local.steps.map((s, i) => (
              <div className="group" key={i}>
                <div className="bar">
                  <h3>Pasul {i + 1}</h3>
                  <Button
                    onClick={() =>
                      update({ steps: local.steps.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 /> Elimină
                  </Button>
                </div>
                {(["title", "text"] as const).map((k) => (
                  <Field
                    key={k}
                    label={k === "title" ? "Titlu" : "Explicație"}
                    value={s[k]}
                    area={k === "text"}
                    onChange={(v) =>
                      update({
                        steps: local.steps.map((a, j) =>
                          j === i ? { ...a, [k]: v } : a,
                        ),
                      })
                    }
                  />
                ))}
              </div>
            ))}
            <Button
              onClick={() =>
                update({ steps: [...local.steps, { title: "", text: "" }] })
              }
            >
              <Plus /> {uiText("Adaugă pas")}
            </Button>
          </>
        )}
        {tab === "Imagini" && (
          <>
            <React.Suspense fallback={<p>Se încarcă previzualizările…</p>}>
              <ImagePanels
                p={p}
                patch={patch}
                upload={upload}
                editUrl={(field) => {
                  show("Prezentare");
                  requestAnimationFrame(() =>
                    document.getElementById("project-url-" + field)?.focus(),
                  );
                }}
              />
            </React.Suspense>
            <div>
              <h3>Capturi mobile</h3>
              <p>
                {p.url
                  ? "Prima captură apare în telefonul de lângă site."
                  : "Pentru aplicații fără site, prima captură se deschide la apăsarea copertei."}{" "}
                La promovare apar primele două capturi în locul imaginii
                principale.
              </p>
            </div>
            {screens.map((s, i) => (
              <div className="group" key={i}>
                <strong>
                  Captura {i + 1} ·{" "}
                  {i === 0
                    ? "Pagina proiectului și promovare"
                    : i === 1
                      ? "Promovare"
                      : "Rezervă, nu apare public"}
                </strong>
                {picture(s.file)}
                <div className="cols">
                  {(["label", "labelEn", "alt", "altEn"] as const).map(
                    (k, n) => (
                      <Field
                        key={k}
                        label={
                          [
                            "Etichetă " + state.edition.lang.toUpperCase(),
                            "Etichetă EN",
                            "Descriere " + state.edition.lang.toUpperCase(),
                            "Descriere EN",
                          ][n]
                        }
                        value={s[k]}
                        onChange={(v) =>
                          patch({
                            mobileScreenshots: screens.map((a, j) =>
                              j === i ? { ...a, [k]: v } : a,
                            ),
                          })
                        }
                      />
                    ),
                  )}
                </div>
                <Button
                  onClick={() =>
                    patch({
                      mobileScreenshots: screens.filter((_, j) => j !== i),
                    })
                  }
                >
                  Elimină captura
                </Button>
              </div>
            ))}
            {screens.length < 10 &&
              upload("Adaugă o captură mobilă", (i) =>
                patch({
                  mobileScreenshots: [...screens, { ...i, label: "", alt: "" }],
                }),
              )}
          </>
        )}
        {tab === "Linkuri" && (
          <>
            {(["facebook", "instagram", "youtube"] as const).map((k) => (
              <Field
                key={k}
                label={k}
                placeholder="https://"
                value={p.social?.[k]}
                onChange={(v) =>
                  patch({ social: { ...p.social, [k]: v || undefined } })
                }
              />
            ))}
            <h3>Linkuri utile</h3>
            {links.map((link, i) => (
              <div className="group" key={i}>
                {(["label", "en", "url"] as const).map((k, n) => (
                  <Field
                    key={k}
                    label={
                      [
                        "Titlu " + state.edition.lang.toUpperCase(),
                        "Titlu EN",
                        "Adresă HTTPS",
                      ][n]
                    }
                    value={link[k]}
                    onChange={(v) =>
                      patch({
                        links: links.map((a, j) =>
                          j === i ? { ...a, [k]: v } : a,
                        ),
                      })
                    }
                  />
                ))}
                <Button
                  onClick={() =>
                    patch({ links: links.filter((_, j) => j !== i) })
                  }
                >
                  Elimină linkul
                </Button>
              </div>
            ))}
            <Button
              onClick={() =>
                patch({ links: [...links, { url: "", label: "" }] })
              }
            >
              <Plus /> {uiText("Adaugă link")}
            </Button>
          </>
        )}
        {tab === "Căutare" && (
          <>
            <p>Scrie câte o expresie pe fiecare rând.</p>
            {(["aliases", "primary", "terms"] as const).map((k, i) => (
              <Field
                key={k}
                area
                label={
                  [
                    "Denumiri alternative",
                    "Căutări principale",
                    "Alți termeni",
                  ][i]
                }
                value={p[vocabulary][k].join("\n")}
                onChange={(v) =>
                  patch({
                    [vocabulary]: { ...p[vocabulary], [k]: v.split("\n") },
                  })
                }
              />
            ))}
            {lang === "ro" && (
              <Field
                label={uiText("Cuvinte-cheie")}
                value={p.keywords}
                onChange={(keywords) => patch({ keywords })}
              />
            )}
          </>
        )}
        {tab === "Istoric" && (
          <>
            <p>Încarcă o versiune în editor, apoi salveaz-o sau public-o.</p>
            {versions.map((h) => (
              <div className="bar" key={h.seq}>
                <div>
                  {h.action}
                  <small>
                    {h.actor} · {h.created} UTC
                  </small>
                </div>
                <Button
                  onClick={async () => {
                    try {
                      set(
                        (await run("version", { id: p.id, seq: h.seq })).data,
                      );
                      show("Prezentare");
                    } catch (e) {
                      fail(String(e));
                    }
                  }}
                >
                  Încarcă
                </Button>
              </div>
            ))}
          </>
        )}
      </fieldset>
      {translate && (
        <Translator
          primary={state.edition.lang}
          p={p}
          close={() => openTranslator(false)}
          apply={(draft, target) => {
            set(draft);
            language(target);
            openTranslator(false);
            announce("Traducere aplicată. Salvează ciorna pentru a o păstra.");
          }}
        />
      )}
      {html && (
        <Modal
          title={"Previzualizare · " + lang.toUpperCase()}
          close={() => preview("")}
        >
          <iframe title="Proiect" sandbox="allow-scripts" srcDoc={html} />
        </Modal>
      )}
    </>
  );
}
