import type { Express, Request, Response } from "express";
import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { logger } from "../utilities/logger.js";
import { createMcpServer } from "./server.js";

const JSON_RPC_INTERNAL_ERROR = {
  jsonrpc: "2.0",
  error: { code: -32603, message: "Internal server error" },
  id: null,
};

const METHOD_NOT_ALLOWED = {
  jsonrpc: "2.0",
  error: { code: -32000, message: "Method not allowed. Send JSON-RPC requests via POST." },
  id: null,
};

/**
 * Mounts the classroom MCP endpoint using the Streamable HTTP transport in stateless mode:
 * a fresh McpServer + transport pair is created per request. This keeps the implementation
 * simple and avoids managing cross-request session state, at the cost of not supporting
 * server-initiated push notifications (not needed for this classroom documentation/tool set).
 */
export function mountMcpEndpoint(app: Express): void {
  app.post("/mcp", express.json({ limit: "1mb" }), async (req: Request, res: Response) => {
    const server = createMcpServer();
    try {
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error({ err }, "MCP request failed");
      if (!res.headersSent) {
        res.status(500).json(JSON_RPC_INTERNAL_ERROR);
      }
    }
  });

  app.get("/mcp", (_req: Request, res: Response) => {
    res.status(405).json(METHOD_NOT_ALLOWED);
  });

  app.delete("/mcp", (_req: Request, res: Response) => {
    res.status(405).json(METHOD_NOT_ALLOWED);
  });
}
