---
name: kmd
description: Kugou Music (酷狗音乐/酷狗概念版) downloader skill backed by the bundled kmd CLI and MCP server. Use when the user wants to log in to Kugou, claim the free daily VIP (每日免费VIP), search Kugou songs/playlists/albums/artists/MVs/lyrics, download songs, playlists or MVs with lyrics (搜索、下载歌曲/歌单/MV/歌词), decrypt KGM/KRC files (KGM解密、歌词解密), configure download threads and default quality, toggle portable mode, or run the local KMD web GUI (with tabbed pages and a quality selector). The release archive already bundles the matching kmd binary for Windows, macOS, and Linux; do not ask the user to download kmd separately.
license: MIT
compatibility: Requires Node.js 18+ only for the optional MCP server; the matching kmd binary for Windows, macOS, or Linux is bundled in each release archive. Network access is needed for Kugou API features. Works in any AAIF Agent Skills client, including Claude Code, Trae, Qoder, CodeBuddy, Qwen Code, Kimi Code, Cursor, Codex, and Gemini CLI.
metadata:
  author: HFunction2013
  version: "0.1.9"
  kmd_version: "0.1.8"
  upstream: HFunction2013/KugouMusicDownloader
  repository: HFunction2013/kmd-ai-skill
  license: MIT
---

# KMD — KugouMusicDownloader AI Skill

This skill exposes **all `kmd` functionality** through MCP tools named `kmd_*`
and through the bundled `kmd` command line binary. It follows the AAIF Agent
Skills specification (agentskills.io).

## Where things live

In a full release archive, the skill folder is `skills/kmd/`:

- `scripts/kmd` (Unix) and `scripts/kmd.cmd` (Windows) are wrappers that run the
  bundled binary. From the skill root, run `./scripts/kmd --help`.
- `references/tools.md` is the full MCP tool and CLI flag reference.
- `references/clients.md` explains MCP configuration for every supported client.
- The bundled binary is at `../../bin/kmd` or `../../bin/kmd.exe` relative to the
  skill root. The MCP server is at `../../mcp/server.mjs`.

If the skill was installed standalone (for example `.agents/skills/kmd/`), the
wrapper uses `$KMD_BIN` or `kmd` from `PATH`; in that case point `KMD_BIN` at an
extracted full release archive's binary, or ask the user to extract the full
archive.

## Core rules

- Prefer the MCP tools (`kmd_*`) when the client has MCP configured. Otherwise
  run the wrapper `scripts/kmd` (or `scripts/kmd.cmd`) through the shell.
- Check login state with `kmd_whoami` / `kmd whoami --json` before account
  actions. If not logged in, offer QR login (`kmd_login_qr` / `kmd login qr`),
  phone login (`kmd_login_phone` / `kmd login phone`), or password login
  (`kmd_login_password` / `kmd login password`).
- Daily free Concept VIP: call `kmd_vip_auto` / `kmd vip auto --json` after
  login. It is safe to call repeatedly.
- Search before downloading, then use exact metadata:
  1. `kmd_search` (`type="song"`) or `kmd search --type song --json <keywords>`
     returns `FileHash`, `AlbumID`, `MixSongID` (also called `album_audio_id`),
     `SingerName`, `SongName`.
  2. Download with `kmd_download_song` or `kmd download <hash> --album-id <id>
     --album-audio-id <mixsongid> --name "歌手 - 歌名" --lyric`.
- Playlists accept a `global_collection_id`, full Kugou URL, share text, or
  short link such as `https://t1.kugou.com/...` directly in
  `kmd_download_playlist` / `kmd download-playlist`. Use `list_only=true` for a
  track preview.
- Long operations (QR login, phone login waiting for SMS, playlist downloads,
  GUI) run as background jobs in MCP: poll `kmd_job_status`, optionally wait with
  `wait_seconds`, feed stdin with `kmd_job_send`, and stop with
  `kmd_job_cancel`. In CLI mode, run them directly in a terminal or background
  process.
- Never invent hashes, URLs, lyric IDs, or download results. Report actual tool
  output and errors faithfully.
- Respect copyright and only download content the user is entitled to access.

## Common workflows

### Login

1. QR login: call `kmd_login_qr` (or `kmd login qr`). It returns a `job_id` in
   MCP. Poll `kmd_job_status` and show `qr_url` (or the ASCII QR in `output`) to
   the user; ask them to scan with the Kugou / Kugou Concept Edition app. After
   completion, call `kmd_whoami` and `kmd_vip_auto`.
