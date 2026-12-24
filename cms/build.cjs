const fs = require("node:fs");
const src = "../src/";
const read = (p) => fs.readFileSync(src + p, "utf8");
fs.mkdirSync("dist/en", { recursive: true });
fs.cpSync("documentatie", "dist/documentatie", { recursive: true });
fs.cpSync(src + "assets", "dist/assets", { recursive: true });
fs.cpSync(src + "styles", "dist", { recursive: true });
for (const name of [
  "language",
  "theme",
  "ripple",
  "platform-menu",
  "promotion",
])
  fs.copyFileSync(src + "scripts/" + name + ".js", "dist/" + name + ".js");
require("./symbols.cjs")(
  read("scripts/site-ui.js").replace(
    "'adventist.pro.saved.v1'",
    "'adventist.pro.saved.v1'+countryBase",
  ),
);
const language = read("scripts/language.js")
  .replace(
    "const assetBase = document.documentElement.lang === 'en' ? '/assets/' : 'assets/';",
    "const countryBase=location.pathname.match(/^\\/c\\/[a-z]{2}(?=\\/)/)?.[0]||'';const assetBase=countryBase+'/assets/';",
  )
  .replace("'adventist.pro.language';", "'adventist.pro.language'+countryBase;")
  .replace(
    "'adventist.pro.languageScroll';",
    "'adventist.pro.languageScroll'+countryBase;",
  )
  .replace(
    "'/en' + location.pathname",
    "countryBase+'/en' + location.pathname.slice(countryBase.length)",
  );
fs.writeFileSync("dist/language.js", language);
fs.writeFileSync(
  "dist/promotion.js",
  read("scripts/promotion.js").replace(
    "  const figure =",
    "  if (promotion.appLabel) feature.querySelector('.featured-kicker').textContent = promotion.appLabel;\n  const figure =",
  ),
);
const strings = read("content/en/interface.json");
fs.writeFileSync(
  "dist/en/strings.js",
  "window.catalogStrings = " + strings + ";",
);
const app = read("scripts/app.js")
  .replaceAll("${project.title}", "${escapeText(project.title)}")
  .replaceAll("${project.summary}", "${escapeText(project.summary)}")
  .replaceAll("${project.url}", "${escapeText(project.url)}")
  .replaceAll("${url}", "${escapeText(url)}")
  .replaceAll("${label}", "${escapeText(label)}")
  .replaceAll("${item.name}", "${escapeText(item.name)}")
  .replaceAll("+ item.name +", "+ escapeText(item.name) +");
const helpers = `
function escapeText(value) {
 return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
}
for(const tile of document.querySelectorAll('.app-tile')) {
 const project=projects.find(p=>tile.getAttribute('href')==='proiecte/'+p.id+'/')
 if (!project) tile.remove()
 else tile.setAttribute('aria-label',project.title)
}
`;
for (const prefix of ["", "en/"])
  fs.writeFileSync(
    "dist/" + prefix + "app.js",
    helpers +
      read("scripts/search.js") +
      "\n" +
      app +
      "\n" +
      fs.readFileSync("catalog/mobile.js", "utf8"),
  );
fs.writeFileSync(
  "dist/404.html",
  '<!doctype html><meta charset="utf-8"><a href="/">Înapoi la catalog</a>',
);
fs.writeFileSync(
  "dist/_headers",
  "/documentatie/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Referrer-Policy: no-referrer\n/admin/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'\n",
);
fs.writeFileSync(
  "api/home.json",
  JSON.stringify(
    read("index.html").replaceAll(
      "adventist-pro.techandfriends.ro",
      "adventistpro-cms.techandfriends.ro",
    ),
  ),
);
fs.appendFileSync(
  "dist/style.css",
  fs.readFileSync("propose/link.css", "utf8"),
);
fs.appendFileSync(
  "dist/style.css",
  fs.readFileSync("catalog/mobile.css", "utf8"),
);
fs.copyFileSync("shared/links.js", "dist/proposal-links.js");
for (const file of ["proposal.js", "proposal.css"])
  fs.copyFileSync("propose/" + file, "dist/" + file);
Promise.all([import("./api/render.js"), import("./propose/page.js")]).then(
  ([{ homepage, languageToggle }, { proposalPage }]) => {
    for (const lang of ["ro", "en"]) {
      const dir = lang === "en" ? "dist/en/propune" : "dist/propune";
      fs.mkdirSync(dir, { recursive: true });
      const toggle = languageToggle(
        lang,
        lang === "en" ? "/propune/" : "/en/propune/",
      );
      fs.writeFileSync(dir + "/index.html", proposalPage(lang, toggle));
    }
    for (const prefix of ["", "en/"])
      fs.writeFileSync(
        "dist/" + prefix + "index.html",
        homepage(prefix ? "en" : "ro"),
      );
  },
);

// Reuse the catalog's actual card composition, including the original illustrated cards.
const cardCode = app.match(
  /function asset\(file,[\s\S]+?(?=function card\(project\))/,
)?.[0];
const cardCss = read("styles/style.css").match(
  /\.card-cover\{[\s\S]+?(?=\.card-body\{)/,
)?.[0];
if (!cardCode || !cardCss) throw Error("Missing catalog cover renderer");
fs.writeFileSync(
  "shared/card-art.js",
  [
    'import {site} from "../admin/base"; const assetBase = site("/assets/");',
    cardCode,
    "export {coverArt};",
    "export const cardStyles = " + JSON.stringify(cardCss),
  ].join("\n"),
);
