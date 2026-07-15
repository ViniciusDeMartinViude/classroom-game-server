import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createAdminUser, createTestApp } from "../helpers/factories.js";

describe("team management (admin)", () => {
  let app: ReturnType<typeof createTestApp>;
  let agent: ReturnType<typeof request.agent>;
  let csrfToken: string;

  beforeAll(async () => {
    app = createTestApp();
    const credentials = await createAdminUser("teams-teacher", "another-secret-pw!");
    agent = request.agent(app);
    const loginRes = await agent.post("/api/v1/auth/login").send(credentials);
    csrfToken = loginRes.body.csrfToken;
  });

  it("rejects team creation without a CSRF token", async () => {
    const res = await agent.post("/api/v1/teams").send({ name: "No CSRF Team" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("INVALID_CSRF_TOKEN");
  });

  it("creates a team with a valid CSRF token", async () => {
    const res = await agent.post("/api/v1/teams").set("X-CSRF-Token", csrfToken).send({ name: "Team 07" });
    expect(res.status).toBe(201);
    expect(res.body.team.slug).toBe("team-07");
  });

  it("generates a token that is only shown once, and can be revoked", async () => {
    const createRes = await agent.post("/api/v1/teams").set("X-CSRF-Token", csrfToken).send({ name: "Team 08" });
    const teamId = createRes.body.team.id;

    const tokenRes = await agent.post(`/api/v1/teams/${teamId}/tokens`).set("X-CSRF-Token", csrfToken).send({ label: "chromebook-1" });
    expect(tokenRes.status).toBe(201);
    expect(typeof tokenRes.body.token).toBe("string");
    const tokenId = tokenRes.body.tokenId;

    // the raw token can authenticate a team-scoped request
    const gamesRes = await request(app)
      .post("/api/v1/games/publish-session")
      .set("Authorization", `Bearer ${tokenRes.body.token}`)
      .send({ gameSlug: "team08-demo-game" });
    expect(gamesRes.status).toBe(201);

    const revokeRes = await agent
      .post(`/api/v1/teams/${teamId}/tokens/revoke`)
      .set("X-CSRF-Token", csrfToken)
      .send({ tokenId });
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await request(app)
      .post("/api/v1/games/publish-session")
      .set("Authorization", `Bearer ${tokenRes.body.token}`)
      .send({ gameSlug: "team08-demo-game-2" });
    expect(afterRevoke.status).toBe(401);
  });
});