2. Phone login:
   - With code: `kmd_login_phone` with `mobile` and `code`.
   - Without code: `kmd_login_phone` with `mobile` sends the SMS and waits. Poll
     `kmd_job_status`, ask the user for the code, then call `kmd_job_send`.
   - CLI: `kmd login phone <mobile>` and enter the code when prompted.
3. Password login: `kmd_login_password` with `username` and `password`.
4. Refresh token with `kmd_login_refresh`; logout with `kmd_logout`.

### Search and download

- Search songs/playlists/albums/artists/MVs/lyrics: `kmd_search` with `type` set
  to `song`, `special`, `album`, `author`, `mv`, or `lyric`.
- Song plus decrypted lyric: `kmd_download_song` with `hash`, `album_id`,
  `album_audio_id`, `name`, `output_dir`, `quality`, `lyric`, `lyric_format`.
- Playlist: `kmd_download_playlist` with `playlist`, `output_dir`, `quality`,
  `lyric`, `threads`, `m3u`, `start`/`end`/`limit`, `flat`, `overwrite`.
  Defaults to a background job; poll the returned `job_id`.
- `quality` is optional on both download tools. When omitted, kmd uses the
  persisted `quality` value in `settings.ini` (initially `auto`), so do not ask
  the user for a quality on every download; configure it once instead.
- MV: `kmd_download_mv` with `hash` or `song` (`album_audio_id`), optional
  `resolution` (`1080p`, `720p`, `480p`, ...).
- Lyrics: `kmd_lyric_search`, `kmd_lyric_download`, `kmd_lyric_decrypt`.
- Local decryption: `kmd_decrypt` for `.kgm`, `.kgma`, `.vpr`, or `.krc` files
  and directories.

### Settings, portable mode, GUI

- Show paths, portable state, default quality, and threads: `kmd_config`,
  `kmd_settings_show`.
- Set playlist download threads (1–64): `kmd_settings_set_threads` or
  `kmd settings threads <N>`.
- Set default download quality: `kmd_settings_set_quality` or
  `kmd settings quality <value>` (`auto`, `128`, `320`, `flac`, `high`, `super`,
  `viper_clear`, `viper_tape`, `viper_atmos`, `multitrack`). This saved value is
  used by song/playlist downloads (CLI/MCP) and the GUI whenever `quality` is
  omitted.
- Portable mode moves `config.json` and `settings.ini` next to the kmd binary so
  copying the folder preserves login across devices: `kmd_portable` with
  `mode="on" | "off" | "status"`.
- Start the local web GUI: `kmd_gui_start` returns `web_url` when listening; stop
  it with `kmd_job_cancel`. CLI: `kmd gui`. The GUI uses embedded tabs (歌曲搜索 /
  歌单下载 / 下载任务 / 设置) instead of stacked sections; the 设置 tab stores the
  default quality and thread count in `settings.ini`.

## Tool and CLI reference

Read [references/tools.md](references/tools.md) when you need every `kmd_*` MCP
tool, its arguments, or the raw CLI flags. Any `kmd` command can also be run
through `kmd_run` (`kmd_run` args are the arguments after `kmd`), and the CLI
supports `--json` on most machine-readable commands.

## Client setup

Read [references/clients.md](references/clients.md) for MCP configuration in
Claude Desktop, Claude Code, Trae / Trae CN, Qoder, CodeBuddy, Qwen Code, Kimi
Code, MiniMax Code, Cursor, Windsurf, Cline, Continue, Gemini CLI, GitHub
Copilot, OpenCode, and generic MCP clients. AAIF-compatible clients discover the
skill from `.agents/skills/kmd/`, `.trae/skills/kmd/`, `.qoder/skills/kmd/`,
`.codebuddy/skills/kmd/`, `.qwen/skills/kmd/`, or their global equivalents.

## Examples

```bash
# Shell fallback using the wrapper inside the skill folder
./scripts/kmd whoami --json
./scripts/kmd vip auto --json
./scripts/kmd search --type song --json "周杰伦 晴天"
./scripts/kmd download <hash> --album-id <album_id> --album-audio-id <album_audio_id> --name "歌手 - 歌名" --lyric --out ./downloads
./scripts/kmd download-playlist "https://t1.kugou.com/..." --lyric --m3u --out ./downloads
./scripts/kmd settings threads 4
./scripts/kmd settings quality flac
./scripts/kmd portable on
./scripts/kmd gui --out ./downloads
```