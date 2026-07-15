import { getDb } from "../connection.js";
import type { PublishEventRow } from "../types.js";

export const publishEventRepository = {
  record(publishSessionId: string, eventType: string, message: string, gameId?: number): PublishEventRow {
    const info = getDb()
      .prepare(
        `INSERT INTO publish_events (publish_session_id, game_id, event_type, message) VALUES (?, ?, ?, ?)`,
      )
      .run(publishSessionId, gameId ?? null, eventType, message);
    return getDb().prepare("SELECT * FROM publish_events WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as PublishEventRow;
  },

  listForSession(publishSessionId: string): PublishEventRow[] {
    return getDb()
      .prepare("SELECT * FROM publish_events WHERE publish_session_id = ? ORDER BY created_at ASC")
      .all(publishSessionId) as unknown as PublishEventRow[];
  },

  listForGame(gameId: number, limit = 50): PublishEventRow[] {
    return getDb()
      .prepare("SELECT * FROM publish_events WHERE game_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(gameId, limit) as unknown as PublishEventRow[];
  },

  recentAcrossAll(limit = 20): PublishEventRow[] {
    return getDb()
      .prepare("SELECT * FROM publish_events ORDER BY created_at DESC LIMIT ?")
      .all(limit) as unknown as PublishEventRow[];
  },
};
