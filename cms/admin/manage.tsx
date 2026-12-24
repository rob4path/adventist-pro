import { uiText } from "./locale";
import { site } from "./base";
import { languages } from "../shared/countries";
import { effectiveAccess, roleSummary, scopeLabel } from "./roles";
import { Permissions, CopyPrivate } from "./account";
import { useConfirm } from "./confirm";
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
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  Mail,
  X,
  Search,
  PlusCircle,
  Check,
  Users,
  ChevronRight,
  Link2,
  Clock3,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  UserPlus,
  Copy,
  ShieldCheck,
} from "lucide-react";
import { arrayMove } from "@dnd-kit/sortable";
import {
  labels,
  rights,
  type Member,
  type State,
  type Role,
} from "../shared/model";
import { Button, Field, Modal, slugify, toggle, type Run } from "./ui";
import { IconPicker } from "./icon-picker";
type Props = { state: State; run: Run };
function SortRow({
  id,
  name,
  children,
}: {
  id: string;
  name: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      className={"category " + (isDragging ? "dragging" : "")}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="handle"
        {...attributes}
        {...listeners}
        aria-label={"Mută categoria " + name}
        title="Trage pentru reordonare"
      >
        <GripVertical />
      </button>
      {children}
    </div>
  );
}
export function Settings({ state, run }: Props) {
  const ask = useConfirm();
  const [groups, set] = useState(() =>
      state.categories.map((g) => ({ ...g, key: g.id })),
    ),
    [promo, change] = useState(state.promotion),
    [error, fail] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const keys = groups.map((g) => g.key);
  const [saving, save] = useState(false);
  async function persist(next = groups) {
    save(true);
    fail("");
    try {
      await run(
        "settings",
        { categories: next, promotion: promo },
        "Catalog actualizat",
      );
      set(next.map((g) => ({ ...g, key: g.id })));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  const reorder = (from: number, to: number) => {
    const next = arrayMove(groups, from, to);
    set(next);
    if (next.every((g) => g.name.trim() && g.en.trim() && g.id) && !saving)
      void persist(next);
  };
  const update = (i: number, data: object) =>
    set(groups.map((g, j) => (j === i ? { ...g, ...data } : g)));
  return (
    <>
      <div className="bar">
        <h1>Catalog</h1>
        <Button variant="primary" disabled={saving} onClick={() => persist()}>
          {uiText("Salvează modificările")}
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="stack panel">
        <h2>{uiText("Proiect promovat")}</h2>
        <label className="choice">
          <input
            type="checkbox"
            checked={promo.enabled}
            onChange={() => change({ ...promo, enabled: !promo.enabled })}
          />{" "}
          Afișează pe prima pagină
        </label>
        <label>
          Proiect
          <select
            value={promo.projectId}
            onChange={(e) => change({ ...promo, projectId: e.target.value })}
          >
            <option value="">{uiText("Alege proiectul")}</option>
            {state.rows
              .filter((r) => r.live)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.draft.title}
                </option>
              ))}
          </select>
        </label>
        <div className="cols">
          <Field
            label={"Etichetă " + state.edition.lang.toUpperCase()}
            value={promo.appLabel}
            onChange={(appLabel) => change({ ...promo, appLabel })}
          />
          <Field
            label="Etichetă EN"
            value={promo.en}
            onChange={(en) => change({ ...promo, en })}
          />
        </div>
        <Field
          label="Sfârșitul promovării · UTC, opțional"
          type="datetime-local"
          value={
            promo.endsAt
              ? new Date(promo.endsAt).toISOString().slice(0, 16)
              : ""
          }
          onChange={(v) =>
            change({
              ...promo,
              endsAt: v ? new Date(v + "Z").toISOString() : null,
            })
          }
        />
      </div>
      <div className="panel stack">
        <div className="bar">
          <h2>{uiText("Categorii")}</h2>
          <Button
            onClick={() =>
              set([
                ...groups,
                {
                  key: crypto.randomUUID(),
                  id: "",
                  name: "",
                  en: "",
                  icon: "grid",
                },
              ])
            }
          >
            <Plus /> Categorie
          </Button>
        </div>
        <p>
          Trage de mânerul din stânga pentru a schimba ordinea. Ordinea se
          salvează automat când toate câmpurile sunt completate.
        </p>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (over && active.id !== over.id && !saving)
              reorder(
                keys.indexOf(String(active.id)),
                keys.indexOf(String(over.id)),
              );
          }}
        >
          <SortableContext items={keys} strategy={verticalListSortingStrategy}>
            {groups.map((g, i) => (
              <SortRow key={g.key} id={g.key} name={g.name}>
                <Field
                  label={languages[state.edition.lang]}
                  value={g.name}
                  onChange={(name) =>
                    update(i, {
                      name,
                      ...(!state.categories.some((c) => c.id === g.id)
                        ? { id: slugify(name) }
                        : {}),
                    })
                  }
                />
                <Field
                  label="English"
                  value={g.en}
                  onChange={(en) => update(i, { en })}
                />
                <IconPicker
                  value={g.icon}
                  name={g.name}
                  disabled={saving}
                  onChange={(icon) => update(i, { icon })}
                />
                <div className="actions">
                  <Button
                    disabled={!i || saving}
                    title="Mai sus"
                    onClick={() => reorder(i, i - 1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    disabled={saving || i === groups.length - 1}
                    title="Mai jos"
                    onClick={() => reorder(i, i + 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="danger"
                    title="Elimină categoria"
                    disabled={saving}
                    onClick={() => {
                      const remove = () =>
                        set(groups.filter((_, j) => i !== j));
                      if (!g.name.trim() && !g.en.trim()) return remove();
                      ask({
                        kind: "delete",
                        title: "Elimini categoria?",
                        description: (
                          <>
                            Categoria <strong>„{g.name || g.en}”</strong> va fi
                            eliminată la salvare. Proiectele care o folosesc
                            trebuie mutate mai întâi în altă categorie.
                          </>
                        ),
                        label: "Elimină categoria",
                        onConfirm: remove,
                      });
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </SortRow>
            ))}
          </SortableContext>
        </DndContext>
        <div className="bar">
          <small>
            {saving
              ? "Se salvează…"
              : "Modificările sunt vizibile pe site după salvare."}
          </small>
          <Button variant="primary" disabled={saving} onClick={() => persist()}>
            {uiText("Salvează modificările")}
          </Button>
        </div>
      </div>
    </>
  );
}
const details = {
  create: "Poate adăuga proiecte noi în afara selecției, ca ciorne.",
  edit: "Poate redenumi, modifica și salva ciorne.",
  publish: "Poate face proiectele publice sau le poate retrage.",
  delete: "Poate muta proiecte în coș și le poate restaura.",
  sort: "Poate schimba ordinea în cadrul selecției.",
  review:
    "Necesită creare, editare și acces la toate proiectele. Permite verificarea contactelor private și acceptarea sau respingerea propunerilor.",
  settings:
    "Poate modifica întregul catalog doar cu acces la toate proiectele.",
};
const clean = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export function Team({ state, run }: Props) {
  const ask = useConfirm();
  const [reset, displayLink] = useState<{ email: string; url: string }>();
  const [m, member] = useState<Member>(),
    [r, role] = useState<Role>(),
    [link, invite] = useState(""),
    [email, recipient] = useState(""),
    [rootLink, setRootLink] = useState(false),
    [error, fail] = useState(""),
    [copied, copy] = useState(false),
    [busy, wait] = useState(false);
  const [existing, manage] = useState(false),
    [titles, add] = useState<string[]>([]),
    [query, search] = useState(""),
    [step, next] = useState(1);
  const editing = state.roles.some((x) => x.id === r?.id);
  const selected = state.roles.find((role) => role.id === m?.role);
  const grantingRoot = m?.role === "root";
  const activeMember = existing && !m?.expires;
  const alreadyRoot =
    activeMember &&
    state.members.some((x) => x.email === m?.email && x.role === "root");
  const scope = m?.scope;
  const active = state.rows.filter((x) => !x.deleted);
  const newTitles =
    scope === "assigned" ? titles.map((x) => x.trim()).filter(Boolean) : [];
  const chosen = active.filter((x) => m?.assigned.includes(x.id));
  const total = chosen.length + newTitles.length;
  const permissions = m ? effectiveAccess(m, state.roles) : [];
  const summary = roleSummary(permissions, grantingRoot);
  const [recap, setRecap] = useState("");
  const oldRole = state.roles.find((x) => x.id === r?.id);
  const diff = rights.filter(
    (k) => oldRole?.rights.includes(k) !== r?.rights.includes(k),
  );
  const close = () => {
    manage(false);
    member(undefined);
    role(undefined);
    invite("");
    copy(false);
    fail("");
    next(1);
    add([]);
    search("");
  };
  async function act(cmd: string, data: object, confirmed = false) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const res = await run(cmd, data, "Echipă actualizată");
      close();
      if (res.token) {
        setRootLink(grantingRoot);
        setRecap(
          (grantingRoot ? "Super administrator" : selected?.name) +
            " · " +
            scopeLabel(m!, total) +
            " · " +
            summary,
        );
        recipient(m!.email.trim());
        invite(location.origin + site("/admin/#invite=") + res.token);
      }
    } catch (e) {
      if (confirmed || cmd === "revoke" || cmd === "dropRole") throw e;
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function confirmAdministrator(target: Member) {
    const email = target.email.trim().toLowerCase();
    ask({
      kind: "grant",
      title: activeMember
        ? "Acorzi acces de super administrator?"
        : "Inviți un super administrator?",
      description: (
        <>
          <strong>{email}</strong> va putea gestiona toate proiectele, echipa și
          rolurile. Va putea invita și alți superadministratori.
          {activeMember
            ? " Persoana va trebui să se conecteze din nou."
            : " Trimite linkul doar acestei persoane. Cine îl folosește primul primește acces complet."}
        </>
      ),
      label: activeMember
        ? "Acordă acces complet"
        : existing
          ? uiText("Reînnoiește invitația")
          : uiText("Generează invitația"),
      onConfirm: () =>
        act(
          activeMember ? "assign" : "invite",
          {
            data: { email, role: "root", scope: "all", assigned: [] },
            confirmRoot: true,
          },
          true,
        ),
    });
  }
  const mail =
    "mailto:" +
    encodeURIComponent(email) +
    "?subject=" +
    encodeURIComponent(
      rootLink
        ? "Invitație de super administrator · Adventist Pro"
        : "Invitație în echipa Adventist Pro",
    ) +
    "&body=" +
    encodeURIComponent(
      "Bună!\n\n" +
        (rootLink
          ? "Te invit ca super administrator al catalogului Adventist Pro. "
          : "Te invit să lucrezi la catalogul Adventist Pro. ") +
        "Deschide linkul privat de mai jos și alege o parolă pentru a-ți activa contul. Apoi te poți conecta cu adresa de e-mail și parola aleasă.\n\n" +
        link +
        "\n\nLinkul este valabil șapte zile, o singură dată. Te rog să nu îl redirecționezi.",
    );
  return (
    <>
      <div className="bar">
        <div>
          <h1>{uiText("Echipă și roluri")}</h1>
          <p>
            Alege ce poate face fiecare persoană și la ce proiecte are acces.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() =>
            member({ email: "", role: "", scope: "assigned", assigned: [] })
          }
        >
          <UserPlus /> {uiText("Invită o persoană")}
        </Button>
      </div>
      <section className="panel members">
        <div className="bar">
          <div className="person">
            <span className="avatar">{state.me.email[0].toUpperCase()}</span>
            <strong>
              {state.me.email}{" "}
              <small>
                Contul tău
                {state.me.ownerEmail === state.me.email ? " · Titular" : ""}
              </small>
            </strong>
          </div>
          <span className="badge">
            <ShieldCheck /> Super admin
          </span>
        </div>
        {state.me.ownerEmail && state.me.ownerEmail !== state.me.email && (
          <div className="bar">
            <div className="person">
              <span className="avatar">
                {state.me.ownerEmail[0].toUpperCase()}
              </span>
              <strong>
                {state.me.ownerEmail}
                <small>Titular · cont protejat</small>
              </strong>
            </div>
            <span className="badge">
              <ShieldCheck /> Super admin
            </span>
          </div>
        )}
        {reset && (
          <Modal
            title="Link de recuperare"
            close={() => displayLink(undefined)}
          >
            <div className="stack">
              <p>
                Trimite acest link privat numai către{" "}
                <strong>{reset.email}</strong>. Expiră în 30 de minute și
                funcționează o singură dată. Rolul și proiectele rămân
                neschimbate.
              </p>
              <CopyPrivate label="Link privat" value={reset.url} />
            </div>
          </Modal>
        )}
        {state.members.map((x) => (
          <div key={x.email} className="bar">
            <div className="person">
              <span className="avatar">{x.email[0].toUpperCase()}</span>
              <div>
                <strong>{x.email}</strong>
                <small>
                  {x.role === "root"
                    ? "Super administrator"
                    : state.roles.find((v) => v.id === x.role)?.name}{" "}
                  · {scopeLabel(x)}
                </small>
                <details className="access-summary">
                  <summary>{uiText("Vezi accesul")}</summary>
                  <p>
                    {roleSummary(
                      effectiveAccess(x, state.roles),
                      x.role === "root",
                    )}
                  </p>
                  {x.scope === "assigned" && (
                    <small>
                      {state.rows
                        .filter((row) => x.assigned.includes(row.id))
                        .map((row) => row.draft.title)
                        .join(" · ")}
                    </small>
                  )}
                </details>
              </div>
            </div>
            <div className="actions">
              <span className={"badge " + (x.expires ? "draft" : "live")}>
                {x.recoveryRequested
                  ? "Recuperare solicitată"
                  : x.expires
                    ? x.expires < Date.now()
                      ? "Expirată"
                      : "În așteptare"
                    : "Activ"}
              </span>
              {!x.expires &&
                (x.role !== "root" ||
                  state.me.email === state.me.ownerEmail) && (
                  <Button
                    onClick={() =>
                      ask({
                        kind: "grant",
                        title: "Generezi un link de recuperare?",
                        description: (
                          <>
                            <strong>{x.email}</strong> își va putea schimba
                            parola. Verifică identitatea persoanei înainte de a
                            trimite linkul. Linkurile de resetare anterioare vor
                            expira.
                          </>
                        ),
                        label: "Generează linkul",
                        onConfirm: async () => {
                          const result = await run(
                            "resetLink",
                            { email: x.email },
                            "Link generat",
                          );
                          displayLink({
                            email: x.email,
                            url:
                              location.origin +
                              site("/admin/recover/#reset=") +
                              result.code,
                          });
                        },
                      })
                    }
                  >
                    Recuperare
                  </Button>
                )}
              <Button
                onClick={() => {
                  manage(true);
                  member({
                    ...x,
                    assigned: x.assigned.filter((id) =>
                      active.some((y) => y.id === id),
                    ),
                  });
                }}
              >
                Gestionează
              </Button>
            </div>
          </div>
        ))}
      </section>
      <div className="bar">
        <div>
          <h2>{uiText("Roluri")}</h2>
          <p>
            Modificările unui rol se aplică tuturor persoanelor care îl
            folosesc.
          </p>
        </div>
        <Button
          onClick={() =>
            role({ id: crypto.randomUUID(), name: "", rights: [] })
          }
        >
          <Plus /> {uiText("Rol nou")}
        </Button>
      </div>
      <div className="cols roles">
        {state.roles.map((x) => (
          <button
            key={x.id}
            className="panel text-left"
            onClick={() => role(x)}
          >
            <div className="bar">
              <h3>{x.name}</h3>
              <span className="actions">
                <Users />
                {state.members.filter((v) => v.role === x.id).length === 1
                  ? "1 cont"
                  : state.members.filter((v) => v.role === x.id).length +
                    " conturi"}
                <ChevronRight />
              </span>
            </div>
            <p>
              {roleSummary(x.rights)}
              {(x.rights.includes("settings") || x.rights.includes("review")) &&
                " Drepturile de catalog sau revizuire necesită acces la toate proiectele."}
            </p>
          </button>
        ))}
      </div>
      {m && (
        <Modal
          title={existing ? "Gestionează accesul" : "Invită o persoană"}
          close={close}
        >
          <div className="stack">
            <div className="steps">
              <span aria-current={step === 1}>1. Persoană și rol</span>
              <span aria-current={step === 2}>
                {grantingRoot ? "2. Confirmare" : "2. Proiecte și acces"}
              </span>
            </div>
            {step === 1 ? (
              <>
                <Field
                  label={uiText("Adresa de e-mail")}
                  type="email"
                  placeholder={uiText("nume@exemplu.ro")}
                  disabled={existing}
                  value={m.email}
                  onChange={(email) => member({ ...m, email })}
                />
                <span className="caption">{uiText("Ce poate face?")}</span>
                <div className="choices">
                  <button
                    type="button"
                    className="pick super-role"
                    aria-pressed={grantingRoot}
                    onClick={() => member({ ...m, role: "root" })}
                  >
                    <ShieldCheck aria-hidden="true" />
                    <div>
                      <strong>Super administrator</strong>
                      <small>
                        Acces complet la proiecte, echipă și roluri. Poate
                        invita alți superadministratori.
                      </small>
                    </div>
                    {grantingRoot && <Check />}
                  </button>
                  {state.roles.map((x) => (
                    <button
                      className="pick"
                      key={x.id}
                      aria-pressed={x.id === m.role}
                      onClick={() =>
                        member({
                          ...m,
                          role: x.id,
                          scope:
                            !existing &&
                            x.rights.includes("create") &&
                            !x.rights.includes("publish")
                              ? "own"
                              : grantingRoot && alreadyRoot
                                ? "assigned"
                                : m.scope,
                        })
                      }
                    >
                      <div>
                        <strong>{x.name}</strong>
                        <small>
                          {roleSummary(x.rights)}
                          {(x.rights.includes("settings") ||
                            x.rights.includes("review")) &&
                            " Drepturile de catalog sau revizuire necesită acces la toate proiectele."}
                        </small>
                      </div>
                      {x.id === m.role && <Check />}
                    </button>
                  ))}
                </div>
                <div className="bar role-actions">
                  {existing && (
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() =>
                        ask({
                          kind: "revoke",
                          title: m.expires
                            ? "Revoci invitația?"
                            : "Revoci accesul?",
                          description: m.expires ? (
                            <>
                              Linkul de invitație pentru{" "}
                              <strong>{m.email}</strong> nu va mai putea fi
                              folosit.
                            </>
                          ) : (
                            <>
                              <strong>{m.email}</strong> va pierde accesul la
                              panou. Toate sesiunile acestui cont vor fi
                              închise.
                            </>
                          ),
                          label: m.expires
                            ? "Revocă invitația"
                            : "Revocă accesul",
                          onConfirm: () => act("revoke", { email: m.email }),
                        })
                      }
                    >
                      {m.expires ? "Revocă invitația" : "Revocă accesul"}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={
                      (!selected && !grantingRoot) ||
                      !m.email.trim() ||
                      busy ||
                      (grantingRoot && alreadyRoot)
                    }
                    onClick={() => {
                      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email.trim()))
                        return fail("Verifică adresa de e-mail.");
                      fail("");
                      if (grantingRoot) return confirmAdministrator(m);
                      next(2);
                    }}
                  >
                    {grantingRoot
                      ? alreadyRoot
                        ? "Acces complet activ"
                        : "Confirmă accesul"
                      : "Alege proiectele"}{" "}
                    <ChevronRight />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="person">
                  <span className="avatar">
                    {m.email.trim()[0]?.toUpperCase()}
                  </span>
                  <div>
                    <strong>{m.email}</strong>
                    <small>
                      {selected?.name} · {scopeLabel(m, total)}
                    </small>
                  </div>
                </div>
                <label>
                  La ce proiecte are acces?
                  <select
                    value={scope}
                    onChange={(e) =>
                      member({ ...m, scope: e.target.value as Member["scope"] })
                    }
                  >
                    <option value="assigned">
                      {uiText("Doar proiectele selectate")}
                    </option>
                    <option value="own">
                      {uiText("Doar proiectele proprii")}
                    </option>
                    <option value="all">
                      Toate proiectele, inclusiv cele viitoare
                    </option>
                  </select>
                </label>
                {scope === "assigned" && (
                  <>
                    <div className="stack">
                      <div className="bar">
                        <strong>{uiText("Proiecte noi")}</strong>
                        <Button
                          disabled={titles.length >= 12}
                          onClick={() => add([...titles, ""])}
                        >
                          <PlusCircle /> {uiText("Adaugă un titlu")}
                        </Button>
                      </div>
                      {titles.map((v, i) => (
                        <div className="titleRow" key={i}>
                          <input
                            autoFocus
                            aria-label={"Titlul proiectului " + (i + 1)}
                            placeholder="Titlul proiectului"
                            value={v}
                            maxLength={140}
                            onChange={(e) =>
                              add(
                                titles.map((t, j) =>
                                  i === j ? e.target.value : t,
                                ),
                              )
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                v.trim() &&
                                titles.length < 12
                              )
                                add([...titles, ""]);
                            }}
                          />
                          <Button
                            variant="ghost"
                            title="Elimină titlul"
                            onClick={() =>
                              add(titles.filter((_, j) => j !== i))
                            }
                          >
                            <X />
                          </Button>
                        </div>
                      ))}
                      <small>
                        Fiecare titlu creează o ciornă privată și o alocă
                        automat persoanei. Poți adăuga mai multe cu Enter.
                      </small>
                    </div>
                    <div className="chooser">
                      <label className="search">
                        <Search />
                        <input
                          placeholder="Caută în proiectele existente"
                          value={query}
                          onChange={(e) => search(e.target.value)}
                        />
                      </label>
                      <div className="scroll">
                        {active
                          .filter((x) =>
                            clean(x.draft.title).includes(clean(query)),
                          )
                          .map((x) => (
                            <label className="choice" key={x.id}>
                              <input
                                type="checkbox"
                                checked={m.assigned.includes(x.id)}
                                onChange={() =>
                                  member({
                                    ...m,
                                    assigned: toggle(m.assigned, x.id),
                                  })
                                }
                              />
                              {x.draft.title}
                              {!x.live && <small>{uiText("Ciornă")}</small>}
                            </label>
                          ))}
                        {!active.some((x) =>
                          clean(x.draft.title).includes(clean(query)),
                        ) && (
                          <p>
                            Nu am găsit proiectul. Poți adăuga un titlu nou.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="recap">
                      <strong>
                        {total === 1
                          ? "Un proiect selectat"
                          : total + " proiecte selectate"}
                      </strong>
                      <small>
                        {[
                          ...chosen.map((x) => x.draft.title),
                          ...newTitles.map((t) => t + " (nou)"),
                        ].join(" · ") ||
                          "Bifează un proiect sau adaugă un titlu."}
                      </small>
                      {permissions.includes("create") && (
                        <small>
                          Rolul permite și crearea de proiecte suplimentare.
                        </small>
                      )}
                      {!permissions.includes("edit") && (
                        <small>
                          Rolul nu permite editarea proiectelor alocate. Alege
                          un rol cu Editare pentru a completa ciornele.
                        </small>
                      )}
                    </div>
                  </>
                )}
                {scope === "own" && (
                  <p>Va vedea doar proiectele pe care le-a creat personal.</p>
                )}
                {scope === "all" && (
                  <p>Va vedea toate proiectele și ciornele din catalog.</p>
                )}
                <div className="recap">
                  <strong>Acces efectiv · {selected?.name}</strong>
                  <p>{summary}</p>
                  <Permissions effective={permissions} />
                  {scope !== "all" &&
                    selected?.rights.some(
                      (k) => k === "settings" || k === "review",
                    ) && (
                      <small>
                        Gestionarea catalogului și revizuirea propunerilor sunt
                        disponibile doar cu acces la toate proiectele.
                      </small>
                    )}
                  {scope === "assigned" && permissions.includes("create") && (
                    <small>
                      Proiectele create ulterior trebuie alocate separat pentru
                      a putea fi redeschise.
                    </small>
                  )}
                </div>
                {(!existing || m.expires) && (
                  <small>
                    Persoana invitată își alege parola când deschide linkul
                    privat. Tu îi trimiți linkul. Nu se trimite nimic automat.
                  </small>
                )}
                <div className="bar">
                  <Button
                    onClick={() => {
                      next(1);
                      fail("");
                    }}
                  >
                    {uiText("Înapoi")}
                  </Button>
                  <Button
                    variant="primary"
                    disabled={busy || (scope === "assigned" && !total)}
                    onClick={() =>
                      act(existing && !m.expires ? "assign" : "invite", {
                        data: { ...m, email: m.email.trim() },
                        titles: newTitles,
                      })
                    }
                  >
                    {existing
                      ? m.expires
                        ? uiText("Reînnoiește invitația")
                        : uiText("Salvează accesul")
                      : uiText("Generează invitația")}
                  </Button>
                </div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>
      )}
      {r && (
        <Modal title={editing ? "Editează rolul" : "Rol nou"} close={close}>
          <div className="stack">
            <Field
              label={uiText("Denumirea rolului")}
              placeholder="De exemplu, Redactor"
              value={r.name}
              onChange={(name) => role({ ...r, name })}
            />
            <p>
              Bifează acțiunile permise. Proiectele se aleg separat, pentru
              fiecare persoană.
            </p>
            <div className="recap" aria-live="polite">
              <strong>Rezumatul rolului</strong>
              <p>{roleSummary(r.rights)}</p>
              {(r.rights.includes("review") ||
                r.rights.includes("settings")) && (
                <small>
                  Revizuirea și gestionarea catalogului sunt disponibile numai
                  cu acces la toate proiectele.
                </small>
              )}
            </div>
            {rights.map((k) => (
              <label key={k} className="choice">
                <input
                  type="checkbox"
                  checked={r.rights.includes(k)}
                  onChange={() => {
                    let next = toggle(r.rights, k);
                    if (k === "review" && next.includes("review"))
                      next = Array.from(
                        new Set([...next, "create" as const, "edit" as const]),
                      );
                    if ((k === "create" || k === "edit") && !next.includes(k))
                      next = next.filter((key) => key !== "review");
                    role({ ...r, rights: next });
                  }}
                />
                <span>
                  <strong>{labels[k]}</strong>
                  <small>{details[k]}</small>
                </span>
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <div className="bar">
              {editing && (
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    ask({
                      kind: "delete",
                      title: "Ștergi rolul?",
                      description: (
                        <>
                          Rolul{" "}
                          <strong>
                            „{state.roles.find((x) => x.id === r.id)?.name}”
                          </strong>{" "}
                          va fi șters definitiv. Îl poți șterge doar dacă nu
                          este atribuit nimănui.
                        </>
                      ),
                      label: "Șterge rolul",
                      onConfirm: () => act("dropRole", { id: r.id }),
                    })
                  }
                >
                  Șterge rolul
                </Button>
              )}
              <Button
                variant="primary"
                disabled={busy || !r.name.trim()}
                onClick={() => {
                  const count = state.members.filter(
                    (x) => x.role === r.id,
                  ).length;
                  if (count)
                    ask({
                      kind: "grant",
                      title: "Aplici modificările rolului?",
                      description: (
                        <>
                          <p>
                            Modificările se aplică imediat tuturor membrilor cu
                            acest rol. Conturi afectate · {count}
                          </p>
                          {diff.length > 0 && (
                            <div className="role-diff">
                              {diff.map((k) => (
                                <p key={k}>
                                  {r.rights.includes(k)
                                    ? "Se adaugă"
                                    : "Se retrage"}{" "}
                                  · {labels[k]}
                                </p>
                              ))}
                            </div>
                          )}
                          <p>{roleSummary(r.rights)}</p>
                        </>
                      ),
                      label: "Aplică modificările",
                      onConfirm: () => act("role", { data: r }),
                    });
                  else void act("role", { data: r });
                }}
              >
                {uiText("Salvează rolul")}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {link && (
        <Modal title="Invitația este pregătită" close={close}>
          <div className="stack">
            <div className="recap">
              <strong>{email}</strong>
              <p>{recap}</p>
              <p>
                Nu s-a trimis niciun e-mail. Trimite acest link doar
                destinatarului. Cine îl folosește primul poate activa accesul.
              </p>
            </div>
            <div className="actions">
              <Clock3 /> Valabil 7 zile · o singură utilizare
            </div>
            <input
              aria-label="Link privat"
              readOnly
              value={link}
              onClick={(e) => e.currentTarget.select()}
            />
            <div className="actions">
              <Button variant="primary" asChild>
                <a href={mail}>
                  <Mail /> Deschide e-mailul
                </a>
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    copy(true);
                  } catch {
                    fail("Selectează linkul și copiază-l manual.");
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
                {copied ? "Copiat" : "Copiază linkul"}
              </Button>
            </div>
            <p>
              {state.local
                ? "Demonstrație locală. Nu trimite acest link."
                : "În aplicația de e-mail verifici mesajul și apeși Trimite. Persoana invitată își alege parola și intră direct în cont. În Echipă va apărea cu starea „Activ”."}
            </p>
            <small>
              După închidere poți genera un link nou din Gestionează. Linkul
              anterior va expira.
            </small>
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
