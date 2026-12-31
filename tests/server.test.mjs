import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = path.join(ROOT, "mcp", "server.mjs");
const FAKE = path.join(ROOT, "tests", "fake-kmd.mjs");
const NODE = process.execPath;

function startServer(env = {}) {
  const child = spawn(NODE, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, KMD_BIN: FAKE, ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buf = "";
  let nextId = 1;
  const pending = new Map();
  const notifications = [];
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buf += chunk;
    for (;;) {
      const nl = buf.indexOf("\n");
      if (nl < 0) break;
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else {
        notifications.push(msg);
      }
    }
  });
  let stderr = "";
  child.stderr.on("data", (c) => { stderr += c.toString(); });
  const request = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error(`timeout waiting for ${method}; stderr=${stderr}`));
      }
    }, 15000).unref();
  });
  const notify = (method, params = {}) => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  };
  const call = (name, args = {}) => request("tools/call", { name, arguments: args });
  const close = async () => {
    child.kill("SIGTERM");
    await new Promise((r) => child.once("exit", r));
  };
  return { child, request, notify, call, close, getStderr: () => stderr };
}

test("initialize negotiates protocol and lists full tool set", async () => {
  const s = startServer();
  try {
    const init = await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.equal(init.protocolVersion, "2025-06-18");
    assert.equal(init.serverInfo.name, "kmd-ai-skill");
    assert.ok(init.capabilities.tools);
    s.notify("notifications/initialized");
    const tools = await s.request("tools/list");
    const names = tools.tools.map((t) => t.name);
    for (const expected of [
      "kmd_version", "kmd_whoami", "kmd_config", "kmd_login_qr", "kmd_login_phone",
      "kmd_login_password", "kmd_login_refresh", "kmd_logout", "kmd_vip_status",
      "kmd_vip_auto", "kmd_vip_claim", "kmd_vip_days", "kmd_search", "kmd_hot",
      "kmd_download_song", "kmd_download_playlist", "kmd_download_mv",
      "kmd_lyric_search", "kmd_lyric_download", "kmd_lyric_decrypt", "kmd_decrypt",
      "kmd_settings_show", "kmd_settings_set_threads", "kmd_settings_set_quality", "kmd_portable", "kmd_gui_start",
      "kmd_job_start", "kmd_job_status", "kmd_job_send", "kmd_job_cancel", "kmd_job_list",
      "kmd_run",
    ]) {
      assert.ok(names.includes(expected), `missing tool ${expected}`);
    }
    assert.equal(new Set(names).size, names.length);
    for (const tool of tools.tools) {
      assert.ok(tool.description && tool.inputSchema, `tool ${tool.name} missing schema/description`);
    }
  } finally {
    await s.close();
  }
});

test("version and whoami work synchronously", async () => {
  const s = startServer();
  try {
    const v = await s.call("kmd_version");
    assert.equal(v.isError, false);
    assert.match(v.content[0].text, /kmd test-0\.0\.0/);
    assert.match(v.structuredContent.stdout, /kmd test-0\.0\.0/);
    const who = await s.call("kmd_whoami");
    assert.equal(who.isError, false);
    assert.equal(who.structuredContent.data.logged_in, true);
  } finally {
    await s.close();
  }
});

test("search builds kmd flags and JSON data", async () => {
  const log = path.join(os.tmpdir(), `fake-kmd-${process.pid}-search.log`);
  try { fs.rmSync(log, { force: true }); } catch { /* ignore */ }
  const s = startServer({ FAKE_KMD_LOG: log });
  try {
    const r = await s.call("kmd_search", { keywords: "周杰伦 晴天", type: "song", page: 2, page_size: 10, tag: "官方" });
    assert.equal(r.isError, false);
    assert.equal(r.structuredContent.ok, true);
    assert.equal(r.structuredContent.data.keywords, "周杰伦 晴天");
    assert.equal(r.structuredContent.data.page, 2);
    assert.equal(r.structuredContent.data.pagesize, 10);
    assert.match(r.structuredContent.command, /search --json --type=song --page=2 --pagesize=10 --tag=官方 -- "周杰伦 晴天"$/);
    const calls = fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(calls[0].includes("--page=2"));
    assert.ok(calls[0].includes("--pagesize=10"));
    assert.deepEqual(calls[0].slice(-3), ["--tag=官方", "--", "周杰伦 晴天"]);
  } finally {
    await s.close();
    fs.rmSync(log, { force: true });
  }
});

