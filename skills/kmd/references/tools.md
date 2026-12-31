# KMD tool and CLI reference

This reference covers every MCP tool exposed by `mcp/server.mjs` and the raw
`kmd` CLI flags behind them. In shell fallback mode run
`scripts/kmd <args>` (or `scripts/kmd.cmd <args>` on Windows) from the skill root.

## MCP tools

### Account and configuration

| Tool | Arguments | Description |
|---|---|---|
| `kmd_version` | none | Show skill/bundle version, binary path, and `kmd --version`. |
| `kmd_whoami` | none | Check login state and account info (`kmd whoami --json`). |
| `kmd_config` | none | Show config paths, portable state, settings path, threads, and default quality. |
| `kmd_login_qr` | `wait_seconds` (5–600, default 180) | Start QR login as a background job; poll `kmd_job_status` for `qr_url`/ASCII QR. |
| `kmd_login_phone` | `mobile`, `code` (optional), `background` (optional) | Login by phone + SMS. Without `code`, starts a job, sends SMS, and waits for `kmd_job_send`. |
| `kmd_login_password` | `username`, `password`, `background` (optional) | Login with username/password. |
| `kmd_login_refresh` | none | Refresh saved token. |
| `kmd_logout` | none | Clear local login session. |

### Free daily VIP

| Tool | Arguments | Description |
|---|---|---|
| `kmd_vip_status` | none | VIP status and claimed records. |
| `kmd_vip_auto` | `day` (`YYYY-MM-DD`), `force` | Auto claim free daily Concept VIP (idempotent). |
| `kmd_vip_claim` | `day`, `upgrade` | Claim VIP for a date, optionally also upgrade reward. |
| `kmd_vip_days` | none | VIP days claimed this month. |

### Discovery

| Tool | Arguments | Description |
|---|---|---|
| `kmd_search` | `keywords`, `type` (`song`/`special`/`album`/`author`/`mv`/`lyric`), `page`, `page_size` (1–100), `tag` | Search Kugou and return JSON. |
| `kmd_hot` | none | Hot search keywords. |

Key song fields: `FileHash` (file hash), `AlbumID`, `MixSongID` (same as
`album_audio_id`), `SingerName`, `SongName`, and duration if present.

### Downloads

| Tool | Key arguments | Description |
|---|---|---|
| `kmd_download_song` | `hash`, `album_id`, `album_audio_id`, `name`, `output_dir`, `quality`, `lyric`, `lyric_format` (`lrc`/`krc`), `lyric_raw`, `overwrite`, `keep_kgm`, `free_part`, `strict`, `quiet`, `background` | Download one song and optional decrypted lyric. |
| `kmd_download_playlist` | `playlist` (ID/URL/short link/share text), `output_dir`, `quality`, `page_size`, `start`, `end`, `limit`, `list_only`, `flat`, `overwrite`, `keep_kgm`, `strict`, `m3u`, `threads` (1–64), `lyric`, `lyric_format`, `lyric_raw`, `background` (default true) | Download playlist with range, M3U8, lyrics, and multithreading. `list_only=true` returns track JSON synchronously. |
| `kmd_download_mv` | `hash` or `song` (`album_audio_id`), `index`, `resolution`, `name`, `output_dir`, `quiet`, `background` | Download MV. |

Quality values typically include `auto`, `128`, `320`, `flac`, `high`, `super`,
`viper_clear`, `viper_tape`, `viper_atmos`, `multitrack`. Omitting `quality` on
`kmd_download_song` / `kmd_download_playlist` uses the persisted `quality` value
from `settings.ini` (initially `auto`), so quality can be configured once rather
than supplied on every download.

### Lyrics and decryption

| Tool | Key arguments | Description |
|---|---|---|
| `kmd_lyric_search` | `keywords`, `hash`, `album_audio_id`, `duration` (ms) | Search lyric candidates. |
| `kmd_lyric_download` | `keywords`, `id` + `accesskey`, `hash`, `album_audio_id`, `duration`, `format`, `output_dir`, `name`, `raw`, `stdout`, `quiet` | Download and decrypt lyric to `.lrc` (or raw `.krc`). |
| `kmd_lyric_decrypt` | `paths` (string or array), `output_dir`, `remove_source` | Decrypt local `.krc` files/directories. |
| `kmd_decrypt` | `paths` (string or array), `output_dir`, `remove_source` | Decrypt `.kgm`/`.kgma`/`.vpr` audio or `.krc` lyrics (bundled unlock-music). |

### Settings, portable mode, GUI

| Tool | Arguments | Description |
|---|---|---|
| `kmd_settings_show` | none | Show `settings.ini` path, portable state, threads, and default quality. |
| `kmd_settings_set_threads` | `threads` (1–64) | Set playlist download thread count in `settings.ini`. |
| `kmd_settings_set_quality` | `quality` (`auto`, `128`, `320`, `flac`, `high`, `super`, `viper_clear`, `viper_tape`, `viper_atmos`, `multitrack`) | Set the default download quality in `settings.ini`; used when `quality` is omitted by download tools and CLI commands. |
| `kmd_portable` | `mode` (`status`/`on`/`off`) | Toggle portable mode; `on`/`off` moves `config.json` and `settings.ini`. |
| `kmd_gui_start` | `addr` (default `127.0.0.1:8765`), `output_dir`, `open_browser` | Start local web GUI as a background job; returns `web_url`. Stop with `kmd_job_cancel`. GUI pages are embedded tabs (歌曲搜索 / 歌单下载 / 下载任务 / 设置); the 设置 tab stores default quality and thread count and downloads no longer prompt for quality. |

