import { getDb } from "../connection.js";
import type { AuditLogRow } from "../types.js";

export type ActorType = "admin" | "team" | "system";

export const auditLogRepository = {
  record(entry: { actorType: ActorType; actorId: string | null; action: string; target?: string; details?: unknown }): void {
    getDb()
      .prepare(`INSERT INTO audit_logs (actor_type, actor_id, action, target, details_json) VALUES (?, ?, ?, ?, ?)`)
      .run(
        entry.actorType,
        entry.actorId,
        entry.action,
        entry.target ?? null,
        entry.details !== undefined ? JSON.stringify(entry.details) : null,
      );
  },

  recent(limit = 100): AuditLogRow[] {
    return getDb()
      .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?")
      .all(limit) as unknown as AuditLogRow[];
  },
};
