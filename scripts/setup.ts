import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_PATH = path.join(ROOT, ".env");
const ENV_EXAMPLE_PATH = path.join(ROOT, ".env.example");

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) result[match[1]] = match[2];
  }
  return result;
}

function serializeEnvFile(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

async function ensureEnvFile(): Promise<Record<string, string>> {
  const example = parseEnvFile(fs.readFileSync(ENV_EXAMPLE_PATH, "utf-8"));
  let current: Record<string, string> = {};
  let existed = false;

  if (fs.existsSync(ENV_PATH)) {
    existed = true;
    current = parseEnvFile(fs.readFileSync(ENV_PATH, "utf-8"));
  }

  const merged = { ...example, ...current };
  if (!merged.SESSION_SECRET) merged.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
  if (!merged.TOKEN_HASH_SECRET) merged.TOKEN_HASH_SECRET = crypto.randomBytes(32).toString("hex");

  fs.writeFileSync(ENV_PATH, `${serializeEnvFile(merged)}\n`);
  console.log(existed ? "Updated existing .env (kept your existing secrets and settings)." : "Created .env with secure generated secrets.");
  return merged;
}

function ensureDirectories(env: Record<string, string>) {
  const dirs = [
    env.DATABASE_PATH ? path.dirname(path.resolve(ROOT, env.DATABASE_PATH)) : path.join(ROOT, "storage"),
    path.resolve(ROOT, env.GAME_STORAGE_PATH || "./storage/games"),
    path.resolve(ROOT, env.UPLOAD_STORAGE_PATH || "./storage/uploads"),
    path.resolve(ROOT, env.BACKUP_STORAGE_PATH || "./storage/backups"),
    path.join(ROOT, "storage", "templates"),
  ];
  for (const dir of dirs) fs.mkdirSync(dir, { recursive: true });
  console.log("Verified storage directories.");
}

function randomPassword(): string {
  return crypto.randomBytes(9).toString("base64url");
}

type AdminRepository = typeof import("../src/database/repositories/adminRepository.js")["adminRepository"];
type HashPassword = typeof import("../src/utilities/crypto.js")["hashPassword"];

async function createAdminAccount(
  adminRepository: AdminRepository,
  hashPassword: HashPassword,
  rl: readline.Interface | null,
  usernameOverride?: string,
  passwordOverride?: string,
): Promise<void> {
  let username = usernameOverride;
  let password = passwordOverride;

  // Loop so an interactive user picking an already-taken username gets asked again
  // instead of the script crashing on the UNIQUE constraint.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    if (!username) {
      username = rl ? (await rl.question("Choose a teacher admin username [teacher]: ")) || "teacher" : "teacher";
    }
    if (adminRepository.findByUsername(username)) {
      if (rl) {
        console.log(`An administrator named "${username}" already exists. Choose a different username.`);
        username = undefined;
        continue;
      }
      throw new Error(`An administrator named "${username}" already exists. Set ADMIN_USERNAME to a different name.`);
    }
    break;
  }

  if (!password) {
    password = rl ? await rl.question("Choose a teacher admin password (blank = auto-generate): ") : undefined;
  }

  let generated = false;
  if (!password) {
    password = randomPassword();
    generated = true;
  }

  const passwordHash = await hashPassword(password);
  adminRepository.create(username!, passwordHash);

  console.log("");
  console.log("Created teacher administrator account:");
  console.log(`  Username: ${username}`);
  if (generated) {
    console.log(`  Password: ${password}  (auto-generated - write this down now, it will not be shown again)`);
  } else {
    console.log("  Password: (as entered)");
  }
  console.log("");
}

async function ensureAdmin() {
  // Loaded dynamically so process.env (set by dotenv via ensureEnvFile having just written .env) is picked up correctly.
  const { config: loadDotenv } = await import("dotenv");
  loadDotenv({ path: ENV_PATH, override: true });

  const { runMigrations } = await import("../src/database/connection.js");
  const { adminRepository } = await import("../src/database/repositories/adminRepository.js");
  const { hashPassword } = await import("../src/utilities/crypto.js");

  runMigrations();
  console.log("Database migrations applied.");

  const envUsername = process.env.ADMIN_USERNAME;
  const envPassword = process.env.ADMIN_PASSWORD;
  const interactive = process.stdout.isTTY && process.stdin.isTTY;

  if (adminRepository.count() > 0) {
    // An explicit ADMIN_USERNAME/ADMIN_PASSWORD pair always means "add this admin", even
    // on repeated runs - this is the non-interactive way to create an additional account.
    if (envUsername && envPassword) {
      await createAdminAccount(adminRepository, hashPassword, null, envUsername, envPassword);
      return;
    }

    if (interactive) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question("An administrator account already exists. Create another one? (y/N): ");
      if (answer.trim().toLowerCase() !== "y" && answer.trim().toLowerCase() !== "yes") {
        rl.close();
        console.log("Keeping existing administrator account(s) unchanged.");
        return;
      }
      await createAdminAccount(adminRepository, hashPassword, rl);
      rl.close();
      return;
    }

    console.log("An administrator account already exists; leaving it unchanged.");
    console.log('To add another admin without prompts, set ADMIN_USERNAME and ADMIN_PASSWORD and re-run "npm run setup".');
    console.log('To change an existing admin\'s password, run "npm run reset-admin-password".');
    return;
  }

  const rl = interactive && !(envUsername && envPassword) ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
  await createAdminAccount(adminRepository, hashPassword, rl, envUsername, envPassword);
  rl?.close();
}

function printNextSteps(env: Record<string, string>) {
  const port = env.PORT || "8080";
  console.log("Setup complete. Next steps:");
  console.log("  1. npm run build");
  console.log("  2. npm start");
  console.log(`  3. Open http://localhost:${port}/teacher and log in.`);
  console.log("  4. Optionally run: npm run seed-examples   (publishes the two example games)");
  console.log("  5. If students on other computers cannot connect, run scripts/configure-firewall.ps1");
  console.log("     as Administrator to open the required inbound port.");
  console.log("");
}

async function main() {
  console.log("Classroom Multiplayer Game Server - setup\n");
  const env = await ensureEnvFile();
  ensureDirectories(env);
  await ensureAdmin();
  printNextSteps(env);
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
