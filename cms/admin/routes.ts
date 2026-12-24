import { site, currentPath } from "./base";
import { useEffect, useState } from "react";
import { discardChanges, useConfirm } from "./confirm";
export const paths: Record<string, string> = {
  "Prezentare generală": "/admin/",
  Proiecte: "/admin/projects/",
  Propuneri: "/admin/proposals/",
  Catalog: "/admin/settings/",
  Țări: "/admin/countries/",
  Identitate: "/admin/country/",
  Bibliotecă: "/admin/library/",
  Echipă: "/admin/team/",
  Activitate: "/admin/activity/",
  "Contul meu": "/admin/account/",
};
const tabs: Record<string, string> = {
  Prezentare: "",
  Imagini: "images/",
  Conținut: "content/",
  Linkuri: "links/",
  Căutare: "search/",
  Istoric: "history/",
};
export const filters: Record<string, string> = {
  Toate: "",
  Publicate: "published",
  Ciorne: "drafts",
  Coș: "trash",
};
export const projectPath = (id: string, tab = "Prezentare") =>
  (id ? paths.Proiecte + id + "/" : "/admin/new/") + tabs[tab];
export type Go = (path: string, replace?: boolean) => void;
function current() {
  const legacy = new URLSearchParams(location.search).get("propunere");
  if (currentPath() === "/admin/" && legacy && /^[1-9]\d*$/.test(legacy))
    return paths.Propuneri + legacy + "/";
  return currentPath().replace(/\/?$/, "/") + location.search;
}
function parse(path: string) {
  const url = new URL(path, location.origin);
  const project = url.pathname.match(
    /^\/admin\/(?:projects\/([a-z0-9-]+)|new)\/(.*)$/,
  );
  const proposal = url.pathname.match(/^\/admin\/proposals\/([1-9]\d*)\/$/);
  const tab = Object.keys(tabs).find((k) => tabs[k] === project?.[2]);
  const section =
    project && tab && (project[1] || tab !== "Istoric")
      ? "Proiecte"
      : proposal
        ? "Propuneri"
        : (Object.keys(paths).find((k) => paths[k] === url.pathname) ?? "");
  const filter =
    Object.keys(filters).find(
      (k) => filters[k] === url.searchParams.get("filter"),
    ) ?? "Toate";
  return {
    section,
    lang:
      url.searchParams.get("lang") === "en" ? ("en" as const) : ("ro" as const),
    filter,
    tab: tab ?? "Prezentare",
    proposal: proposal?.[1],
    id: project ? project[1] || "" : undefined,
  };
}
export function useRoute(dirty: boolean) {
  const ask = useConfirm();
  const [path, setPath] = useState(current);
  const route = parse(path);
  function change(next: string, replace = false) {
    if (next !== currentPath() + location.search || location.hash)
      history[replace ? "replaceState" : "pushState"](null, "", site(next));
    setPath(next);
    if (route.id === undefined || route.id !== parse(next).id)
      window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!location.hash && path !== currentPath() + location.search)
      history.replaceState(null, "", site(path));
    document.title = (route.section || "Administrare") + " · adventist.pro";
    const back = () => {
      if (location.hash) return;
      const next = current();
      if (dirty && route.id !== undefined && parse(next).id !== route.id) {
        history.pushState(null, "", site(path));
        ask(discardChanges(() => change(next, true)));
      } else setPath(next);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [path, dirty]);
  return { ...route, go: change };
}
