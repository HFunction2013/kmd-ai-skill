#!/usr/bin/env node
/** Print ready-to-paste MCP server configuration JSON for this checkout. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = path.join(root, "mcp", "server.mjs");
const bin = process.platform === "win32"
  ? path.join(root, "bin", `${process.platform}-${process.arch}`, "kmd.exe")
  : path.join(root, "bin", `${process.platform}-${process.arch}`, "kmd");
const config = {
  mcpServers: {
    kmd: {
      command: "node",
      args: [server],
      env: fs.existsSync(bin) ? { KMD_BIN: bin } : {},
    },
  },
};
process.stdout.write(JSON.stringify(config, null, 2) + "\n");