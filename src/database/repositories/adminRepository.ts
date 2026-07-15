import { getDb } from "../connection.js";
import type { AdminRow } from "../types.js";

export const adminRepository = {
  count(): number {
    const row = getDb().prepare("SELECT COUNT(*) as c FROM admins").get() as { c: number };
    return row.c;
  },

  findByUsername(username: string): AdminRow | undefined {
    return getDb().prepare("SELECT * FROM admins WHERE username = ?").get(username) as unknown as
      | AdminRow
      | undefined;
  },

  findById(id: number): AdminRow | undefined {
    return getDb().prepare("SELECT * FROM admins WHERE id = ?").get(id) as unknown as AdminRow | undefined;
  },

  create(username: string, passwordHash: string): AdminRow {
    const info = getDb()
      .prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)")
      .run(username, passwordHash);
    return this.findById(Number(info.lastInsertRowid))!;
  },

  updatePassword(username: string, passwordHash: string): void {
    getDb().prepare("UPDATE admins SET password_hash = ? WHERE username = ?").run(passwordHash, username);
  },
};
