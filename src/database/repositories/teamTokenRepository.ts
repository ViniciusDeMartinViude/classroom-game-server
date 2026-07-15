import { getDb } from "../connection.js";
import type { TeamTokenRow } from "../types.js";

export const teamTokenRepository = {
  create(teamId: number, tokenHash: string, label: string | null): TeamTokenRow {
    const info = getDb()
      .prepare("INSERT INTO team_tokens (team_id, token_hash, label) VALUES (?, ?, ?)")
      .run(teamId, tokenHash, label);
    return this.findById(Number(info.lastInsertRowid))!;
  },

  findById(id: number): TeamTokenRow | undefined {
    return getDb().prepare("SELECT * FROM team_tokens WHERE id = ?").get(id) as unknown as
      | TeamTokenRow
      | undefined;
  },

  findActiveByHash(tokenHash: string): TeamTokenRow | undefined {
    return getDb()
      .prepare("SELECT * FROM team_tokens WHERE token_hash = ? AND revoked_at IS NULL")
      .get(tokenHash) as unknown as TeamTokenRow | undefined;
  },

  listForTeam(teamId: number): TeamTokenRow[] {
    return getDb()
      .prepare("SELECT * FROM team_tokens WHERE team_id = ? ORDER BY created_at DESC")
      .all(teamId) as unknown as TeamTokenRow[];
  },

  revoke(id: number): void {
    getDb().prepare("UPDATE team_tokens SET revoked_at = datetime('now') WHERE id = ?").run(id);
  },
};