test("song download passes metadata, lyric and output flags", async () => {
  const s = startServer();
  try {
    const r = await s.call("kmd_download_song", {
      hash: "HASH123", album_id: "ALB1", album_audio_id: "999", name: "周杰伦 - 晴天",
      output_dir: "/tmp/out", quality: "flac", lyric: true, lyric_format: "krc", overwrite: true,
    });
    assert.equal(r.isError, false);
    const cmd = r.structuredContent.command;
    assert.match(cmd, /download --json/);
    assert.match(cmd, /--album-id=ALB1/);
    assert.match(cmd, /--album-audio-id=999/);
    assert.match(cmd, /--lyric --lyric-format=krc/);
    assert.match(cmd, /--out=\/tmp\/out/);
    assert.match(cmd, /-- HASH123$/);
    assert.ok(r.structuredContent.data.saved[0].includes("晴天"));
  } finally {
    await s.close();
  }
});

test("playlist defaults to background job and supports list-only sync", async () => {
  const s = startServer();
  try {
    const only = await s.call("kmd_download_playlist", { playlist: "https://t1.kugou.com/4OOGR93G8V2", list_only: true });
    assert.equal(only.isError, false);
    assert.equal(only.structuredContent.data.tracks.length, 1);
    assert.equal(only.structuredContent.job_id, undefined);
    assert.match(only.structuredContent.command, /download-playlist --json --list/);

    const started = await s.call("kmd_download_playlist", {
      playlist: "https://t1.kugou.com/4OOGR93G8V2", lyric: true, m3u: true, threads: 6, start: 1, end: 50, output_dir: "/tmp/pl",
    });
    assert.equal(started.isError, false);
    const jobId = started.structuredContent.job_id;
    assert.match(jobId, /^job-\d+$/);
    assert.match(started.structuredContent.command, /--threads=6/);
    assert.match(started.structuredContent.command, /--m3u /);
    assert.match(started.structuredContent.command, /--lyric -- https:\/\/t1\.kugou\.com\/4OOGR93G8V2$/);
    assert.match(started.structuredContent.command, /--start=1 --end=50/);
    const done = await s.call("kmd_job_status", { job_id: jobId, wait_seconds: 5 });
    assert.equal(done.structuredContent.status, "completed");
    assert.equal(done.structuredContent.exit_code, 0);
    assert.equal(done.structuredContent.data.threads, 6);
    assert.match(done.structuredContent.stderr, /downloading/);
  } finally {
    await s.close();
  }
});

test("phone login without code waits for stdin code via job_send", async () => {
  const s = startServer();
  try {
    const login = await s.call("kmd_login_phone", { mobile: "13800138000" });
    assert.equal(login.isError, false);
    const jobId = login.structuredContent.job_id;
    assert.ok(jobId);
    const before = await s.call("kmd_job_status", { job_id: jobId });
    assert.equal(before.structuredContent.running, true);
    assert.match(before.structuredContent.output, /Verification code sent/);
    const sent = await s.call("kmd_job_send", { job_id: jobId, input: "123456" });
    assert.equal(sent.structuredContent.status, "completed");
    assert.match(sent.structuredContent.output, /code=123456/);
  } finally {
    await s.close();
  }
});

test("QR login runs as job and exposes qr_url", async () => {
  const s = startServer();
  try {
    const login = await s.call("kmd_login_qr", { wait_seconds: 30 });
    const jobId = login.structuredContent.job_id;
    const snap = await s.call("kmd_job_status", { job_id: jobId, wait_seconds: 0.5 });
    assert.equal(snap.structuredContent.qr_url, "https://example.test/kugou/qr/abc");
    assert.equal(snap.structuredContent.status, "running");
    const done = await s.call("kmd_job_status", { job_id: jobId, wait_seconds: 4 });
    assert.equal(done.structuredContent.status, "completed");
    assert.equal(done.structuredContent.exit_code, 0);
  } finally {
    await s.close();
  }
});

