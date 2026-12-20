# Client setup

The `kmd` skill follows the **AAIF Agent Skills** open specification
(https://agentskills.io/specification). A skill is a folder named after its
`name` field containing `SKILL.md` (YAML frontmatter + Markdown instructions)
plus optional `scripts/`, `references/`, and `assets/`. The canonical skill is
`skills/kmd/`; its `name: kmd` matches the folder name.

There are two independent integration layers:

1. **Skill layer** (instructions/workflow): copy the `skills/kmd` folder into
   your AI client's skill directory. Works in every AAIF-compatible client,
   including ones without MCP support.
2. **MCP layer** (tools): register `mcp/server.mjs` as a stdio MCP server with
   Node.js 18+. The server automatically finds the bundled binary at `bin/kmd`
   (Unix) or `bin/kmd.exe` (Windows).

Requirements: Node.js 18+ on `PATH` for MCP. The `kmd` binary is bundled in
the full release archive (referred to below as `<KMD_DIR>`). Skills-only zips
contain no binary; pair them with an extracted full archive or set `KMD_BIN`.

## Quick install with the helper

From an extracted full release archive or clone:

```bash
# List supported clients and their paths
node scripts/install-skill.mjs --list

# Install for AAIF .agents discovery in the current project
node scripts/install-skill.mjs --agent agents --scope project

# Install for several domestic clients at once (project scope)
node scripts/install-skill.mjs --agent trae-cn,qoder,codebuddy,qwen,agents --scope project --project .

# Install globally for your user account
node scripts/install-skill.mjs --agent claude,agents,trae-cn,qoder --scope user
```

Supported `--agent` values: `agents`, `claude`, `trae`, `trae-cn`, `qoder`,
`codebuddy`, `qwen`, `minimax`, `zcode`, `cursor`, `copilot`, `cline`,
`opencode`, `all`. Project paths are relative to `--project`; user paths are
relative to your home directory.

## AAIF standard discovery (`.agents/skills/`)

The Agent Skills specification uses `.agents/skills/` as the shared project
directory. TRAE CN, Codex, Cursor, Gemini CLI, Kimi Code, Goose, Zed, and other
clients read it (TRAE requires enabling **Settings → Skills & Commands →
Import Settings → Enable `.agents` skills directory**).

- Project: `<project>/.agents/skills/kmd/`
- User: `~/.agents/skills/kmd/`

Full release archives include a ready-to-use `.agents/skills/kmd/` copy next to
`skills/kmd/`. Cloning this repository? Run
`node scripts/install-skill.mjs --agent agents --scope project`.

## TRAE / TRAE CN (字节跳动)

- Project skills: `<project>/.trae/skills/kmd/`
- Global TRAE CN (macOS/Linux): `~/.trae-cn/skills/kmd/`
- Global TRAE CN (Windows): `%userprofile%/.trae-cn/skills/kmd/`
- Global TRAE international: `~/.trae/skills/kmd/`
- `.agents/skills/` is also supported when enabled.

Install with `--agent trae-cn` (or `trae`) and scope `project` or `user`.
Manual install in the IDE: **Settings → Skills & Commands → Create → Upload**
a `SKILL.md` or a zip containing `SKILL.md` at its root. Use
`kmd-skill_<version>.zip` (flat layout) for direct upload; it carries
`SKILL.md`, `scripts/`, `references/`, and `README.md`.

## Qoder (阿里巴巴)

- Project: `<project>/.qoder/skills/kmd/`
- User: `~/.qoder/skills/kmd/`
- `qodercli` shows installed skills with `/skills`.

Install with `--agent qoder --scope project|user`.

## CodeBuddy (腾讯)

- Project: `<project>/.codebuddy/skills/kmd/`
- User: `~/.codebuddy/skills/kmd/`

Install with `--agent codebuddy`. SkillHub uploads expect a zip whose top-level
folder is the skill name (`kmd/SKILL.md`): use
`kmd-skill_<version>_folder.zip`.

## Qwen Code (阿里通义)

- Project: `<project>/.qwen/skills/kmd/`
- User: `~/.qwen/skills/kmd/`

Install with `--agent qwen`.

## Kimi Code (月之暗面), MiniMax Code, ZCode

- Kimi Code reads AAIF `.agents/skills/kmd/` (`--agent agents`).
- MiniMax Code: `<project>/.minimax/skills/kmd/` or `~/.minimax/skills/kmd/`
  (`--agent minimax`), and also `.agents/skills/`.
- ZCode: `<project>/.zcode/skills/kmd/` or `~/.zcode/skills/kmd/`
  (`--agent zcode`), and also `.agents/skills/`.

## Claude Code

- Project: `<project>/.claude/skills/kmd/`
- User: `~/.claude/skills/kmd/`

```bash
node scripts/install-skill.mjs --agent claude --scope user
```

Plugin + MCP (from an extracted release or clone):

```bash
claude --plugin-dir <KMD_DIR>
claude mcp add kmd --scope user -- node <KMD_DIR>/mcp/server.mjs
```

`.claude-plugin/plugin.json` and `.mcp.json` are included. `.mcp.json`
launches `${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs`.

## Cursor

- Project skill: `.cursor/skills/kmd/` (optional, also reads `.agents/skills/kmd/`)
- MCP: `.cursor/mcp.json` in the project or `~/.cursor/mcp.json` globally.

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_DIR>/mcp/server.mjs"]
    }
  }
}
```

Enable the server under **Settings → MCP**.

## GitHub Copilot / VS Code

- Project skill: `.github/skills/kmd/` (also reads `.agents/skills/kmd/`)
- User skill: `~/.copilot/skills/kmd/`

Install with `--agent copilot`. VS Code also reads Agent Skills from
`.claude/skills/` and `.agents/skills/` for the corresponding harnesses.

## Windsurf, Cline, OpenCode

- Windsurf: reads `.agents/skills/kmd/` (or `~/.agents/skills/kmd/`). MCP config:
  `~/.codeium/windsurf/mcp_config.json`.
- Cline: `.cline/skills/kmd/` or `~/.cline/skills/kmd/` (`--agent cline`).
- OpenCode: `.opencode/skills/kmd/` or `~/.opencode/skills/kmd/`
  (`--agent opencode`), also reads `.agents/skills/`.

MCP config for Cline / Windsurf (same JSON shape):

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_DIR>/mcp/server.mjs"]
    }
  }
}
```

