#!/usr/bin/env node
/**
 * KMD AI Skill MCP server.
 *
 * A dependency-free stdio MCP server that exposes the full KugouMusicDownloader
 * (kmd) command line surface to MCP-compatible AI clients. It works with
 * newline-delimited JSON-RPC as well as legacy Content-Length framing.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const SERVER_NAME = "kmd-ai-skill";
const VERSION = readVersion();
const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_MAX_OUTPUT = 200000;
const MAX_JOB_BUFFER = 2 * 1024 * 1024;
const activeJobs = new Map();
let jobSeq = 0;

function readVersion() {
  try {
    return fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim() || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function binaryName() {
  return process.platform === "win32" ? "kmd.exe" : "kmd";
}

function resolveKmdBinary() {
  if (process.env.KMD_BIN) return process.env.KMD_BIN;
  const candidates = [
    path.join(ROOT, "bin", `${process.platform}-${process.arch}`, binaryName()),
    path.join(ROOT, "bin", binaryName()),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return "kmd";
}

function globalArgs(argv) {
  const args = [...argv];
  const has = (flag) => args.some((a) => a === flag || a.startsWith(`${flag}=`));
  const prefix = [];
  if (!has("--config") && process.env.KMD_CONFIG) prefix.push("--config", process.env.KMD_CONFIG);
  if (!has("--kgg-db") && process.env.KMD_KGG_DB) prefix.push("--kgg-db", process.env.KMD_KGG_DB);
  if (!has("--timeout") && process.env.KMD_TIMEOUT) prefix.push("--timeout", process.env.KMD_TIMEOUT);
  if (!has("--debug") && process.env.KMD_DEBUG === "1") prefix.push("--debug");
  return [...prefix, ...args];
}

function maskArgs(argv) {
  const out = [...argv];
  for (let i = 0; i < out.length; i++) {
    if (out[i] === "--accesskey" && i + 1 < out.length) {
      out[i + 1] = "***";
      i++;
      continue;
    }
    if (out[i].startsWith("--accesskey=")) {
      out[i] = "--accesskey=***";
      continue;
    }
    if ((out[i] === "login" && out[i + 1] === "password") || out[i] === "password") {
      if (out[i] === "password" && i > 0 && out[i - 1] === "login" && i + 2 < out.length) {
        out[i + 2] = "***";
        i += 2;
      } else if (out[i] === "login" && out[i + 1] === "password" && i + 3 < out.length) {
        out[i + 3] = "***";
        i += 3;
      }
    }
  }
  return out;
}

function displayCommand(argv) {
  return [binaryName(), ...maskArgs(argv)]
    .map((p) => (/[\s"]/u.test(p) ? JSON.stringify(p) : p))
    .join(" ");
}

function appendCapped(current, chunk, cap) {
  if (!chunk) return current;
  if (current.length >= cap) return current;
  const next = current + chunk;
  if (next.length <= cap) return next;
  return `${next.slice(0, cap)}\n...[output truncated]`;
}

function clip(text, limit = DEFAULT_MAX_OUTPUT) {
  const s = String(text ?? "");
  if (s.length <= limit) return s;
  return `${s.slice(0, limit)}\n...[truncated ${s.length - limit} chars]`;
}

function tryParseJson(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

function findUrls(text) {
  const urls = [];
  for (const match of String(text ?? "").matchAll(/https?:\/\/[^\s<>"']+/g)) {
    const u = match[0].replace(/[),.;]+$/u, "");
    if (!urls.includes(u)) urls.push(u);
  }
  return urls;
}

function qrUrlFromText(text) {
  const urls = findUrls(text);
  return urls.find((u) => /(login|qr|qrcode|t\.cn|kugou)/i.test(u)) || null;
}

function guiUrlFromText(text) {
  const urls = findUrls(text);
  return urls.find((u) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0):\d+/i.test(u)) || null;
}

function spawnKmd(argv, { cwd, stdinText, interactive = false, timeoutMs = 0 } = {}) {
  const fullArgs = globalArgs(argv);
  const bin = resolveKmdBinary();
  return new Promise((resolve) => {
    let settled = false;
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let timer = null;
    let child;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };
    try {
      child = spawn(bin, fullArgs, {
        cwd: cwd || process.env.KMD_WORKDIR || process.cwd(),
        env: process.env,
        windowsHide: true,
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (err) {
      finish({
        ok: false,
        exit_code: null,
        timed_out: false,
        stdout: "",
        stderr: "",
        error: spawnErrorMessage(err, bin),
        command: displayCommand(fullArgs),
      });
      return;
    }
    timer = timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          try { child.kill("SIGTERM"); } catch { /* ignore */ }
          setTimeout(() => {
            try { child.kill("SIGKILL"); } catch { /* ignore */ }
          }, 1500).unref?.();
        }, timeoutMs)
      : null;
    child.stdout.on("data", (buf) => {
      stdout = appendCapped(stdout, buf.toString("utf8"), MAX_JOB_BUFFER);
    });
    child.stderr.on("data", (buf) => {
      stderr = appendCapped(stderr, buf.toString("utf8"), MAX_JOB_BUFFER);
    });
    child.stdin.on("error", () => { /* child may exit before reading stdin */ });
    child.on("error", (err) => {
      finish({
        ok: false,
        exit_code: null,
        timed_out: false,
        stdout,
        stderr,
        error: spawnErrorMessage(err, bin),
        command: displayCommand(fullArgs),
      });
    });
    child.on("close", (code, signal) => {
      finish({
        ok: code === 0 && !timedOut,
        exit_code: code,
        signal: signal || null,
        timed_out: timedOut,
        stdout,
        stderr,
        error: timedOut ? `kmd timed out after ${Math.round(timeoutMs / 1000)}s` : (code === 0 ? null : (stderr.trim() || `kmd exited with code ${code}`)),
        command: displayCommand(fullArgs),
      });
    });
    if (interactive) {
      if (stdinText !== undefined) child.stdin.write(String(stdinText));
    } else {
      if (stdinText !== undefined) child.stdin.write(String(stdinText));
      child.stdin.end();
    }
  });
}

