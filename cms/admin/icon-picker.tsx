import { site } from "./base";
import { useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Search,
} from "lucide-react";
import { api, Button, Modal } from "./ui";
import { icons, glyph } from "../shared/model";
import lucide from "../shared/lucide.json";

const terms: Record<string, string> = {
  grid: "Grilă aplicații",
  globe: "Glob internet",
  link: "Legătură",
  heart: "Inimă dragoste",
  music: "Muzică note cântări",
  book: "Carte Biblie studiu",
  radio: "Radio emisiuni",
  library: "Bibliotecă cărți",
  people: "Oameni comunitate",
  church: "Biserică credință",
  mail: "Poștă e-mail",
  bookmark: "Semn de carte",
  star: "Stea favorite",
  "book-open": "Carte deschisă Biblie",
  headphones: "Căști podcast audio",
  "graduation-cap": "Educație școală",
  cross: "Cruce",
  "hand-heart": "Ajutor voluntariat",
  gift: "Cadou daruri",
  sun: "Soare lumină",
  camera: "Fotografie aparat",
  video: "Film video",
  mic: "Microfon podcast",
  tv: "Televiziune",
  play: "Redare media",
  megaphone: "Anunțuri",
  "file-text": "Document text",
  lightbulb: "Idei bec",
  "map-pin": "Hartă locație",
  "calendar-days": "Calendar evenimente",
  clock: "Ceas timp",
  flag: "Steag",
  leaf: "Frunză natură",
  "tree-pine": "Brad copac",
  puzzle: "Jocuri copii",
  "pen-tool": "Scris desen",
  handshake: "Colaborare",
  earth: "Pământ misiune lume",
  "message-circle": "Mesaje conversație",
  laptop: "Calculator",
  smartphone: "Telefon mobil",
  download: "Descărcare",
  house: "Acasă casă",
  sparkles: "Scântei",
  "heart-pulse": "Sănătate",
  users: "Grup tineri",
  bell: "Clopoțel notificări",
  newspaper: "Știri presă",
};
const originals = new Set<string>(icons);
const choices = [
  ...new Set([
    ...icons,
    ...Object.keys(terms)
      .filter((k) => !originals.has(k))
      .filter((k) => lucide.includes(k))
      .map((k) => "lucide:" + k),
    ...lucide.map((k) => "lucide:" + k),
  ]),
];
const clean = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/-/g, " ");
const label = (key: string) => {
  const name = key.replace(/^lucide:/, "");
  return terms[name] ? terms[name] + " · " + name : name.replaceAll("-", " ");
};
const entries = choices.map((key) => ({
  key,
  title: label(key),
  search: clean(label(key)),
}));
const emojis =
  "📖 🙏 🕊️ ✝️ 💚 🎵 📻 🎙️ 🌍 ⛪ 🎁 🌱 💡 🎓 ⭐ 🏠 🤝 🔔 📚 🧭 🌅 🫶 ✨ ❤️".split(
    " ",
  );
const tabs = ["Pictograme", "Emoji", "Imagine"];

function SymbolPreview({ value }: { value: string }) {
  if (value.startsWith("upload-"))
    return (
      <img
        alt=""
        className="symbol-art"
        src={site("/assets/projects/") + value}
      />
    );
  if (value.startsWith("glyph:"))
    return (
      <span aria-hidden="true" className="symbol-art">
        {value.slice(6)}
      </span>
    );
  const name = value.replace(/^lucide:/, "");
  const sheet = originals.has(value) ? "original" : name[0];
  return (
    <svg
      className="symbol-art"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <use href={"/assets/symbols/" + sheet + ".svg#" + name} />
    </svg>
  );
}

async function upload(file: File) {
  if (
    ![
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/svg+xml",
      "image/gif",
    ].includes(file.type) ||
    file.size > 8_000_000
  )
    throw Error(
      "Alege o imagine PNG, JPG, WebP, GIF sau SVG de cel mult 8 MB.",
    );
  // Decode as an image only. Never insert an uploaded SVG into the document.
  const image = new Image();
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  try {
    image.src = url;
    await image.decode();
    const scale = 128 / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    canvas
      .getContext("2d")!
      .drawImage(image, (128 - w) / 2, (128 - h) / 2, w, h);
  } catch {
    throw Error("Imaginea nu a putut fi citită. Încearcă alt fișier.");
  } finally {
    URL.revokeObjectURL(url);
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob || blob.type !== "image/png")
    throw Error("Imaginea nu a putut fi convertită în PNG.");
  return (await api("uploadIcon", blob)).file as string;
}

