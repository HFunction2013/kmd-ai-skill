import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = path.join(ROOT, "skills", "kmd");
const NODE = process.execPath;

function runNode(args, opts = {}) {
  return spawnSync(NODE, args, { cwd: ROOT, encoding: "utf8", ...opts });
}

test("canonical skill passes local AAIF validator", () => {
  const r = runNode(["scripts/validate-skill.mjs", "skills/kmd"]);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /Valid AAIF skill: skills\/kmd/);
});

test("validator rejects wrong directory name and oversized description", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aaif-bad-"));
  try {
    const dir = path.join(tmp, "wrong-name");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "SKILL.md"), `---\nname: other-name\ndescription: ${"x".repeat(1025)}\nunknown: field\n---\nbody\n`);
    const r = runNode(["scripts/validate-skill.mjs", dir]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /must match skill name/);
    assert.match(r.stderr, /description exceeds 1024/);
    assert.match(r.stderr, /unexpected frontmatter field: unknown/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("frontmatter only uses AAIF fields and name matches folder", () => {
  const text = fs.readFileSync(path.join(SKILL, "SKILL.md"), "utf8");
  const fm = text.match(/^---\n([\s\S]*?)\n---/)[1];
  const topKeys = [...fm.matchAll(/^([A-Za-z][A-Za-z0-9-]*):/gm)].map((m) => m[1]);
  assert.deepEqual(topKeys.sort(), ["compatibility", "description", "license", "metadata", "name"]);
  assert.match(fm, /^name: kmd$/m);
  assert.match(fm, /^license: MIT$/m);
  assert.ok(path.basename(SKILL) === "kmd");
  assert.ok(!fs.existsSync(path.join(ROOT, "SKILL.md")), "root SKILL.md must not exist");
});

test("skill wrapper forwards to KMD_BIN", () => {
  const fake = path.join(ROOT, "tests", "fake-kmd.mjs");
  const r = spawnSync(path.join(SKILL, "scripts", "kmd"), ["--version"], {
    cwd: SKILL,
    env: { ...process.env, KMD_BIN: fake },
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /kmd test-0\.0\.0/);
});

test("install-skill copies AAIF skill into domestic client directories", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kmd-install-"));
  try {
    const r = runNode([
      "scripts/install-skill.mjs",
      "--agent", "agents,trae-cn,qoder,codebuddy,qwen,minimax,zcode,claude",
      "--scope", "project",
      "--project", tmp,
    ]);
    assert.equal(r.status, 0, r.stderr);
    for (const rel of [
      ".agents/skills/kmd/SKILL.md",
      ".trae/skills/kmd/SKILL.md",
      ".qoder/skills/kmd/SKILL.md",
      ".codebuddy/skills/kmd/SKILL.md",
      ".qwen/skills/kmd/SKILL.md",
      ".minimax/skills/kmd/SKILL.md",
      ".zcode/skills/kmd/SKILL.md",
      ".claude/skills/kmd/SKILL.md",
      ".qoder/skills/kmd/references/tools.md",
      ".qoder/skills/kmd/scripts/kmd",
    ]) {
      assert.ok(fs.existsSync(path.join(tmp, rel)), `missing ${rel}`);
    }
    assert.equal(
      fs.readFileSync(path.join(tmp, ".agents/skills/kmd/SKILL.md"), "utf8"),
      fs.readFileSync(path.join(SKILL, "SKILL.md"), "utf8"),
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("install-skill supports user scope and --list", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "kmd-home-"));
  try {
    const r = runNode(["scripts/install-skill.mjs", "--agent", "trae-cn,agents", "--scope", "user"], {
      env: { ...process.env, HOME: home },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(home, ".trae-cn/skills/kmd/SKILL.md")));
    assert.ok(fs.existsSync(path.join(home, ".agents/skills/kmd/SKILL.md")));
    const list = runNode(["scripts/install-skill.mjs", "--list"]);
    assert.equal(list.status, 0);
    assert.match(list.stdout, /trae-cn/);
    assert.match(list.stdout, /codebuddy/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