function spawnErrorMessage(err, bin) {
  if (err && err.code === "ENOENT") {
    return `kmd binary not found (${bin}). Use a release archive that bundles bin/kmd (or bin/kmd.exe), or set KMD_BIN to a kmd executable.`;
  }
  return err?.message || String(err);
}

function syncResult(s) {
  const parsed = tryParseJson(s.stdout);
  const structured = {
    ok: s.ok,
    exit_code: s.exit_code,
    timed_out: s.timed_out || false,
    command: s.command,
    stdout: clip(s.stdout),
    stderr: clip(s.stderr),
  };
  if (parsed !== undefined) structured.data = parsed;
  if (s.error && !s.ok) structured.error = s.error;
  const parts = [];
  if (parsed !== undefined) {
    parts.push(JSON.stringify(parsed, null, 2));
  } else if (s.stdout.trim()) {
    parts.push(s.stdout.trimEnd());
  }
  if (s.stderr.trim()) {
    parts.push(parts.length ? `stderr:\n${s.stderr.trimEnd()}` : s.stderr.trimEnd());
  }
  if (!parts.length && s.error) parts.push(s.error);
  if (!s.ok && s.exit_code !== 0 && s.exit_code !== null) {
    parts.push(`[exit code: ${s.exit_code}]`);
  }
  return {
    content: [{ type: "text", text: clip(parts.join("\n\n")) || "(no output)" }],
    structuredContent: structured,
    isError: !s.ok,
  };
}

async function runSync(argv, opts = {}) {
  const timeoutSeconds = opts.timeoutSeconds ?? 180;
  const s = await spawnKmd(argv, {
    cwd: opts.cwd,
    stdinText: opts.stdinText,
    interactive: false,
    timeoutMs: Math.max(1, Math.min(3600, timeoutSeconds)) * 1000,
  });
  return syncResult(s);
}

function startJob(argv, opts = {}) {
  const id = `job-${++jobSeq}`;
  const fullArgs = globalArgs(argv);
  const bin = resolveKmdBinary();
  const job = {
    id,
    argv: fullArgs,
    command: displayCommand(fullArgs),
    label: opts.label || null,
    cwd: opts.cwd || process.env.KMD_WORKDIR || process.cwd(),
    status: "running",
    exit_code: null,
    signal: null,
    cancelled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    stdout: "",
    stderr: "",
    error: null,
    child: null,
    done: null,
  };
  try {
    job.child = spawn(bin, fullArgs, {
      cwd: job.cwd,
      env: process.env,
      windowsHide: true,
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (err) {
    job.status = "failed";
    job.error = spawnErrorMessage(err, bin);
    job.done = Promise.resolve();
    activeJobs.set(id, job);
    return job;
  }
  job.done = new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      job.updatedAt = new Date().toISOString();
      if (job.status === "running") {
        job.status = job.exit_code === 0 ? "completed" : (job.cancelled ? "cancelled" : "failed");
      }
      if (job.error === null && job.status === "failed") {
        job.error = job.stderr.trim() || `kmd exited with code ${job.exit_code}`;
      }
      resolve();
    };
    job.child.stdout.on("data", (buf) => {
      job.stdout = appendCapped(job.stdout, buf.toString("utf8"), MAX_JOB_BUFFER);
      job.updatedAt = new Date().toISOString();
    });
    job.child.stderr.on("data", (buf) => {
      job.stderr = appendCapped(job.stderr, buf.toString("utf8"), MAX_JOB_BUFFER);
      job.updatedAt = new Date().toISOString();
    });
    job.child.stdin.on("error", () => { /* ignore broken pipe */ });
    job.child.on("error", (err) => {
      job.error = spawnErrorMessage(err, bin);
      job.exit_code = null;
      job.status = "failed";
      finish();
    });
    job.child.on("close", (code, signal) => {
      job.exit_code = code;
      job.signal = signal || null;
      finish();
    });
  });
  if (opts.stdinText !== undefined) {
    try { job.child.stdin.write(String(opts.stdinText)); } catch { /* ignore */ }
  }
  if (opts.closeStdin) {
    try { job.child.stdin.end(); } catch { /* ignore */ }
  }
  activeJobs.set(id, job);
  return job;
}

async function waitJob(job, waitSeconds = 0) {
  if (!job || job.status !== "running" || !waitSeconds) return;
  const ms = Math.max(0, Math.min(50, Number(waitSeconds) || 0)) * 1000;
  if (!ms) return;
  await Promise.race([job.done, new Promise((r) => setTimeout(r, ms))]);
}

function jobSnapshot(job, { includeOutput = true } = {}) {
  const combined = [job.stdout, job.stderr].filter(Boolean).join("\n");
  const snapshot = {
    job_id: job.id,
    label: job.label,
    status: job.status,
    running: job.status === "running",
    exit_code: job.exit_code,
    signal: job.signal,
    command: job.command,
    created_at: job.createdAt,
    updated_at: job.updatedAt,
    error: job.error,
  };
  if (includeOutput) {
    snapshot.stdout = clip(job.stdout);
    snapshot.stderr = clip(job.stderr);
    snapshot.output = clip(combined);
    const parsed = tryParseJson(job.stdout);
    if (parsed !== undefined) snapshot.data = parsed;
    const urls = findUrls(combined);
    if (urls.length) snapshot.urls = urls;
    const qr = qrUrlFromText(combined);
    if (qr) snapshot.qr_url = qr;
    const gui = guiUrlFromText(combined);
    if (gui) snapshot.web_url = gui;
  }
  return snapshot;
}

