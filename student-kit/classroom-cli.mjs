#!/usr/bin/env node
// Classroom CLI - packages this project and talks to the classroom game server.
// Zero dependencies on purpose, so `npm install` never needs a native build step.
// Commands: info | validate | publish

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(PROJECT_ROOT, "classroom.config.json");
const TOKEN_FILE_PATH = path.join(PROJECT_ROOT, "classroom.token");
const TOKEN_PLACEHOLDER = "PASTE-YOUR-TEAM-TOKEN-HERE";

// classroom.token is a local, gitignored secret file - never part of a published game
// package. It's excluded here (and rejected server-side by extension anyway) so it can
// never end up served to the world alongside the game.
const EXCLUDED_DIRS = new Set(["node_modules", ".git", "dist", ".vite", ".cache", "coverage"]);
const EXCLUDED_FILES = new Set([".env", "classroom.config.json", "classroom.token", "package-lock.json"]);

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    fail('classroom.config.json not found. Copy it from the starter kit or create { "serverUrl": "http://TEACHER_IP:8080" }.');
  }
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
  if (!raw.serverUrl) fail('classroom.config.json must include a "serverUrl" field.');
  return raw;
}

function getToken() {
  const envToken = process.env.CLASSROOM_GAME_TOKEN;
  if (envToken && envToken.trim()) {
    return envToken.trim();
  }

  if (fs.existsSync(TOKEN_FILE_PATH)) {
    const fileToken = fs.readFileSync(TOKEN_FILE_PATH, "utf-8").trim();
    if (fileToken && fileToken !== TOKEN_PLACEHOLDER) {
      return fileToken;
    }
  }

  fail(
    "No team token found. Use either option:\n" +
      `  1. Open ${path.basename(TOKEN_FILE_PATH)} and paste your team token in, replacing the placeholder text.\n` +
      "  2. Set an environment variable instead:\n" +
      '       PowerShell:  $env:CLASSROOM_GAME_TOKEN = "<your team token>"\n' +
      `Either way, never commit ${path.basename(TOKEN_FILE_PATH)} or share your token publicly - it is already listed in .gitignore.`,
  );
}

function fail(message) {
  console.error(`\n[classroom-cli] ERROR: ${message}\n`);
  process.exit(1);
}

// ---------- minimal, dependency-free ZIP writer (store method, no compression) ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  const dateVal = (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0xf) << 5) | (date.getDate() & 0x1f);
  return { time, dateVal };
}

function buildZip(entries) {
  const chunks = [];
  const centralRecords = [];
  let offset = 0;
  const { time, dateVal } = dosDateTime(new Date());

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, "/"), "utf-8");
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(dateVal, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    chunks.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(dateVal, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralRecords.push(Buffer.concat([centralHeader, nameBuf]));

    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralRecords);
  const centralDirOffset = offset;

  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(centralDirOffset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, centralDirectory, endRecord]);
}

// ---------- project packaging ----------

function collectFiles(dir, baseDir = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      collectFiles(fullPath, baseDir, out);
    } else {
      if (EXCLUDED_FILES.has(entry.name) || entry.name.startsWith(".")) continue;
      out.push(path.relative(baseDir, fullPath));
    }
  }
  return out;
}

function packageProject() {
  const manifestPath = path.join(PROJECT_ROOT, "game.json");
  if (!fs.existsSync(manifestPath)) fail("game.json was not found in this project.");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  if (!manifest.entryPoint) fail("game.json is missing an entryPoint field.");
  if (!fs.existsSync(path.join(PROJECT_ROOT, manifest.entryPoint))) {
    fail(`Entry point "${manifest.entryPoint}" does not exist.`);
  }

  const relativeFiles = collectFiles(PROJECT_ROOT);
  const entries = relativeFiles.map((relPath) => ({
    name: relPath,
    data: fs.readFileSync(path.join(PROJECT_ROOT, relPath)),
  }));
  return { manifest, zipBuffer: buildZip(entries), fileCount: entries.length };
}

// ---------- commands ----------

