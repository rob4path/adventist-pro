import { languages, type Language } from "../shared/countries";
import { useState, useRef } from "react";
import { Copy, ClipboardPaste, ArrowRight, Check } from "lucide-react";
import { Button, Modal } from "./ui";
import {
  translationFields,
  makePrompt,
  readTranslation,
  applyTranslation,
  type Locale,
} from "./translation";
import type { Project } from "../shared/model";

export function Translator({
  primary,
  p,
  apply,
  close,
}: {
  primary: Language;
  p: Project;
  apply: (draft: Project, lang: Locale) => void;
  close: () => void;
}) {
  const [target, setTarget] = useState<Locale>(
    translationFields(p, "en").length ? "en" : "ro",
  );
  const [all, include] = useState(false),
    [reply, paste] = useState(""),
    [note, tell] = useState(""),
    [error, fail] = useState("");
  const [preview, review] = useState<ReturnType<typeof readTranslation>>([]),
    [picked, choose] = useState<string[]>([]);
  const fields = translationFields(p, target),
    missing = fields.filter((f) => !f.current);
  const selected = all ? fields : missing;
  const prompt = makePrompt(p.title, target, selected, languages[primary]);
  const promptBox = useRef<HTMLTextAreaElement>(null),
    response = useRef<HTMLTextAreaElement>(null);
  const reset = () => {
    paste("");
    review([]);
    tell("");
    fail("");
  };
  function verify() {
    fail("");
    tell("");
    try {
      const changes = readTranslation(reply, selected);
      if (!changes.length)
        throw Error("Traducerile primite coincid cu textele existente.");
      response.current?.closest("dialog")?.scrollTo(0, 0);
      review(changes);
      choose(changes.filter((c) => !c.current).map((c) => c.key));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <Modal title="Traducere cu AI" close={close}>
      <div className="translator stack">
        {!preview.length ? (
          <>
            <label>
              Direcția traducerii
              <select
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value as Locale);
                  include(false);
                  reset();
                }}
              >
                <option value="en">{languages[primary]} → English</option>
                <option value="ro">English → {languages[primary]}</option>
              </select>
            </label>
            {!fields.length ? (
              <p>
                Adaugă întâi texte în limba sursă sau schimbă direcția
                traducerii.
              </p>
            ) : (
              <>
                <div className="translate-scope">
                  <strong>
                    {missing.length} din {fields.length} câmpuri fără traducere
                  </strong>
                  {fields.length > missing.length && (
                    <label className="choice">
                      <input
                        type="checkbox"
                        checked={all}
                        onChange={(e) => {
                          include(e.target.checked);
                          reset();
                        }}
                      />
                      Include și textele deja traduse
                    </label>
                  )}
                </div>
                {!!selected.length && (
                  <>
                    <div className="stack">
                      <h3>1. Copiază cererea în aplicația AI</h3>
                      <p>
                        Include numele proiectului și textele selectate din
                        toate filele. Verifică datele înainte de a le trimite.
                        CMS-ul nu trimite nimic automat.
                      </p>
                      <details>
                        <summary>
                          Vezi cererea · {selected.length}{" "}
                          {selected.length === 1 ? "câmp" : "câmpuri"}
                        </summary>
                        <textarea
                          ref={promptBox}
                          aria-label="Cerere pentru AI"
                          readOnly
                          value={prompt}
                          onFocus={(e) => e.target.select()}
                        />
                      </details>
                      <Button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(prompt);
                            tell("Cerere copiată. Lipește-o în aplicația AI.");
                          } catch {
                            const box = promptBox.current!;
                            box.closest("details")!.open = true;
                            box.focus();
                            box.select();
                            tell("Copiază manual textul selectat.");
                          }
                        }}
                      >
                        <Copy />
                        Copiază cererea
                      </Button>
                      {note && <small aria-live="polite">{note}</small>}
                    </div>
                    <div className="stack">
                      <h3>2. Lipește răspunsul AI</h3>
                      <textarea
                        aria-label="Răspuns AI"
                        placeholder="Lipește aici răspunsul complet…"
                        ref={response}
                        value={reply}
                        onChange={(e) => {
                          paste(e.target.value);
                          fail("");
                        }}
                        spellCheck={false}
                      />
                      {error && <p role="alert">{error}</p>}
                      <div className="actions">
                        <Button
                          onClick={async () => {
                            try {
                              const text = await navigator.clipboard.readText();
                              if (!text) throw Error();
                              paste(text);
                              fail("");
                            } catch {
                              response.current?.focus();
                              fail(
                                "Lipește manual răspunsul în caseta de mai sus.",
                              );
                            }
                          }}
                        >
                          <ClipboardPaste />
                          Lipește
                        </Button>
                        <Button
                          variant="primary"
                          disabled={!reply.trim()}
                          onClick={verify}
                        >
                          Verifică traducerea <ArrowRight />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <div>
              <h3>
                3. Verifică traducerea ·{" "}
                {(target === "ro" ? primary : target).toUpperCase()}
              </h3>
              <p>
                Alege textele de aplicat. Traducerile existente sunt protejate
                implicit. Câmpurile omise rămân neschimbate.
              </p>
            </div>
            {preview.length > 1 && (
              <label className="choice">
                <input
                  type="checkbox"
                  checked={picked.length === preview.length}
                  onChange={(e) =>
                    choose(e.target.checked ? preview.map((c) => c.key) : [])
                  }
                />
                Selectează toate modificările ({preview.length})
              </label>
            )}
            {preview.map((c) => (
              <div className="translation-change" key={c.key}>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={picked.includes(c.key)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...picked, c.key]
                          : picked.filter((k) => k !== c.key),
                      )
                    }
                  />
                  {c.label}
                </label>
                <small>Original</small>
                <p>{c.source}</p>
                {c.current && (
                  <>
                    <small>Traducere existentă</small>
                    <p>{c.current}</p>
                  </>
                )}
                <small>Traducere propusă</small>
                <p>{c.value}</p>
              </div>
            ))}
            <div className="translation-apply">
              <small>Verifică în editor, apoi salvează ciorna.</small>
              <div className="actions">
                <Button onClick={() => review([])}>Înapoi</Button>
                <Button
                  disabled={!picked.length}
                  variant="primary"
                  onClick={() =>
                    apply(
                      applyTranslation(
                        p,
                        preview.filter((c) => picked.includes(c.key)),
                      ),
                      target,
                    )
                  }
                >
                  <Check />
                  Aplică în editor ({picked.length})
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
