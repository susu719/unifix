const fs = require("node:fs");
const path = require("node:path");

const serverDir = path.join(__dirname, "..", "dist", "server");
fs.mkdirSync(serverDir, { recursive: true });

fs.writeFileSync(
  path.join(serverDir, "index.js"),
  `export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
`,
  "utf8",
);
