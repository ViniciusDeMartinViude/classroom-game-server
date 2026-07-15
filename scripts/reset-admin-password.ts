import readline from "node:readline/promises";
import { adminRepository } from "../src/database/repositories/adminRepository.js";
import { runMigrations } from "../src/database/connection.js";
import { hashPassword } from "../src/utilities/crypto.js";

async function main() {
  runMigrations();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const username = (await rl.question("Admin username [teacher]: ")) || "teacher";
  const password = await rl.question("New password: ");
  rl.close();

  if (!password) {
    console.error("A password is required.");
    process.exit(1);
  }

  const admin = adminRepository.findByUsername(username);
  const passwordHash = await hashPassword(password);
  if (admin) {
    adminRepository.updatePassword(username, passwordHash);
    console.log(`Password updated for "${username}".`);
  } else {
    adminRepository.create(username, passwordHash);
    console.log(`Created new administrator "${username}".`);
  }
}

main().catch((err) => {
  console.error("Failed to reset admin password:", err);
  process.exit(1);
});
