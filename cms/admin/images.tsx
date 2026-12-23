import React, { useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  LayoutGrid,
  Monitor,
  Smartphone,
  Sparkles,
  Image as ImageIcon,
  X,
} from "lucide-react";
import { Button } from "./ui";
import type { Project } from "../shared/model";
import { coverArt, cardStyles } from "../shared/card-art.js";
import { asset, coverPrompt, examples, sources } from "./cover-prompt";

function CopyPrompt({ text }: { text: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");
  const details = useRef<HTMLDetailsElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult("idle"), 3500);
    return () => clearTimeout(timer);
  }, [result]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      details.current!.open = true;
      field.current!.focus();
      field.current!.select();
      setResult("manual");
    }
  }
  return (
    <>
      <div className="bar">
        <Button variant="primary" onClick={copy} disabled={!text}>
          {result === "copied" ? (
            <>
              <Check /> Prompt copiat
            </>
          ) : (
            <>
              <Copy /> Copiază promptul
            </>
          )}
        </Button>
        <div aria-live="polite">
          {result === "manual"
            ? "Textul e selectat. Copiază-l cu ⌘C, Ctrl+C sau din meniul telefonului."
            : result === "copied"
              ? "Lipește promptul în AI, apoi încarcă imaginea la Copertă."
              : null}
        </div>
      </div>
      {text && (
        <details ref={details}>
          <summary>Vezi promptul complet</summary>
          <textarea
            ref={field}
            aria-label="Prompt complet"
            rows={10}
            value={text}
            readOnly
            onFocus={(e) => e.target.select()}
          />
        </details>
      )}
    </>
  );
}

