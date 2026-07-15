import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";
import { config } from "../src/config/index.js";
import { getDb, closeDb } from "../src/database/connection.js";

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function addDirectory(zip: AdmZip, sourceDir: string, zipPath: string) {
  if (!fs.existsSync(sourceDir)) return;
  zip.addLocalFolder(sourceDir, zipPath);
}

async function main() {
  fs.mkdirSync(config.backupStoragePath, { recursive: true });

  // Flush WAL contents into the main database file so the copied file is complete and consistent.
  const db = getDb();
  db.exec("PRAGMA wal_checkpoint(FULL);");
  closeDb();

  const zip = new AdmZip();
  zip.addLocalFile(config.databasePath, "", "classroom.db");
  addDirectory(zip, config.gameStoragePath, "games");

  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    zip.addLocalFile(envPath, "", ".env");
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    note: "Contains the classroom database, published game files, and .env secrets. Keep this file as private as the running server.",
  };
  zip.addFile("backup-manifest.json", Buffer.from(JSON.stringify(manifest, null, 2)));

  const outPath = path.join(config.backupStoragePath, `backup-${timestamp()}.zip`);
  zip.writeZip(outPath);
  console.log(`Backup created: ${outPath}`);
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
