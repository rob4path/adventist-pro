const fs = require("node:fs");
if (!fs.existsSync(".dev.vars"))
  fs.writeFileSync(
    ".dev.vars",
    "LOCAL_DEMO=1\nSUPER_ADMIN=admin@example.test\n",
    { mode: 0o600 },
  );
