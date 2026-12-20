#!/usr/bin/env bash
# Build kmd-ai-skill release archives with bundled kmd binaries plus
# lightweight AAIF Agent Skills upload packages.
# Usage: scripts/package-release.sh [upstream-dir] [output-dir]
# upstream-dir must contain kmd_<KMD_VERSION>_<os>_<arch>.zip|tar.gz archives.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(tr -d ' \r\n' < "$ROOT/VERSION")"
KMD_VERSION="$(tr -d ' \r\n' < "$ROOT/KMD_VERSION")"
UPSTREAM="${1:-$ROOT/upstream}"
OUT="${2:-$ROOT/dist/release}"
STAGE="$ROOT/dist/stage"

rm -rf "$STAGE" "$OUT"
mkdir -p "$STAGE" "$OUT"

targets=(
  "windows amd64 zip exe"
  "windows arm64 zip exe"
  "darwin amd64 tar.gz unix"
  "darwin arm64 tar.gz unix"
  "linux amd64 tar.gz unix"
  "linux arm64 tar.gz unix"
)

copy_zip() {
  local src_dir="$1" out="$2"
  python3 - "$src_dir" "$out" <<'PY'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for base, dirs, files in os.walk(src):
        dirs.sort(); files.sort()
        for f in files:
            full = os.path.join(base, f)
            rel = os.path.relpath(full, src).replace(os.sep, "/")
            zi = zipfile.ZipInfo(rel)
            st = os.stat(full)
            zi.external_attr = (st.st_mode & 0xFFFF) << 16
            zi.compress_type = zipfile.ZIP_DEFLATED
            with open(full, "rb") as fh:
                z.writestr(zi, fh.read())
PY
}

copy_payload() {
  local dst="$1"
  mkdir -p "$dst/bin" "$dst/skills" "$dst/.claude-plugin" "$dst/docs" "$dst/.agents/skills"
  cp "$ROOT/README.md" "$ROOT/LICENSE" "$ROOT/THIRD_PARTY_NOTICES.md" "$ROOT/AGENTS.md" \
     "$ROOT/VERSION" "$ROOT/KMD_VERSION" "$ROOT/.mcp.json" "$dst/"
  cp -R "$ROOT/skills/." "$dst/skills/"
  cp -R "$ROOT/mcp" "$ROOT/scripts" "$ROOT/docs" "$dst/"
  cp -R "$ROOT/.claude-plugin/." "$dst/.claude-plugin/"
  # AAIF standard project discovery directory, ready after extracting the archive.
  cp -R "$ROOT/skills/kmd" "$dst/.agents/skills/kmd"
}

for t in "${targets[@]}"; do
  read -r os arch kind flavor <<<"$t"
  if [ "$kind" = "zip" ]; then
    upstream_file="$UPSTREAM/kmd_${KMD_VERSION}_${os}_${arch}.zip"
    member="kmd.exe"
  else
    upstream_file="$UPSTREAM/kmd_${KMD_VERSION}_${os}_${arch}.tar.gz"
    member="kmd"
  fi
  if [ ! -f "$upstream_file" ]; then
    echo "Missing upstream archive: $upstream_file" >&2
    exit 1
  fi
  name="kmd-ai-skill_${VERSION}_${os}_${arch}"
  dst="$STAGE/$name"
  copy_payload "$dst"
  python3 - "$upstream_file" "$member" "$dst/bin/$member" <<'PY'
import sys, zipfile, tarfile
src, member, dest = sys.argv[1], sys.argv[2], sys.argv[3]
if src.endswith(".zip"):
    with zipfile.ZipFile(src) as z:
        cand = [n for n in z.namelist() if n.rsplit("/", 1)[-1] == member]
        if not cand:
            raise SystemExit(f"{member} not found in {src}: {z.namelist()}")
        with open(dest, "wb") as f:
            f.write(z.read(cand[0]))
else:
    with tarfile.open(src, "r:gz") as tf:
        cand = [m for m in tf.getmembers() if m.isfile() and m.name.rsplit("/", 1)[-1] == member]
        if not cand:
            raise SystemExit(f"{member} not found in {src}")
        fobj = tf.extractfile(cand[0])
        with open(dest, "wb") as f:
            f.write(fobj.read())
PY
  chmod +x "$dst/bin/$member" 2>/dev/null || true
  chmod +x "$dst/mcp/server.mjs" "$dst/scripts/"*.sh "$dst/scripts/"*.mjs "$dst/skills/kmd/scripts/kmd" "$dst/.agents/skills/kmd/scripts/kmd" 2>/dev/null || true
  if [ "$kind" = "zip" ]; then
    out="$OUT/${name}.zip"
    copy_zip "$dst" "$out"
  else
    out="$OUT/${name}.tar.gz"
    tar -C "$STAGE" -czf "$out" "$name"
  fi
  echo "built $(basename "$out")"
done

# Lightweight skill-only packages for platforms that ingest SKILL.md uploads.
chmod +x "$ROOT/skills/kmd/scripts/kmd" 2>/dev/null || true
flat="$STAGE/skill-flat"
mkdir -p "$flat"
cp -R "$ROOT/skills/kmd/." "$flat/"
chmod +x "$flat/scripts/kmd" 2>/dev/null || true
copy_zip "$flat" "$OUT/kmd-skill_${VERSION}.zip"
echo "built kmd-skill_${VERSION}.zip (SKILL.md at zip root)"

folded="$STAGE/skill-folder"
mkdir -p "$folded/kmd"
cp -R "$ROOT/skills/kmd/." "$folded/kmd/"
chmod +x "$folded/kmd/scripts/kmd" 2>/dev/null || true
copy_zip "$folded" "$OUT/kmd-skill_${VERSION}_folder.zip"
echo "built kmd-skill_${VERSION}_folder.zip (kmd/SKILL.md at zip root)"

(
  cd "$OUT"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum ./* > checksums.txt
  else
    shasum -a 256 ./* > checksums.txt
  fi
)
echo "Release assets in $OUT (skill v$VERSION, bundled kmd v$KMD_VERSION)"
ls -lh "$OUT"