function jobResult(job, note = null) {
  const snap = jobSnapshot(job);
  const textLines = [];
  if (note) textLines.push(note);
  textLines.push(`job_id: ${snap.job_id}`);
  textLines.push(`status: ${snap.status}${snap.exit_code !== null ? ` (exit ${snap.exit_code})` : ""}`);
  if (snap.qr_url) textLines.push(`qr_url: ${snap.qr_url}`);
  if (snap.web_url) textLines.push(`web_url: ${snap.web_url}`);
  if (snap.output) textLines.push("\n" + snap.output.trimEnd());
  if (snap.error && snap.status === "failed") textLines.push(`\nerror: ${snap.error}`);
  if (snap.running) textLines.push(`\nUse kmd_job_status with job_id="${snap.job_id}" to poll progress.`);
  return {
    content: [{ type: "text", text: clip(textLines.join("\n")) }],
    structuredContent: snap,
    isError: snap.status === "failed" || snap.status === "cancelled",
  };
}

function pushFlag(args, name, value) {
  if (value === undefined || value === null || value === "") return;
  if (typeof value === "boolean") {
    if (value) args.push(`--${name}`);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) pushFlag(args, name, item);
    return;
  }
  args.push(`--${name}=${value}`);
}

function withPositionals(args, positionals) {
  if (positionals && positionals.length) args.push("--", ...positionals.map(String));
  return args;
}

function parsePaths(value, field = "paths") {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  throw new Error(`missing required ${field}`);
}

function asInt(value, name, { min, max } = {}) {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) throw new Error(`${name} must be an integer`);
  if (min !== undefined && n < min) throw new Error(`${name} must be >= ${min}`);
  if (max !== undefined && n > max) throw new Error(`${name} must be <= ${max}`);
  return n;
}

