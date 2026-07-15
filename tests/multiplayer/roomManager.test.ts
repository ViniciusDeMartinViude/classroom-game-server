import { describe, expect, it } from "vitest";
import { roomManager } from "../../src/multiplayer/roomManager.js";

describe("roomManager idle expiration", () => {
  it("expires empty rooms once they exceed the idle timeout", () => {
    const room = roomManager.createRoom({ gameId: 1, gameSlug: "idle-test-game", maximumPlayers: 4 });
    // Simulate a room that has been empty and untouched for a long time.
    room.lastActivityAt = Date.now() - 10 * 60_000;

    const stillActive = roomManager.expireIdleRooms(60 * 60_000);
    expect(stillActive).toHaveLength(0);
    expect(roomManager.get(room.code)).toBeDefined();

    const expired = roomManager.expireIdleRooms(5 * 60_000);
    expect(expired.map((r) => r.code)).toContain(room.code);
    expect(roomManager.get(room.code)).toBeUndefined();
  });

  it("does not expire a room that has a connected player", () => {
    const room = roomManager.createRoom({ gameId: 1, gameSlug: "idle-test-game-2", maximumPlayers: 4 });
    room.players.set("socket-1", {
      playerId: "p1",
      socketId: "socket-1",
      name: "Player",
      spectator: false,
      connected: true,
      joinedAt: Date.now(),
    });
    room.lastActivityAt = Date.now() - 10 * 60_000;

    const expired = roomManager.expireIdleRooms(5 * 60_000);
    expect(expired.map((r) => r.code)).not.toContain(room.code);
    roomManager.removeRoom(room.code);
  });
});
