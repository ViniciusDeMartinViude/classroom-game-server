import { describe, expect, it } from "vitest";
import { getDb, runMigrations } from "../../src/database/connection.js";

describe("database migrations", () => {
  it("applies migrations and creates the expected tables", () => {
    const { applied } = runMigrations();
    expect(applied.length).toBeGreaterThan(0);

    const tables = getDb()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => (r as { name: string }).name);

    for (const expected of [
      "admins",
      "teams",
      "team_tokens",
      "games",
      "game_versions",
      "publish_sessions",
      "publish_events",
      "leaderboard_entries",
      "audit_logs",
    ]) {
      expect(tables).toContain(expected);
    }
  });

  it("is idempotent when run again", () => {
    const first = runMigrations();
    const second = runMigrations();
    expect(second.applied).toEqual([]);
    expect(first.applied).toBeDefined();
  });
});
