import { getDb } from "../connection.js";
import type { GameRow, GameStatus } from "../types.js";

export interface CreateGameInput {
  teamId: number;
  slug: string;
  name: string;
  description: string;
  maximumPlayers: number;
  minimumPlayers: number;
  multiplayer: boolean;
  leaderboard: boolean;
}

export const gameRepository = {
  all(): GameRow[] {
    return getDb().prepare("SELECT * FROM games ORDER BY updated_at DESC").all() as unknown as GameRow[];
  },

  allPublished(): GameRow[] {
    return getDb()
      .prepare("SELECT * FROM games WHERE status = 'published' ORDER BY published_at DESC")
      .all() as unknown as GameRow[];
  },

  findById(id: number): GameRow | undefined {
    return getDb().prepare("SELECT * FROM games WHERE id = ?").get(id) as unknown as GameRow | undefined;
  },

  findBySlug(slug: string): GameRow | undefined {
    return getDb().prepare("SELECT * FROM games WHERE slug = ?").get(slug) as unknown as GameRow | undefined;
  },

  listForTeam(teamId: number): GameRow[] {
    return getDb()
      .prepare("SELECT * FROM games WHERE team_id = ? ORDER BY updated_at DESC")
      .all(teamId) as unknown as GameRow[];
  },

  createOrGetDraft(input: CreateGameInput): GameRow {
    const existing = this.findBySlug(input.slug);
    if (existing) return existing;
    const info = getDb()
      .prepare(
        `INSERT INTO games
          (team_id, slug, name, description, maximum_players, minimum_players, multiplayer, leaderboard, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unpublished')`,
      )
      .run(
        input.teamId,
        input.slug,
        input.name,
        input.description,
        input.maximumPlayers,
        input.minimumPlayers,
        input.multiplayer ? 1 : 0,
        input.leaderboard ? 1 : 0,
      );
    return this.findById(Number(info.lastInsertRowid))!;
  },

  markPublished(
    gameId: number,
    fields: { name: string; description: string; maximumPlayers: number; minimumPlayers: number; version: string },
  ): void {
    getDb()
      .prepare(
        `UPDATE games SET name = ?, description = ?, maximum_players = ?, minimum_players = ?,
          current_version = ?, status = 'published', updated_at = datetime('now'),
          published_at = datetime('now') WHERE id = ?`,
      )
      .run(fields.name, fields.description, fields.maximumPlayers, fields.minimumPlayers, fields.version, gameId);
  },

  setStatus(gameId: number, status: GameStatus): void {
    getDb()
      .prepare("UPDATE games SET status = ?, updated_at = datetime('now') WHERE id = ?")
      .run(status, gameId);
  },
};
