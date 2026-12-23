const fs = require("node:fs");
if (!fs.existsSync(".dev.vars"))
  fs.writeFileSync(
    ".dev.vars",
    "LOCAL_DEMO=1\nSUPER_ADMIN=admin@example.test\n",
    { mode: 0o600 },
  );
// Wrangler uses the first production route as the simulated host unless we omit it.
const source = fs.readFileSync("wrangler.jsonc", "utf8");
const cfg = JSON.parse(source.replace(/,\s*([}\]])/g, "$1"));
delete cfg.routes;
delete cfg.send_email;
cfg.d1_databases[0].database_id = "00000000-0000-0000-0000-000000000001";
fs.writeFileSync("wrangler.local.json", JSON.stringify(cfg, null, 2));
