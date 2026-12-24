import { uiText } from "./locale";
import { site, currentPath } from "./base";
import { Globe2, Palette, LibraryBig } from "lucide-react";
import { paths, projectPath, filters, useRoute } from "./routes";
import { Dashboard } from "./dashboard";
import { Account } from "./account";
import { Gauge, UserRound, Menu } from "lucide-react";
import { canReview } from "../shared/proposals";
import { Login } from "./login";
import "./ripple";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Search,
  Plus,
  Users,
  LayoutGrid,
  Inbox,
  SlidersHorizontal,
  ExternalLink,
  GripVertical,
  Pencil,
  Trash2,
  Undo2,
  History,
  Sun,
  Moon,
  ArrowUpRight,
  Archive,
  LogOut,
  Check,
  Star,
} from "lucide-react";
import { allowed, type Row, type State } from "../shared/model";
import { api, Button, Modal, type Run } from "./ui";
import { ConfirmationProvider, discardChanges, useConfirm } from "./confirm";
import "./styles.css";
const International = React.lazy(() => import("./international"));
const Team = React.lazy(() =>
  import("./manage").then((m) => ({ default: m.Team })),
);
const Settings = React.lazy(() =>
  import("./manage").then((m) => ({ default: m.Settings })),
);
const Editor = React.lazy(() =>
  import("./editor").then((m) => ({ default: m.Editor })),
);
const Proposals = React.lazy(() =>
  import("./proposals").then((m) => ({ default: m.Proposals })),
);
type ProjectAction = "publish" | "withdraw" | "delete" | "restore";
type ItemProps = {
  state: State;
  row: Row;
  drag: boolean;
  open: () => void;
  action: (cmd: ProjectAction) => void;
};
function Item({ state, row, drag, open, action }: ItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id, disabled: !drag });
  const p = row.draft,
    me = state.me;
  const image = p.coverImage || (p.preview ? p.preview + ".webp" : "");
  return (
    <div
      ref={setNodeRef}
      className={"item " + (isDragging ? "dragging" : "")}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {drag && (
        <button
          {...attributes}
          {...listeners}
          aria-label={"Mută " + p.title}
          className="handle"
        >
          <GripVertical />
        </button>
      )}
      <button
        className="info"
        disabled={row.deleted || !allowed(me, "edit", row)}
        onClick={open}
      >
        {image ? (
          <img alt="" src={site("/assets/projects/") + image} />
        ) : (
          <span className="blank">
            <LayoutGrid />
          </span>
        )}
        <div>
          <strong>
            {p.title}
            {state.promotion.enabled && state.promotion.projectId === p.id && (
              <Star className="star" />
            )}
          </strong>
          <small>{p.domain || p.platforms.join(" · ")}</small>
        </div>
      </button>
      <div className="groupName">
        {state.categories.find((c) => c.id === p.categories[0])?.name}
      </div>
      <span className={"badge " + (row.live ? "live" : "draft")}>
        {row.deleted
          ? uiText("În coș")
          : row.live
            ? row.changed
              ? uiText("Publicat + ciornă")
              : uiText("Publicat")
            : uiText("Ciornă")}
      </span>
      <div className="actions">
        {row.live && (
          <Button variant="ghost" title={uiText("Vezi pagina publică")} asChild>
            <a
              href={site("/proiecte/") + p.id + "/"}
              target="_blank"
              rel="noreferrer"
            >
              <ArrowUpRight />
            </a>
          </Button>
        )}
        {!row.deleted && allowed(me, "edit", row) && (
          <Button variant="ghost" title={"Editează " + p.title} onClick={open}>
            <Pencil />
          </Button>
        )}
        {!row.deleted &&
          row.changed &&
          !allowed(me, "edit", row) &&
          allowed(me, "publish", row) && (
            <Button
              title={uiText("Publică această ciornă")}
              onClick={() => action("publish")}
            >
              <Check />
            </Button>
          )}
        {row.live && allowed(me, "publish", row) && (
          <Button
            variant="ghost"
            title={uiText("Arhivează în Ciorne")}
            data-action="archive"
            onClick={() => action("withdraw")}
          >
            <Archive />
          </Button>
        )}
        {allowed(me, "delete", row) &&
          (row.deleted ? (
            <Button onClick={() => action("restore")}>
              <Undo2 /> Restaurează
            </Button>
          ) : (
            <Button
              variant="ghost"
              title="Mută în coș"
              data-action="delete"
              onClick={() => action("delete")}
            >
              <Trash2 />
            </Button>
          ))}
      </div>
    </div>
  );
}
function App() {
  const ask = useConfirm();
  const [state, set] = useState<State>(),
    [menuOpen, toggleMenu] = useState(false),
    [query, search] = useState(""),
    [editorDirty, setEditorDirty] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [light, theme] = useState(localStorage.getItem("cms-theme") === "light");
  const { section, id, tab, lang, proposal, filter, go } =
    useRoute(editorDirty);
  useEffect(() => {
    fail("");
    toggleMenu(false);
    setEditorDirty(false);
  }, [section, id]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 871px)");
    const close = () => toggleMenu(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    localStorage.setItem("cms-theme", light ? "light" : "dark");
  }, [light]);
  const [authenticate, login] = useState(false);
  const [ticket] = useState(() =>
    location.hash.startsWith("#invite=") ? location.hash.slice(8) : "",
  );
  useEffect(() => {
    // Opening a link on the same admin page may change only the fragment.
    const onHashChange = () => {
      if (
        ticket ||
        location.hash.startsWith("#invite=") ||
        location.hash.startsWith("#reset=") ||
        location.hash === "#login"
      )
        location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [ticket]);
  useEffect(() => {
    if (
      ticket ||
      location.hash === "#login" ||
      currentPath().startsWith("/admin/recover") ||
      location.hash.startsWith("#reset=")
    ) {
      login(true);
      return;
    }
    api("state")
      .then(set)
      .catch((e) => {
        if (e.status === 401 || e.status === 403) login(true);
        else fail(e.message);
      });
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(t);
    }
  }, [notice]);
  if (authenticate) return <Login token={ticket} />;
  if (!state)
    return (
      <div className="loading">
        {error || "Se încarcă proiectele…"}
        {error && (
          <div className="stack panel">
            <p>
              Dacă ai primit o invitație, deschide linkul pe care l-ai primit
              după autentificare.
            </p>
            <Button onClick={() => location.reload()}>Reîncearcă</Button>
          </div>
        )}
      </div>
    );
  const me = state.me;
  const run: Run = async (cmd, data, success) => {
    const result = await api(cmd, { ...data, revision: state.revision });
    if (success) {
      const fresh: State = await api("state");
      set(fresh);
      if (cmd === "acceptProposal") {
        go(projectPath(result.project), true);
      }
      notify(success);
      fail("");
    }
    return result;
  };
  const list = state.rows.filter((x) => !x.deleted);
  const tabs = [
    "Toate",
    "Publicate",
    "Ciorne",
    ...(allowed(me, "delete") ? ["Coș"] : []),
  ];
  const matches = (r: Row, f: string) =>
    r.deleted
      ? f === "Coș"
      : f === "Toate" ||
        (f === "Publicate" && r.live) ||
        (f === "Ciorne" && r.changed);
  const rows = state.rows.filter(
    (r) =>
      matches(r, filter) &&
      [r.draft.title, r.id, r.draft.domain]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const drag = allowed(me, "sort") && filter === "Toate" && !query;
  const menu = [
    ["Prezentare generală", Gauge],
    ["Proiecte", LayoutGrid],
    ...(allowed(me, "settings")
      ? [["Catalog", SlidersHorizontal] as const]
      : []),
    ...(canReview(me) ? [["Propuneri", Inbox] as const] : []),
    ...(me.root ? [["Echipă", Users] as const] : []),
    ...(allowed(me, "create") ? [["Bibliotecă", LibraryBig] as const] : []),
    ...(me.root ? [["Identitate", Palette] as const] : []),
    ...(state.edition.platform ? [["Țări", Globe2] as const] : []),
    ["Activitate", History],
    ["Contul meu", UserRound],
  ] as const;
  const edit =
    id === undefined
      ? undefined
      : id === ""
        ? "new"
        : list.find((r) => r.id === id);
  const denied =
    !menu.some(([name]) => name === section) ||
    (id !== undefined &&
      (!edit ||
        (edit === "new"
          ? !allowed(me, "create")
          : !allowed(me, "edit", edit)))) ||
    (filter === "Coș" && !allowed(me, "delete"));
  const action = (cmd: ProjectAction, row: Row) => {
    const title = <strong>„{row.draft.title}”</strong>;
    const options = {
      delete: {
        kind: "delete",
        title: "Muți proiectul în coș?",
        label: "Mută în coș",
        description: (
          <>
            {title}{" "}
            {row.live
              ? "va fi retras de pe site și mutat în Coș."
              : "va fi mutat în Coș."}{" "}
            Îl poți restaura oricând ca ciornă.
          </>
        ),
        success: "Proiect mutat în coș",
      },
      withdraw: {
        kind: "archive",
        title: "Arhivezi proiectul?",
        label: "Arhivează",
        description: (
          <>
            {title} va fi retras de pe site și păstrat în Ciorne. Îl poți
            publica din nou oricând.
          </>
        ),
        success: "Proiect arhivat în Ciorne",
      },
      restore: {
        kind: "restore",
        title: "Restaurezi proiectul?",
        label: "Restaurează",
        description: (
          <>
            {title} va reveni în Ciorne. Proiectul va fi vizibil pe site doar
            după publicare.
          </>
        ),
        success: "Proiect restaurat în Ciorne",
      },
      publish: {
        kind: "publish",
        title: "Publici proiectul?",
        label: "Publică",
        description: (
          <>
            Versiunea curentă a proiectului {title} va deveni vizibilă pe site.
          </>
        ),
        success: "Proiect publicat",
      },
    } as const;
    const { success, ...dialog } = options[cmd];
    ask({
      ...dialog,
      onConfirm: () =>
        run(
          cmd,
          cmd === "publish" ? { data: row.draft } : { id: row.id },
          success,
        ),
    });
  };
  const quick = menu.filter(([name]) =>
    [
      "Prezentare generală",
      "Proiecte",
      canReview(me) ? "Propuneri" : "Contul meu",
    ].includes(name),
  );
  const sectionLink = (
    [name, Icon]: (typeof menu)[number],
    compact = false,
  ) => (
    <a
      href={site(paths[name])}
      className="nav-link"
      key={name}
      aria-current={section === name}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        const goToSection = () => {
          search("");
          toggleMenu(false);
          go(paths[name]);
        };
        if (edit && editorDirty) ask(discardChanges(goToSection));
        else goToSection();
      }}
    >
      <Icon />
      {uiText(compact && name === "Prezentare generală" ? "Acasă" : name)}
      {name === "Propuneri" && state.pendingProposals > 0 && (
        <span className="pending-count">{state.pendingProposals}</span>
      )}
    </a>
  );
  const utilities = (
    <div className="actions">
      {state.edition.bridge ? (
        <Button asChild>
          <a href="/admin/countries/">{uiText("Toate țările")}</a>
        </Button>
      ) : state.local && me.email === me.ownerEmail ? (
        <small>Local</small>
      ) : (
        <Button
          variant="ghost"
          title="Ieșire din cont"
          onClick={() => {
            const leave = async () => {
              await api("logout", {});
              location.reload();
            };
            if (edit && editorDirty) ask(discardChanges(leave));
            else void leave();
          }}
        >
          <LogOut /> {uiText("Ieșire")}
        </Button>
      )}
      <Button
        variant="ghost"
        title="Schimbă tema"
        onClick={() => theme(!light)}
      >
        {light ? <Moon /> : <Sun />}
      </Button>
      <Button asChild>
        <a href={site("/")} target="_blank" rel="noreferrer">
          {uiText("Vezi site-ul")} <ExternalLink />
        </a>
      </Button>
    </div>
  );
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img src="/assets/semn.svg" alt="" />
          adventist<span>.pro</span>
        </div>

        <nav id="sections" aria-label={uiText("Administrare")}>
          {menu.map((item) => sectionLink(item))}
        </nav>
        <div className="mobile-tools">{utilities}</div>
        <div className="profile">
          <div className="avatar">{me.email[0].toUpperCase()}</div>
          <div>
            <strong>
              {state.edition.platform ? "Administrator global" : me.name}
            </strong>
            <small>{me.email}</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <span>
            {uiText("Administrare")} <span className="slash">/</span>{" "}
            {uiText(section)}
          </span>
          {utilities}
        </header>
        <article>
          {(state.edition.code !== "ro" || state.edition.platform) && (
            <div className="edition-tag">
              <Globe2 />
              {state.edition.name}{" "}
              <span>· {state.edition.lang.toUpperCase()}</span>
              {state.edition.bridge ? (
                <a href="/admin/countries/">{uiText("Toate țările")}</a>
              ) : state.edition.platform && section !== "Țări" ? (
                <button
                  onClick={() => {
                    const open = () => go(paths.Țări);
                    if (editorDirty) ask(discardChanges(open));
                    else open();
                  }}
                >
                  Gestionează țările
                </button>
              ) : null}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && (
            <div role="status">
              <Check />
              {notice}
            </div>
          )}
          <React.Suspense
            fallback={<p role="status">{uiText("Se încarcă…")}</p>}
          >
            {denied ? (
              <div className="panel stack">
                <h2>Pagină indisponibilă</h2>
                <p>
                  Adresa este greșită sau contul tău nu are acces la această
                  pagină.
                </p>
                <Button onClick={() => go("/admin/")}>
                  Înapoi la prezentare
                </Button>
              </div>
            ) : section === "Prezentare generală" ? (
              <Dashboard
                state={state}
                go={go}
                refresh={async () => set(await api("state"))}
              />
            ) : ["Țări", "Identitate", "Bibliotecă"].includes(section) ? (
              <International
                key={section}
                section={section}
                state={state}
                run={run}
                go={go}
              />
            ) : section === "Contul meu" ? (
              state.edition.bridge ? (
                <div className="panel stack">
                  <h1>Cont global</h1>
                  <p>
                    Parola și recuperarea contului se gestionează din panoul
                    global.
                  </p>
                  <Button asChild>
                    <a href="/admin/account/">Deschide contul global</a>
                  </Button>
                </div>
              ) : (
                <Account state={state} />
              )
            ) : edit ? (
              <Editor
                key={id}
                tab={tab}
                lang={state.edition.lang === "en" ? "ro" : lang}
                language={(value) =>
                  go(
                    projectPath(id!, tab) + (value === "en" ? "?lang=en" : ""),
                    true,
                  )
                }
                show={(name) =>
                  go(projectPath(id!, name) + (lang === "en" ? "?lang=en" : ""))
                }
                state={state}
                row={edit === "new" ? undefined : edit}
                run={run}
                onDirtyChange={setEditorDirty}
                close={() => go(paths.Proiecte)}
              />
            ) : section === "Propuneri" && canReview(me) ? (
              <Proposals
                proposalId={proposal}
                go={go}
                state={state}
                run={run}
                updateCount={(pendingProposals) =>
                  set((current) => current && { ...current, pendingProposals })
                }
                edit={(row) => {
                  go(projectPath(row.id));
                }}
              />
            ) : section === "Catalog" ? (
              <Settings state={state} run={run} />
            ) : section === "Echipă" ? (
              <Team state={state} run={run} />
            ) : section === "Activitate" ? (
              <>
                <h1>{uiText("Activitate recentă")}</h1>
                <div className="panel stack">
                  {state.history.map((h) => (
                    <div className="bar" key={h.seq}>
                      <div>
                        {h.action}
                        <small>{h.actor}</small>
                      </div>
                      <small>{h.created} UTC</small>
                    </div>
                  ))}
                  {!state.history.length && (
                    <p>{uiText("Nu există activitate recentă.")}</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="bar">
                  <div>
                    <h1>{uiText("Proiecte")}</h1>
                    <p>
                      {list.length} în catalog ·{" "}
                      {list.filter((x) => x.live).length} publicate ·{" "}
                      {list.filter((x) => x.changed).length} ciorne
                    </p>
                  </div>
                  {allowed(me, "create") && (
                    <Button
                      variant="primary"
                      onClick={() => go(projectPath(""))}
                    >
                      <Plus /> {uiText("Proiect nou")}
                    </Button>
                  )}
                </div>
                <div className="bar filters">
                  <div className="tabs">
                    {tabs.map((name) => (
                      <button
                        key={name}
                        aria-current={filter === name}
                        onClick={() =>
                          go(
                            paths.Proiecte +
                              (filters[name] ? "?filter=" + filters[name] : ""),
                          )
                        }
                      >
                        {uiText(name)}{" "}
                        <span>
                          {state.rows.filter((r) => matches(r, name)).length}
                        </span>
                      </button>
                    ))}
                  </div>
                  <label className="search">
                    <Search />
                    <input
                      placeholder={uiText("Caută un proiect…")}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                </div>
                <div className="list">
                  <div className="item listHead">
                    {drag && <i />}
                    <div>Proiect</div>
                    <div className="groupName">Categorie</div>
                    <div>Stare</div>
                    <div className="text-right">Acțiuni</div>
                  </div>
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={({ active, over }) => {
                      if (!drag || !over || active.id === over.id) return;
                      const ids = rows.map((r) => r.id);
                      run(
                        "sort",
                        {
                          ids: arrayMove(
                            ids,
                            ids.indexOf(String(active.id)),
                            ids.indexOf(String(over.id)),
                          ),
                        },
                        "Ordine salvată",
                      ).catch((e) => fail(e.message));
                    }}
                  >
                    <SortableContext
                      items={rows.map((x) => x.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {rows.map((row) => (
                        <Item
                          key={row.id}
                          state={state}
                          row={row}
                          open={() => go(projectPath(row.id))}
                          drag={drag}
                          action={(cmd) => action(cmd, row)}
                        />
                      ))}
                    </SortableContext>
                  </DndContext>
                  {!rows.length && (
                    <p className="p-10 text-center">
                      Nu există proiecte în această selecție.
                    </p>
                  )}
                </div>
              </>
            )}
          </React.Suspense>
        </article>
      </main>
      <nav className="admin-dock" aria-label="Navigare rapidă">
        {quick.map((item) => sectionLink(item, true))}
        <button
          type="button"
          className="nav-link"
          onClick={() => toggleMenu(true)}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-current={!quick.some(([n]) => n === section)}
        >
          <Menu />
          {uiText("Meniu")}
        </button>
      </nav>
      {menuOpen && (
        <Modal title={uiText("Meniu")} close={() => toggleMenu(false)}>
          <nav className="admin-sheet" aria-label="Toate secțiunile">
            {menu.map((item) => sectionLink(item))}
          </nav>
          <div className="mobile-user">
            <strong>
              {state.edition.platform ? "Administrator global" : me.name}
            </strong>
            <small>{me.email}</small>
            {utilities}
          </div>
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <ConfirmationProvider>
    <App />
  </ConfirmationProvider>,
);
