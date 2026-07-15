import { getDb } from "../connection.js";
import type { LeaderboardEntryRow } from "../types.js";

export const leaderboardRepository = {
  add(entry: {
    gameId: number;
    roomCode: string | null;
    playerName: string;
    score: number;
    lowerIsBetter?: boolean;
    metadataJson?: string | null;
  }): LeaderboardEntryRow {
    const info = getDb()
      .prepare(
        `INSERT INTO leaderboard_entries (game_id, room_code, player_name, score, lower_is_better, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.gameId,
        entry.roomCode,
        entry.playerName,
        entry.score,
        entry.lowerIsBetter ? 1 : 0,
        entry.metadataJson ?? null,
      );
    return getDb()
      .prepare("SELECT * FROM leaderboard_entries WHERE id = ?")
      .get(Number(info.lastInsertRowid)) as unknown as LeaderboardEntryRow;
  },

  top(gameId: number, limit: number, lowerIsBetter = false): LeaderboardEntryRow[] {
    const order = lowerIsBetter ? "ASC" : "DESC";
    return getDb()
      .prepare(`SELECT * FROM leaderboard_entries WHERE game_id = ? ORDER BY score ${order} LIMIT ?`)
      .all(gameId, limit) as unknown as LeaderboardEntryRow[];
  },

  countRecentByPlayer(gameId: number, playerName: string, sinceIso: string): number {
    const row = getDb()
      .prepare(
        `SELECT COUNT(*) as c FROM leaderboard_entries WHERE game_id = ? AND player_name = ? AND created_at >= ?`,
      )
      .get(gameId, playerName, sinceIso) as { c: number };
    return row.c;
  },

  resetForGame(gameId: number): number {
    const info = getDb().prepare("DELETE FROM leaderboard_entries WHERE game_id = ?").run(gameId);
    return Number(info.changes);
  },

  all(gameId: number): LeaderboardEntryRow[] {
    return getDb()
      .prepare("SELECT * FROM leaderboard_entries WHERE game_id = ? ORDER BY score DESC")
      .all(gameId) as unknown as LeaderboardEntryRow[];
  },
};
