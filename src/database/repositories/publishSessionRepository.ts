import { getDb } from "../connection.js";
import type { PublishSessionRow, PublishSessionStatus } from "../types.js";

export const publishSessionRepository = {
  create(fields: {
    id: string;
    teamId: number;
    gameSlug: string;
    oneTimeTokenHash: string;
    expiresAt: string;
  }): PublishSessionRow {
    getDb()
      .prepare(
        `INSERT INTO publish_sessions (id, team_id, game_slug, one_time_token_hash, expires_at, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
      )
      .run(fields.id, fields.teamId, fields.gameSlug, fields.oneTimeTokenHash, fields.expiresAt);
    return this.findById(fields.id)!;
  },

  findById(id: string): PublishSessionRow | undefined {
    return getDb().prepare("SELECT * FROM publish_sessions WHERE id = ?").get(id) as
      | PublishSessionRow
      | undefined;
  },

  markStatus(id: string, status: PublishSessionStatus, resultJson?: string): void {
    getDb()
      .prepare(
        `UPDATE publish_sessions SET status = ?, result_json = COALESCE(?, result_json),
         consumed_at = CASE WHEN ? IN ('consumed','failed') THEN datetime('now') ELSE consumed_at END
         WHERE id = ?`,
      )
      .run(status, resultJson ?? null, status, id);
  },

  listForTeam(teamId: number, limit = 20): PublishSessionRow[] {
    return getDb()
      .prepare("SELECT * FROM publish_sessions WHERE team_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(teamId, limit) as unknown as PublishSessionRow[];
  },
};
