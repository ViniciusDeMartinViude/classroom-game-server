import { getDb } from "../connection.js";
import type { GameVersionRow } from "../types.js";

export interface CreateGameVersionInput {
  gameId: number;
  version: string;
  manifestJson: string;
  storagePath: string;
  archiveHash: string;
  validationResultJson: string;
}

export const gameVersionRepository = {
  create(input: CreateGameVersionInput): GameVersionRow {
    const info = getDb()
      .prepare(
        `INSERT INTO game_versions (game_id, version, manifest_json, storage_path, archive_hash, validation_result_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(input.gameId, input.version, input.manifestJson, input.storagePath, input.archiveHash, input.validationResultJson);
    return getDb().prepare("SELECT * FROM game_versions WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as GameVersionRow;
  },

  listForGame(gameId: number): GameVersionRow[] {
    return getDb()
      .prepare("SELECT * FROM game_versions WHERE game_id = ? ORDER BY created_at DESC")
      .all(gameId) as unknown as GameVersionRow[];
  },
};
