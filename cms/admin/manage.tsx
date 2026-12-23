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
  icons,
  type Member,
  type State,
  type Role,
} from "../shared/model";
import { Button, Field, Modal, slugify, toggle, type Run } from "./ui";
type Props = { state: State; run: Run };
export function Settings({ state, run }: Props) {
  const [groups, set] = useState(state.categories),
    [promo, change] = useState(state.promotion),
    [error, fail] = useState("");
  const update = (i: number, data: object) =>
    set(groups.map((g, j) => (j === i ? { ...g, ...data } : g)));
  return (
    <>
      <div className="bar">
        <h1>Catalog</h1>
        <Button
          variant="primary"
          onClick={() => {
            fail("");
            run(
              "settings",
              { categories: groups, promotion: promo },
              "Catalog actualizat",
            ).catch((e) => fail(e.message));
          }}
        >
          Salvează modificările
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="stack panel">
        <h2>Proiect promovat</h2>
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
            <option value="">Alege proiectul</option>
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
            label="Etichetă RO"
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
          <h2>Categorii</h2>
          <Button
            onClick={() =>
              set([...groups, { id: "", name: "", en: "", icon: "grid" }])
            }
          >
            <Plus /> Categorie
          </Button>
        </div>
        {groups.map((g, i) => (
          <div className="category" key={i}>
            <Field
              label="Română"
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
            <label>
              Simbol
              <select
                value={g.icon}
                onChange={(e) => update(i, { icon: e.target.value })}
              >
                {icons.map((icon) => (
                  <option key={icon}>{icon}</option>
                ))}
              </select>
            </label>
            <div className="actions">
              <Button
                disabled={!i}
                title="Mai sus"
                onClick={() => set(arrayMove(groups, i, i - 1))}
              >
                <ArrowUp />
              </Button>
              <Button
                disabled={i === groups.length - 1}
                title="Mai jos"
                onClick={() => set(arrayMove(groups, i, i + 1))}
              >
                <ArrowDown />
              </Button>
              <Button
                variant="danger"
                title="Elimină"
                onClick={() => set(groups.filter((_, j) => i !== j))}
              >
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
export function Team({ state, run }: Props) {
  const [m, member] = useState<Member>(),
    [r, role] = useState<Role>(),
    [link, invite] = useState(""),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  const [existing, manage] = useState(false),
    editing = state.roles.some((x) => x.id === r?.id);
  const close = () => {
    manage(false);
    member(undefined);
    role(undefined);
    invite("");
    copy(false);
    fail("");
  };
  async function act(cmd: string, data: object) {
    fail("");
    try {
      const res = await run(cmd, data, "Echipă actualizată");
      close();
      if (res.token) invite(location.origin + "/admin/#invite=" + res.token);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <>
      <div className="bar">
        <h1>Echipă și roluri</h1>
        <Button
          variant="primary"
          onClick={() =>
            member({ email: "", role: "", scope: "assigned", assigned: [] })
          }
        >
          <UserPlus /> Invită o persoană
        </Button>
      </div>
      <div className="panel stack">
        <div className="bar">
          <strong>{state.me.email}</strong>
          <span className="badge">
            <ShieldCheck /> Super admin
          </span>
        </div>
        {state.members.map((x) => (
          <div key={x.email} className="bar">
            <div>
              <strong>{x.email}</strong>
              <small>
                {state.roles.find((v) => v.id === x.role)?.name} ·{" "}
                {x.expires
                  ? x.expires < Date.now()
                    ? "Expirată"
                    : "Invitație în așteptare"
                  : "Activ"}{" "}
                ·{" "}
                {x.scope === "all"
                  ? "Toate proiectele"
                  : x.scope === "own"
                    ? "Proiecte proprii"
                    : x.assigned.length + " alocate"}
              </small>
            </div>
            <Button
              onClick={() => {
                manage(true);
                member(x);
              }}
            >
              Gestionează
            </Button>
          </div>
        ))}
      </div>
      <div className="bar">
        <h2>Roluri</h2>
        <Button
          onClick={() =>
            role({ id: crypto.randomUUID(), name: "", rights: [] })
          }
        >
          <Plus /> Rol nou
        </Button>
      </div>
      <div className="cols">
        {state.roles.map((x) => (
          <button
            key={x.id}
            className="panel text-left"
            onClick={() => role(x)}
          >
            <h3>{x.name}</h3>
            <p>
              {x.rights.map((k) => labels[k]).join(" · ") || "Doar vizualizare"}
            </p>
          </button>
        ))}
      </div>
      {m && (
        <Modal
          title={existing ? "Acces la proiecte" : "Invită o persoană"}
          close={close}
        >
          <div className="stack">
            <Field
              label="E-mail pentru autentificare"
              disabled={existing}
              type="email"
              value={m.email}
              onChange={(email) => member({ ...m, email })}
            />
            <label>
              Rol
              <select
                value={m.role}
                onChange={(e) => member({ ...m, role: e.target.value })}
              >
                <option value="">Alege un rol</option>
                {state.roles.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Acces
              <select
                value={m.scope}
                onChange={(e) =>
                  member({ ...m, scope: e.target.value as Member["scope"] })
                }
              >
                <option value="assigned">Doar proiectele selectate</option>
                <option value="own">Doar proiectele proprii</option>
                <option value="all">Toate proiectele</option>
              </select>
            </label>
            {m.scope === "assigned" && (
              <div className="group scroll">
                {state.rows
                  .filter((x) => !x.deleted)
                  .map((x) => (
                    <label className="choice" key={x.id}>
                      <input
                        type="checkbox"
                        checked={m.assigned.includes(x.id)}
                        onChange={() =>
                          member({ ...m, assigned: toggle(m.assigned, x.id) })
                        }
                      />
                      {x.draft.title}
                    </label>
                  ))}
              </div>
            )}
            <p>
              Crearea permite trimiterea de proiecte noi. Editarea, publicarea
              și ștergerea se aplică doar selecției de mai sus. Setările
              catalogului necesită acces la toate proiectele.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="bar">
              {existing && (
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm("Revoci accesul pentru " + m.email + "?") &&
                    act("revoke", { email: m.email })
                  }
                >
                  Revocă
                </Button>
              )}
              <Button
                variant="primary"
                disabled={!m.role || !m.email}
                onClick={() =>
                  act(existing && !m.expires ? "assign" : "invite", { data: m })
                }
              >
                {existing
                  ? m.expires
                    ? "Reînnoiește invitația"
                    : "Salvează accesul"
                  : "Generează invitația"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {r && (
        <Modal title={editing ? "Editează rolul" : "Rol nou"} close={close}>
          <div className="stack">
            <Field
              label="Numele rolului"
              value={r.name}
              onChange={(name) => role({ ...r, name })}
            />
            {rights.map((k) => (
              <label key={k} className="choice">
                <input
                  type="checkbox"
                  checked={r.rights.includes(k)}
                  onChange={() => role({ ...r, rights: toggle(r.rights, k) })}
                />
                {labels[k]}
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <div className="bar">
              {editing && (
                <Button
                  variant="danger"
                  onClick={() =>
                    confirm("Ștergi rolul?") && act("dropRole", { id: r.id })
                  }
                >
                  Șterge rolul
                </Button>
              )}
              <Button
                variant="primary"
                onClick={() => act("role", { data: r })}
              >
                Salvează rolul
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {link && (
        <Modal title="Link de invitație" close={close}>
          <div className="stack">
            <p>
              {state.local
                ? "Demonstrație locală. Linkul funcționează numai cu identitatea invitată și Cloudflare Access configurat."
                : "Trimite linkul destinatarului. Se poate folosi o singură dată în următoarele 7 zile."}
            </p>
            <input
              readOnly
              value={link}
              onClick={(e) => e.currentTarget.select()}
            />
            <Button
              variant="primary"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                copy(true);
              }}
            >
              <Copy />
              {copied ? "Copiat" : "Copiază linkul"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
