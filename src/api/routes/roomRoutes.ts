import { Router } from "express";
import { requireAdmin, requireCsrf } from "../../auth/adminAuth.js";
import { auditLogRepository } from "../../database/repositories/auditLogRepository.js";
import { closeRoomByCode, roomManager, serializeRoom } from "../../multiplayer/index.js";
import { sendApiError, sendApiSuccess } from "../../utilities/apiError.js";

export const roomRouter = Router();

roomRouter.use(requireAdmin);

roomRouter.get("/", (_req, res) => {
  const rooms = roomManager.list().map((room) => ({
    ...serializeRoom(room),
    activePlayerCount: roomManager.activePlayerCount(room),
  }));
  sendApiSuccess(res, { rooms });
});

roomRouter.delete("/:roomCode", requireCsrf, (req, res) => {
  const closed = closeRoomByCode(req.params.roomCode.toUpperCase(), "closed_by_teacher");
  if (!closed) {
    sendApiError(res, 404, "ROOM_NOT_FOUND", "Room not found.");
    return;
  }
  auditLogRepository.record({ actorType: "admin", actorId: String(req.session.adminId), action: "close_room", target: req.params.roomCode });
  sendApiSuccess(res, {});
});
