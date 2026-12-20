# kmd Agent Skill

AAIF Agent Skills package for [KugouMusicDownloader (`kmd`)](https://github.com/HFunction2013/KugouMusicDownloader).

- `SKILL.md` — skill metadata and workflow instructions.
- `scripts/kmd` / `scripts/kmd.cmd` — wrappers for the bundled kmd binary.
- `references/tools.md` — full MCP tool and CLI reference.
- `references/clients.md` — MCP and skill setup for all supported clients.

This folder is self-contained as a skill, but the full release archive from
[kmd-ai-skill releases](https://github.com/HFunction2013/kmd-ai-skill/releases)
also bundles the `kmd` binary (`bin/kmd` or `bin/kmd.exe`) and the MCP server
(`mcp/server.mjs`). Install this folder into `.agents/skills/kmd/`,
`.trae/skills/kmd/`, `.qoder/skills/kmd/`, `.codebuddy/skills/kmd/`,
`.qwen/skills/kmd/`, `.claude/skills/kmd/`, or use `node scripts/install-skill.mjs`
from the full repository/archive.