import AdmZip from "adm-zip";
import type { Express } from "express";
import { createApp } from "../../src/app.js";
import { runMigrations } from "../../src/database/connection.js";
import { adminRepository } from "../../src/database/repositories/adminRepository.js";
import { teamRepository } from "../../src/database/repositories/teamRepository.js";
import { teamTokenRepository } from "../../src/database/repositories/teamTokenRepository.js";
import { generateTeamToken, hashPassword, hashSecret } from "../../src/utilities/crypto.js";

let migrated = false;

export function createTestApp(): Express {
  if (!migrated) {
    runMigrations();
    migrated = true;
  }
  return createApp();
}

export async function createAdminUser(username = "teacher", password = "correct horse battery staple") {
  const passwordHash = await hashPassword(password);
  adminRepository.create(username, passwordHash);
  return { username, password };
}

export function createTeamWithToken(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const team = teamRepository.create(name, slug);
  const token = generateTeamToken();
  teamTokenRepository.create(team.id, hashSecret(token), "test token");
  return { team, token };
}

export interface GamePackageFiles {
  [path: string]: string | Buffer;
}

export function buildZipPackage(files: GamePackageFiles): Buffer {
  const zip = new AdmZip();
  for (const [name, content] of Object.entries(files)) {
    zip.addFile(name, Buffer.isBuffer(content) ? content : Buffer.from(content, "utf-8"));
  }
  return zip.toBuffer();
}

export function sampleManifest(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    slug: "team07-sample-game",
    name: "Sample Game",
    description: "A sample game.",
    version: "1.0.0",
    entryPoint: "index.html",
    maximumPlayers: 4,
    minimumPlayers: 1,
    multiplayer: true,
    leaderboard: true,
    sdkVersion: "1",
    ...overrides,
  };
}

export function buildValidGamePackage(overrides: Record<string, unknown> = {}): Buffer {
  const manifest = sampleManifest(overrides);
  return buildZipPackage({
    "game.json": JSON.stringify(manifest),
    "index.html": "<!doctype html><html><body>Hello</body></html>",
  });
}