function CoverAssistant({
  p,
  editUrl,
}: {
  p: Project;
  editUrl: (field: string) => void;
}) {
  const options = sources(p);
  const [sourceIndex, chooseSource] = useState(0);
  const source = options[sourceIndex];
  const [example, choose] = useState(
    examples.find((e) => e.mobile === !!source?.mobile)!,
  );
  const text = source ? coverPrompt(p.title, source, example) : "";
  return (
    <section className="group cover-assistant">
      <div className="bar">
        <h3>
          <Sparkles /> Creează o copertă cu AI
        </h3>
        {options.length > 1 && (
          <div
            className="actions"
            aria-label="Sursa pentru prompt"
            role="group"
          >
            {options.map((item, i) => (
              <button
                type="button"
                className="chip"
                key={item.label}
                aria-pressed={i === sourceIndex}
                onClick={() => {
                  chooseSource(i);
                  if (item.mobile !== example.mobile)
                    choose(examples.find((e) => e.mobile === item.mobile)!);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="bar prompt-source">
        {source ? (
          <span>
            <strong>{source.label}</strong> {source.url}
          </span>
        ) : (
          <span>
            Adaugă un link HTTPS către site, Google Play sau App Store pentru a
            putea copia promptul.
          </span>
        )}
        <Button
          variant="ghost"
          onClick={() =>
            editUrl(
              source?.field ??
                (p.platforms.includes("Web")
                  ? "Web"
                  : p.platforms.includes("Android")
                    ? "Android"
                    : p.platforms.includes("iOS")
                      ? "iOS"
                      : "Web"),
            )
          }
        >
          {source ? "Modifică URL-ul" : "Adaugă URL-ul"}
        </Button>
      </div>
      <p>
        Alege un model din catalog. Copiază promptul într-un AI care poate
        deschide linkuri și genera imagini.
      </p>
      <div
        className="cover-examples"
        role="group"
        aria-label="Modele de copertă"
      >
        {examples
          .filter((e) => !source?.mobile || e.mobile)
          .map((e) => (
            <button
              type="button"
              key={e.file}
              aria-pressed={example === e}
              onClick={() => choose(e)}
            >
              <img src={asset(e.file)} alt="" width="1000" height="500" />
              <span>{e.name}</span>
              {example === e && <Check aria-hidden="true" />}
            </button>
          ))}
      </div>
      <div className="bar">
        <p>
          {example.mobile
            ? "Alege o captură verticală, fără notificări."
            : "Folosește o captură curată a site-ului, fără mesaje de consimțământ."}{" "}
          Dacă AI-ul nu poate deschide linkurile, atașează modelul, sigla și
          captura.
        </p>
        <Button asChild>
          <a download href={asset(example.file)}>
            <Download /> Descarcă modelul
          </a>
        </Button>
      </div>
      <CopyPrompt key={text} text={text} />
    </section>
  );
}

const illustratedCovers = ["daruri", "studiu", "muzica", "carti"];
function CatalogArt({ p }: { p: Project }) {
  // Only validated filename fragments enter the catalog's HTML renderer.
  const { cover, coverImage, preview } = p;
  const special = illustratedCovers.includes(cover || "");
  if (
    !/^[a-z0-9_-]*$/i.test(preview) ||
    !/^[a-z0-9-]*$/i.test(cover || "") ||
    (coverImage && !/^[a-z0-9_-]+\.webp$/i.test(coverImage))
  )
    return null;
  if (!coverImage && !special && !preview)
    return (
      <div className="media-empty">
        <ImageIcon />
        Copertă · 1000 × 500 px
      </div>
    );
  return (
    <>
      <style>{".catalog-art {" + cardStyles + "}"}</style>
      <div
        className="catalog-art"
        dangerouslySetInnerHTML={{
          __html: coverArt({ cover, coverImage, preview }),
        }}
      />
    </>
  );
}

function SitePreview({ p }: { p: Project }) {
  const first = p.mobileScreenshots?.[0];
  const site = sources(p).find((s) => !s.mobile);
  return (
    <div className={"site-sample" + (first ? " has-phone" : "")}>
      <div className="sample-window">
        <div>
          <span>● ● ●</span>
          {site ? new URL(site.url).hostname : "Site web"}
        </div>
        {p.preview ? (
          <img src={asset(p.preview + ".webp")} alt="Captură principală" />
        ) : (
          <div className="media-empty">
            <Monitor />
            Captură desktop
          </div>
        )}
      </div>
      {first && (
        <img className="sample-phone" src={asset(first.file)} alt={first.alt} />
      )}
    </div>
  );
}

type Upload = (
  label: string,
  cb: (i: { file: string; width: number; height: number }) => void,
) => React.ReactNode;
export default function ImagePanels({
  p,
  patch,
  upload,
  editUrl,
}: {
  p: Project;
  patch: (data: Partial<Project>) => void;
  upload: Upload;
  editUrl: (field: string) => void;
}) {
  const appOnly =
    !p.url && !p.platforms.some((x) => x === "Web" || x === "Email");
  const same = !!p.preview && p.coverImage === p.preview + ".webp";
  const illustrated =
    !p.coverImage && illustratedCovers.includes(p.cover || "");
  const screens = p.mobileScreenshots || [];
  return (
    <>
      <div className="cols media-panels">
        <section className="media-panel">
          <h3>
            <LayoutGrid />
            Copertă <small>Catalog · 1000 × 500 px</small>
          </h3>
          <div className="media-frame">
            <CatalogArt p={p} />
          </div>
          <p>
            {p.coverImage
              ? "Apare pe cardul din catalog și la distribuirea linkului."
              : appOnly
                ? "Încarcă o copertă pentru catalog și pagina aplicației."
                : illustrated
                  ? "Cardul are o ilustrație proprie. La distribuire se folosește captura principală."
                  : "Fără copertă, catalogul și linkul distribuit folosesc captura principală."}{" "}
            Păstrează sigla și titlul departe de margini.
          </p>
          <div className="actions">
            {upload(
              p.coverImage ? "Schimbă coperta" : "Încarcă o copertă",
              ({ file }) =>
                patch({
                  coverImage: file,
                  ...(appOnly && (!p.preview || same)
                    ? { preview: file.slice(0, -5) }
                    : {}),
                }),
            )}
            {p.coverImage && (
              <Button
                variant="ghost"
                onClick={() =>
                  patch({
                    coverImage: undefined,
                    cover: p.cover || "misiune",
                    ...(appOnly && same ? { preview: "" } : {}),
                  })
                }
              >
                <X /> Elimină coperta
              </Button>
            )}
          </div>
        </section>
        <section className="media-panel">
          {appOnly ? (
            <>
              <h3>
                <Smartphone />
                Pagina aplicației <small>Copertă integrală</small>
              </h3>
              <div className="media-frame">
                {p.coverImage ? (
                  <img src={asset(p.coverImage)} alt="Copertă integrală" />
                ) : (
                  <div className="media-empty">
                    <Smartphone />
                    Aici va apărea coperta
                  </div>
                )}
              </div>
              <p>
                Aplicația fără site folosește aceeași copertă și pe pagina
                proiectului.
                {screens.length > 0 &&
                  " La apăsare se deschide prima captură mobilă."}
              </p>
              {(!same || !screens.length) && (
                <details>
                  <summary>Imagine pentru promovare</summary>
                  <p>
                    Se folosește doar la promovarea fără capturi mobile.
                    Implicit se preia coperta.
                  </p>
                  {p.preview && (
                    <img
                      className="picture"
                      src={asset(p.preview + ".webp")}
                      alt="Imagine pentru promovare"
                    />
                  )}
                  {upload("Alege o altă imagine", (i) =>
                    patch({ preview: i.file.slice(0, -5) }),
                  )}
                </details>
              )}
              {!p.preview && p.coverImage && (
                <Button
                  onClick={() => patch({ preview: p.coverImage!.slice(0, -5) })}
                >
                  Folosește coperta și pentru promovare
                </Button>
              )}
            </>
          ) : (
            <>
              <h3>
                <Monitor />
                Captură principală <small>Pagina proiectului</small>
              </h3>
              <div className="media-frame">
                <SitePreview p={p} />
              </div>
              <p>
                Apare în fereastra de browser pe pagina proiectului. Încarcă
                partea de sus a site-ului, fără bara de adrese, ideal la 1440 ×
                800 px.
              </p>
              {upload(
                p.preview ? "Schimbă captura" : "Încarcă o captură",
                (i) => patch({ preview: i.file.slice(0, -5) }),
              )}
            </>
          )}
        </section>
      </div>
      <small>
        JPG, PNG sau WebP până la 16 MB. Imaginile se optimizează în browser
        înainte de încărcare.
      </small>
      <CoverAssistant p={p} editUrl={editUrl} />
    </>
  );
}
