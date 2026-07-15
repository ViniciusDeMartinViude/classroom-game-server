import { Router } from "express";
import { config } from "../config/index.js";
import { requireAdminPage } from "../auth/adminAuth.js";
import { buildUrl, getLanAddresses } from "../utilities/network.js";
import { renderPublicPortal } from "./publicPortal.js";
import { renderDashboardPage, renderLoginPage } from "./teacherPortal.js";

export const portalRouter = Router();

portalRouter.get("/", renderPublicPortal);

portalRouter.get("/teacher/login", (req, res) => {
  if (req.session.adminId) {
    res.redirect("/teacher");
    return;
  }
  renderLoginPage(req, res);
});

portalRouter.get("/teacher", requireAdminPage, renderDashboardPage);

portalRouter.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok", uptimeSeconds: Math.round(process.uptime()) });
});

portalRouter.get("/server-info", (_req, res) => {
  const lan = getLanAddresses();
  res.json({
    success: true,
    localUrl: buildUrl("localhost", config.port),
    lanUrls: lan.map((a) => buildUrl(a.address, config.port)),
    teacherPortalUrl: "/teacher",
    mcpPath: "/mcp",
    limits: {
      maxUploadMb: config.maxUploadBytes / (1024 * 1024),
      maxPlayersPerRoom: config.maxPlayersPerRoom,
      maxRooms: config.maxRooms,
    },
  });
});
