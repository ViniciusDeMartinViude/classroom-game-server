import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { config } from "../config/index.js";
import { buildUrl, getLanAddresses } from "../utilities/network.js";
import * as docs from "./docsContent.js";
import { templateAsMarkdown } from "./templates.js";

function textResource(uri: string, mimeType: string, text: string) {
  return { contents: [{ uri, mimeType, text }] };
}

export function registerResources(server: McpServer): void {
  server.registerResource(
    "getting-started",
    "classroom://docs/getting-started",
    { description: "How to use this classroom server as an AI coding assistant.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.gettingStarted),
  );

  server.registerResource(
    "multiplayer-sdk",
    "classroom://docs/multiplayer-sdk",
    { description: "Reference for the Classroom Multiplayer browser SDK.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.multiplayerSdkDoc),
  );

  server.registerResource(
    "package-format",
    "classroom://docs/package-format",
    { description: "The game.json manifest and package validation rules.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.packageFormatDoc),
  );

  server.registerResource(
    "publishing",
    "classroom://docs/publishing",
    { description: "The publish-session workflow used to upload a finished game.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.publishingDoc),
  );

  server.registerResource(
    "security-rules",
    "classroom://docs/security-rules",
    { description: "Security rules student games must follow.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.securityRulesDoc),
  );

  server.registerResource(
    "troubleshooting",
    "classroom://docs/troubleshooting",
    { description: "Common problems and how to resolve them.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.troubleshootingDoc),
  );

  server.registerResource(
    "claude-workflow",
    "classroom://docs/claude-workflow",
    { description: "The recommended step-by-step workflow for Claude Code.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", docs.claudeWorkflowDoc),
  );

  server.registerResource(
    "vanilla-multiplayer-example",
    "classroom://examples/vanilla-multiplayer",
    { description: "Full source of the vanilla JS multiplayer example game.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", templateAsMarkdown("vanilla-multiplayer", "Star Catch (Vanilla JS Example)")),
  );

  server.registerResource(
    "phaser-multiplayer-example",
    "classroom://examples/phaser-multiplayer",
    { description: "Full source of the Phaser multiplayer example game.", mimeType: "text/markdown" },
    async (uri) => textResource(uri.toString(), "text/markdown", templateAsMarkdown("phaser-multiplayer", "Orbit Racers (Phaser Example)")),
  );

  server.registerResource(
    "server-information",
    "classroom://server/information",
    { description: "Live server addresses and configured limits.", mimeType: "application/json" },
    async (uri) => {
      const lan = getLanAddresses();
      const info = {
        localUrl: buildUrl("localhost", config.port),
        lanUrls: lan.map((a) => buildUrl(a.address, config.port)),
        mcpPath: "/mcp",
        teacherPortalPath: "/teacher",
        limits: {
          maxUploadMb: config.maxUploadBytes / (1024 * 1024),
          maxExtractedMb: config.maxExtractedBytes / (1024 * 1024),
          maxFilesPerGame: config.maxFilesPerGame,
          maxPlayersPerRoom: config.maxPlayersPerRoom,
          maxRooms: config.maxRooms,
        },
      };
      return textResource(uri.toString(), "application/json", JSON.stringify(info, null, 2));
    },
  );
}
