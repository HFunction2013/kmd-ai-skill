#!/usr/bin/env node
/** Verify that root SKILL.md and skills/kmd/SKILL.md stay identical. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const a = fs.readFileSync(path.join(root, "SKILL.md"), "utf8");
const b = fs.readFileSync(path.join(root, "skills", "kmd", "SKILL.md"), "utf8");
if (a !== b) {
  console.error("SKILL.md and skills/kmd/SKILL.md are out of sync. Copy root SKILL.md to skills/kmd/SKILL.md.");
  process.exit(1);
}
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();
const pkg = JSON.parse(fs.readFileSync(path.join(root, "mcp", "package.json"), "utf8"));
const plugin = JSON.parse(fs.readFileSync(path.join(root, ".claude-plugin", "plugin.json"), "utf8"));
if (pkg.version !== version || plugin.version !== version) {
  console.error(`Version mismatch: VERSION=${version}, mcp/package.json=${pkg.version}, plugin.json=${plugin.version}`);
  process.exit(1);
}
console.log(`OK: SKILL.md in sync, version ${version}`);