async function cmdInfo() {
  const config = loadConfig();
  console.log("Classroom CLI - project info");
  console.log(`  Server URL:  ${config.serverUrl}`);
  console.log(`  Token set:   ${process.env.CLASSROOM_GAME_TOKEN ? "yes" : "no"}`);
  try {
    const res = await fetch(`${config.serverUrl}/server-info`);
    const data = await res.json();
    console.log("  Server reports:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.warn(`  Could not reach the server: ${err.message}`);
  }
}

async function cmdValidate() {
  const config = loadConfig();
  const token = getToken();
  const { zipBuffer, fileCount, manifest } = packageProject();
  console.log(`Packaged ${fileCount} files (${(zipBuffer.length / 1024).toFixed(1)} KB) for slug "${manifest.slug}".`);

  const form = new FormData();
  form.set("package", new Blob([zipBuffer]), "package.zip");

  const res = await fetch(`${config.serverUrl}/api/v1/games/validate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    console.error("Validation request failed:", data.error?.message ?? res.statusText);
    process.exitCode = 1;
    return;
  }

  const { validation } = data;
  console.log(validation.valid ? "VALID - no problems found." : "INVALID - problems found:");
  for (const err of validation.errors) console.log(`  [${err.code}] ${err.message}`);
  for (const warn of validation.warnings ?? []) console.log(`  (warning) [${warn.code}] ${warn.message}`);
  if (!validation.valid) process.exitCode = 1;
}

function parseFlags(args) {
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].slice(2);
      const value = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : true;
      flags[key] = value;
    }
  }
  return flags;
}

async function cmdPublish(flags) {
  const config = loadConfig();
  const token = getToken();
  const { zipBuffer, fileCount, manifest } = packageProject();
  console.log(`Packaged ${fileCount} files (${(zipBuffer.length / 1024).toFixed(1)} KB) for slug "${manifest.slug}".`);

  let uploadUrl = flags["upload-url"];
  let uploadToken = flags["upload-token"];

  if (!uploadUrl || !uploadToken) {
    console.log("No publish session supplied; creating one via the REST API...");
    const sessionRes = await fetch(`${config.serverUrl}/api/v1/games/publish-session`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ gameSlug: manifest.slug }),
    });
    const sessionData = await sessionRes.json();
    if (!sessionRes.ok || !sessionData.success) {
      fail(`Could not create a publish session: ${sessionData.error?.message ?? sessionRes.statusText}`);
    }
    uploadUrl = `${config.serverUrl}${sessionData.uploadUrl}`;
    uploadToken = sessionData.uploadToken;
    console.log(`Created publish session ${sessionData.sessionId} (expires ${sessionData.expiresAt}).`);
  } else if (!uploadUrl.startsWith("http")) {
    uploadUrl = `${config.serverUrl}${uploadUrl}`;
  }

  const form = new FormData();
  form.set("package", new Blob([zipBuffer]), "package.zip");

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${uploadToken}` },
    body: form,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    console.error("Publish failed:");
    for (const err of data.error?.details ?? []) console.error(`  [${err.code}] ${err.message}`);
    if (data.error?.message) console.error(`  ${data.error.message}`);
    process.exitCode = 1;
    return;
  }

  console.log("Published successfully!");
  console.log(`  Slug:     ${data.gameSlug}`);
  console.log(`  Version:  ${data.version}`);
  console.log(`  Play URL: ${config.serverUrl}${data.playUrl}`);
  for (const warn of data.warnings ?? []) console.log(`  (warning) [${warn.code}] ${warn.message}`);
}

async function main() {
  const [, , command, ...rest] = process.argv;
  const flags = parseFlags(rest);

  switch (command) {
    case "info":
      await cmdInfo();
      break;
    case "validate":
      await cmdValidate();
      break;
    case "publish":
      await cmdPublish(flags);
      break;
    default:
      console.log("Usage: node classroom-cli.mjs <info|validate|publish> [--upload-url URL --upload-token TOKEN]");
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((err) => fail(err.stack || err.message));
