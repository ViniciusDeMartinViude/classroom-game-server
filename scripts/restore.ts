import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { config } from "../src/config/index.js";
import { closeDb } from "../src/database/connection.js";

function parseArgs() {
  const args = process.argv.slice(2);
  const yesFlag = args.includes("--yes") || args.includes("-y");
  const positional = args.find((a) => !a.startsWith("-"));
  return { backupPath: positional, yes: yesFlag };
}

function validateBackup(zip: AdmZip): void {
  const names = zip.getEntries().map((e) => e.entryName);
  if (!names.includes("backup-manifest.json")) {
    throw new Error('Not a valid backup: missing "backup-manifest.json".');
  }
  if (!names.includes("classroom.db")) {
    throw new Error('Not a valid backup: missing "classroom.db".');
  }
}

async function confirm(message: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${message} (type "yes" to continue): `);
  rl.close();
  return answer.trim().toLowerCase() === "yes";
}

async function main() {
  const { backupPath, yes } = parseArgs();
  if (!backupPath) {
    console.error("Usage: npm run restore -- <path-to-backup.zip> [--yes]");
    process.exit(1);
  }
  const resolvedPath = path.resolve(backupPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`Backup file not found: ${resolvedPath}`);
    process.exit(1);
  }

  const zip = new AdmZip(resolvedPath);
  validateBackup(zip);

  console.log(`About to restore from: ${resolvedPath}`);
  console.log("This will REPLACE the current database, published games, and .env secrets.");
  if (!yes && !(await confirm("Are you sure?"))) {
    console.log("Restore cancelled.");
    return;
  }

  closeDb();

  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
  fs.writeFileSync(config.databasePath, zip.readFile("classroom.db")!);
  for (const ext of ["classroom.db-wal", "classroom.db-shm"]) {
    const p = path.join(path.dirname(config.databasePath), ext);
    if (fs.existsSync(p)) fs.rmSync(p);
  }

  if (fs.existsSync(config.gameStoragePath)) {
    fs.rmSync(config.gameStoragePath, { recursive: true, force: true });
  }
  fs.mkdirSync(config.gameStoragePath, { recursive: true });
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory || !entry.entryName.startsWith("games/")) continue;
    const relative = entry.entryName.slice("games/".length);
    const target = path.join(config.gameStoragePath, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.getData());
  }

  const envEntry = zip.getEntry(".env");
  if (envEntry) {
    fs.writeFileSync(path.resolve(process.cwd(), ".env"), envEntry.getData());
    console.log("Restored .env (secrets). Existing team tokens will keep working.");
  } else {
    console.log("Backup did not include .env; keeping the current one. Team tokens issued under a different secret may stop working.");
  }

  console.log("Restore complete. Start the server with: npm start");
}

main().catch((err) => {
  console.error("Restore failed:", err);
  process.exit(1);
});