test("GUI starts as background job with web_url and can be cancelled", async () => {
  const s = startServer();
  try {
    const gui = await s.call("kmd_gui_start", { addr: "127.0.0.1:8899", output_dir: "/tmp/gui-out" });
    assert.equal(gui.isError, false);
    assert.equal(gui.structuredContent.web_url, "http://127.0.0.1:8765");
    assert.equal(gui.structuredContent.status, "running");
    assert.match(gui.structuredContent.command, /gui --addr=127\.0\.0\.1:8899 --out=\/tmp\/gui-out --no-open/);
    const cancelled = await s.call("kmd_job_cancel", { job_id: gui.structuredContent.job_id });
    assert.equal(cancelled.structuredContent.status, "cancelled");
  } finally {
    await s.close();
  }
});

test("settings, portable, lyric and decrypt commands construct correctly", async () => {
  const s = startServer();
  try {
    const threads = await s.call("kmd_settings_set_threads", { threads: 8 });
    assert.match(threads.structuredContent.command, /settings threads 8$/);
    const bad = await s.call("kmd_settings_set_threads", { threads: 0 });
    assert.equal(bad.isError, true);
    const quality = await s.call("kmd_settings_set_quality", { quality: "flac" });
    assert.equal(quality.isError, false);
    assert.match(quality.structuredContent.command, /settings quality flac$/);
    const badQuality = await s.call("kmd_settings_set_quality", { quality: "bad" });
    assert.equal(badQuality.isError, true);
    const portable = await s.call("kmd_portable", { mode: "on" });
    assert.match(portable.structuredContent.command, /portable on/);
    const lyr = await s.call("kmd_lyric_download", { hash: "HASH123", album_audio_id: 999, duration: 269000, format: "lrc", output_dir: "/tmp/l" });
    assert.match(lyr.structuredContent.command, /lyric download .*--format=lrc/);
    const dec = await s.call("kmd_decrypt", { paths: ["/tmp/a.kgm", "/tmp/b.kgm"], output_dir: "/tmp/dec", remove_source: true });
    assert.match(dec.structuredContent.command, /decrypt --json --out=\/tmp\/dec --remove-source -- \/tmp\/a\.kgm \/tmp\/b\.kgm$/);
    const raw = await s.call("kmd_run", { args: ["--help"] });
    assert.equal(raw.isError, false);
    assert.match(raw.structuredContent.stdout, /fake help/);
  } finally {
    await s.close();
  }
});

test("missing binary returns a helpful error", async () => {
  const s = startServer({ KMD_BIN: "/definitely/not/a/kmd/binary" });
  try {
    const r = await s.call("kmd_whoami");
    assert.equal(r.isError, true);
    assert.match(r.structuredContent.error, /not found/);
  } finally {
    await s.close();
  }
});

test("resources/read serves version and skill resources", async () => {
  const s = startServer();
  try {
    const list = await s.request("resources/list");
    const uris = list.resources.map((r) => r.uri);
    assert.ok(uris.includes("kmd://skill"));
    const ver = await s.request("resources/read", { uri: "kmd://version" });
    const currentVersion = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
    assert.match(ver.contents[0].text, new RegExp(`^${currentVersion.replace(/\./g, "\\.")}`, "m"));
    const skill = await s.request("resources/read", { uri: "kmd://skill" });
    assert.match(skill.contents[0].text, /^---\nname: kmd/m);
  } finally {
    await s.close();
  }
});

test("supports Content-Length framing", async () => {
  const child = spawn(NODE, [SERVER], { cwd: ROOT, env: { ...process.env, KMD_BIN: FAKE }, stdio: ["pipe", "pipe", "pipe"] });
  try {
    const payload = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    child.stdin.write(`Content-Length: ${Buffer.byteLength(payload, "utf8")}\r\n\r\n${payload}`);
    const response = await new Promise((resolve, reject) => {
      let data = "";
      child.stdout.on("data", (c) => {
        data += c.toString();
        const idx = data.indexOf("\r\n\r\n");
        if (idx >= 0) {
          const len = Number(/Content-Length: (\d+)/i.exec(data.slice(0, idx))?.[1]);
          if (len && Buffer.byteLength(data.slice(idx + 4), "utf8") >= len) resolve(data);
        }
      });
      setTimeout(() => reject(new Error("timeout")), 10000).unref();
    });
    const body = response.slice(response.indexOf("\r\n\r\n") + 4);
    const msg = JSON.parse(body);
    assert.equal(msg.id, 1);
    assert.equal(msg.result.protocolVersion, "2024-11-05");
  } finally {
    child.kill("SIGTERM");
  }
});