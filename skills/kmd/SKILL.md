---
name: kmd
description: Kugou Music (酷狗概念版) downloader skill backed by the bundled kmd CLI and MCP server. Use when the user wants to log in to Kugou, claim free daily VIP, search Kugou songs/playlists/albums/artists/MVs/lyrics, download songs/playlists/MVs with lyrics, decrypt KGM/KRC files, configure download threads, toggle portable mode, or run the local KMD web GUI. The release package already contains the compatible kmd binary; do not ask the user to download kmd separately.
---

# KMD — KugouMusicDownloader AI Skill

This skill exposes **all `kmd` functionality** through MCP tools named `kmd_*`.
The release archive bundles the matching `kmd` executable at `bin/kmd` (or
`bin/kmd.exe` on Windows), so no separate kmd installation is required.

## Core rules

- Use the MCP tools first (`kmd_*`). Only fall back to the bundled CLI binary if
  MCP tools are unavailable in the current client.
- Check login state with `kmd_whoami` before account actions. If not logged in,
  offer QR login (`kmd_login_qr`), phone login (`kmd_login_phone`), or password
  login (`kmd_login_password`).
- Daily free Concept VIP: call `kmd_vip_auto` after login (safe/idempotent).
- Search, then download using exact metadata:
  1. `kmd_search` (`type="song"`) → read `FileHash`, `AlbumID`, `MixSongID`
     (`album_audio_id`), `SingerName`, `SongName`.
  2. `kmd_download_song` with `hash`, `album_id`, `album_audio_id`, `name`,
     and `lyric=true` if lyrics are wanted.
- For playlists: accept a `global_collection_id`, full Kugou playlist URL,
  share text, or short link (for example `https://t1.kugou.com/...`) directly
  in `kmd_download_playlist`. Use `list_only=true, background=false` to preview
  tracks.
- Long operations (playlist downloads, QR login, GUI server) run as background
  jobs. Poll `kmd_job_status` (optionally `wait_seconds`) and report progress.
  `kmd_job_start` can launch any kmd command in the background.
- Never invent download URLs, hashes, lyric IDs, or fake completion. Report
  actual paths/results from tool output and any errors faithfully.
- Respect copyright and only download content the user is entitled to access.

## Common workflows

### Login

- QR:
  1. Call `kmd_login_qr` with `wait_seconds` (default 180). It returns a
     `job_id`.
  2. Poll `kmd_job_status`; show the `qr_url` (or ASCII QR in `output`) to the
     user and ask them to scan with the Kugou / Kugou Concept Edition app.
  3. Poll until the job completes (`status="completed"`), then call
     `kmd_whoami` and `kmd_vip_auto`.
- Phone:
  - With code: `kmd_login_phone` with `mobile` + `code`.
  - Without code: `kmd_login_phone` with `mobile` starts a job that sends SMS
    and waits. Poll `kmd_job_status`, ask the user for the SMS code, then call
    `kmd_job_send` with the code.
- Password: `kmd_login_password` with `username` + `password`.
- Token refresh: `kmd_login_refresh`; logout: `kmd_logout`.

### Search and download

- Search songs/playlists/albums/artists/MVs/lyrics: `kmd_search`.
  - `type`: `song` | `special` | `album` | `author` | `mv` | `lyric`.
- Download song + lyric: `kmd_download_song` (`hash`, `album_id`,
  `album_audio_id`, `name`, `output_dir`, `quality`, `lyric`, `lyric_format`).
- Download playlist: `kmd_download_playlist` (`playlist`, `output_dir`,
  `quality`, `lyric`, `threads`, `m3u`, `start`/`end`/`limit`, `flat`,
  `overwrite`). Defaults to background; poll the returned `job_id`.
- Download MV: `kmd_download_mv` with `hash` or `song` (`album_audio_id`),
  optional `resolution` (`1080p`, `720p`, `480p`, ...).
- Lyrics: `kmd_lyric_search`, `kmd_lyric_download`, `kmd_lyric_decrypt`.
- Decrypt local `.kgm/.kgma/.vpr/.krc`: `kmd_decrypt` with file/directory paths.

### Settings, portable mode, GUI

- Show config/portable/threads: `kmd_config`, `kmd_settings_show`.
- Set playlist download threads (1–64): `kmd_settings_set_threads`.
- Portable mode (moves `config.json` + `settings.ini` next to the kmd
  executable so copying the folder preserves login on another device):
  `kmd_portable` with `mode="on"|"off"|"status"`.
- Start local web GUI: `kmd_gui_start` (returns `web_url` once listening);
  stop with `kmd_job_cancel`.

## Full MCP tool reference

Account/config:
- `kmd_version`, `kmd_whoami`, `kmd_config`
- `kmd_login_qr`, `kmd_login_phone`, `kmd_login_password`,
  `kmd_login_refresh`, `kmd_logout`
- `kmd_vip_status`, `kmd_vip_auto`, `kmd_vip_claim`, `kmd_vip_days`

Discovery:
- `kmd_search`, `kmd_hot`

Downloads:
- `kmd_download_song`, `kmd_download_playlist`, `kmd_download_mv`

Lyrics/decryption:
- `kmd_lyric_search`, `kmd_lyric_download`, `kmd_lyric_decrypt`,
  `kmd_decrypt`

Settings/GUI:
- `kmd_settings_show`, `kmd_settings_set_threads`, `kmd_portable`,
  `kmd_gui_start`

Background jobs and escape hatch:
- `kmd_job_start`, `kmd_job_status`, `kmd_job_send`, `kmd_job_cancel`,
  `kmd_job_list`
- `kmd_run` — run any kmd arguments synchronously (e.g.
  `args=["download-playlist","--list","--json","https://t1.kugou.com/..."]`).

## CLI fallback

If MCP is not configured in the client, run the bundled binary directly:
- Unix: `./bin/kmd ...`
- Windows: `.\bin\kmd.exe ...`

Examples:
```bash
./bin/kmd whoami --json
./bin/kmd login qr
./bin/kmd vip auto --json
./bin/kmd search --type song --json "周杰伦 晴天"
./bin/kmd download <hash> --album-id <album_id> --album-audio-id <album_audio_id> --name "歌手 - 歌名" --lyric --out ./downloads
./bin/kmd download-playlist "https://t1.kugou.com/..." --lyric --m3u --out ./downloads
./bin/kmd settings threads 4
./bin/kmd portable on
./bin/kmd gui --out ./downloads
```

Environment variables supported by the MCP server: `KMD_BIN` (override binary),
`KMD_CONFIG` (config path), `KMD_KGG_DB`, `KMD_TIMEOUT`, `KMD_WORKDIR`,
`KMD_DEBUG=1`.