import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { publishSessionRepository } from "../../src/database/repositories/publishSessionRepository.js";
import { hashSecret, randomId } from "../../src/utilities/crypto.js";
import { buildValidGamePackage, createTeamWithToken, createTestApp } from "../helpers/factories.js";

describe("games and publishing API", () => {
  let app: ReturnType<typeof createTestApp>;

  beforeAll(() => {
    app = createTestApp();
  });

  it("lists published games (initially empty) without authentication", async () => {
    const res = await request(app).get("/api/v1/games");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.games)).toBe(true);
  });

  it("rejects publish-session creation without a team token", async () => {
    const res = await request(app).post("/api/v1/games/publish-session").send({ gameSlug: "no-token-game" });
    expect(res.status).toBe(401);
  });

  it("creates a publish session, uploads a package, and the game becomes playable", async () => {
    const { token } = createTeamWithToken("Publish Flow Team");
    const sessionRes = await request(app)
      .post("/api/v1/games/publish-session")
      .set("Authorization", `Bearer ${token}`)
      .send({ gameSlug: "publish-flow-team-game" });
    expect(sessionRes.status).toBe(201);

    const uploadRes = await request(app)
      .post(sessionRes.body.uploadUrl)
      .set("Authorization", `Bearer ${sessionRes.body.uploadToken}`)
      .attach("package", buildValidGamePackage({ slug: "publish-flow-team-game" }), "package.zip");

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.playUrl).toBe("/play/publish-flow-team-game");

    const gameRes = await request(app).get("/api/v1/games/publish-flow-team-game");
    expect(gameRes.status).toBe(200);
    expect(gameRes.body.game.status).toBe("published");

    const playRes = await request(app).get("/play/publish-flow-team-game");
    expect(playRes.status).toBe(200);
    expect(playRes.text).toContain("<iframe");
  });

  it("rejects an upload against an expired publish session", async () => {
    const { team } = createTeamWithToken("Expired Session Team");
    const uploadToken = "expired-test-token";
    const session = publishSessionRepository.create({
      id: randomId(8),
      teamId: team.id,
      gameSlug: "expired-session-game",
      oneTimeTokenHash: hashSecret(uploadToken),
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const res = await request(app)
      .post(`/api/v1/games/publish/${session.id}`)
      .set("Authorization", `Bearer ${uploadToken}`)
      .attach("package", buildValidGamePackage({ slug: "expired-session-game" }), "package.zip");

    expect(res.status).toBe(422);
    expect(res.body.error.details.some((d: { code: string }) => d.code === "SESSION_EXPIRED")).toBe(true);
  });

  it("rejects a publish session for a slug already owned by another team", async () => {
    const teamA = createTeamWithToken("Slug Owner Team");
    const teamB = createTeamWithToken("Slug Claimer Team");

    const sessionRes = await request(app)
      .post("/api/v1/games/publish-session")
      .set("Authorization", `Bearer ${teamA.token}`)
      .send({ gameSlug: "contested-slug-game" });
    await request(app)
      .post(sessionRes.body.uploadUrl)
      .set("Authorization", `Bearer ${sessionRes.body.uploadToken}`)
      .attach("package", buildValidGamePackage({ slug: "contested-slug-game" }), "package.zip");

    const wrongTeamRes = await request(app)
      .post("/api/v1/games/publish-session")
      .set("Authorization", `Bearer ${teamB.token}`)
      .send({ gameSlug: "contested-slug-game" });

    expect(wrongTeamRes.status).toBe(409);
    expect(wrongTeamRes.body.error.code).toBe("SLUG_OWNED_BY_ANOTHER_TEAM");
  });
});