## Claude Desktop

Edit `claude_desktop_config.json`:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_DIR>/mcp/server.mjs"],
      "env": { "KMD_BIN": "<KMD_DIR>/bin/kmd" }
    }
  }
}
```

On Windows use `bin\\kmd.exe` in `KMD_BIN`, or omit `KMD_BIN` so the server
finds `bin\\kmd.exe` automatically. Restart Claude Desktop after saving.

## Continue, Gemini CLI, generic MCP clients

Gemini CLI (`~/.gemini/settings.json`):

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_DIR>/mcp/server.mjs"]
    }
  }
}
```

Continue (`~/.continue/config.yaml`):

```yaml
mcpServers:
  - name: kmd
    command: node
    args:
      - <KMD_DIR>/mcp/server.mjs
```

Any MCP stdio client can launch `node <KMD_DIR>/mcp/server.mjs`. The server
speaks JSON-RPC 2.0 over stdio, accepts both newline-delimited messages and
`Content-Length` framing, and implements `initialize`, `ping`, `tools/list`,
`tools/call`, `resources/list`, `resources/read`, `prompts/list`, and
`logging/setLevel`. Print a local config with `node scripts/print-config.mjs`.

## Clients without MCP

The skill still works through the bundled CLI when the client has shell access:
`./scripts/kmd ...` from the skill root (Unix) or `scripts\kmd.cmd ...`
(Windows). If the skill was installed outside the full release archive, set
`KMD_BIN` to the extracted `bin/kmd` or `bin/kmd.exe`, or add `kmd` to `PATH`.
Every operation listed in `references/tools.md` has a CLI equivalent.

## Environment variables

| Variable | Meaning |
|---|---|
| `KMD_BIN` | Path to a custom `kmd` executable. |
| `KMD_CONFIG` | Passed as `--config` to kmd (login/config file path). |
| `KMD_KGG_DB` | Passed as `--kgg-db` to kmd. |
| `KMD_TIMEOUT` | Passed as `--timeout` to kmd (seconds). |
| `KMD_WORKDIR` | Default working directory for tool calls (default: server process cwd). |
| `KMD_DEBUG=1` | Pass `--debug` to kmd. |

## Notes

- Use absolute paths in MCP client configs; GUI clients often do not expand `~`.
- On Windows, if `node` is not found by the client, use the full path to
  `node.exe` (for example `C:\\Program Files\\nodejs\\node.exe`).
- Login sessions and `settings.ini` are stored by `kmd` (in user config dirs by
  default, or next to the binary after `kmd_portable` mode `on`). Copying the
  whole extracted folder after enabling portable mode preserves login state
  across devices.
- Skill-only upload packages: `kmd-skill_<version>.zip` has `SKILL.md` at the zip
  root (TRAE/TraeWork/WorkBuddy/Lenovo-style uploads);
  `kmd-skill_<version>_folder.zip` wraps everything in a `kmd/` folder
  (SkillHub-style uploads). Full platform archives include the `kmd` binary,
  MCP server, docs, and an `.agents/skills/kmd/` copy.