// The form, moderation panel and Worker use the same classification. No network lookups.
export const maxLinks = 8;
/** @param {string} raw */
export function recognize(raw) {
  const value = raw.trim();
  if (!value || value.length > 2048 || /[\s\\\x00-\x1f]/.test(value))
    return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^https:\/\/[^/]/i.test(value))
    return null;
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(value) ? value : "https://" + value,
    );
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.href.length > 2048 ||
      !host.includes(".") ||
      /(?:\.(?:local|localhost|internal|lan|\d+)|\.)$/.test(host) ||
      host
        .split(".")
        .some((part) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
    )
      return null;
    url.hostname = host;
    const site = host
      .replace(/^www\./, "")
      .replace(/^m\.(?=(?:youtube|facebook|instagram)\.com$)/, "");
    const type =
      site === "play.google.com"
        ? "Android"
        : ["apps.apple.com", "itunes.apple.com"].includes(site)
          ? "iOS"
          : ["youtube.com", "youtu.be", "music.youtube.com"].includes(site)
            ? "youtube"
            : site === "instagram.com"
              ? "instagram"
              : site === "facebook.com"
                ? "facebook"
                : "Web";
    const href = url.href;
    for (const k of [...url.searchParams.keys()])
      if (/^(utm_|fbclid$|gclid$)/i.test(k)) url.searchParams.delete(k);
    url.searchParams.sort();
    const key = site + url.pathname.replace(/\/$/, "") + url.search + url.hash;
    return { href, type, site, key };
  } catch {
    return null;
  }
}

/** @type {Record<string,string>} */
export const linkNames = {
  Android: "Google Play",
  iOS: "App Store",
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
  Web: "Website",
};
/** @param {string[]} values */
export function analyzeLinks(values) {
  const links = values.map(recognize);
  const primary = links.findIndex((l) => l?.type === "Web");
  const seen = new Set(),
    stores = new Set();
  return links.map((l, i) => {
    if (!l) return { error: "invalid", primary: false };
    const store = ["Android", "iOS"].includes(l.type);
    const error = seen.has(l.key)
      ? "duplicate"
      : store && stores.has(l.type)
        ? "store"
        : "";
    seen.add(l.key);
    if (store) stores.add(l.type);
    return { ...l, primary: i === primary, error };
  });
}
