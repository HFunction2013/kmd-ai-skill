# kmd-ai-skill

AAIF **Agent Skills** + MCP Server for [KugouMusicDownloader (`kmd`)](https://github.com/HFunction2013/KugouMusicDownloader),
the Kugou Concept Edition (酷狗概念版) downloader. Also packaged in the
Claude Code plugin layout.

Every full release archive **bundles the matching `kmd` binary** for your
platform, so you do not need to download or install `kmd` separately.

## What you get

- **AAIF Agent Skills compliant skill**: canonical folder `skills/kmd/` with
  `name: kmd` matching the folder name, strict frontmatter (`name`,
  `description`, `license`, `compatibility`, string `metadata`), and optional
  `scripts/` + `references/` directories.
- **Wide client compatibility**: `.agents/skills/` layout plus an installer for
  Trae / Trae CN, Qoder, CodeBuddy, Qwen Code, Kimi Code, MiniMax Code, ZCode,
  Claude Code, Cursor, GitHub Copilot, Cline, OpenCode, Codex, and Gemini CLI.
- **Claude Code plugin**: `.claude-plugin/plugin.json` + `.mcp.json`.
- **Zero-dependency MCP server**: `mcp/server.mjs` (Node.js 18+, stdio, supports
  both newline-delimited JSON-RPC and `Content-Length` framing).
- **Bundled `kmd` binary**: `bin/kmd` (Unix) or `bin/kmd.exe` (Windows), chosen in
  the release archive for your OS/architecture.
- **Shell wrapper for skills**: `skills/kmd/scripts/kmd` and `kmd.cmd` forward to
  the bundled binary for AI clients without MCP support.
- **Full `kmd` feature coverage** through 30+ MCP tools:

| Area | Tools |
|---|---|
| Account | `kmd_version`, `kmd_whoami`, `kmd_config`, `kmd_login_qr`, `kmd_login_phone`, `kmd_login_password`, `kmd_login_refresh`, `kmd_logout` |
| Free daily VIP | `kmd_vip_status`, `kmd_vip_auto`, `kmd_vip_claim`, `kmd_vip_days` |
| Discovery | `kmd_search` (song / special / album / author / mv / lyric), `kmd_hot` |
| Downloads | `kmd_download_song`, `kmd_download_playlist` (incl. short links, ranges, threads, M3U8, lyrics, and saved default quality), `kmd_download_mv` |
| Lyrics | `kmd_lyric_search`, `kmd_lyric_download`, `kmd_lyric_decrypt` |
| Decryption | `kmd_decrypt` (`.kgm` / `.kgma` / `.vpr` / `.krc`, bundled unlock-music inside kmd) |
| Settings | `kmd_settings_show`, `kmd_settings_set_threads`, `kmd_settings_set_quality`, `kmd_portable` |
| GUI | `kmd_gui_start` (embedded tabs: 歌曲搜索 / 歌单下载 / 下载任务 / 设置, with saved quality selector) |
| Jobs / escape hatch | `kmd_job_start`, `kmd_job_status`, `kmd_job_send`, `kmd_job_cancel`, `kmd_job_list`, `kmd_run` |

## AAIF Agent Skills compatibility

This repository follows the open [Agent Skills specification](https://agentskills.io/specification)
(now stewarded by the Agentic AI Foundation under the Linux Foundation):

- `skills/kmd/SKILL.md` is the canonical skill. `name: kmd` matches the parent
  directory `kmd`; there is no root `SKILL.md` (repo root is not named `kmd`).
- Frontmatter uses only AAIF fields: `name`, `description` (under 1024 chars),
  `license`, `compatibility` (under 500 chars), and `metadata` (all string
  values). `allowed-tools` is intentionally omitted.
- `skills/kmd/references/tools.md` and `skills/kmd/references/clients.md` hold
  detailed reference material (progressive disclosure, main skill under 500
  lines).
- `skills/kmd/scripts/kmd` / `kmd.cmd` give filesystem-based agents a relative
  entry point to the bundled binary.
- Full release archives include `.agents/skills/kmd/` (AAIF standard project
  discovery directory) in addition to `skills/kmd/`.
- CI validates with both the official `skills-ref validate skills/kmd` and the
  local `scripts/validate-skill.mjs`.

### Install the skill for your AI client

From an extracted full archive or clone:

```bash
# List supported clients and paths
node scripts/install-skill.mjs --list

# AAIF .agents discovery (Trae, Codex, Cursor, Gemini CLI, Kimi Code, ...)
node scripts/install-skill.mjs --agent agents --scope project

# Domestic clients at once (project scope)
node scripts/install-skill.mjs --agent trae-cn,qoder,codebuddy,qwen,agents --scope project --project .

# Global user install
node scripts/install-skill.mjs --agent claude,agents,trae-cn,qoder --scope user
```

| Client | Project directory | User directory |
|---|---|---|
| AAIF `.agents` (Trae, Codex, Cursor, Gemini CLI, Kimi Code, Goose, Zed) | `.agents/skills/kmd/` | `~/.agents/skills/kmd/` |
| Trae (international) | `.trae/skills/kmd/` | `~/.trae/skills/kmd/` |
| Trae CN / TraeWork | `.trae/skills/kmd/` | `~/.trae-cn/skills/kmd/` |
| Qoder | `.qoder/skills/kmd/` | `~/.qoder/skills/kmd/` |
| CodeBuddy | `.codebuddy/skills/kmd/` | `~/.codebuddy/skills/kmd/` |
| Qwen Code | `.qwen/skills/kmd/` | `~/.qwen/skills/kmd/` |
| MiniMax Code | `.minimax/skills/kmd/` | `~/.minimax/skills/kmd/` |
| ZCode | `.zcode/skills/kmd/` | `~/.zcode/skills/kmd/` |
| Claude Code | `.claude/skills/kmd/` | `~/.claude/skills/kmd/` |
| Cursor | `.cursor/skills/kmd/` | `~/.cursor/skills/kmd/` |
| GitHub Copilot / VS Code | `.github/skills/kmd/` | `~/.copilot/skills/kmd/` |
| Cline | `.cline/skills/kmd/` | `~/.cline/skills/kmd/` |
| OpenCode | `.opencode/skills/kmd/` | `~/.opencode/skills/kmd/` |

For platforms that upload a skill zip (Trae/TraeWork/WorkBuddy/Lenovo style),
use `kmd-skill_<version>.zip` whose root contains `SKILL.md`. For SkillHub-style
uploads, use `kmd-skill_<version>_folder.zip` whose top-level folder is `kmd/`.
See [docs/clients.md](docs/clients.md) for MCP configuration in every client.

## Quick start (full archive)

1. Download the full archive for your platform from Releases and extract it.

   | Platform | Archive | Bundled binary |
   |---|---|---|
   | Windows x64 / ARM64 | `kmd-ai-skill_<version>_windows_<arch>.zip` | `bin/kmd.exe` |
   | macOS Intel / Apple Silicon | `kmd-ai-skill_<version>_darwin_<arch>.tar.gz` | `bin/kmd` |
   | Linux x64 / ARM64 | `kmd-ai-skill_<version>_linux_<arch>.tar.gz` | `bin/kmd` |

   On macOS/Linux run `chmod +x bin/kmd mcp/server.mjs skills/kmd/scripts/kmd`
   if the archive was extracted by a tool that drops executable bits.

2. Point your AI client at the MCP server. Generic config:

   ```json
   {
     "mcpServers": {
       "kmd": {
         "command": "node",
         "args": ["/absolute/path/to/kmd-ai-skill/mcp/server.mjs"],
         "env": { "KMD_BIN": "/absolute/path/to/kmd-ai-skill/bin/kmd" }
       }
     }
   }
   ```

   `KMD_BIN` is optional when using the standard `bin/<os>-<arch>/kmd` or
   `bin/kmd` layout — the server finds it automatically. Print a ready config
   with `node scripts/print-config.mjs`.

3. Install the skill into your client (or use the extracted `.agents/skills/kmd/`
   directly in Trae CN / Codex / Cursor / Gemini CLI / Kimi Code projects).

## MCP server

- Transport: stdio (stdout carries JSON-RPC only; logs go to stderr).
- Protocol versions: `2025-06-18`, `2025-03-26`, `2024-11-05` (negotiated on initialize).
- Resources: `kmd://skill` (reads `skills/kmd/SKILL.md`), `kmd://version`, `kmd://help`.
- Binary resolution order: `KMD_BIN` → `bin/<platform>-<arch>/kmd(.exe)` → `bin/kmd(.exe)` → `kmd` on `PATH`.
- Environment variables: `KMD_BIN`, `KMD_CONFIG`, `KMD_KGG_DB`, `KMD_TIMEOUT`,
  `KMD_WORKDIR`, `KMD_DEBUG=1`.

Long-running actions (QR login, phone login waiting for an SMS code, playlist
downloads, the web GUI) run as background jobs. The server returns a `job_id`;
poll `kmd_job_status`, feed stdin with `kmd_job_send`, or stop with
`kmd_job_cancel`. Any future or advanced `kmd` command is reachable through
`kmd_run`.

## CLI fallback

The bundled binary can also be used directly, either via the skill wrapper or
`bin/kmd`:

```bash
./skills/kmd/scripts/kmd --help
./skills/kmd/scripts/kmd login qr
./skills/kmd/scripts/kmd vip auto --json
./skills/kmd/scripts/kmd search --json "周杰伦 晴天"
./skills/kmd/scripts/kmd download <hash> --lyric --out ./downloads
./skills/kmd/scripts/kmd download-playlist "https://t1.kugou.com/..." --lyric --m3u --out ./downloads
./skills/kmd/scripts/kmd settings quality flac
./skills/kmd/scripts/kmd gui --out ./downloads
```

## Repository layout

```
skills/kmd/SKILL.md               Canonical AAIF skill (name matches folder)
skills/kmd/references/tools.md    Full MCP tool and CLI reference
skills/kmd/references/clients.md  Mirror of docs/clients.md
skills/kmd/scripts/kmd|kmd.cmd    CLI wrappers for skill-only installs
.claude-plugin/plugin.json        Claude Code plugin manifest
.mcp.json                         Claude Code MCP config
mcp/server.mjs                    Zero-dependency MCP server
mcp/package.json                  Node metadata
docs/clients.md                   Client setup guides (global + domestic AI tools)
scripts/install-skill.mjs         Install skill into client directories
scripts/validate-skill.mjs        Local AAIF spec validator
scripts/check-sync.mjs            Version and mirror consistency check
scripts/print-config.mjs          Prints a local MCP config
scripts/package-release.sh        Builds bundles and AAIF skill zips
tests/                            Node test suite with a fake kmd binary
.github/workflows/                CI (incl. official skills-ref) and Release
AGENTS.md                         AAIF AGENTS.md guide for coding agents
VERSION                           Skill/MCP package version
KMD_VERSION                       Bundled upstream kmd binary version
```

## Versioning

`VERSION` is the version of this skill/MCP package; `KMD_VERSION` is the
version of the upstream `kmd` binary bundled in full archives. They move
independently: a skill-only change bumps `VERSION` and reuses the current
`KMD_VERSION`; a `kmd` feature release bumps both and republishes the skill.

## Development

```bash
node scripts/check-sync.mjs
node scripts/validate-skill.mjs skills/kmd
node --check mcp/server.mjs
node --test tests/*.test.mjs
skills-ref validate skills/kmd   # official validator, installed in CI
```

When `KugouMusicDownloader` (`kmd`) releases a new version or feature:

1. Update `KMD_VERSION` and bump `VERSION` in `VERSION`,
   `mcp/package.json`, `.claude-plugin/plugin.json`, and
   `skills/kmd/SKILL.md` metadata.
2. Update `skills/kmd/SKILL.md`, `skills/kmd/references/tools.md`,
   `mcp/server.mjs`, and tests for any new functionality.
3. Tag `v<version>`. The Release workflow downloads the upstream `kmd`
   archives for all six targets, bundles the binaries, validates the packaged
   AAIF skill, and publishes the full bundles plus skill-only zips and
   `checksums.txt`.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).