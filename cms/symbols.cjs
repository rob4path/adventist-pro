const fs = require("node:fs");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { icons } = require("lucide-react");

// Each initial has a small sprite. No Lucide component library goes into the public JS.
module.exports = function buildSymbols(site) {
  const dir = "dist/assets/symbols";
  fs.mkdirSync(dir, { recursive: true });
  const sheets = new Map(),
    names = [];
  function add(sheet, id, drawing) {
    if (!sheets.has(sheet)) sheets.set(sheet, []);
    sheets
      .get(sheet)
      .push(
        '<symbol viewBox="0 0 24 24" id="' + id + '">' + drawing + "</symbol>",
      );
  }
  for (const component of Object.values(icons)) {
    const svg = renderToStaticMarkup(React.createElement(component));
    const name = svg.match(/class="lucide lucide-([a-z0-9-]+)\b/)[1];
    names.push(name);
    add(name[0], name, svg.slice(svg.indexOf(">") + 1, -6));
  }
  // Keep the existing artwork identical in the picker and in the catalog.
  const paths = site.split("const paths = {")[1].split("};")[0];
  for (const [, id, drawing] of paths.matchAll(/^\s*(\w+): '([^']+)'/gm))
    add("original", id, drawing);
  for (const [sheet, symbols] of sheets)
    fs.writeFileSync(
      dir + "/" + sheet + ".svg",
      '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join("") + "</svg>",
    );
  fs.copyFileSync("node_modules/lucide-react/LICENSE", dir + "/LICENSE.txt");
  fs.writeFileSync("shared/lucide.json", JSON.stringify(names));
  const custom = fs.readFileSync("shared/public-symbols.js", "utf8");
  if (!site.includes("const icon = name =>"))
    throw Error("Missing public icon renderer");
  fs.writeFileSync(
    "dist/site-ui.js",
    custom +
      "\n" +
      site.replace(
        "const icon = name =>",
        "const icon = name => customSymbol(name) || ",
      ),
  );
  fs.appendFileSync(
    "dist/style.css",
    "\nimg.icon{object-fit:contain}.icon.glyph{display:inline-grid;place-items:center;line-height:1;font-size:1em}\n",
  );
};