type PickerProps = {
  value: string;
  name: string;
  disabled: boolean;
  onChange: (value: string) => void;
};
export function IconPicker({ value, name, disabled, onChange }: PickerProps) {
  const [open, show] = useState(false);
  return (
    <div className="symbol-field">
      <span>Simbol</span>
      <Button
        className="symbol-trigger"
        title="Schimbă pictograma"
        aria-label={"Pictogramă pentru " + (name || "categoria nouă")}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => show(true)}
      >
        <SymbolPreview value={value} />
        <ChevronDown />
      </Button>
      {open &&
        createPortal(
          <PickerDialog
            value={value}
            close={() => show(false)}
            choose={(next) => {
              onChange(next);
              show(false);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

function PickerDialog({
  value,
  close,
  choose,
}: {
  value: string;
  close: () => void;
  choose: (next: string) => void;
}) {
  const [size] = useState(() =>
    window.matchMedia("(max-width: 560px)").matches ? 30 : 48,
  );
  const [tab, setTab] = useState(0),
    [query, search] = useState(""),
    [page, move] = useState(0);
  const [custom, type] = useState(
    value.startsWith("glyph:") ? value.slice(6) : "",
  );
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const words = clean(query).trim().split(/\s+/);
  const hits = entries.filter((item) =>
    words.every((word) => item.search.includes(word)),
  );
  const pages = Math.ceil(hits.length / size);
  const valid = !!custom && glyph.safeParse(custom).success;
  async function pick(file?: File) {
    if (!file || busy) return;
    wait(true);
    fail("");
    try {
      choose(await upload(file));
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Modal
      title="Alege pictograma"
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="symbol-picker stack">
        <div className="tabs">
          {tabs.map((t, i) => (
            <button
              type="button"
              key={t}
              aria-current={tab === i}
              disabled={busy}
              onClick={() => setTab(i)}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 0 && (
          <>
            <label className="search">
              <Search />
              <input
                type="search"
                aria-label="Caută pictograme"
                placeholder="Caută după nume…"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  move(0);
                }}
              />
            </label>
            {hits.length ? (
              <>
                <div className="symbol-grid" key={page + ":" + query}>
                  {hits
                    .slice(page * size, (page + 1) * size)
                    .map(({ key, title }) => (
                      <Button
                        key={key}
                        variant="ghost"
                        title={title}
                        aria-label={title}
                        aria-pressed={key === value}
                        onClick={() => choose(key)}
                      >
                        <SymbolPreview value={key} />
                      </Button>
                    ))}
                </div>
                <div className="bar">
                  <small aria-live="polite">
                    {hits.length.toLocaleString("ro-RO")}{" "}
                    {hits.length === 1 ? "pictogramă" : "pictograme"}
                  </small>
                  {pages > 1 && (
                    <div className="actions">
                      <Button
                        variant="ghost"
                        aria-label="Pagina anterioară"
                        disabled={!page}
                        onClick={() => move(page - 1)}
                      >
                        <ChevronLeft />
                      </Button>
                      <small>
                        {page + 1} / {pages}
                      </small>
                      <Button
                        variant="ghost"
                        aria-label="Pagina următoare"
                        disabled={page + 1 === pages}
                        onClick={() => move(page + 1)}
                      >
                        <ChevronRight />
                      </Button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p>
                Nicio pictogramă găsită. Încearcă alt cuvânt sau încarcă o
                imagine.
              </p>
            )}
          </>
        )}
        {tab === 1 && (
          <>
            <div className="symbol-grid">
              {emojis.map((e) => (
                <Button
                  key={e}
                  variant="ghost"
                  aria-label={e}
                  aria-pressed={value === "glyph:" + e}
                  onClick={() => choose("glyph:" + e)}
                >
                  <SymbolPreview value={"glyph:" + e} />
                </Button>
              ))}
            </div>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) choose("glyph:" + custom);
              }}
            >
              <label>
                Emoji sau simbol propriu
                <input
                  maxLength={32}
                  placeholder="Lipește un simbol aici"
                  value={custom}
                  onChange={(e) => type(e.target.value.trim())}
                />
              </label>
              {custom && !valid && (
                <small>Introdu un singur emoji, o literă sau un simbol.</small>
              )}
              <Button type="submit" variant="primary" disabled={!valid}>
                {valid && <SymbolPreview value={"glyph:" + custom} />} Folosește
                simbolul
              </Button>
            </form>
          </>
        )}
        {tab === 2 && (
          <>
            <label className="upload symbol-upload">
              <ImagePlus />
              {busy ? "Se încarcă…" : "Alege o imagine"}
              <input
                type="file"
                disabled={busy}
                accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif"
                onChange={(e) => {
                  void pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <small>
              PNG, JPG, WebP, SVG sau GIF · maximum 8 MB. Imaginea devine o
              pictogramă statică de 128 × 128 px.
            </small>
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
