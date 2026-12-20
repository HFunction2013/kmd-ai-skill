#!/usr/bin/env node
/**
 * Install the canonical skills/kmd folder into AI client skill directories.
 *
 * Examples:
 *   node scripts/install-skill.mjs --list
 *   node scripts/install-skill.mjs --agent agents --scope project
 *   node scripts/install-skill.mjs --agent trae-cn,qoder,codebuddy,qwen --scope project --project .
 *   node scripts/install-skill.mjs --agent claude,agents,trae-cn --scope user
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "skills", "kmd");

const AGENTS = {
  agents: { label: "AAIF .agents (Trae, Codex, Cursor, Gemini CLI, Kimi Code, Goose, Zed)", project: ".agents/skills/kmd", user: ".agents/skills/kmd" },
  claude: { label: "Claude Code", project: ".claude/skills/kmd", user: ".claude/skills/kmd" },
  trae: { label: "Trae (international)", project: ".trae/skills/kmd", user: ".trae/skills/kmd" },
  "trae-cn": { label: "Trae CN / TraeWork (ByteDance)", project: ".trae/skills/kmd", user: ".trae-cn/skills/kmd" },
  qoder: { label: "Qoder (Alibaba)", project: ".qoder/skills/kmd", user: ".qoder/skills/kmd" },
  codebuddy: { label: "CodeBuddy (Tencent)", project: ".codebuddy/skills/kmd", user: ".codebuddy/skills/kmd" },
  qwen: { label: "Qwen Code (Alibaba)", project: ".qwen/skills/kmd", user: ".qwen/skills/kmd" },
  minimax: { label: "MiniMax Code", project: ".minimax/skills/kmd", user: ".minimax/skills/kmd" },
  zcode: { label: "ZCode (Z.ai)", project: ".zcode/skills/kmd", user: ".zcode/skills/kmd" },
  cursor: { label: "Cursor", project: ".cursor/skills/kmd", user: ".cursor/skills/kmd" },
  copilot: { label: "GitHub Copilot / VS Code", project: ".github/skills/kmd", user: ".copilot/skills/kmd" },
  cline: { label: "Cline", project: ".cline/skills/kmd", user: ".cline/skills/kmd" },
  opencode: { label: "OpenCode", project: ".opencode/skills/kmd", user: ".opencode/skills/kmd" },
};

function usage() {
  console.log(`Usage: node scripts/install-skill.mjs [options]

Options:
  --agent, -a <names>   Comma-separated clients (default: agents; use all for every client)
  --scope <scope>       project (default) or user
  --project <dir>       Project directory for --scope project (default: current directory)
  --list                List supported clients and target paths
  -h, --help            Show this help

Clients: ${Object.keys(AGENTS).join(", ")}`);
}

function parseArgs(argv) {
  const opts = { agents: [], scope: "project", project: process.cwd(), list: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`missing value for ${a}`);
      return argv[++i];
    };
    if (a === "--list") opts.list = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "--agent" || a === "-a") opts.agents.push(...next().split(",").map((s) => s.trim()).filter(Boolean));
    else if (a.startsWith("--agent=")) opts.agents.push(...a.slice(8).split(",").map((s) => s.trim()).filter(Boolean));
    else if (a === "--scope") opts.scope = next();
    else if (a.startsWith("--scope=")) opts.scope = a.slice(8);
    else if (a === "--project") opts.project = path.resolve(next());
    else if (a.startsWith("--project=")) opts.project = path.resolve(a.slice(10));
    else throw new Error(`unknown option: ${a}`);
  }
  return opts;
}

let opts;
try {
  opts = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(`error: ${err.message}\n`);
  usage();
  process.exit(2);
}

if (opts.help) {
  usage();
  process.exit(0);
}

if (opts.list) {
  console.log("Supported clients (target folders contain kmd/SKILL.md):\n");
  for (const [key, a] of Object.entries(AGENTS)) {
    console.log(`${key.padEnd(10)} ${a.label}`);
    console.log(`           project: ${a.project}`);
    console.log(`           user:    ~/${a.user}`);
  }
  process.exit(0);
}

if (!["project", "user"].includes(opts.scope)) {
  console.error(`error: invalid scope '${opts.scope}' (expected project or user)`);
  process.exit(2);
}

if (!fs.existsSync(path.join(SRC, "SKILL.md"))) {
  console.error(`error: canonical skill not found at ${SRC}`);
  process.exit(1);
}

const requested = opts.agents.length ? opts.agents : ["agents"];
const names = [];
for (const name of requested) {
  if (name === "all") names.push(...Object.keys(AGENTS));
  else if (AGENTS[name]) names.push(name);
  else {
    console.error(`error: unknown agent '${name}'. Supported: ${Object.keys(AGENTS).join(", ")}, all`);
    process.exit(2);
  }
}

const base = opts.scope === "user" ? os.homedir() : opts.project;
const done = new Map();
for (const name of names) {
  const agent = AGENTS[name];
  const dest = path.join(base, opts.scope === "user" ? agent.user : agent.project);
  if (done.has(dest)) {
    done.get(dest).push(name);
    continue;
  }
  done.set(dest, [name]);
}

for (const [dest, labels] of done) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(SRC, dest, { recursive: true });
  if (process.platform !== "win32") {
    for (const script of ["kmd"]) {
      const p = path.join(dest, "scripts", script);
      if (fs.existsSync(p)) fs.chmodSync(p, 0o755);
    }
  }
  console.log(`[ok] ${labels.join(", ")} -> ${dest}`);
}