function normalizeList(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

const TOOLS = [
  {
    name: "kmd_version",
    description: "Show the bundled KMD version and executable path.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_whoami",
    description: "Show current KMD login/session/account information as JSON. Use this to check whether the user is logged in.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_config",
    description: "Show KMD config path, device identity, portable state, settings path, download thread count, and default download quality as JSON.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_login_qr",
    description: "Start QR-code login for Kugou Concept Edition. Runs as a background job; poll kmd_job_status for the QR URL/ASCII code and scan it with the Kugou app. wait_seconds controls how long the login attempt stays open (default 180).",
    inputSchema: {
      type: "object",
      properties: {
        wait_seconds: { type: "integer", minimum: 5, maximum: 600, description: "How long to wait for scan in seconds." },
      },
    },
  },
  {
    name: "kmd_login_phone",
    description: "Login with mobile phone + SMS code. If code is supplied, logs in immediately. If code is omitted, starts a background job that sends the SMS code and waits; poll kmd_job_status, ask the user for the code, then call kmd_job_send.",
    inputSchema: {
      type: "object",
      properties: {
        mobile: { type: "string", description: "Mobile phone number." },
        code: { type: "string", description: "SMS verification code (optional; omit to request one and send it later with kmd_job_send)." },
        background: { type: "boolean", description: "Run as a background job even when code is supplied." },
      },
      required: ["mobile"],
    },
  },
  {
    name: "kmd_login_password",
    description: "Login with Kugou username and password.",
    inputSchema: {
      type: "object",
      properties: {
        username: { type: "string" },
        password: { type: "string" },
        background: { type: "boolean" },
      },
      required: ["username", "password"],
    },
  },
  {
    name: "kmd_login_refresh",
    description: "Refresh the saved KMD login token.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_logout",
    description: "Clear the local KMD login session.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_vip_status",
    description: "Show Concept VIP status and claimed VIP records.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_vip_auto",
    description: "Automatically claim the free daily Concept VIP (and upgrade reward). Safe to call repeatedly; already-handled days are skipped unless force is true.",
    inputSchema: {
      type: "object",
      properties: {
        day: { type: "string", description: "Date in YYYY-MM-DD (default today in China Standard Time)." },
        force: { type: "boolean", description: "Run even if already handled today." },
      },
    },
  },
  {
    name: "kmd_vip_claim",
    description: "Claim the free daily Concept VIP for a date, optionally running the upgrade reward.",
    inputSchema: {
      type: "object",
      properties: {
        day: { type: "string", description: "Date in YYYY-MM-DD." },
        upgrade: { type: "boolean", description: "Also call upgrade_vip_reward after claiming." },
      },
    },
  },
  {
    name: "kmd_vip_days",
    description: "Show VIP days claimed this month.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_search",
    description: "Search Kugou songs, playlists (special), albums, artists, MVs, or lyrics. Returns raw JSON. For downloads use song results' hash/album_id/album_audio_id or playlist global_collection_id.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: { type: "string", description: "Search keywords." },
        type: { type: "string", enum: ["song", "special", "album", "author", "mv", "lyric"], description: "Search type (default song)." },
        page: { type: "integer", minimum: 1 },
        page_size: { type: "integer", minimum: 1, maximum: 100 },
        tag: { type: "string" },
      },
      required: ["keywords"],
    },
  },
  {
    name: "kmd_hot",
    description: "Show Kugou hot search keywords as JSON.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_download_song",
    description: "Download one song by file hash (optionally with decrypted lyrics). Returns JSON result with saved path. For large operations or to avoid client timeouts, set background=true and poll kmd_job_status.",
    inputSchema: {
      type: "object",
      properties: {
        hash: { type: "string", description: "Song file hash from search." },
        album_id: { type: "string" },
        album_audio_id: { type: "string", description: "MixSongID / album_audio_id from search or playlist." },
        name: { type: "string", description: "Output filename base, e.g. 'Singer - Song'." },
        output_dir: { type: "string", description: "Output directory (default kmd working directory)." },
        quality: { type: "string", description: "Optional. auto, 128, 320, flac, high, super, viper_clear, viper_tape, viper_atmos, multitrack. Omit to use the persisted settings.ini quality." },
        lyric: { type: "boolean", description: "Also download and decrypt lyrics." },
        lyric_format: { type: "string", enum: ["lrc", "krc"], description: "Lyric format to request (default lrc)." },
        lyric_raw: { type: "boolean", description: "Keep raw encrypted .krc instead of decrypted .lrc." },
        overwrite: { type: "boolean" },
        keep_kgm: { type: "boolean", description: "Keep encrypted .kgm after decryption." },
        free_part: { type: "boolean" },
        strict: { type: "boolean" },
        quiet: { type: "boolean" },
        background: { type: "boolean" },
      },
      required: ["hash"],
    },
  },
  {
    name: "kmd_download_playlist",
    description: "Download songs/lyrics from a Kugou playlist by global_collection_id, share URL, or short link (e.g. https://t1.kugou.com/...). Supports ranges, flat output, M3U8, threads, lyrics, and a saved default quality. Defaults to a background job; poll kmd_job_status. Set list_only=true and background=false to preview tracks.",
    inputSchema: {
      type: "object",
      properties: {
        playlist: { type: "string", description: "global_collection_id, Kugou playlist URL, share text, or short link." },
        quality: { type: "string", description: "Optional. Omit to use the persisted settings.ini quality." },
        output_dir: { type: "string" },
        page_size: { type: "integer", minimum: 1, maximum: 300 },
        start: { type: "integer", minimum: 1, description: "First track index (1-based)." },
        end: { type: "integer", minimum: 0, description: "Last track index, 0=all." },
        limit: { type: "integer", minimum: 0, description: "Max tracks to process, 0=all." },
        list_only: { type: "boolean", description: "Only list tracks as JSON without downloading." },
        flat: { type: "boolean", description: "Do not create a playlist-named subdirectory." },
        overwrite: { type: "boolean" },
        keep_kgm: { type: "boolean" },
        strict: { type: "boolean" },
        m3u: { type: "boolean", description: "Also write a player-compatible .m3u8 file." },
        threads: { type: "integer", minimum: 1, maximum: 64, description: "Parallel download workers; 0/omitted uses settings.ini." },
        lyric: { type: "boolean", description: "Also download and decrypt lyrics for each track." },
        lyric_format: { type: "string", enum: ["lrc", "krc"] },
        lyric_raw: { type: "boolean" },
        background: { type: "boolean", description: "Run as a background job (default true)." },
      },
      required: ["playlist"],
    },
  },
  {
    name: "kmd_download_mv",
    description: "Download an MV by mv hash or resolve one from a song's album_audio_id. Returns JSON with saved path/resolution.",
    inputSchema: {
      type: "object",
      properties: {
        hash: { type: "string", description: "MV hash." },
        song: { type: "string", description: "album_audio_id / MixSongID to resolve the MV from." },
        index: { type: "integer", description: "With song: pick the Nth MV item instead of best match." },
        resolution: { type: "string", description: "Preferred resolution, e.g. 1080p, 720p, 480p." },
        name: { type: "string" },
        output_dir: { type: "string" },
        quiet: { type: "boolean" },
        background: { type: "boolean" },
      },
    },
  },
  {
    name: "kmd_lyric_search",
    description: "Search Kugou lyric candidates (official + UGC) by keyword/hash/album_audio_id/duration. Returns raw JSON.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: { type: "string" },
        hash: { type: "string" },
        album_audio_id: { type: "integer" },
        duration: { type: "integer", description: "Song duration in milliseconds." },
      },
    },
  },
  {
    name: "kmd_lyric_download",
    description: "Download and decrypt a lyric to .lrc (or keep raw .krc), by keywords/hash/album_audio_id or explicit --id + --accesskey.",
    inputSchema: {
      type: "object",
      properties: {
        keywords: { type: "string" },
        id: { type: "string", description: "Lyric candidate id." },
        accesskey: { type: "string", description: "Lyric candidate accesskey." },
        hash: { type: "string" },
        album_audio_id: { type: "integer" },
        duration: { type: "integer", description: "Song duration in milliseconds." },
        format: { type: "string", enum: ["lrc", "krc"], description: "Requested lyric format (default krc, decrypted to lrc)." },
        output_dir: { type: "string" },
        name: { type: "string", description: "Output filename base." },
        raw: { type: "boolean", description: "Keep raw encrypted .krc." },
        stdout: { type: "boolean", description: "Print lyric text to stdout instead of writing a file." },
        quiet: { type: "boolean" },
      },
    },
  },
  {
    name: "kmd_lyric_decrypt",
    description: "Decrypt local .krc lyric files or directories into .lrc files.",
    inputSchema: {
      type: "object",
      properties: {
        paths: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] },
        output_dir: { type: "string" },
        remove_source: { type: "boolean" },
      },
      required: ["paths"],
    },
  },
  {
    name: "kmd_decrypt",
    description: "Decrypt local .kgm/.kgma/.vpr audio or .krc lyric files/directories using bundled unlock-music.",
    inputSchema: {
      type: "object",
      properties: {
        paths: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] },
        output_dir: { type: "string" },
        remove_source: { type: "boolean" },
      },
      required: ["paths"],
    },
  },
  {
    name: "kmd_settings_show",
    description: "Show KMD settings.ini path, portable state, download thread count, and default download quality as JSON.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_settings_set_threads",
    description: "Set playlist download thread count (1-64) in settings.ini, respecting portable mode location.",
    inputSchema: {
      type: "object",
      properties: { threads: { type: "integer", minimum: 1, maximum: 64 } },
      required: ["threads"],
    },
  },
  {
    name: "kmd_settings_set_quality",
    description: "Set the default download quality in settings.ini, respecting portable mode location. Song/playlist downloads and the GUI use this value when quality is omitted; no per-download quality prompt is needed.",
    inputSchema: {
      type: "object",
      properties: {
        quality: {
          type: "string",
          enum: ["auto", "128", "320", "flac", "high", "super", "viper_clear", "viper_tape", "viper_atmos", "multitrack"],
          description: "Default quality tier. Higher tiers require the matching Kugou VIP entitlement.",
        },
      },
      required: ["quality"],
    },
  },
  {
    name: "kmd_portable",
    description: "Show or toggle portable mode. 'on' moves login config.json and settings.ini next to the kmd executable; 'off' moves them back.",
    inputSchema: {
      type: "object",
      properties: { mode: { type: "string", enum: ["status", "on", "off"] } },
    },
  },
  {
    name: "kmd_gui_start",
    description: "Start the local KMD web GUI as a background job. Returns job_id and, after startup, the web URL. Stop it with kmd_job_cancel.",
    inputSchema: {
      type: "object",
      properties: {
        addr: { type: "string", description: "Listen address, default 127.0.0.1:8765." },
        output_dir: { type: "string", description: "Download output directory, default ./downloads." },
        open_browser: { type: "boolean", description: "Open browser automatically (default false)." },
      },
    },
  },
  {
    name: "kmd_job_start",
    description: "Start any KMD command as a background job. 'args' are the arguments after 'kmd' (e.g. [\"login\",\"qr\"]). Use kmd_job_status to poll and kmd_job_send to send stdin.",
    inputSchema: {
      type: "object",
      properties: {
        args: { type: "array", items: { type: "string" }, description: "KMD command arguments without the leading kmd executable." },
        cwd: { type: "string", description: "Working directory for the command." },
        label: { type: "string" },
      },
      required: ["args"],
    },
  },
  {
    name: "kmd_job_status",
    description: "Get status/output of a background KMD job. Set wait_seconds (max 50) to wait for completion; polling this also shows QR login logs/URL and download progress.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        wait_seconds: { type: "number", minimum: 0, maximum: 50 },
      },
      required: ["job_id"],
    },
  },
  {
    name: "kmd_job_send",
    description: "Send text to a running background job's stdin, e.g. an SMS verification code for kmd_login_phone followed by newline.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string" },
        input: { type: "string" },
        newline: { type: "boolean", description: "Append newline (default true)." },
      },
      required: ["job_id", "input"],
    },
  },
  {
    name: "kmd_job_cancel",
    description: "Stop a running background KMD job (e.g. a started GUI server).",
    inputSchema: {
      type: "object",
      properties: { job_id: { type: "string" } },
      required: ["job_id"],
    },
  },
  {
    name: "kmd_job_list",
    description: "List background KMD jobs in this MCP server session.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "kmd_run",
    description: "Run any KMD command synchronously with arbitrary arguments after 'kmd' (complete escape hatch for new/advanced kmd features). Example args: [\"whoami\",\"--json\"]. Use background=true or kmd_job_start for long commands. Shell is not used.",
    inputSchema: {
      type: "object",
      properties: {
        args: { type: "array", items: { type: "string" } },
        timeout_seconds: { type: "integer", minimum: 1, maximum: 3600, description: "Synchronous timeout (default 180)." },
        background: { type: "boolean" },
        stdin: { type: "string", description: "Optional stdin text for synchronous runs." },
        cwd: { type: "string" },
      },
      required: ["args"],
    },
  },
];