### Jobs and escape hatch

| Tool | Arguments | Description |
|---|---|---|
| `kmd_job_start` | `args` (array after `kmd`), `cwd`, `label` | Run any kmd command in background. |
| `kmd_job_status` | `job_id`, `wait_seconds` (0–50) | Poll status/output; results include `stdout`, `stderr`, parsed `data`, `urls`, `qr_url`, `web_url`. |
| `kmd_job_send` | `job_id`, `input`, `newline` (default true) | Write to a running job's stdin (for SMS codes/prompts). |
| `kmd_job_cancel` | `job_id` | Stop a running job (for example the GUI server). |
| `kmd_job_list` | none | List jobs in this MCP session. |
| `kmd_run` | `args`, `timeout_seconds` (1–3600), `background`, `stdin`, `cwd` | Synchronous or background escape hatch for any kmd CLI arguments. |

All tools return both human-readable `content` text and `structuredContent`
(`ok`, `exit_code`, `command`, `stdout`, `stderr`, parsed `data`, `error`).
Secrets such as lyric `--accesskey` and password arguments are masked in the
reported `command`.

## CLI commands and flags

```text
kmd login [qr [--wait <duration>] | phone <mobile> [--code <code>] | password <user> <pass> | refresh]
kmd logout
kmd whoami [--json]
kmd vip status | auto [--day YYYY-MM-DD] [--force] [--json]
          | claim [--day YYYY-MM-DD] [--upgrade] [--json] | days [--json]
kmd search [--type song|special|album|author|mv|lyric] [--page N] [--pagesize N] [--tag TAG] [--json] <keywords>
kmd hot [--json]
kmd download [--quality Q] [--album-id ID] [--album-audio-id ID] [--audio-id ID]
             [--name NAME] [--out DIR] [--keep-kgm] [--overwrite] [--free-part]
             [--strict] [--json] [--quiet] [--lyric] [--lyric-format lrc|krc]
             [--lyric-raw] <hash>
kmd download-playlist [--quality Q] [--out DIR] [--page-size N] [--start N]
             [--end N] [--limit N] [--list] [--flat] [--overwrite] [--keep-kgm]
             [--strict] [--json] [--m3u] [--threads N] [--lyric]
             [--lyric-format lrc|krc] [--lyric-raw] <id|url|short-link>
kmd download-mv [--song <album_audio_id>] [--index N] [--resolution R]
             [--name NAME] [--out DIR] [--json] [--quiet] [hash]
kmd lyric search [--hash H] [--album-audio-id ID] [--audio-id ID] [--duration MS] [--json] [keywords]
kmd lyric download [--id ID] [--accesskey KEY] [--hash H] [--album-audio-id ID]
             [--audio-id ID] [--duration MS] [--format lrc|krc] [--out DIR]
             [--name NAME] [--raw] [--stdout] [--json] [--quiet] [keywords]
kmd lyric decrypt [--out DIR] [--remove-source] [--json] <paths...>
kmd decrypt [--out DIR] [--remove-source] [--json] <paths...>
kmd gui [--addr HOST:PORT] [--out DIR] [--no-open]
kmd config [--json]
kmd portable [on|off|status]
kmd settings [show] [--json] | settings threads <N> | settings quality <value>
kmd settings set threads <N> | settings set quality <value>
kmd threads [N]
```

Global flags before the command: `--config <path>`, `--kgg-db <path>`,
`--timeout <seconds>`, `--debug`. Top-level: `-h`/`--help`, `-v`/`--version`.
The CLI supports interspersed flags and `--` to end flags.

## Environment variables (MCP server)

| Variable | Purpose |
|---|---|
| `KMD_BIN` | Path to a custom `kmd` executable (overrides bundled binary). |
| `KMD_CONFIG` | Passed as `--config` to kmd. |
| `KMD_KGG_DB` | Passed as `--kgg-db` to kmd. |
| `KMD_TIMEOUT` | Passed as `--timeout` to kmd (seconds). |
| `KMD_WORKDIR` | Default working directory for tool calls. |
| `KMD_DEBUG=1` | Pass `--debug` to kmd. |

## Notes

- `kmd login qr` prints an ASCII QR plus URL and polls up to 180 seconds.
- `kmd login phone <mobile>` without `--code` prints a prompt and waits on stdin;
  use `kmd_job_send` in MCP to supply the code.
- `kmd download-playlist --json` prints progress to stderr and final JSON to
  stdout.
- `kmd login password` masks the password in MCP response command strings, but the
  argument still reaches the child process; avoid echoing it in chat.