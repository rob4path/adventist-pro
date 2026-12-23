import { Proposals } from "./proposals";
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
import { api, Button, type Run } from "./ui";
import { Team, Settings } from "./manage";
import { Editor } from "./editor";
import { ConfirmationProvider, discardChanges, useConfirm } from "./confirm";
import "./styles.css";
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
          <img alt="" src={"/assets/projects/" + image} />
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
          ? "În coș"
          : row.live
            ? row.changed
              ? "Publicat + ciornă"
              : "Publicat"
            : "Ciornă"}
      </span>
      <div className="actions">
        {row.live && (
          <Button variant="ghost" title="Vezi pagina publică" asChild>
            <a
              href={"/proiecte/" + p.id + "/"}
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
              title="Publică această ciornă"
              onClick={() => action("publish")}
            >
              <Check />
            </Button>
          )}
        {row.live && allowed(me, "publish", row) && (
          <Button
            variant="ghost"
            title="Arhivează în Ciorne"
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
    [section, navigate] = useState("Proiecte"),
    [query, search] = useState(""),
    [filter, select] = useState("Toate"),
    [edit, open] = useState<Row | "new">(),
    [editorDirty, setEditorDirty] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [light, theme] = useState(localStorage.getItem("cms-theme") === "light");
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
        location.hash === "#login"
      )
        location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [ticket]);
  useEffect(() => {
    if (ticket || location.hash === "#login") {
      login(true);
      return;
    }
    api("state")
      .then((data: State) => {
        if (/^\?propunere=[1-9]\d*$/.test(location.search)) {
          if (canReview(data.me)) navigate("Propuneri");
          else fail("Contul curent nu are acces la propuneri.");
        }
        set(data);
      })
      .catch((e) => {
        if (e.status === 401) login(true);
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
        navigate("Proiecte");
        open(fresh.rows.find((r) => r.id === result.project));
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
    ["Proiecte", LayoutGrid],
    ...(allowed(me, "settings")
      ? [["Catalog", SlidersHorizontal] as const]
      : []),
    ...(canReview(me) ? [["Propuneri", Inbox] as const] : []),
    ...(me.root ? [["Echipă", Users] as const] : []),
    ["Activitate", History],
  ] as const;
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
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img src="/assets/semn.svg" alt="" />
          adventist<span>.pro</span>
        </div>
        <nav>
          {menu.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={section === name}
              onClick={() => {
                const go = () => {
                  open(undefined);
                  fail("");
                  navigate(name);
                };
                if (edit && editorDirty) ask(discardChanges(go));
                else go();
              }}
            >
              <Icon />
              {name}
              {name === "Propuneri" && state.pendingProposals > 0 && (
                <span className="pending-count">{state.pendingProposals}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="profile">
          <div className="avatar">{me.email[0].toUpperCase()}</div>
          <div>
            <strong>{me.name}</strong>
            <small>{me.email}</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <span>
            Administrare <span className="slash">/</span> {section}
          </span>
          <div className="actions">
            {state.local && me.email === me.ownerEmail ? (
              <small>Local</small>
            ) : (
              <Button
                variant="ghost"
                title="Ieșire din cont"
                onClick={async () => {
                  await api("logout", {});
                  location.reload();
                }}
              >
                <LogOut /> Ieșire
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
              <a href="/" target="_blank" rel="noreferrer">
                Vezi site-ul <ExternalLink />
              </a>
            </Button>
          </div>
        </header>
        <article>
          {error && <p role="alert">{error}</p>}
          {notice && (
            <div role="status">
              <Check />
              {notice}
            </div>
          )}
          {edit ? (
            <Editor
              state={state}
              row={edit === "new" ? undefined : edit}
              run={run}
              onDirtyChange={setEditorDirty}
              close={() => open(undefined)}
            />
          ) : section === "Propuneri" && canReview(me) ? (
            <Proposals
              state={state}
              run={run}
              updateCount={(pendingProposals) =>
                set((current) => current && { ...current, pendingProposals })
              }
              edit={(row) => {
                navigate("Proiecte");
                open(row);
              }}
            />
          ) : section === "Catalog" ? (
            <Settings state={state} run={run} />
          ) : section === "Echipă" ? (
            <Team state={state} run={run} />
          ) : section === "Activitate" ? (
            <>
              <h1>Activitate recentă</h1>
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
                {!state.history.length && <p>Nu există activitate recentă.</p>}
              </div>
            </>
          ) : (
            <>
              <div className="bar">
                <div>
                  <h1>Proiecte</h1>
                  <p>
                    {list.length} în catalog ·{" "}
                    {list.filter((x) => x.live).length} publicate ·{" "}
                    {list.filter((x) => x.changed).length} ciorne
                  </p>
                </div>
                {allowed(me, "create") && (
                  <Button variant="primary" onClick={() => open("new")}>
                    <Plus /> Proiect nou
                  </Button>
                )}
              </div>
              <div className="bar filters">
                <div className="tabs">
                  {tabs.map((name) => (
                    <button
                      key={name}
                      aria-current={filter === name}
                      onClick={() => select(name)}
                    >
                      {name}{" "}
                      <span>
                        {state.rows.filter((r) => matches(r, name)).length}
                      </span>
                    </button>
                  ))}
                </div>
                <label className="search">
                  <Search />
                  <input
                    placeholder="Caută un proiect…"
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
                        open={() => open(row)}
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
        </article>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <ConfirmationProvider>
    <App />
  </ConfirmationProvider>,
);