async function callTool(name, a = {}) {
  const args = [];
  const run = (argv, opts = {}) => runSync(argv, opts);
  const job = (argv, opts = {}) => {
    const j = startJob(argv, opts);
    return jobResult(j, opts.note || null);
  };
  switch (name) {
    case "kmd_version": {
      const s = await spawnKmd(["--version"], { timeoutMs: 15000 });
      const res = syncResult(s);
      res.structuredContent.binary = resolveKmdBinary();
      res.structuredContent.bundle_version = VERSION;
      res.content[0].text = `kmd-ai-skill ${VERSION}\nbinary: ${resolveKmdBinary()}\n${res.content[0].text}`;
      return res;
    }
    case "kmd_whoami":
      return run(["whoami", "--json"]);
    case "kmd_config":
      return run(["config", "--json"]);
    case "kmd_login_qr": {
      const wait = asInt(a.wait_seconds, "wait_seconds", { min: 5, max: 600 }) ?? 180;
      return job(["login", "qr", `--wait=${wait}s`], {
        label: "QR login",
        note: "QR login started. Poll kmd_job_status to read the QR URL / ASCII code, show it to the user, and wait for scan confirmation.",
      });
    }
    case "kmd_login_phone": {
      if (!a.mobile) throw new Error("mobile is required");
      args.push("login", "phone");
      const hasCode = typeof a.code === "string" && a.code.trim() !== "";
      if (hasCode) pushFlag(args, "code", a.code.trim());
      withPositionals(args, [a.mobile]);
      if (a.background === true || !hasCode) {
        const j = startJob(args, { label: "phone login" });
        const note = hasCode
          ? "Phone login started."
          : "SMS verification requested. Poll kmd_job_status until the prompt appears, ask the user for the SMS code, then call kmd_job_send with the code.";
        if (!hasCode) await waitJob(j, 1);
        return jobResult(j, note);
      }
      return run(args);
    }
    case "kmd_login_password": {
      if (!a.username || !a.password) throw new Error("username and password are required");
      args.push("login", "password");
      withPositionals(args, [a.username, a.password]);
      if (a.background === true) return job(args, { label: "password login" });
      return run(args);
    }
    case "kmd_login_refresh":
      return run(["login", "refresh"]);
    case "kmd_logout":
      return run(["logout"]);
    case "kmd_vip_status":
      return run(["vip", "status", "--json"]);
    case "kmd_vip_auto":
      args.push("vip", "auto", "--json");
      pushFlag(args, "day", a.day);
      pushFlag(args, "force", a.force);
      return run(args);
    case "kmd_vip_claim":
      args.push("vip", "claim", "--json");
      pushFlag(args, "day", a.day);
      pushFlag(args, "upgrade", a.upgrade);
      return run(args);
    case "kmd_vip_days":
      return run(["vip", "days", "--json"]);
    case "kmd_search": {
      if (!a.keywords) throw new Error("keywords is required");
      args.push("search", "--json");
      pushFlag(args, "type", a.type || "song");
      pushFlag(args, "page", asInt(a.page, "page", { min: 1 }));
      pushFlag(args, "pagesize", asInt(a.page_size, "page_size", { min: 1, max: 100 }));
      pushFlag(args, "tag", a.tag);
      withPositionals(args, [a.keywords]);
      return run(args);
    }
    case "kmd_hot":
      return run(["hot", "--json"]);
    case "kmd_download_song": {
      if (!a.hash) throw new Error("hash is required");
      args.push("download", "--json");
      pushFlag(args, "album-id", a.album_id);
      pushFlag(args, "album-audio-id", a.album_audio_id);
      pushFlag(args, "name", a.name);
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "quality", a.quality);
      pushFlag(args, "lyric", a.lyric);
      pushFlag(args, "lyric-format", a.lyric_format);
      pushFlag(args, "lyric-raw", a.lyric_raw);
      pushFlag(args, "overwrite", a.overwrite);
      pushFlag(args, "keep-kgm", a.keep_kgm);
      pushFlag(args, "free-part", a.free_part);
      pushFlag(args, "strict", a.strict);
      pushFlag(args, "quiet", a.quiet);
      withPositionals(args, [a.hash]);
      if (a.background === true) return job(args, { label: `download ${a.hash}` });
      return run(args);
    }
    case "kmd_download_playlist": {
      if (!a.playlist) throw new Error("playlist is required");
      args.push("download-playlist", "--json");
      pushFlag(args, "quality", a.quality);
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "page-size", asInt(a.page_size, "page_size", { min: 1, max: 300 }));
      pushFlag(args, "start", asInt(a.start, "start", { min: 1 }));
      pushFlag(args, "end", asInt(a.end, "end", { min: 0 }));
      pushFlag(args, "limit", asInt(a.limit, "limit", { min: 0 }));
      pushFlag(args, "list", a.list_only);
      pushFlag(args, "flat", a.flat);
      pushFlag(args, "overwrite", a.overwrite);
      pushFlag(args, "keep-kgm", a.keep_kgm);
      pushFlag(args, "strict", a.strict);
      pushFlag(args, "m3u", a.m3u);
      pushFlag(args, "threads", asInt(a.threads, "threads", { min: 0, max: 64 }));
      pushFlag(args, "lyric", a.lyric);
      pushFlag(args, "lyric-format", a.lyric_format);
      pushFlag(args, "lyric-raw", a.lyric_raw);
      withPositionals(args, [a.playlist]);
      const background = a.background !== false && a.list_only !== true;
      if (background) {
        return job(args, {
          label: `playlist ${a.playlist}`,
          note: "Playlist job started. Poll kmd_job_status for progress and final result.",
        });
      }
      return run(args);
    }
    case "kmd_download_mv": {
      if (!a.hash && !a.song) throw new Error("either hash or song (album_audio_id) is required");
      args.push("download-mv", "--json");
      pushFlag(args, "song", a.song);
      pushFlag(args, "index", asInt(a.index, "index"));
      pushFlag(args, "resolution", a.resolution);
      pushFlag(args, "name", a.name);
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "quiet", a.quiet);
      if (a.hash) withPositionals(args, [a.hash]);
      if (a.background === true) return job(args, { label: "download MV" });
      return run(args);
    }
    case "kmd_lyric_search": {
      args.push("lyric", "search", "--json");
      pushFlag(args, "hash", a.hash);
      pushFlag(args, "album-audio-id", asInt(a.album_audio_id, "album_audio_id"));
      pushFlag(args, "duration", asInt(a.duration, "duration", { min: 0 }));
      if (!a.keywords && !a.hash && a.album_audio_id === undefined) {
        throw new Error("keywords, hash, or album_audio_id is required");
      }
      if (a.keywords) withPositionals(args, [a.keywords]);
      return run(args);
    }
    case "kmd_lyric_download": {
      args.push("lyric", "download");
      pushFlag(args, "id", a.id);
      pushFlag(args, "accesskey", a.accesskey);
      pushFlag(args, "hash", a.hash);
      pushFlag(args, "album-audio-id", asInt(a.album_audio_id, "album_audio_id"));
      pushFlag(args, "duration", asInt(a.duration, "duration", { min: 0 }));
      pushFlag(args, "format", a.format);
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "name", a.name);
      pushFlag(args, "raw", a.raw);
      pushFlag(args, "stdout", a.stdout);
      pushFlag(args, "quiet", a.quiet);
      if (!a.stdout) args.push("--json");
      if (!a.keywords && !a.hash && a.album_audio_id === undefined && !(a.id && a.accesskey)) {
        throw new Error("either --id + --accesskey or keywords/hash/album_audio_id is required");
      }
      if (a.keywords) withPositionals(args, [a.keywords]);
      return run(args);
    }
    case "kmd_lyric_decrypt": {
      const paths = parsePaths(a.paths);
      args.push("lyric", "decrypt", "--json");
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "remove-source", a.remove_source);
      withPositionals(args, paths);
      return run(args);
    }
    case "kmd_decrypt": {
      const paths = parsePaths(a.paths);
      args.push("decrypt", "--json");
      pushFlag(args, "out", a.output_dir);
      pushFlag(args, "remove-source", a.remove_source);
      withPositionals(args, paths);
      return run(args);
    }
    case "kmd_settings_show":
      return run(["settings", "--json"]);
    case "kmd_settings_set_threads": {
      const threads = asInt(a.threads, "threads", { min: 1, max: 64 });
      if (threads === undefined) throw new Error("threads is required");
      return run(["settings", "threads", String(threads)]);
    }
    case "kmd_settings_set_quality": {
      const allowed = ["auto", "128", "320", "flac", "high", "super", "viper_clear", "viper_tape", "viper_atmos", "multitrack"];
      const quality = String(a.quality ?? "").trim().toLowerCase();
      if (!allowed.includes(quality)) throw new Error(`quality must be one of: ${allowed.join(", ")}`);
      return run(["settings", "quality", quality]);
    }
    case "kmd_portable": {
      const mode = a.mode || "status";
      if (!["status", "on", "off"].includes(mode)) throw new Error("mode must be status, on, or off");
      return run(["portable", mode]);
    }
    case "kmd_gui_start": {
      args.push("gui");
      pushFlag(args, "addr", a.addr || "127.0.0.1:8765");
      pushFlag(args, "out", a.output_dir || "./downloads");
      if (a.open_browser !== true) args.push("--no-open");
      const j = startJob(args, { label: "KMD GUI" });
      await waitJob(j, 1.5);
      return jobResult(j, "KMD GUI started in the background. Use web_url with a browser; stop with kmd_job_cancel.");
    }
    case "kmd_job_start": {
      const jobArgs = normalizeList(a.args);
      if (!jobArgs.length) throw new Error("args must be a non-empty string array");
      const j = startJob(jobArgs, { cwd: a.cwd, label: a.label || jobArgs[0] });
      await waitJob(j, 0.2);
      return jobResult(j, "Background job started.");
    }
    case "kmd_job_status": {
      if (!a.job_id) throw new Error("job_id is required");
      const j = activeJobs.get(a.job_id);
      if (!j) throw new Error(`job not found: ${a.job_id}`);
      await waitJob(j, Number(a.wait_seconds) || 0);
      return jobResult(j);
    }
    case "kmd_job_send": {
      if (!a.job_id) throw new Error("job_id is required");
      const j = activeJobs.get(a.job_id);
      if (!j) throw new Error(`job not found: ${a.job_id}`);
      if (j.status !== "running" || !j.child || !j.child.stdin || j.child.stdin.destroyed) {
        throw new Error(`job is not accepting input: ${j.status}`);
      }
      const text = String(a.input ?? "") + (a.newline === false ? "" : "\n");
      j.child.stdin.write(text);
      j.updatedAt = new Date().toISOString();
      await waitJob(j, 0.3);
      return jobResult(j, "Input sent to job.");
    }
    case "kmd_job_cancel": {
      if (!a.job_id) throw new Error("job_id is required");
      const j = activeJobs.get(a.job_id);
      if (!j) throw new Error(`job not found: ${a.job_id}`);
      if (j.status === "running" && j.child) {
        j.cancelled = true;
        try { j.child.kill("SIGTERM"); } catch { /* ignore */ }
        const killTimer = setTimeout(() => {
          try { j.child.kill("SIGKILL"); } catch { /* ignore */ }
        }, 2000);
        killTimer.unref?.();
        await Promise.race([j.done, new Promise((r) => setTimeout(r, 2500))]);
        if (j.status === "running") j.status = "cancelled";
      }
      return jobResult(j, "Job cancellation requested.");
    }
    case "kmd_job_list": {
      const list = [...activeJobs.values()].map((j) => jobSnapshot(j, { includeOutput: false }));
      return {
        content: [{ type: "text", text: JSON.stringify(list, null, 2) }],
        structuredContent: { jobs: list },
        isError: false,
      };
    }
    case "kmd_run": {
      const rawArgs = normalizeList(a.args);
      if (!rawArgs.length) throw new Error("args must be a non-empty string array");
      if (a.background === true) {
        return job(rawArgs, { cwd: a.cwd, label: rawArgs[0] });
      }
      return run(rawArgs, {
        cwd: a.cwd,
        stdinText: a.stdin,
        timeoutSeconds: asInt(a.timeout_seconds, "timeout_seconds", { min: 1, max: 3600 }) ?? 180,
      });
    }
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function sendMessage(message, framing) {
  const json = JSON.stringify(message);
  if (framing === "content-length") {
    process.stdout.write(`Content-Length: ${Buffer.byteLength(json, "utf8")}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

async function handleRequest(method, params) {
  switch (method) {
    case "initialize": {
      const requested = params?.protocolVersion;
      const protocolVersion = PROTOCOL_VERSIONS.includes(requested) ? requested : "2025-03-26";
      return {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false },
          prompts: { listChanged: false },
        },
        serverInfo: { name: SERVER_NAME, version: VERSION },
        instructions: "KMD (KugouMusicDownloader) AI skill MCP server, compatible with AAIF Agent Skills. Use kmd_whoami/vip tools for account, kmd_search for discovery, download tools for songs/playlists/MVs/lyrics, and kmd_job_status for background jobs. The packaged kmd binary is bundled; no separate installation is required. Read resource kmd://skill for the skill instructions.",
      };
    }
    case "ping":
      return {};
    case "tools/list":
      return { tools: TOOLS };
    case "tools/call": {
      const name = params?.name;
      if (!name) throw Object.assign(new Error("missing tool name"), { code: -32602 });
      try {
        return await callTool(name, params?.arguments || {});
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err?.message || String(err)}` }],
          structuredContent: { ok: false, error: err?.message || String(err) },
          isError: true,
        };
      }
    }
    case "resources/list":
      return {
        resources: [
          { uri: "kmd://skill", name: "KMD AI Skill instructions", mimeType: "text/markdown" },
          { uri: "kmd://version", name: "KMD AI Skill version", mimeType: "text/plain" },
          { uri: "kmd://help", name: "KMD CLI help", mimeType: "text/plain" },
        ],
      };
    case "resources/read": {
      const uri = params?.uri;
      if (uri === "kmd://skill") {
        const candidates = [
          path.join(ROOT, "skills", "kmd", "SKILL.md"),
          path.join(ROOT, "SKILL.md"),
        ];
        const skillPath = candidates.find((p) => fs.existsSync(p));
        if (!skillPath) throw Object.assign(new Error("skill SKILL.md not found in this package"), { code: -32603 });
        const text = fs.readFileSync(skillPath, "utf8");
        return { contents: [{ uri, mimeType: "text/markdown", text }] };
      }
      if (uri === "kmd://version") {
        return { contents: [{ uri, mimeType: "text/plain", text: `${VERSION}\n${resolveKmdBinary()}\n` }] };
      }
      if (uri === "kmd://help") {
        const s = await spawnKmd(["--help"], { timeoutMs: 15000 });
        return { contents: [{ uri, mimeType: "text/plain", text: s.stdout || s.stderr || s.error || "" }] };
      }
      throw Object.assign(new Error(`unknown resource: ${uri}`), { code: -32602 });
    }
    case "prompts/list":
      return { prompts: [] };
    case "logging/setLevel":
      return {};
    default:
      throw Object.assign(new Error(`method not found: ${method}`), { code: -32601 });
  }
}

