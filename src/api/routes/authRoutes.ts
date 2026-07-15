import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { adminRepository } from "../../database/repositories/adminRepository.js";
import { auditLogRepository } from "../../database/repositories/auditLogRepository.js";
import { sendApiError, sendApiSuccess } from "../../utilities/apiError.js";
import { verifyPassword } from "../../utilities/crypto.js";
import { randomId } from "../../utilities/crypto.js";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: "RATE_LIMITED", message: "Too many login attempts. Try again later." } },
});

export const authRouter = Router();

authRouter.post("/login", loginRateLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(res, 400, "INVALID_REQUEST", "Username and password are required.");
    return;
  }

  const admin = adminRepository.findByUsername(parsed.data.username);
  const valid = admin ? await verifyPassword(parsed.data.password, admin.password_hash) : false;
  if (!admin || !valid) {
    auditLogRepository.record({ actorType: "system", actorId: null, action: "admin_login_failed", target: parsed.data.username });
    sendApiError(res, 401, "INVALID_CREDENTIALS", "Invalid username or password.");
    return;
  }

  req.session.adminId = admin.id;
  req.session.adminUsername = admin.username;
  req.session.csrfToken = randomId(16);
  auditLogRepository.record({ actorType: "admin", actorId: String(admin.id), action: "admin_login" });

  sendApiSuccess(res, { username: admin.username, csrfToken: req.session.csrfToken });
});

authRouter.post("/logout", (req, res) => {
  const adminId = req.session.adminId;
  req.session.destroy(() => {
    if (adminId) {
      auditLogRepository.record({ actorType: "admin", actorId: String(adminId), action: "admin_logout" });
    }
    res.clearCookie("connect.sid");
    sendApiSuccess(res, {});
  });
});
