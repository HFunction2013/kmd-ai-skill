# AGENTS.md

This repository packages **kmd** (KugouMusicDownloader) as an AAIF Agent Skills
skill and MCP server. Coding agents working here should follow these notes.

## Layout

- `skills/kmd/SKILL.md` — canonical AAIF Agent Skills skill (`name: kmd`, folder
  name matches). Never add a root `SKILL.md`; it would violate the rule that a
  skill's `name` matches its parent directory.
- `skills/kmd/references/tools.md` — full MCP tool / CLI reference.
- `skills/kmd/references/clients.md` — mirrored from `docs/clients.md`.
- `skills/kmd/scripts/kmd` and `kmd.cmd` — CLI wrappers used by shell-capable
  agents.
- `mcp/server.mjs` — zero-dependency Node.js stdio MCP server (supports NDJSON
  and Content-Length framing).
- `scripts/install-skill.mjs` — installs the skill for AAIF `.agents/skills`,
  Trae/Trae CN, Qoder, CodeBuddy, Qwen Code, MiniMax, ZCode, Claude Code,
  Cursor, Copilot, Cline, and OpenCode.
- `scripts/validate-skill.mjs` — local AAIF spec validator.
- `VERSION` — skill/MCP package version. `KMD_VERSION` — bundled upstream `kmd`
  version; keep them separate so skill-only changes can release without a new
  kmd build.

## Rules for changes

- When `KugouMusicDownloader` (`kmd`) adds or changes features, update
  `skills/kmd/SKILL.md`, `skills/kmd/references/tools.md`, `mcp/server.mjs`, and
  `tests/`, bump `KMD_VERSION` and `VERSION`, and publish a release that bundles
  the new `kmd` binaries.
- Keep AAIF frontmatter strictly limited to allowed fields: `name`,
  `description`, `license`, `compatibility`, `metadata`, `allowed-tools`.
  `metadata` values must be strings.
- Keep `skills/kmd/SKILL.md` under 500 lines; move details to `references/`.
- Before committing run:
  ```bash
  node scripts/check-sync.mjs
  node scripts/validate-skill.mjs skills/kmd
  node --check mcp/server.mjs
  node --test tests/*.test.mjs
  ```
  CI also runs the official `skills-ref validate skills/kmd`.
- GitHub operations use `gh` CLI. Open an issue before a fix and close it with
  `Closes #N` in the commit message.