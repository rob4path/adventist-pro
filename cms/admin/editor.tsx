import React, { useState } from "react";
import {
  ArrowLeft,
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
const copy = {
  summary: "",
  detail: "",
  guideTitle: "",
  steps: [],
  previewAlt: "",
};
const terms = { primary: [], aliases: [], terms: [] };
function empty(state: State): Project {
  return {
    ...copy,
    id: "",
    title: "",
    platforms: ["Web"],
    categories: [state.categories[0].id],
    preview: "",
    cover: "misiune",
    en: copy,
    roTerms: terms,
    enTerms: terms,
  };
}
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
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.84),
  );
  if (!blob || blob.size > 2000000)
    throw Error("Imagine prea mare. Alege o imagine mai mică.");
  return {
    ...(await api("upload", blob)),
    width: canvas.width,
    height: canvas.height,
  };
}
export function Editor({
  state,
  row,
  run,
  close,
}: {
  state: State;
  row?: Row;
  run: Run;
  close: () => void;
}) {
  const [p, set] = useState<Project>(row?.draft || empty(state)),
    [lang, language] = useState<"ro" | "en">("ro"),
    [tab, show] = useState("Prezentare"),
    [html, preview] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [custom, manual] = useState(false);
  React.useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(p) !== JSON.stringify(row?.draft || empty(state))) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [p, state, row]);
  const [versions, historyList] = useState<State["history"]>([]);
  React.useEffect(() => {
    if (row && tab === "Istoric")
      api("versions", { id: row.id })
        .then((result) => historyList(result.versions))
        .catch((e) => fail(e.message));
  }, [tab, row]);
  const patch = (data: Partial<Project>) => set((old) => ({ ...old, ...data }));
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
        hidden
        type="file"
        disabled={busy}
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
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
    if (
      JSON.stringify(p) === JSON.stringify(row?.draft || empty(state)) ||
      confirm("Renunți la modificările nesalvate?")
    )
      close();
  };
  const screens = p.mobileScreenshots || [],
    links = p.links || [];
  const picture = (file: string | undefined) =>
    file ? (
      <img className="picture" alt="" src={"/assets/projects/" + file} />
    ) : null;
  return (
    <>
      <div className="bar">
        <Button variant="ghost" onClick={back}>
          <ArrowLeft /> Proiecte
        </Button>
        <div className="actions">
          <Button disabled={busy} onClick={() => save("preview")}>
            <Eye /> Previzualizare
          </Button>
          <Button disabled={busy} onClick={() => save("save")}>
            <Save /> Salvează ciorna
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
              <Check /> Publică
            </Button>
          )}
        </div>
      </div>
      <h1>{row ? p.title || "Editare proiect" : "Proiect nou"}</h1>
      <div className="tabs">
        {[
          "Prezentare",
          "Conținut",
          "Imagini",
          "Linkuri",
          "Căutare",
          ...(row ? ["Istoric"] : []),
        ].map((name) => (
          <button
            key={name}
            aria-current={tab === name}
            onClick={() => show(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <fieldset className="panel stack" disabled={busy}>
        {tab === "Prezentare" && (
          <>
            <div className="cols">
              <Field
                label="Numele proiectului"
                value={p.title}
                onChange={(title) =>
                  patch({
                    title,
                    ...(!row && !custom ? { id: slugify(title) } : {}),
                  })
                }
              />
              <Field
                label="Adresă permanentă · /proiecte/"
                disabled={!!row}
                value={p.id}
                onChange={(id) => {
                  manual(true);
                  patch({ id });
                }}
              />
            </div>
            <h3>Categorii</h3>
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
            <h3>Platforme</h3>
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
              label="Site sau newsletter"
              placeholder="https://"
              value={p.url}
              onChange={(url) => patch({ url: url || undefined })}
            />
            <div className="cols">
              {(["Android", "iOS"] as const).map((k) => (
                <Field
                  key={k}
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
              Adaugă descrierea în Conținut și captura principală în Imagini.
              Poți salva o ciornă înainte să completezi toate secțiunile.
            </p>
          </>
        )}
        {["Conținut", "Căutare"].includes(tab) && (
          <div className="actions">
            {(["ro", "en"] as const).map((l) => (
              <button
                key={l}
                className="chip"
                aria-pressed={lang === l}
                onClick={() => language(l)}
              >
                {l === "ro" ? "Română" : "English"}
              </button>
            ))}
            <small>Textele lipsă în engleză preiau versiunea română.</small>
          </div>
        )}
        {tab === "Conținut" && (
          <>
            <Field
              label="Rezumat pentru card"
              area
              value={local.summary}
              onChange={(summary) => update({ summary })}
            />
            <Field
              label="Descriere"
              area
              value={local.detail}
              onChange={(detail) => update({ detail })}
            />
            <Field
              label="Text alternativ pentru imagine"
              value={local.previewAlt}
              onChange={(previewAlt) => update({ previewAlt })}
            />
            <Field
              label="Titlul ghidului"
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
              <Plus /> Adaugă pas
            </Button>
          </>
        )}
        {tab === "Imagini" && (
          <>
            <p>Imaginile se comprimă în browser înainte de încărcare.</p>
            <div className="cols">
              <div>
                {picture(p.preview && p.preview + ".webp")}
                {upload("Captură principală", (i) =>
                  patch({ preview: i.file.slice(0, -5) }),
                )}
              </div>
              <div>
                {picture(p.coverImage)}
                {upload("Copertă pentru card", (i) =>
                  patch({ coverImage: i.file }),
                )}
                {p.coverImage && (
                  <Button
                    onClick={() =>
                      patch({
                        coverImage: undefined,
                        cover: p.cover || "misiune",
                      })
                    }
                  >
                    Elimină coperta
                  </Button>
                )}
              </div>
            </div>
            <h3>Capturi mobile</h3>
            {screens.map((s, i) => (
              <div className="group" key={i}>
                {picture(s.file)}
                <div className="cols">
                  {(["label", "labelEn", "alt", "altEn"] as const).map(
                    (k, n) => (
                      <Field
                        key={k}
                        label={
                          [
                            "Etichetă RO",
                            "Etichetă EN",
                            "Descriere RO",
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
            {upload("Adaugă o captură mobilă", (i) =>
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
                    label={["Titlu RO", "Titlu EN", "Adresă HTTPS"][n]}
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
              <Plus /> Adaugă link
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
                label="Cuvinte-cheie"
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
