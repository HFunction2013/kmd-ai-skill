# Client setup

Requirements: Node.js 18+ on `PATH`, and this repository/extracted release
folder (referred to below as `<KMD_SKILL_DIR>`). The bundled `kmd` binary is
found automatically under `bin/`.

## Claude Code (plugin + MCP)

From an extracted release or a clone:

```bash
claude --plugin-dir <KMD_SKILL_DIR>
```

Or install it as a local plugin marketplace / copy `.claude-plugin/` and the
skill folder into your Claude Code plugins directory. The included `.mcp.json`
starts the MCP server with `${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs`.

As a standalone skill, copy the skill folder:

```bash
mkdir -p ~/.claude/skills
cp -R <KMD_SKILL_DIR>/skills/kmd ~/.claude/skills/kmd
```

Then register the MCP server (user or project scope):

```bash
claude mcp add kmd --scope user -- node <KMD_SKILL_DIR>/mcp/server.mjs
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
      "args": ["<KMD_SKILL_DIR>/mcp/server.mjs"],
      "env": { "KMD_BIN": "<KMD_SKILL_DIR>/bin/kmd" }
    }
  }
}
```

On Windows use `bin\\kmd.exe` in `KMD_BIN` (or omit `KMD_BIN` so the server
finds `bin\\kmd.exe` automatically). Restart Claude Desktop after saving.

## Cursor

Create `.cursor/mcp.json` in your project (or `~/.cursor/mcp.json` globally):

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_SKILL_DIR>/mcp/server.mjs"]
    }
  }
}
```

Enable the server under **Settings → MCP**. You can also paste the contents of
`SKILL.md` into **Settings → Rules → Add Rule** so the agent knows the
recommended workflows.

## Windsurf

Edit `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_SKILL_DIR>/mcp/server.mjs"]
    }
  }
}
```

## Cline (VS Code)

Open the Cline MCP settings file (or **MCP Servers → Configure MCP Servers**)
and add:

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_SKILL_DIR>/mcp/server.mjs"]
    }
  }
}
```

Put `skills/kmd/SKILL.md` in a `.clinerules` directory/file or use it as a
custom instruction so Cline follows the login/download workflow.

## Continue (VS Code / JetBrains)

In `~/.continue/config.yaml` (or `config.json`), add an MCP server named `kmd`
with command `node` and argument `<KMD_SKILL_DIR>/mcp/server.mjs`; in YAML:

```yaml
mcpServers:
  - name: kmd
    command: node
    args:
      - <KMD_SKILL_DIR>/mcp/server.mjs
```

## Gemini CLI

Add to `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "kmd": {
      "command": "node",
      "args": ["<KMD_SKILL_DIR>/mcp/server.mjs"]
    }
  }
}
```

## Generic MCP client

Any MCP stdio client can launch:

```text
command: node
args:    ["<KMD_SKILL_DIR>/mcp/server.mjs"]
env:     KMD_BIN=<KMD_SKILL_DIR>/bin/kmd (optional)
```

The server speaks JSON-RPC 2.0 over stdio and accepts both newline-delimited
messages and `Content-Length` framing. It implements `initialize`, `ping`,
`tools/list`, `tools/call`, `resources/list`, `resources/read`,
`prompts/list`, and `logging/setLevel`.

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

- Use absolute paths in client configs; GUI clients often do not expand `~`.
- On Windows, if `node` is not found by the client, use the full path to
  `node.exe` (for example `C:\\Program Files\\nodejs\\node.exe`).
- Login sessions and `settings.ini` are stored by `kmd` (in user config dirs by
  default, or next to the binary after `kmd_portable` mode `on`). Copying the
  whole extracted folder after enabling portable mode preserves login state
  across devices.