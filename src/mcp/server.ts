import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerResources } from "./resources.js";
import { registerTools } from "./tools.js";

export function createMcpServer(): McpServer {
  const server = new McpServer({ name: "classroom-games", version: "1.0.0" });
  registerResources(server);
  registerTools(server);
  return server;
}
