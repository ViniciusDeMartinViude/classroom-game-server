import type { NextFunction, Request, Response } from "express";
import { teamRepository } from "../database/repositories/teamRepository.js";
import { teamTokenRepository } from "../database/repositories/teamTokenRepository.js";
import { sendApiError } from "../utilities/apiError.js";
import { hashSecret } from "../utilities/crypto.js";
import { toAuthenticatedTeam } from "./types.js";

export function requireTeamToken(req: Request, res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  if (!header || !header.startsWith("Bearer ")) {
    sendApiError(res, 401, "UNAUTHORIZED", "A team bearer token is required (Authorization: Bearer TOKEN).");
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    sendApiError(res, 401, "UNAUTHORIZED", "A team bearer token is required.");
    return;
  }

  const tokenHash = hashSecret(token);
  const tokenRow = teamTokenRepository.findActiveByHash(tokenHash);
  if (!tokenRow) {
    sendApiError(res, 401, "INVALID_TOKEN", "The provided team token is invalid or has been revoked.");
    return;
  }

  const team = teamRepository.findById(tokenRow.team_id);
  if (!team) {
    sendApiError(res, 401, "INVALID_TOKEN", "The team associated with this token no longer exists.");
    return;
  }

  req.team = toAuthenticatedTeam(team);
  next();
}
