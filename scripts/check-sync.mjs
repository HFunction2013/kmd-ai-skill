#!/usr/bin/env node
/** Verify version metadata and mirror files stay synchronized. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const version = read("VERSION").trim();
const kmdVersion = read("KMD_VERSION").trim();
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const errors = [];
if (!semver.test(version)) errors.push(`VERSION is not semver: ${version}`);
if (!semver.test(kmdVersion)) errors.push(`KMD_VERSION is not semver: ${kmdVersion}`);

const pkg = JSON.parse(read("mcp/package.json"));
const plugin = JSON.parse(read(".claude-plugin/plugin.json"));
if (pkg.version !== version) errors.push(`mcp/package.json version ${pkg.version} != VERSION ${version}`);
if (plugin.version !== version) errors.push(`.claude-plugin/plugin.json version ${plugin.version} != VERSION ${version}`);

const skill = read("skills/kmd/SKILL.md");
const fmMatch = skill.match(/^---\r?\n([\s\S]*?)\r?\n---/);
if (!fmMatch) errors.push("skills/kmd/SKILL.md missing frontmatter");
else {
  const fm = fmMatch[1];
  const get = (key) => fm.match(new RegExp(`^\\s*${key}:\\s*"?([^"\\n]+?)"?\\s*$`, "m"))?.[1];
  if (get("name") !== "kmd") errors.push(`SKILL.md name must be 'kmd' (got ${get("name")})`);
  if (get("version") !== version) errors.push(`SKILL.md metadata.version ${get("version")} != VERSION ${version}`);
  if (get("kmd_version") !== kmdVersion) errors.push(`SKILL.md metadata.kmd_version ${get("kmd_version")} != KMD_VERSION ${kmdVersion}`);
}

if (fs.existsSync(path.join(root, "SKILL.md"))) {
  errors.push("root SKILL.md must not exist: AAIF requires skill name to match its parent directory; keep the canonical copy at skills/kmd/SKILL.md");
}
for (const rel of ["skills/kmd/references/tools.md", "skills/kmd/references/clients.md", "skills/kmd/scripts/kmd", "skills/kmd/scripts/kmd.cmd", "skills/kmd/README.md", "AGENTS.md"]) {
  if (!fs.existsSync(path.join(root, rel))) errors.push(`missing required file: ${rel}`);
}
const clients = read("docs/clients.md");
const skillClients = read("skills/kmd/references/clients.md");
if (clients !== skillClients) errors.push("docs/clients.md and skills/kmd/references/clients.md are out of sync");

if (errors.length) {
  console.error("Sync check failed:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`OK: AAIF skill kmd v${version} (bundled kmd v${kmdVersion}), mirrors and version metadata in sync`);