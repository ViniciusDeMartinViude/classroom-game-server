import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireTeamToken } from "../../auth/teamAuth.js";
import { auditLogRepository } from "../../database/repositories/auditLogRepository.js";
import { gameRepository } from "../../database/repositories/gameRepository.js";
import { gameVersionRepository } from "../../database/repositories/gameVersionRepository.js";
import { publishSessionRepository } from "../../database/repositories/publishSessionRepository.js";
import { createPublishSession, verifyUploadToken } from "../../publishing/publishSessionService.js";
import { publishFromSession } from "../../publishing/publisher.js";
import { sendApiError, sendApiSuccess } from "../../utilities/apiError.js";
import { config } from "../../config/index.js";
import { validateGamePackage } from "../../validation/packageValidator.js";
import { packageUpload } from "../uploadMiddleware.js";
import { requireAdmin } from "../../auth/adminAuth.js";

export const gameRouter = Router();

const publishRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: "RATE_LIMITED", message: "Too many publish requests. Try again shortly." } },
});

function serializeGame(game: ReturnType<typeof gameRepository.findBySlug>) {
  if (!game) return null;
  return {
    slug: game.slug,
    name: game.name,
    description: game.description,
    teamId: game.team_id,
    currentVersion: game.current_version,
    maximumPlayers: game.maximum_players,
    minimumPlayers: game.minimum_players,
    multiplayer: !!game.multiplayer,
    leaderboard: !!game.leaderboard,
    status: game.status,
    publishedAt: game.published_at,
    playUrl: game.status === "published" ? `/play/${game.slug}` : null,
  };
}

gameRouter.get("/games", (_req, res) => {
  const games = gameRepository.allPublished().map(serializeGame);
  sendApiSuccess(res, { games });
});

gameRouter.get("/games/:gameSlug", (req, res) => {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game) {
    sendApiError(res, 404, "GAME_NOT_FOUND", "Game not found.");
    return;
  }
  const versions = gameVersionRepository.listForGame(game.id);
  sendApiSuccess(res, { game: serializeGame(game), versions: versions.map((v) => ({ version: v.version, createdAt: v.created_at })) });
});

const publishSessionSchema = z.object({ gameSlug: z.string().min(3).max(64) });

gameRouter.post("/games/publish-session", requireTeamToken, publishRateLimiter, (req, res) => {
  const parsed = publishSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(res, 400, "INVALID_REQUEST", "gameSlug is required.");
    return;
  }
  const existing = gameRepository.findBySlug(parsed.data.gameSlug);
  if (existing && existing.team_id !== req.team!.id) {
    sendApiError(res, 409, "SLUG_OWNED_BY_ANOTHER_TEAM", "This slug is already published by another team.");
    return;
  }

  const { session, uploadToken, expiresAt } = createPublishSession(req.team!.id, parsed.data.gameSlug);
  auditLogRepository.record({ actorType: "team", actorId: String(req.team!.id), action: "create_publish_session", target: parsed.data.gameSlug });

  sendApiSuccess(
    res,
    {
      sessionId: session.id,
      uploadUrl: `/api/v1/games/publish/${session.id}`,
      uploadToken,
      expiresAt,
    },
    201,
  );
});

gameRouter.post("/games/publish/:sessionId", publishRateLimiter, packageUpload.single("package"), async (req, res) => {
  const session = publishSessionRepository.findById(req.params.sessionId);
  if (!session) {
    sendApiError(res, 404, "SESSION_NOT_FOUND", "Publish session not found.");
    return;
  }
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : null;
  if (!token || !verifyUploadToken(session, token)) {
    sendApiError(res, 401, "INVALID_UPLOAD_TOKEN", "Invalid or missing upload token for this publish session.");
    return;
  }
  if (!req.file) {
    sendApiError(res, 400, "PACKAGE_MISSING", "No package file was uploaded (expected multipart field 'package').");
    return;
  }

  const outcome = await publishFromSession(session.id, session.team_id, req.file.buffer);
  if (!outcome.success) {
    sendApiError(res, 422, "INVALID_GAME_PACKAGE", "The uploaded package did not pass validation.", outcome.errors);
    return;
  }
  sendApiSuccess(res, { gameSlug: outcome.gameSlug, version: outcome.version, playUrl: outcome.playUrl, warnings: outcome.warnings });
});

gameRouter.get("/publish/:sessionId/status", requireTeamToken, (req, res) => {
  const session = publishSessionRepository.findById(req.params.sessionId);
  if (!session || session.team_id !== req.team!.id) {
    sendApiError(res, 404, "SESSION_NOT_FOUND", "Publish session not found.");
    return;
  }
  sendApiSuccess(res, {
    status: session.status,
    result: session.result_json ? JSON.parse(session.result_json) : null,
    expiresAt: session.expires_at,
  });
});

gameRouter.post("/games/validate", requireTeamToken, packageUpload.single("package"), (req, res) => {
  if (!req.file) {
    sendApiError(res, 400, "PACKAGE_MISSING", "No package file was uploaded (expected multipart field 'package').");
    return;
  }
  const result = validateGamePackage(req.file.buffer, {
    maxUploadBytes: config.maxUploadBytes,
    maxExtractedBytes: config.maxExtractedBytes,
    maxFilesPerGame: config.maxFilesPerGame,
  });

  if (result.valid && result.manifest) {
    const existing = gameRepository.findBySlug(result.manifest.slug);
    if (existing && existing.team_id !== req.team!.id) {
      result.valid = false;
      result.errors.push({ code: "SLUG_OWNED_BY_ANOTHER_TEAM", message: "This slug is already published by another team." });
    }
  }

  sendApiSuccess(res, { validation: result });
});

gameRouter.post("/games/:gameSlug/unpublish", (req, res) => {
  const authHeader = req.header("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    requireTeamToken(req, res, () => handleUnpublish(req, res, false));
  } else {
    requireAdmin(req, res, () => handleUnpublish(req, res, true));
  }
});

function handleUnpublish(req: Parameters<typeof requireAdmin>[0], res: Parameters<typeof requireAdmin>[1], isAdmin: boolean) {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game) {
    sendApiError(res, 404, "GAME_NOT_FOUND", "Game not found.");
    return;
  }
  if (!isAdmin && game.team_id !== req.team!.id) {
    sendApiError(res, 403, "FORBIDDEN", "You may only unpublish your own team's games.");
    return;
  }
  gameRepository.setStatus(game.id, "unpublished");
  auditLogRepository.record({
    actorType: isAdmin ? "admin" : "team",
    actorId: isAdmin ? String(req.session.adminId) : String(req.team!.id),
    action: "unpublish_game",
    target: game.slug,
  });
  sendApiSuccess(res, { slug: game.slug, status: "unpublished" });
}
