import {
  allowed,
  rights,
  type Right,
  type Member,
  type Role,
} from "../shared/model";
export function effectiveAccess(m: Member, roles: Role[]) {
  const role = roles.find((r) => r.id === m.role);
  const user = {
    ...m,
    root: m.role === "root",
    rights: role?.rights ?? [],
    name: role?.name ?? "",
  };
  return rights.filter((k) => allowed(user, k));
}
export function roleSummary(keys: Right[], root = false) {
  if (root)
    return "Acces complet la proiecte, propuneri și catalog. Gestionează echipa și rolurile. Poate invita alți superadministratori.";
  const has = (k: Right) => keys.includes(k);
  if (!keys.length) return "Poate doar vedea proiectele la care are acces.";
  return [
    has("create") && has("edit")
      ? "Creează și editează ciorne."
      : has("edit")
        ? "Editează proiectele existente."
        : has("create")
          ? "Creează ciorne noi. Nu le poate modifica după salvare."
          : "",
    has("publish") ? "Publică și retrage proiecte." : "Nu poate publica.",
    has("delete") ? "Mută proiecte în coș și le restaurează." : "",
    has("sort") ? "Reordonează proiectele." : "",
    has("review")
      ? "Vede datele de contact și decide asupra propunerilor."
      : "",
    has("settings") ? "Gestionează categoriile și promovarea." : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export function scopeLabel(m: Member, count = m.assigned.length) {
  return m.role === "root" || m.scope === "all"
    ? "Toate proiectele, inclusiv cele viitoare"
    : m.scope === "own"
      ? "Doar proiectele proprii"
      : count === 1
        ? "1 proiect selectat"
        : count + " proiecte selectate";
}
