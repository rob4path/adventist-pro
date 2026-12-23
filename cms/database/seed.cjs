const fs = require("node:fs");
const {
  projects,
  categories,
  promotion,
} = require("../../src/content/catalog.js");
const en = require("../../src/content/en/projects.json");
const strings = require("../../src/content/en/interface.json");
const roTerms = require("../../src/content/search/ro.json"),
  enTerms = require("../../src/content/search/en.json");
const sql = (v) => "'" + JSON.stringify(v).replaceAll("'", "''") + "'";
const settings = categories
  .slice(1)
  .map((c) => ({ ...c, en: strings[c.name] }));
const output = [
  "INSERT INTO settings (id,categories,promotion) VALUES (1," +
    sql(settings) +
    "," +
    sql({ ...promotion, en: strings[promotion.appLabel] || "Latest app" }) +
    ");",
];
for (const [i, p] of projects.entries()) {
  const data = {
    ...p,
    en: en[p.id],
    roTerms: roTerms[p.id],
    enTerms: enTerms[p.id],
    links: p.links?.map((l) => ({ ...l, en: strings[l.label] })),
    mobileScreenshots: p.mobileScreenshots?.map((s) => ({
      ...s,
      labelEn: strings[s.label],
      altEn: strings[s.alt],
    })),
  };
  output.push(
    "INSERT INTO projects(id,owner,position,draft,live) SELECT '" +
      p.id +
      "',''," +
      i +
      ",v,v FROM (SELECT " +
      sql(data) +
      " AS v);",
  );
}
fs.writeFileSync(
  __dirname + "/migrations/0002_catalog.sql",
  output.join("\n") + "\n",
);
