import { uiText } from "./locale";
import { site } from "./base";
import { paths, type Go } from "./routes";
import { analyzeLinks, linkNames, recognize } from "../shared/links.js";
import { useEffect, useState } from "react";
import {
  Inbox,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
  Globe,
  Smartphone,
} from "lucide-react";
import { platform, type Proposal } from "../shared/proposals";
import type { State, Row } from "../shared/model";
import { api, Button, Modal, type Run } from "./ui";
import { useConfirm } from "./confirm";

const tabs = {
  pending: uiText("În așteptare"),
  accepted: uiText("Acceptate"),
  rejected: uiText("Respinse"),
};
const date = (v: string) =>
  new Date(v.replace(" ", "T") + "Z").toLocaleString("ro-RO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const kind = (p: Proposal) =>
  p.data.kind === "submit" ? uiText("Proiect propriu") : uiText("Recomandare");
export function Proposals({
  proposalId,
  go,
  state,
  run,
  edit,
  updateCount,
}: {
  proposalId?: string;
  go: Go;
  state: State;
  run: Run;
  edit: (row: Row) => void;
  updateCount: (count: number) => void;
}) {
  const [status, filter] = useState<Proposal["status"]>("pending");
  const [offset, move] = useState(0),
    [refresh, reload] = useState(0);
  const [selected, select] = useState<Proposal>(),
    [category, choose] = useState("");
  const [page, setPage] = useState<{ items: Proposal[]; more: boolean }>(),
    [error, fail] = useState("");
  const ask = useConfirm();
  useEffect(() => {
    let active = true;
    setPage(undefined);
    fail("");
    api("proposals?status=" + status + "&offset=" + offset)
      .then((data) => {
        if (!active) return;
        updateCount(data.pending);
        if (!data.items.length && offset > 0) move(offset - 20);
        else setPage(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [status, offset, refresh, state.revision]);
  useEffect(() => {
    const id = proposalId;
    select(undefined);
    choose("");
    if (!id || !/^[1-9]\d*$/.test(id)) return;
    let active = true;
    api("proposals?id=" + id)
      .then(({ item }) => {
        if (!active) return;

        filter(item.status);
        select(item);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [proposalId]);
  const draft = state.rows.find((row) => row.id === selected?.project);
  const similar =
    selected?.status === "pending"
      ? state.rows.find(
          (row) =>
            row.draft.title.toLowerCase() ===
              selected.data.title.toLowerCase() ||
            [
              row.draft.url,
              row.draft.stores?.Android,
              row.draft.stores?.iOS,
            ].some(
              (link) =>
                link &&
                selected.data.links.some(
                  (s) =>
                    recognize(s)?.site === recognize(link)?.site &&
                    (platform(s) === "Web" || s === new URL(link).href),
                ),
            ),
        )
      : undefined;
  function decide(p: Proposal, accept: boolean) {
    ask({
      kind: accept ? "accept" : "reject",
      title: accept ? "Accepți propunerea?" : "Respingi propunerea?",
      description: accept ? (
        <>
          Pentru <strong>„{p.data.title}”</strong> se va crea o ciornă. Poți
          verifica informațiile și adăuga imagini înainte de publicare.
        </>
      ) : (
        <>
          Propunerea <strong>„{p.data.title}”</strong> va fi mutată în lista
          „Respinse”. Nu se va crea un proiect.
        </>
      ),
      label: accept ? "Acceptă și editează" : "Respinge",
      onConfirm: async () => {
        await run(
          accept ? "acceptProposal" : "rejectProposal",
          { id: p.id, category },
          accept ? "Propunere acceptată · ciornă creată" : "Propunere respinsă",
        );
        if (!accept) go(paths.Propuneri, true);
      },
    });
  }
  return (
    <>
      <div className="bar">
        <div>
          <h1>{uiText("Propuneri")}</h1>
          <p>
            {uiText(
              "Verifică recomandările și proiectele înscrise în catalog.",
            )}
          </p>
        </div>
        <div className="actions">
          <Button
            variant="ghost"
            title="Reîncarcă propunerile"
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw /> Reîncarcă
          </Button>
          <Button asChild>
            <a
              href={site("/propune/")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Formular public <ArrowUpRight />
            </a>
          </Button>
        </div>
      </div>
      <div className="tabs review-tabs">
        {(Object.keys(tabs) as Proposal["status"][]).map((key) => (
          <button
            key={key}
            aria-current={status === key}
            onClick={() => {
              filter(key);
              move(0);
            }}
          >
            {tabs[key]}
            {key === "pending" && <span>{state.pendingProposals}</span>}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !page ? (
        <p>Se încarcă propunerile…</p>
      ) : page.items.length ? (
        <>
          <div className="list reviews">
            {page.items.map((p) => (
              <button
                key={p.id}
                className="review-row"
                onClick={() => {
                  go(paths.Propuneri + p.id + "/");
                }}
              >
                <span className="avatar">
                  {p.data.links.some((link) => platform(link) === "Web") ? (
                    <Globe />
                  ) : (
                    <Smartphone />
                  )}
                </span>
                <span>
                  <strong>{p.data.title}</strong>
                  <small>{new URL(p.data.links[0]).hostname}</small>
                </span>
                <span className="review-meta">
                  <span>{kind(p)}</span>
                  <small>{date(p.created)}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
          {(offset > 0 || page.more) && (
            <div className="actions">
              <Button disabled={!offset} onClick={() => move(offset - 20)}>
                <ChevronLeft /> {uiText("Înapoi")}
              </Button>
              Pagina {offset / 20 + 1}
              <Button disabled={!page.more} onClick={() => move(offset + 20)}>
                Înainte <ChevronRight />
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="panel review-empty">
          <Inbox />
          <h2>
            {status === "pending"
              ? "Nu ai propuneri de verificat"
              : "Nicio propunere în această listă"}
          </h2>
          <p>
            {status === "pending"
              ? "Noile propuneri trimise prin formularul public vor apărea aici."
              : ""}
          </p>
        </div>
      )}
      {selected && (
        <Modal
          title={status === "pending" ? "Revizuiește propunerea" : tabs[status]}
          close={() => go(paths.Propuneri, true)}
        >
          <div className="stack review-detail">
            <div>
              <small>
                {kind(selected)} · {date(selected.created)}
              </small>
              <h2>{selected.data.title}</h2>
            </div>
            <p>{selected.data.description}</p>
            <div className="review-links">
              {selected.data.links.map((link, i) => (
                <a
                  key={link}
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                >
                  <strong>
                    {analyzeLinks(selected.data.links)[i].primary
                      ? "Site principal"
                      : linkNames[recognize(link)?.type || "Web"]}{" "}
                    <ArrowUpRight />
                  </strong>
                  <span>{link}</span>
                </a>
              ))}
            </div>
            {selected.data.email && (
              <div>
                <small>{uiText("Contact privat")}</small>
                {selected.data.email}
              </div>
            )}
            {selected.status === "pending" ? (
              <>
                {similar && (
                  <p className="recap">
                    Verifică dacă este un duplicat. Există deja proiectul „
                    {similar.draft.title}”{similar.deleted ? " în Coș" : ""}.
                  </p>
                )}
                <label>
                  Categorie
                  <select
                    value={category}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">
                      {uiText("Alege categoria proiectului")}
                    </option>
                    {state.categories.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Acceptarea deschide o ciornă cu datele proiectului. Publicarea
                  se face separat.
                </small>
                <div className="bar">
                  <Button
                    variant="danger"
                    onClick={() => decide(selected, false)}
                  >
                    <X /> Respinge
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!category}
                    onClick={() => decide(selected, true)}
                  >
                    <Check /> Acceptă
                  </Button>
                </div>
              </>
            ) : (
              <>
                <small>
                  {selected.reviewer} ·{" "}
                  {selected.reviewed && date(selected.reviewed)}
                </small>
                {draft &&
                  (draft.deleted ? (
                    <p>Proiectul este în Coș.</p>
                  ) : (
                    <Button variant="primary" onClick={() => edit(draft)}>
                      {uiText("Deschide proiectul")} <ChevronRight />
                    </Button>
                  ))}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
