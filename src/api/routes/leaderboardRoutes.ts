import { Router } from "express";
import { requireAdmin, requireCsrf } from "../../auth/adminAuth.js";
import { auditLogRepository } from "../../database/repositories/auditLogRepository.js";
import { gameRepository } from "../../database/repositories/gameRepository.js";
import { leaderboardRepository } from "../../database/repositories/leaderboardRepository.js";
import { sendApiError, sendApiSuccess } from "../../utilities/apiError.js";

export const leaderboardRouter = Router();

leaderboardRouter.get("/:gameSlug", (req, res) => {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game) {
    sendApiError(res, 404, "GAME_NOT_FOUND", "Game not found.");
    return;
  }
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
  const entries = leaderboardRepository.top(game.id, limit);
  sendApiSuccess(res, {
    gameSlug: game.slug,
    entries: entries.map((e) => ({
      playerName: e.player_name,
      score: e.score,
      roomCode: e.room_code,
      createdAt: e.created_at,
    })),
  });
});

leaderboardRouter.post("/:gameSlug/reset", requireAdmin, requireCsrf, (req, res) => {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game) {
    sendApiError(res, 404, "GAME_NOT_FOUND", "Game not found.");
    return;
  }
  const removed = leaderboardRepository.resetForGame(game.id);
  auditLogRepository.record({
    actorType: "admin",
    actorId: String(req.session.adminId),
    action: "reset_leaderboard",
    target: game.slug,
    details: { removed },
  });
  sendApiSuccess(res, { removed });
});
