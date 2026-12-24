export const base =
  typeof location === "undefined"
    ? ""
    : (location.pathname.match(/^\/c\/[a-z]{2}(?=\/)/)?.[0] ?? "");
export const site = (path: string) => base + path;
export const currentPath = () => location.pathname.slice(base.length);
