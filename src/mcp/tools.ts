import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { config } from "../config/index.js";
import { auditLogRepository } from "../database/repositories/auditLogRepository.js";
import { gameRepository } from "../database/repositories/gameRepository.js";
import { gameVersionRepository } from "../database/repositories/gameVersionRepository.js";
import { leaderboardRepository } from "../database/repositories/leaderboardRepository.js";
import { publishEventRepository } from "../database/repositories/publishEventRepository.js";
import { publishSessionRepository } from "../database/repositories/publishSessionRepository.js";
import { buildUrl, getLanAddresses } from "../utilities/network.js";
import { gameManifestSchema } from "../validation/manifestSchema.js";
import { McpAuthError, requireTeam, type McpRequestExtra } from "./authContext.js";
import { claudeWorkflowDoc } from "./docsContent.js";
import { createPublishSession } from "../publishing/publishSessionService.js";
import { getTemplateMeta, readTemplateFiles, TEMPLATES } from "./templates.js";

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true as const };
}

function primaryOrigin(): string {
  const lan = getLanAddresses();
  const host = lan[0]?.address ?? "localhost";
  return buildUrl(host, config.port);
}

async function guarded<T>(fn: () => Promise<T> | T) {
  try {
    const result = await fn();
    return ok(result);
  } catch (err) {
    if (err instanceof McpAuthError) return errorResult(err.message);
    return errorResult(err instanceof Error ? err.message : "Unexpected error.");
  }
}

