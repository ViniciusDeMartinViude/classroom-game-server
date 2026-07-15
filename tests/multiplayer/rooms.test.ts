import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Socket as ClientSocket } from "socket.io-client";
import { buildValidGamePackage, createTeamWithToken, createTestApp } from "../helpers/factories.js";
import {
  connectPlayer,
  emitWithAck,
  startMultiplayerHarness,
  waitForEvent,
  type MultiplayerHarness,
} from "../helpers/multiplayerHarness.js";

async function publishGame(app: ReturnType<typeof createTestApp>, slug: string, maximumPlayers: number) {
  const { token } = createTeamWithToken(`Team for ${slug}`);
  const sessionRes = await request(app).post("/api/v1/games/publish-session").set("Authorization", `Bearer ${token}`).send({ gameSlug: slug });
  await request(app)
    .post(sessionRes.body.uploadUrl)
    .set("Authorization", `Bearer ${sessionRes.body.uploadToken}`)
    .attach("package", buildValidGamePackage({ slug, maximumPlayers }), "package.zip");
}

describe("multiplayer rooms", () => {
  let app: ReturnType<typeof createTestApp>;
  let harness: MultiplayerHarness;
  const openSockets: ClientSocket[] = [];

  beforeAll(async () => {
    app = createTestApp();
    await publishGame(app, "mp-two-player-game", 2);
    await publishGame(app, "mp-other-game", 4);
    harness = await startMultiplayerHarness(app);
  });

  afterAll(async () => {
    for (const s of openSockets) s.disconnect();
    await harness.close();
  });

  async function newPlayer() {
    const socket = await connectPlayer(harness.port);
    openSockets.push(socket);
    return socket;
  }

  it("creates a room and reports the creator as host", async () => {
    const host = await newPlayer();
    const res = await emitWithAck<{ success: boolean; room: { code: string; players: { isHost: boolean }[] } }>(host, "room:create", {
      gameSlug: "mp-two-player-game",
      playerName: "Host Player",
    });
    expect(res.success).toBe(true);
    expect(res.room.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(res.room.players[0].isHost).toBe(true);
  });

  it("lets a second player join and broadcasts player:joined", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", {
      gameSlug: "mp-two-player-game",
      playerName: "Host",
    });

    const guest = await newPlayer();
    const joinedPromise = waitForEvent(host, "player:joined");
    const joinRes = await emitWithAck<{ success: boolean; room: { players: unknown[] } }>(guest, "room:join", {
      roomCode: created.room.code,
      playerName: "Guest",
    });
    expect(joinRes.success).toBe(true);
    expect(joinRes.room.players).toHaveLength(2);
    await joinedPromise;
  });

  it("enforces the game's maximum player count", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", {
      gameSlug: "mp-two-player-game",
      playerName: "Host",
    });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const thirdPlayer = await newPlayer();
    const res = await emitWithAck<{ success: boolean; error?: { code: string } }>(thirdPlayer, "room:join", {
      roomCode: created.room.code,
      playerName: "Overflow",
    });
    expect(res.success).toBe(false);
    expect(res.error?.code).toBe("ROOM_FULL");
  });

  it("keeps rooms scoped to the game they were created for", async () => {
    const hostA = await newPlayer();
    const roomA = await emitWithAck<{ room: { code: string; gameSlug: string } }>(hostA, "room:create", {
      gameSlug: "mp-two-player-game",
      playerName: "HostA",
    });
    const hostB = await newPlayer();
    const roomB = await emitWithAck<{ room: { code: string; gameSlug: string } }>(hostB, "room:create", {
      gameSlug: "mp-other-game",
      playerName: "HostB",
    });
    expect(roomA.room.gameSlug).toBe("mp-two-player-game");
    expect(roomB.room.gameSlug).toBe("mp-other-game");
    expect(roomA.room.code).not.toBe(roomB.room.code);
  });

  it("broadcasts player input to other room members", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", { gameSlug: "mp-two-player-game", playerName: "Host" });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const inputPromise = waitForEvent<{ payload: { left: boolean } }>(host, "player:input");
    guest.emit("player:input", { payload: { left: true } });
    const received = await inputPromise;
    expect(received.payload.left).toBe(true);
  });

  it("rejects game:state from a non-host player", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", { gameSlug: "mp-two-player-game", playerName: "Host" });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const errorPromise = waitForEvent<{ code: string }>(guest, "server:error");
    guest.emit("game:state", { payload: { fake: true } });
    const err = await errorPromise;
    expect(err.code).toBe("NOT_HOST");
  });

  it("accepts game:state from the host and broadcasts it", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", { gameSlug: "mp-two-player-game", playerName: "Host" });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const statePromise = waitForEvent<{ payload: { score: number } }>(guest, "game:state");
    host.emit("game:state", { payload: { score: 42 } });
    const state = await statePromise;
    expect(state.payload.score).toBe(42);
  });

  it("migrates host when the current host disconnects", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", { gameSlug: "mp-two-player-game", playerName: "Host" });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const hostChangedPromise = waitForEvent<{ name: string }>(guest, "host:changed");
    host.disconnect();
    const event = await hostChangedPromise;
    expect(event.name).toBe("Guest");
  });

  it("rejects oversized payloads", async () => {
    const host = await newPlayer();
    const created = await emitWithAck<{ room: { code: string } }>(host, "room:create", { gameSlug: "mp-two-player-game", playerName: "Host" });
    const guest = await newPlayer();
    await emitWithAck(guest, "room:join", { roomCode: created.room.code, playerName: "Guest" });

    const errorPromise = waitForEvent<{ code: string }>(guest, "server:error");
    guest.emit("player:input", { payload: { blob: "x".repeat(4000) } });
    const err = await errorPromise;
    expect(err.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("rate-limits a socket sending too many events per second", async () => {
    const socket = await newPlayer();
    const rateLimitPromise = waitForEvent<{ code: string }>(socket, "server:error", 5000);
    for (let i = 0; i < 60; i++) {
      socket.emit("player:input", { payload: { i } });
    }
    const err = await rateLimitPromise;
    expect(err.code).toBe("RATE_LIMITED");
  });
});
