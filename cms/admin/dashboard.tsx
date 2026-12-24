import { uiText } from "./locale";
import { useState } from "react";
import {
  ArrowRight,
  Inbox,
  FilePenLine,
  Globe,
  Image,
  Languages,
  Users,
  History,
  CalendarClock,
  Plus,
  RefreshCw,
  CheckCircle2,
  LayoutGrid,
} from "lucide-react";
import { allowed, ready, type State } from "../shared/model";
import { canReview } from "../shared/proposals";
import { paths, projectPath, type Go } from "./routes";
import { Button } from "./ui";

export function Dashboard({
  state,
  go,
  refresh,
}: {
  state: State;
  go: Go;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [more, expand] = useState(false);
  const { me, members, promotion, history } = state;
  const rows = state.rows.filter((r) => !r.deleted);
  const publicRows = rows.filter((r) => r.live);
  const drafts = rows.filter((r) => r.changed);
  const editors = rows.filter((r) => allowed(me, "edit", r));
  const missing = editors.filter(
    (r) =>
      !r.draft.coverImage &&
      !["daruri", "studiu", "muzica", "carti"].includes(r.draft.cover || ""),
  );
  const untranslated = editors.filter(
    ({ draft: p }) => !p.en.summary || !p.en.detail,
  );
  const review = canReview(me);
  const waiting = members.filter((m) => m.expires);
  const expired = waiting.filter((m) => m.expires! < Date.now());
  const stats = [
    {
      label: "Proiecte",
      value: rows.length,
      to: paths.Proiecte,
      icon: LayoutGrid,
    },
    {
      label: uiText("Publicate"),
      value: publicRows.length,
      to: paths.Proiecte + "?filter=published",
      icon: Globe,
    },
    {
      label: uiText("Ciorne"),
      value: drafts.length,
      to: paths.Proiecte + "?filter=drafts",
      icon: FilePenLine,
    },
    ...(review
      ? [
          {
            label: uiText("Propuneri în așteptare"),
            value: state.pendingProposals,
            to: paths.Propuneri,
            icon: Inbox,
          },
        ]
      : []),
  ];
  const deadline = promotion.endsAt ? Date.parse(promotion.endsAt) : Infinity;
  const requests = members.filter(
    (m) =>
      m.recoveryRequested && (m.role !== "root" || me.email === me.ownerEmail),
  );
  const tasks = [
    ...(me.root && requests.length
      ? [
          {
            title: uiText("Cereri de recuperare"),
            hint: "Verifică identitatea membrilor · " + requests.length,
            icon: Users,
            to: paths.Echipă,
          },
        ]
      : []),
    ...(!state.edition.bridge &&
    !state.backupExpires &&
    !(state.local && me.email === me.ownerEmail)
      ? [
          {
            title: uiText("Salvează un cod de recuperare"),
            hint: uiText("Pentru acces la cont dacă uiți parola"),
            icon: CheckCircle2,
            to: paths["Contul meu"],
          },
        ]
      : []),
    ...(review && state.pendingProposals
      ? [
          {
            title: uiText("Verifică propunerile"),
            hint: "Cereri în așteptare · " + state.pendingProposals,
            icon: Inbox,
            to: paths.Propuneri,
          },
        ]
      : []),
    ...(allowed(me, "settings") &&
    promotion.enabled &&
    deadline < Date.now() + 3 * 86400000
      ? [
          {
            title:
              deadline < Date.now()
                ? "Promovarea s-a încheiat"
                : "Promovarea expiră în curând",
            hint: "Alege perioada sau proiectul următor",
            icon: CalendarClock,
            to: paths.Catalog,
          },
        ]
      : []),
    ...(me.root && expired.length
      ? [
          {
            title: uiText("Verifică invitațiile expirate"),
            hint: "Invitații de reînnoit · " + expired.length,
            icon: Users,
            to: paths.Echipă,
          },
        ]
      : []),
    ...drafts
      .filter((r) => allowed(me, "edit", r) || allowed(me, "publish", r))
      .map((r) => {
        const issue = ready(r.draft);
        const tab =
          !r.draft.summary || !r.draft.detail
            ? "Conținut"
            : !r.draft.preview || (!r.draft.url && !r.draft.coverImage)
              ? "Imagini"
              : "Prezentare";
        return {
          title: r.draft.title,
          hint:
            issue ||
            (allowed(me, "publish", r)
              ? "Verifică ciorna înainte de publicare"
              : "Continuă editarea ciornei"),
          icon: FilePenLine,
          to: allowed(me, "edit", r)
            ? projectPath(r.id, tab)
            : paths.Proiecte + "?filter=drafts",
        };
      }),
  ];
  const suggestions = [
    ...missing
      .filter((r) => !r.changed)
      .map((r) => ({
        title: r.draft.title,
        hint: "Adaugă o copertă personalizată · opțional",
        icon: Image,
        to: projectPath(r.id, "Imagini"),
      })),
    ...untranslated
      .filter((r) => state.edition.lang !== "en" && !r.changed)
      .map((r) => ({
        title: r.draft.title,
        hint: "Completează traducerea în engleză",
        icon: Languages,
        to: projectPath(r.id, "Conținut") + "?lang=en",
      })),
  ];
  return (
    <div className="overview">
      <div className="bar">
        <div>
          <h1>{uiText("Prezentare generală")}</h1>
          <p>
            {me.name} ·{" "}
            {me.scope === "all"
              ? uiText("Toate proiectele")
              : me.scope === "own"
                ? uiText("Proiectele proprii")
                : uiText("Proiectele alocate")}
          </p>
        </div>
        <div className="actions">
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              fail("");
              try {
                await refresh();
              } catch (e) {
                fail((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw />
            {busy ? uiText("Se încarcă…") : uiText("Actualizează")}
          </Button>
          {allowed(me, "create") && (
            <Button variant="primary" onClick={() => go(projectPath(""))}>
              <Plus /> {uiText("Proiect nou")}
            </Button>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="stats">
        {stats.map(({ icon: Icon, label, value, to }) => (
          <button
            type="button"
            className="panel"
            key={label}
            onClick={() => go(to)}
          >
            <Icon />
            <strong>{value}</strong>
            <span>{uiText(label)}</span>
            <ArrowRight />
          </button>
        ))}
      </div>
      <div className="overview-columns">
        <section className="panel">
          <div className="bar">
            <h2>{uiText("De făcut")}</h2>
            <span className="chip">{tasks.length}</span>
          </div>
          {tasks.length ? (
            tasks
              .slice(0, more ? undefined : 5)
              .map(({ title, hint, icon: Icon, to }, i) => (
                <button
                  type="button"
                  className="task"
                  key={i}
                  onClick={() => go(to)}
                >
                  <Icon />
                  <span>
                    <strong>{title}</strong>
                    <small>{hint}</small>
                  </span>
                  <ArrowRight />
                </button>
              ))
          ) : (
            <div className="all-done">
              <CheckCircle2 />
              <p>{uiText("Nu ai sarcini în așteptare.")}</p>
              <Button onClick={() => go(paths.Proiecte)}>
                {uiText("Vezi proiectele")}
              </Button>
            </div>
          )}
          {tasks.length > 5 && (
            <Button variant="ghost" onClick={() => expand(!more)}>
              {more ? "Restrânge" : "Vezi toate sarcinile"}
            </Button>
          )}
          {suggestions.length > 0 && (
            <details className="suggestions">
              <summary>Îmbunătățiri opționale · {suggestions.length}</summary>
              <p>Aceste recomandări nu blochează publicarea.</p>
              {suggestions.map(({ title, hint, icon: Icon, to }) => (
                <button
                  type="button"
                  className="task"
                  key={to}
                  onClick={() => go(to)}
                >
                  <Icon />
                  <span>
                    <strong>{title}</strong>
                    <small>{hint}</small>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </details>
          )}
        </section>
        <div className="stack">
          {me.root && (
            <button
              className="panel task team-shortcut"
              onClick={() => go(paths.Echipă)}
            >
              <Users />
              <span>
                <strong>{uiText("Echipă și roluri")}</strong>
                <small>
                  {uiText("Invitații neactivate ·")} {waiting.length}
                </small>
              </span>
              <ArrowRight />
            </button>
          )}
          <section className="panel recent">
            <h3>{uiText("Activitate recentă")}</h3>
            {history.slice(0, 4).map((h) => (
              <p key={h.seq}>
                {h.action}
                {h.project &&
                  !h.action.includes(
                    rows.find((r) => r.id === h.project)?.draft.title ?? "",
                  ) &&
                  " · " + rows.find((r) => r.id === h.project)?.draft.title}
                <small>
                  {new Date(h.created.replace(" ", "T") + "Z").toLocaleString(
                    "ro-RO",
                    { dateStyle: "medium", timeStyle: "short" },
                  )}
                </small>
              </p>
            ))}
            {!history.length && (
              <p>{uiText("Nu există activitate recentă.")}</p>
            )}
            <Button variant="ghost" onClick={() => go(paths.Activitate)}>
              <History />
              {uiText("Vezi istoricul")}
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
}
