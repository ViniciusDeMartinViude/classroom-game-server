import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createServer, type Server as HttpServer } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTeamWithToken, createTestApp } from "../helpers/factories.js";

async function connectClient(port: number, token?: string): Promise<Client> {
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
    requestInit: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  });
  await client.connect(transport);
  return client;
}

describe("MCP endpoint", () => {
  let httpServer: HttpServer;
  let port: number;

  beforeAll(async () => {
    const app = createTestApp();
    httpServer = createServer(app);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const addr = httpServer.address();
    port = typeof addr === "object" && addr ? addr.port : 0;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it("lists the classroom documentation resources", async () => {
    const client = await connectClient(port);
    const { resources } = await client.listResources();
    const uris = resources.map((r) => r.uri);
    expect(uris).toContain("classroom://docs/getting-started");
    expect(uris).toContain("classroom://docs/multiplayer-sdk");
    await client.close();
  });

  it("reads a documentation resource without authentication", async () => {
    const client = await connectClient(port);
    const result = await client.readResource({ uri: "classroom://docs/security-rules" });
    expect((result.contents[0] as { text: string }).text).toContain("static content only");
    await client.close();
  });

  it("lists the classroom tools", async () => {
    const client = await connectClient(port);
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const expected of [
      "get_server_information",
      "list_game_templates",
      "validate_game_manifest",
      "create_publish_session",
      "get_publish_status",
      "list_my_games",
      "unpublish_my_game",
      "get_game_leaderboard",
    ]) {
      expect(names).toContain(expected);
    }
    await client.close();
  });

  it("allows the public get_server_information tool without authentication", async () => {
    const client = await connectClient(port);
    const result = await client.callTool({ name: "get_server_information", arguments: {} });
    expect(result.isError).toBeFalsy();
    await client.close();
  });

  it("rejects a team-authenticated tool when no token is provided", async () => {
    const client = await connectClient(port);
    const result = await client.callTool({
      name: "validate_game_manifest",
      arguments: { manifest: { schemaVersion: 1 } },
    });
    expect(result.isError).toBe(true);
    await client.close();
  });

  it("rejects create_publish_session (a side-effect tool) without a team token", async () => {
    const client = await connectClient(port);
    const result = await client.callTool({ name: "create_publish_session", arguments: { gameSlug: "unauthorized-game" } });
    expect(result.isError).toBe(true);
    await client.close();
  });

  it("validates a manifest and creates a publish session with a valid team token", async () => {
    const { token } = createTeamWithToken("MCP Test Team");
    const client = await connectClient(port, token);

    const manifest = {
      schemaVersion: 1,
      slug: "mcp-team-test-game",
      name: "MCP Test Game",
      description: "",
      version: "1.0.0",
      entryPoint: "index.html",
      maximumPlayers: 4,
      minimumPlayers: 1,
      multiplayer: true,
      leaderboard: true,
      sdkVersion: "1",
    };

    const validateResult = await client.callTool({ name: "validate_game_manifest", arguments: { manifest } });
    expect(validateResult.isError).toBeFalsy();
    const validatePayload = JSON.parse((validateResult.content as { text: string }[])[0].text);
    expect(validatePayload.valid).toBe(true);

    const sessionResult = await client.callTool({ name: "create_publish_session", arguments: { gameSlug: "mcp-team-test-game" } });
    expect(sessionResult.isError).toBeFalsy();
    const sessionPayload = JSON.parse((sessionResult.content as { text: string }[])[0].text);
    expect(sessionPayload.sessionId).toBeTruthy();
    expect(sessionPayload.uploadToken).toBeTruthy();

    await client.close();
  });
});
