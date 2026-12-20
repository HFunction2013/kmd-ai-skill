#!/usr/bin/env node
/**
 * Zero-dependency validator for the AAIF Agent Skills specification
 * (https://agentskills.io/specification). Used in addition to the official
 * skills-ref validator in CI.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ALLOWED_FIELDS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);

function unquote(raw) {
  const v = raw.trim();
  if (v.startsWith('"') && v.endsWith('"')) {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function parseFrontmatter(content) {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[0]?.trim() !== "---") throw new Error("SKILL.md must start with YAML frontmatter delimiter '---'");
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === "---");
  if (end < 0) throw new Error("SKILL.md frontmatter is missing the closing '---'");
  const fm = {};
  let current = null;
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const nested = line.match(/^\s+([A-Za-z0-9_.-]+):\s*(.*)$/);
    if (nested) {
      if (current !== "metadata") throw new Error(`line ${i + 1}: nested values are only supported under metadata`);
      fm.metadata[nested[1]] = unquote(nested[2]);
      continue;
    }
    const m = line.match(/^([A-Za-z][A-Za-z0-9-]*):\s*(.*)$/);
    if (!m) throw new Error(`line ${i + 1}: invalid frontmatter line: ${line}`);
    const [, key, raw] = m;
    current = key;
    if (key === "metadata" && raw.trim() === "") fm.metadata = {};
    else {
      if (key === "metadata") throw new Error("metadata must be a YAML mapping");
      fm[key] = unquote(raw);
    }
  }
  const body = lines.slice(end + 1).join("\n").trim();
  return { fm, body, bodyLines: body.split("\n").length };
}

function validateSkill(skillDir) {
  const errors = [];
  const warnings = [];
  const dir = path.resolve(skillDir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { errors: [`not a directory: ${dir}`], warnings };
  const skillMd = path.join(dir, "SKILL.md");
  if (!fs.existsSync(skillMd)) return { errors: [`missing required file: ${skillMd}`], warnings };

  let parsed;
  try {
    parsed = parseFrontmatter(fs.readFileSync(skillMd, "utf8"));
  } catch (err) {
    return { errors: [err.message], warnings };
  }
  const { fm, body, bodyLines } = parsed;
  for (const key of Object.keys(fm)) {
    if (!ALLOWED_FIELDS.has(key)) errors.push(`unexpected frontmatter field: ${key}`);
  }
  if (typeof fm.name !== "string" || !fm.name) {
    errors.push("field 'name' is required and must be a string");
  } else {
    if (fm.name.length > 64) errors.push(`name exceeds 64 characters (${fm.name.length})`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fm.name)) {
      errors.push(`name '${fm.name}' must use lowercase letters, digits, and single hyphens only`);
    }
    if (path.basename(dir) !== fm.name) {
      errors.push(`directory name '${path.basename(dir)}' must match skill name '${fm.name}'`);
    }
  }
  if (typeof fm.description !== "string" || !fm.description.trim()) {
    errors.push("field 'description' is required and must be a non-empty string");
  } else if (fm.description.length > 1024) {
    errors.push(`description exceeds 1024 characters (${fm.description.length})`);
  }
  if (fm.license !== undefined && (typeof fm.license !== "string" || !fm.license.trim())) {
    errors.push("license must be a non-empty string when present");
  }
  if (fm.compatibility !== undefined) {
    if (typeof fm.compatibility !== "string") errors.push("compatibility must be a string");
    else if (fm.compatibility.length > 500) errors.push(`compatibility exceeds 500 characters (${fm.compatibility.length})`);
  }
  if (fm.metadata !== undefined) {
    if (fm.metadata === null || typeof fm.metadata !== "object" || Array.isArray(fm.metadata)) {
      errors.push("metadata must be a map of string keys to string values");
    } else {
      for (const [k, v] of Object.entries(fm.metadata)) {
        if (typeof v !== "string") errors.push(`metadata.${k} must be a string`);
      }
    }
  }
  if (fm["allowed-tools"] !== undefined && typeof fm["allowed-tools"] !== "string") {
    errors.push("allowed-tools must be a space-separated string");
  }
  if (bodyLines > 500) warnings.push(`SKILL.md body has ${bodyLines} lines (recommended: under 500; move details to references/)`);
  for (const match of fs.readFileSync(skillMd, "utf8").matchAll(/\]\(((?:references|scripts|assets)\/[^)\s]+)\)/g)) {
    if (!fs.existsSync(path.join(dir, match[1]))) errors.push(`referenced file does not exist: ${match[1]}`);
  }
  return { errors, warnings, name: fm.name, descriptionLength: fm.description?.length ?? 0, bodyLines };
}

const args = process.argv.slice(2);
const targets = args.length ? args : ["skills/kmd"];
let failed = false;
for (const target of targets) {
  const r = validateSkill(target);
  if (r.errors.length) {
    failed = true;
    console.error(`Invalid AAIF skill: ${target}`);
    for (const e of r.errors) console.error(`  error: ${e}`);
  } else {
    console.log(`Valid AAIF skill: ${target} (name=${r.name}, description=${r.descriptionLength}/1024 chars, body=${r.bodyLines} lines)`);
  }
  for (const w of r.warnings) console.warn(`  warning: ${w}`);
}
process.exit(failed ? 1 : 0);