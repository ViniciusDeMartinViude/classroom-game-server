import type { NextFunction, Request, Response } from "express";
import { sendApiError } from "../utilities/apiError.js";

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.session?.adminId) {
    sendApiError(res, 401, "UNAUTHORIZED", "Teacher administrator login required.");
    return;
  }
  next();
}

/** For portal pages: redirects to the login screen instead of returning JSON. */
export function requireAdminPage(req: Request, res: Response, next: NextFunction): void {
  if (!req.session?.adminId) {
    res.redirect("/teacher/login");
    return;
  }
  next();
}

export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  const header = req.header("x-csrf-token");
  if (!header || !req.session?.csrfToken || header !== req.session.csrfToken) {
    sendApiError(res, 403, "INVALID_CSRF_TOKEN", "Missing or invalid CSRF token.");
    return;
  }
  next();
}
