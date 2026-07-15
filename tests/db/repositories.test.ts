import { beforeAll, describe, expect, it } from "vitest";
import { runMigrations, withTransaction } from "../../src/database/connection.js";
import { gameRepository } from "../../src/database/repositories/gameRepository.js";
import { gameVersionRepository } from "../../src/database/repositories/gameVersionRepository.js";
import { leaderboardRepository } from "../../src/database/repositories/leaderboardRepository.js";
import { teamRepository } from "../../src/database/repositories/teamRepository.js";

describe("repositories", () => {
  beforeAll(() => {
    runMigrations();
  });

  it("scopes games to their owning team", () => {
    const teamA = teamRepository.create("Team A", "team-a-repo-test");
    const teamB = teamRepository.create("Team B", "team-b-repo-test");

    const game = gameRepository.createOrGetDraft({
      teamId: teamA.id,
      slug: "team-a-owned-game",
      name: "Owned Game",
      description: "",
      maximumPlayers: 4,
      minimumPlayers: 1,
      multiplayer: true,
      leaderboard: true,
    });

    expect(game.team_id).toBe(teamA.id);
    expect(gameRepository.listForTeam(teamA.id).some((g) => g.slug === game.slug)).toBe(true);
    expect(gameRepository.listForTeam(teamB.id).some((g) => g.slug === game.slug)).toBe(false);
  });

  it("records a game version and marks the game published inside one transaction", () => {
    const team = teamRepository.create("Team Tx", "team-tx-repo-test");
    const game = gameRepository.createOrGetDraft({
      teamId: team.id,
      slug: "team-tx-game",
      name: "Tx Game",
      description: "",
      maximumPlayers: 2,
      minimumPlayers: 1,
      multiplayer: true,
      leaderboard: true,
    });

    withTransaction(() => {
      gameVersionRepository.create({
        gameId: game.id,
        version: "1.0.0",
        manifestJson: "{}",
        storagePath: "/tmp/does-not-matter",
        archiveHash: "abc123",
        validationResultJson: "{}",
      });
      gameRepository.markPublished(game.id, {
        name: "Tx Game",
        description: "updated",
        maximumPlayers: 2,
        minimumPlayers: 1,
        version: "1.0.0",
      });
    });

    const reloaded = gameRepository.findById(game.id)!;
    expect(reloaded.status).toBe("published");
    expect(reloaded.current_version).toBe("1.0.0");
    expect(gameVersionRepository.listForGame(game.id)).toHaveLength(1);
  });

  it("rolls back the whole transaction if one statement throws", () => {
    const team = teamRepository.create("Team Rollback", "team-rollback-repo-test");
    const game = gameRepository.createOrGetDraft({
      teamId: team.id,
      slug: "team-rollback-game",
      name: "Rollback Game",
      description: "",
      maximumPlayers: 2,
      minimumPlayers: 1,
      multiplayer: true,
      leaderboard: true,
    });

    expect(() =>
      withTransaction(() => {
        gameVersionRepository.create({
          gameId: game.id,
          version: "1.0.0",
          manifestJson: "{}",
          storagePath: "/tmp/does-not-matter",
          archiveHash: "abc123",
          validationResultJson: "{}",
        });
        throw new Error("simulated failure after first write");
      }),
    ).toThrow("simulated failure");

    expect(gameVersionRepository.listForGame(game.id)).toHaveLength(0);
  });

  it("orders leaderboard entries by score descending by default", () => {
    const team = teamRepository.create("Team LB", "team-lb-repo-test");
    const game = gameRepository.createOrGetDraft({
      teamId: team.id,
      slug: "team-lb-game",
      name: "Leaderboard Game",
      description: "",
      maximumPlayers: 4,
      minimumPlayers: 1,
      multiplayer: true,
      leaderboard: true,
    });

    leaderboardRepository.add({ gameId: game.id, roomCode: "AAAA", playerName: "Low", score: 10 });
    leaderboardRepository.add({ gameId: game.id, roomCode: "AAAA", playerName: "High", score: 90 });
    leaderboardRepository.add({ gameId: game.id, roomCode: "AAAA", playerName: "Mid", score: 50 });

    const top = leaderboardRepository.top(game.id, 10);
    expect(top.map((e) => e.player_name)).toEqual(["High", "Mid", "Low"]);
  });
});