export function registerTools(server: McpServer): void {
  server.registerTool(
    "get_server_information",
    {
      description:
        "Returns the classroom server's LAN addresses, teacher portal URL, MCP URL and configured limits. No authentication required.",
      inputSchema: {},
    },
    async () =>
      guarded(() => {
        const lan = getLanAddresses();
        return {
          localUrl: buildUrl("localhost", config.port),
          lanUrls: lan.map((a) => buildUrl(a.address, config.port)),
          teacherPortalUrl: `${primaryOrigin()}/teacher`,
          mcpUrl: `${primaryOrigin()}/mcp`,
          limits: {
            maxUploadMb: config.maxUploadBytes / (1024 * 1024),
            maxExtractedMb: config.maxExtractedBytes / (1024 * 1024),
            maxFilesPerGame: config.maxFilesPerGame,
            maxPlayersPerRoom: config.maxPlayersPerRoom,
          },
        };
      }),
  );

  server.registerTool(
    "get_student_instructions",
    {
      description:
        "Returns the recommended step-by-step workflow for building and publishing a classroom game with Claude Code. No authentication required.",
      inputSchema: {},
    },
    async () => guarded(() => claudeWorkflowDoc),
  );

  server.registerTool(
    "list_game_templates",
    {
      description: "Lists the starter game templates available on this server (e.g. vanilla JS, Phaser). No authentication required.",
      inputSchema: {},
    },
    async () => guarded(() => TEMPLATES),
  );

  server.registerTool(
    "get_template_information",
    {
      description:
        "Returns the full source files for a starter template so Claude can use them as a starting point. No authentication required.",
      inputSchema: { templateId: z.string().describe("One of the ids returned by list_game_templates.") },
    },
    async ({ templateId }) =>
      guarded(() => {
        const meta = getTemplateMeta(templateId);
        if (!meta) throw new Error(`Unknown template id "${templateId}". Call list_game_templates to see valid ids.`);
        return { meta, files: readTemplateFiles(templateId) };
      }),
  );

  server.registerTool(
    "validate_game_manifest",
    {
      description:
        "Validates a game.json manifest object against the classroom schema (slug format, player counts, entry point, etc). Requires a team bearer token.",
      inputSchema: { manifest: z.unknown().describe("The parsed contents of game.json.") },
    },
    async ({ manifest }, extra) =>
      guarded(() => {
        requireTeam(extra as McpRequestExtra);
        const result = gameManifestSchema.safeParse(manifest);
        if (result.success) return { valid: true, manifest: result.data, errors: [] };
        return {
          valid: false,
          errors: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        };
      }),
  );

  server.registerTool(
    "create_publish_session",
    {
      description:
        "Creates a short-lived, one-time publish session for a game slug owned by your team. Returns an uploadUrl and uploadToken " +
        "that the local classroom CLI uses to upload the packaged game. Requires a team bearer token.",
      inputSchema: { gameSlug: z.string().min(3).max(64).describe("The slug from your game.json.") },
    },
    async ({ gameSlug }, extra) =>
      guarded(() => {
        const team = requireTeam(extra as McpRequestExtra);
        const existing = gameRepository.findBySlug(gameSlug);
        if (existing && existing.team_id !== team.id) {
          throw new Error(`The slug "${gameSlug}" is already published by another team. Choose a different slug.`);
        }
        const { session, uploadToken, expiresAt } = createPublishSession(team.id, gameSlug);
        auditLogRepository.record({
          actorType: "team",
          actorId: String(team.id),
          action: "create_publish_session",
          target: gameSlug,
        });
        return {
          sessionId: session.id,
          uploadUrl: `${primaryOrigin()}/api/v1/games/publish/${session.id}`,
          uploadToken,
          expiresAt,
          instructions: "Run the classroom CLI's `publish` command in your project with this session's URL and token.",
        };
      }),
  );

  server.registerTool(
    "get_publish_status",
    {
      description: "Checks the status of a publish session created with create_publish_session. Requires a team bearer token.",
      inputSchema: { sessionId: z.string().describe("The sessionId returned by create_publish_session.") },
    },
    async ({ sessionId }, extra) =>
      guarded(() => {
        const team = requireTeam(extra as McpRequestExtra);
        const session = publishSessionRepository.findById(sessionId);
        if (!session || session.team_id !== team.id) throw new Error("Publish session not found.");
        const events = publishEventRepository.listForSession(sessionId);
        return {
          status: session.status,
          result: session.result_json ? JSON.parse(session.result_json) : null,
          events: events.map((e) => ({ type: e.event_type, message: e.message, at: e.created_at })),
        };
      }),
  );

  server.registerTool(
    "list_my_games",
    {
      description: "Lists all games (published or not) owned by your team. Requires a team bearer token.",
      inputSchema: {},
    },
    async (_args, extra) =>
      guarded(() => {
        const team = requireTeam(extra as McpRequestExtra);
        return gameRepository.listForTeam(team.id).map((g) => ({
          slug: g.slug,
          name: g.name,
          status: g.status,
          currentVersion: g.current_version,
          maximumPlayers: g.maximum_players,
          playUrl: g.status === "published" ? `${primaryOrigin()}/play/${g.slug}` : null,
        }));
      }),
  );

  server.registerTool(
    "get_my_game",
    {
      description: "Returns details and version history for one of your team's games. Requires a team bearer token.",
      inputSchema: { gameSlug: z.string() },
    },
    async ({ gameSlug }, extra) =>
      guarded(() => {
        const team = requireTeam(extra as McpRequestExtra);
        const game = gameRepository.findBySlug(gameSlug);
        if (!game || game.team_id !== team.id) throw new Error(`Game "${gameSlug}" was not found for your team.`);
        const versions = gameVersionRepository.listForGame(game.id);
        return {
          slug: game.slug,
          name: game.name,
          description: game.description,
          status: game.status,
          currentVersion: game.current_version,
          maximumPlayers: game.maximum_players,
          playUrl: game.status === "published" ? `${primaryOrigin()}/play/${game.slug}` : null,
          versions: versions.map((v) => ({ version: v.version, createdAt: v.created_at, archiveHash: v.archive_hash })),
        };
      }),
  );

  server.registerTool(
    "unpublish_my_game",
    {
      description: "Unpublishes one of your team's games, taking it offline (files are preserved). Requires a team bearer token.",
      inputSchema: { gameSlug: z.string() },
    },
    async ({ gameSlug }, extra) =>
      guarded(() => {
        const team = requireTeam(extra as McpRequestExtra);
        const game = gameRepository.findBySlug(gameSlug);
        if (!game || game.team_id !== team.id) throw new Error(`Game "${gameSlug}" was not found for your team.`);
        gameRepository.setStatus(game.id, "unpublished");
        auditLogRepository.record({ actorType: "team", actorId: String(team.id), action: "unpublish_game", target: gameSlug });
        return { slug: gameSlug, status: "unpublished" };
      }),
  );

  server.registerTool(
    "get_game_leaderboard",
    {
      description: "Returns the top leaderboard entries for any published game. Requires a team bearer token.",
      inputSchema: { gameSlug: z.string(), limit: z.number().int().min(1).max(100).default(10) },
    },
    async ({ gameSlug, limit }, extra) =>
      guarded(() => {
        requireTeam(extra as McpRequestExtra);
        const game = gameRepository.findBySlug(gameSlug);
        if (!game) throw new Error(`Game "${gameSlug}" was not found.`);
        return leaderboardRepository.top(game.id, limit).map((e) => ({
          playerName: e.player_name,
          score: e.score,
          roomCode: e.room_code,
          createdAt: e.created_at,
        }));
      }),
  );
}