async function handleMessage(text, framing) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch (err) {
    sendMessage({ jsonrpc: "2.0", id: null, error: { code: -32700, message: `parse error: ${err.message}` } }, framing);
    return;
  }
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;
  if (msg.method === undefined) return; // response to a client request; this server sends none
  const isNotification = msg.id === undefined || msg.id === null;
  if (isNotification) return;
  try {
    const result = await handleRequest(msg.method, msg.params || {});
    sendMessage({ jsonrpc: "2.0", id: msg.id, result }, framing);
  } catch (err) {
    sendMessage({
      jsonrpc: "2.0",
      id: msg.id,
      error: { code: err?.code ?? -32603, message: err?.message || String(err) },
    }, framing);
  }
}

let stdinBuffer = Buffer.alloc(0);

function pumpStdin() {
  for (;;) {
    while (stdinBuffer.length && (stdinBuffer[0] === 10 || stdinBuffer[0] === 13)) {
      stdinBuffer = stdinBuffer.subarray(1);
    }
    if (!stdinBuffer.length) return;
    const head = stdinBuffer.subarray(0, Math.min(64, stdinBuffer.length)).toString("utf8");
    if (/^content-length:/i.test(head)) {
      const headerEnd = stdinBuffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) return;
      const headerText = stdinBuffer.subarray(0, headerEnd).toString("utf8");
      const match = headerText.match(/content-length:\s*(\d+)/i);
      if (!match) {
        stdinBuffer = stdinBuffer.subarray(headerEnd + 4);
        continue;
      }
      const length = Number(match[1]);
      const bodyStart = headerEnd + 4;
      if (stdinBuffer.length < bodyStart + length) return;
      const body = stdinBuffer.subarray(bodyStart, bodyStart + length).toString("utf8");
      stdinBuffer = stdinBuffer.subarray(bodyStart + length);
      Promise.resolve(handleMessage(body, "content-length"));
      continue;
    }
    const nl = stdinBuffer.indexOf(10);
    if (nl < 0) return;
    const line = stdinBuffer.subarray(0, nl).toString("utf8").replace(/\r$/u, "");
    stdinBuffer = stdinBuffer.subarray(nl + 1);
    if (!line.trim()) continue;
    Promise.resolve(handleMessage(line, "ndjson"));
  }
}

process.stdin.on("data", (chunk) => {
  stdinBuffer = Buffer.concat([stdinBuffer, chunk]);
  pumpStdin();
});
process.stdin.on("end", () => {
  for (const j of activeJobs.values()) {
    if (j.status === "running" && j.child) {
      j.cancelled = true;
      try { j.child.kill("SIGTERM"); } catch { /* ignore */ }
    }
  }
});
process.stdin.on("error", () => {});
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
process.stderr.write(`[${SERVER_NAME}] MCP server v${VERSION} ready (kmd: ${resolveKmdBinary()})\n`);