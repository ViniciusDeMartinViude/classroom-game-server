import request from "supertest";
import { describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/factories.js";

describe("GET /health", () => {
  it("reports ok", async () => {
    const app = createTestApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("ok");
  });
});

describe("GET /server-info", () => {
  it("returns public server information", async () => {
    const app = createTestApp();
    const res = await request(app).get("/server-info");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.lanUrls)).toBe(true);
  });
});
