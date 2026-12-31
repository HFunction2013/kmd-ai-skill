#!/usr/bin/env node
/**
 * Fake kmd executable used by tests. Emulates enough output and blocking
 * behavior to exercise the MCP server's sync and background-job paths.
 */
import process from "node:process";

const rawArgs = process.argv.slice(2);
const args = rawArgs.filter((a, i) => !(i > 0 && (rawArgs[i - 1] === "--config" || rawArgs[i - 1] === "--kgg-db" || rawArgs[i - 1] === "--timeout")));
if (process.env.FAKE_KMD_LOG) {
  const fs = await import("node:fs");
  fs.appendFileSync(process.env.FAKE_KMD_LOG, JSON.stringify(rawArgs) + "\n");
}
const has = (flag) => args.includes(flag);
const valueOf = (flag) => {
  const p = args.find((a) => a.startsWith(`${flag}=`));
  return p ? p.slice(flag.length + 1) : null;
};
const positionals = () => {
  const i = args.indexOf("--");
  return i >= 0 ? args.slice(i + 1) : [];
};
const out = (v) => process.stdout.write(typeof v === "string" ? v + "\n" : JSON.stringify(v, null, 2) + "\n");

if (has("--version")) {
  out("kmd test-0.0.0");
  process.exit(0);
}
if (has("--help") || has("-h")) {
  out("kmd fake help: login logout whoami vip search download download-playlist download-mv lyric decrypt gui config portable settings");
  process.exit(0);
}
const cmd = args.find((a) => !a.startsWith("-") && a !== "--") || "";

if (cmd === "whoami") {
  out({ logged_in: true, user: "tester", json: has("--json") });
} else if (cmd === "config") {
  out({ config_dir: "/tmp/fake", portable: false, json: true });
} else if (cmd === "vip") {
  out({ vip: args[1] || "status", ok: true });
} else if (cmd === "search") {
  const page = valueOf("--page") || "1";
  const pagesize = valueOf("--pagesize") || "20";
  out({
    type: valueOf("--type"),
    page: Number(page),
    pagesize: Number(pagesize),
    keywords: positionals().join(" "),
    tag: valueOf("--tag"),
    songs: [{ FileHash: "HASH123", AlbumID: "ALB1", MixSongID: 999, SongName: "晴天", SingerName: "周杰伦" }],
  });
} else if (cmd === "hot") {
  out({ keywords: ["晴天", "稻香"] });
} else if (cmd === "download") {
  out({ saved: ["/tmp/fake/周杰伦 - 晴天.mp3"], lyric: has("--lyric") ? "/tmp/fake/周杰伦 - 晴天.lrc" : null, args: args.filter((a) => a !== cmd) });
} else if (cmd === "download-playlist") {
  const pl = positionals()[0] || "";
  if (has("--list")) {
    out({ playlist: pl, tracks: [{ title: "晴天", hash: "HASH123", album_audio_id: 999 }] });
  } else {
    process.stderr.write(`[1/1] downloading ${pl}\n`);
    setTimeout(() => out({ playlist: pl, tracks: [{ title: "晴天", status: "ok" }], threads: Number(valueOf("--threads") || 4) }), 350);
  }
} else if (cmd === "download-mv") {
  out({ saved: "/tmp/fake/晴天.mv.mp4", resolution: valueOf("--resolution") || "1080p" });
} else if (cmd === "decrypt") {
  out({ decrypted: positionals() });
} else if (cmd === "lyric") {
  const sub = args[1];
  if (sub === "search") out({ candidates: [{ id: "L1", accesskey: "AK1" }] });
  else if (sub === "download") out({ saved: "/tmp/fake/lyric.lrc" });
  else if (sub === "decrypt") out({ decrypted: positionals() });
  else out({ lyric: sub });
} else if (cmd === "settings") {
  if (has("--json")) out({ threads: 4, quality: "auto", path: "/tmp/fake/settings.ini" });
  else if (args[1] === "quality") out({ quality: args[2] });
  else out(`threads set to ${args[1]}`);
} else if (cmd === "portable") {
  out(`portable ${args[1] || "status"}: ok`);
} else if (cmd === "login") {
  const sub = args[1];
  if (sub === "qr") {
    out("Scan the QR code with the Kugou app:");
    out("QR URL: https://example.test/kugou/qr/abc");
    setTimeout(() => { out("login confirmed"); process.exit(0); }, 1500);
  } else if (sub === "phone") {
    if (has("--code")) {
      out({ login: "ok", phone: positionals()[0], method: "code" });
    } else {
      out(`Verification code sent to ${positionals()[0]}`);
      process.stdout.write("Enter code: ");
      process.stdin.setEncoding("utf8");
      process.stdin.once("data", (chunk) => {
        out(`\ncode=${chunk.trim()}`);
        out({ login: "ok" });
        process.exit(0);
      });
    }
  } else if (sub === "password") {
    out({ login: "ok", method: "password" });
  } else if (sub === "refresh") {
    out({ refreshed: true });
  } else {
    out({ login: sub });
  }
} else if (cmd === "logout") {
  out({ logout: true });
} else if (cmd === "gui") {
  out("KugouMusicDownloader GUI: http://127.0.0.1:8765");
  setInterval(() => {}, 1000);
} else {
  out({ echo: args });
}