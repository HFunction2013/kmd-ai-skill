# kmd-ai-skill

Claude-style **AI Skill + MCP Server** for [KugouMusicDownloader (`kmd`)](https://github.com/HFunction2013/KugouMusicDownloader),
the Kugou Concept Edition (酷狗概念版) downloader.

Every release archive **bundles the matching `kmd` binary** for your platform, so
you do not need to download or install `kmd` separately.

## What you get

- **Claude-style skill**: `SKILL.md` (also mirrored in `skills/kmd/SKILL.md`),
  plus `.claude-plugin/plugin.json` and `.mcp.json` for Claude Code plugin loading.
- **Zero-dependency MCP server**: `mcp/server.mjs` (Node.js 18+, stdio, supports
  both newline-delimited JSON-RPC and `Content-Length` framing).
- **Bundled `kmd` binary**: `bin/kmd` (Unix) or `bin/kmd.exe` (Windows), chosen in
  the release archive for your OS/architecture.
- **Full `kmd` feature coverage** through 30+ MCP tools:

| Area | Tools |
|---|---|
| Account | `kmd_version`, `kmd_whoami`, `kmd_config`, `kmd_login_qr`, `kmd_login_phone`, `kmd_login_password`, `kmd_login_refresh`, `kmd_logout` |
| Free daily VIP | `kmd_vip_status`, `kmd_vip_auto`, `kmd_vip_claim`, `kmd_vip_days` |
| Discovery | `kmd_search` (song / special / album / author / mv / lyric), `kmd_hot` |
| Downloads | `kmd_download_song`, `kmd_download_playlist` (incl. short links, ranges, threads, M3U8, lyrics), `kmd_download_mv` |
| Lyrics | `kmd_lyric_search`, `kmd_lyric_download`, `kmd_lyric_decrypt` |
| Decryption | `kmd_decrypt` (`.kgm` / `.kgma` / `.vpr` / `.krc`, bundled unlock-music inside kmd) |
| Settings | `kmd_settings_show`, `kmd_settings_set_threads`, `kmd_portable` |
| GUI | `kmd_gui_start` |
| Jobs / escape hatch | `kmd_job_start`, `kmd_job_status`, `kmd_job_send`, `kmd_job_cancel`, `kmd_job_list`, `kmd_run` |

## Quick start

1. Download the archive for your platform from
   [Releases](https://github.com/HFunction2013/kmd-ai-skill/releases) and extract it.

   | Platform | Archive | Bundled binary |
   |---|---|---|
   | Windows x64 / ARM64 | `kmd-ai-skill_<version>_windows_<arch>.zip` | `bin/kmd.exe` |
   | macOS Intel / Apple Silicon | `kmd-ai-skill_<version>_darwin_<arch>.tar.gz` | `bin/kmd` |
   | Linux x64 / ARM64 | `kmd-ai-skill_<version>_linux_<arch>.tar.gz` | `bin/kmd` |

   On macOS/Linux run `chmod +x bin/kmd mcp/server.mjs` if the archive was
   extracted by a tool that drops executable bits.

2. Point your AI client at the MCP server. The generic config is:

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
   `bin/kmd` layout — the server finds it automatically.

3. Client-specific instructions (Claude Desktop, Claude Code, Cursor, Windsurf,
   Cline, Continue, Gemini CLI, generic MCP) are in
   [docs/clients.md](docs/clients.md).

You can print a ready-to-paste config for your local checkout with:

```bash
node scripts/print-config.mjs
```

## MCP server

- Transport: stdio (stdout carries JSON-RPC only; logs go to stderr).
- Protocol versions: `2025-06-18`, `2025-03-26`, `2024-11-05` (negotiated on initialize).
- Resources: `kmd://skill`, `kmd://version`, `kmd://help`.
- Binary resolution order: `KMD_BIN` → `bin/<platform>-<arch>/kmd(.exe)` → `bin/kmd(.exe)` → `kmd` on `PATH`.
- Environment variables: `KMD_BIN`, `KMD_CONFIG`, `KMD_KGG_DB`, `KMD_TIMEOUT`,
  `KMD_WORKDIR`, `KMD_DEBUG=1`.

Long-running actions (QR login, phone login waiting for an SMS code, playlist
downloads, the web GUI) run as background jobs. The server returns a `job_id`;
poll `kmd_job_status`, feed stdin with `kmd_job_send`, or stop with
`kmd_job_cancel`. Any future or advanced `kmd` command is reachable through
`kmd_run`.

## CLI fallback

The bundled binary can also be used directly:

```bash
./bin/kmd --help
./bin/kmd login qr
./bin/kmd vip auto --json
./bin/kmd search --json "周杰伦 晴天"
./bin/kmd download <hash> --lyric --out ./downloads
./bin/kmd download-playlist "https://t1.kugou.com/..." --lyric --m3u --out ./downloads
./bin/kmd gui --out ./downloads
```

## Repository layout

```
SKILL.md                      Claude-style skill (root copy)
skills/kmd/SKILL.md           Mirrored skill used by plugin loaders
.claude-plugin/plugin.json    Claude Code plugin manifest
.mcp.json                     Claude Code MCP config
mcp/server.mjs                Zero-dependency MCP server
mcp/package.json              Node metadata
docs/clients.md               Client setup guides
scripts/check-sync.mjs        Guarantees the two SKILL.md copies and versions match
scripts/print-config.mjs      Prints a local MCP config
scripts/package-release.sh    Builds release archives from upstream kmd archives
tests/                        Node test suite with a fake kmd binary
.github/workflows/            CI and Release workflows
```

## Development

```bash
node --check mcp/server.mjs
node scripts/check-sync.mjs
node --test tests/*.test.mjs
```

When `KugouMusicDownloader` (`kmd`) releases a new version or feature:

1. Bump `VERSION`, `mcp/package.json`, and `.claude-plugin/plugin.json` to the
   same version as kmd.
2. Update `SKILL.md` (and copy it to `skills/kmd/SKILL.md`) plus `mcp/server.mjs`
   tools/docs for any new functionality.
3. Tag `v<version>`. The Release workflow downloads the upstream `kmd`
   archives for all six targets, bundles the binaries, and publishes
   `kmd-ai-skill` release archives with `checksums.txt`.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).