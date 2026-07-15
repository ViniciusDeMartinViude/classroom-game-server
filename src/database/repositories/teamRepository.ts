import { getDb } from "../connection.js";
import type { TeamRow } from "../types.js";

export const teamRepository = {
  all(): TeamRow[] {
    return getDb().prepare("SELECT * FROM teams ORDER BY name ASC").all() as unknown as TeamRow[];
  },

  findById(id: number): TeamRow | undefined {
    return getDb().prepare("SELECT * FROM teams WHERE id = ?").get(id) as unknown as TeamRow | undefined;
  },

  findBySlug(slug: string): TeamRow | undefined {
    return getDb().prepare("SELECT * FROM teams WHERE slug = ?").get(slug) as unknown as TeamRow | undefined;
  },

  create(name: string, slug: string): TeamRow {
    const info = getDb().prepare("INSERT INTO teams (name, slug) VALUES (?, ?)").run(name, slug);
    return this.findById(Number(info.lastInsertRowid))!;
  },
};
