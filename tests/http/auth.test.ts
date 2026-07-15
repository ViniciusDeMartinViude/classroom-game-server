import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createAdminUser, createTestApp } from "../helpers/factories.js";

describe("admin authentication", () => {
  let app: ReturnType<typeof createTestApp>;
  let credentials: { username: string; password: string };

  beforeAll(async () => {
    app = createTestApp();
    credentials = await createAdminUser("auth-teacher", "sup3r-secret-pw!");
  });

  it("rejects invalid credentials", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ username: credentials.username, password: "wrong" });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("logs in with valid credentials and returns a csrf token", async () => {
    const res = await request(app).post("/api/v1/auth/login").send(credentials);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.csrfToken).toBeTruthy();
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects unauthenticated access to admin-only endpoints", async () => {
    const res = await request(app).get("/api/v1/teams");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("allows access to admin endpoints once logged in", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send(credentials);
    const res = await agent.get("/api/v1/teams");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.teams)).toBe(true);
  });
});
