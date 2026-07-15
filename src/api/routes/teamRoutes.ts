import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireCsrf } from "../../auth/adminAuth.js";
import { auditLogRepository } from "../../database/repositories/auditLogRepository.js";
import { gameRepository } from "../../database/repositories/gameRepository.js";
import { teamRepository } from "../../database/repositories/teamRepository.js";
import { teamTokenRepository } from "../../database/repositories/teamTokenRepository.js";
import { sendApiError, sendApiSuccess } from "../../utilities/apiError.js";
import { generateTeamToken, hashSecret } from "../../utilities/crypto.js";
import { SLUG_PATTERN } from "../../validation/manifestSchema.js";

export const teamRouter = Router();

teamRouter.use(requireAdmin);

const createTeamSchema = z.object({
  name: z.string().min(1).max(80),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(SLUG_PATTERN, "Slug must use only lowercase letters, digits and hyphens.")
    .optional(),
});

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

teamRouter.get("/", (_req, res) => {
  const teams = teamRepository.all().map((team) => ({
    id: team.id,
    name: team.name,
    slug: team.slug,
    createdAt: team.created_at,
    gameCount: gameRepository.listForTeam(team.id).length,
    activeTokenCount: teamTokenRepository.listForTeam(team.id).filter((t) => !t.revoked_at).length,
  }));
  sendApiSuccess(res, { teams });
});

teamRouter.post("/", requireCsrf, (req, res) => {
  const parsed = createTeamSchema.safeParse(req.body);
  if (!parsed.success) {
    sendApiError(res, 400, "INVALID_REQUEST", "A team name is required.", parsed.error.issues.map((i) => ({ message: i.message })));
    return;
  }
  const slug = parsed.data.slug ?? slugify(parsed.data.name);
  if (!SLUG_PATTERN.test(slug)) {
    sendApiError(res, 400, "INVALID_SLUG", "Could not derive a valid slug from the team name; provide one explicitly.");
    return;
  }
  if (teamRepository.findBySlug(slug)) {
    sendApiError(res, 409, "TEAM_SLUG_TAKEN", `A team with slug "${slug}" already exists.`);
    return;
  }

  const team = teamRepository.create(parsed.data.name, slug);
  auditLogRepository.record({ actorType: "admin", actorId: String(req.session.adminId), action: "create_team", target: team.slug });
  sendApiSuccess(res, { team: { id: team.id, name: team.name, slug: team.slug } }, 201);
});

teamRouter.post("/:teamId/tokens", requireCsrf, (req, res) => {
  const teamId = Number(req.params.teamId);
  const team = teamRepository.findById(teamId);
  if (!team) {
    sendApiError(res, 404, "TEAM_NOT_FOUND", "Team not found.");
    return;
  }
  const label = typeof req.body?.label === "string" ? req.body.label.slice(0, 80) : null;
  const token = generateTeamToken();
  const tokenHash = hashSecret(token);
  const created = teamTokenRepository.create(team.id, tokenHash, label);

  auditLogRepository.record({
    actorType: "admin",
    actorId: String(req.session.adminId),
    action: "create_team_token",
    target: team.slug,
    details: { tokenId: created.id, label },
  });

  // The raw token is only ever returned here, once.
  sendApiSuccess(res, { token, tokenId: created.id, createdAt: created.created_at }, 201);
});

teamRouter.post("/:teamId/tokens/revoke", requireCsrf, (req, res) => {
  const teamId = Number(req.params.teamId);
  const tokenId = Number(req.body?.tokenId);
  const team = teamRepository.findById(teamId);
  if (!team) {
    sendApiError(res, 404, "TEAM_NOT_FOUND", "Team not found.");
    return;
  }
  const tokenRow = teamTokenRepository.findById(tokenId);
  if (!tokenRow || tokenRow.team_id !== team.id) {
    sendApiError(res, 404, "TOKEN_NOT_FOUND", "Token not found for this team.");
    return;
  }
  teamTokenRepository.revoke(tokenId);
  auditLogRepository.record({ actorType: "admin", actorId: String(req.session.adminId), action: "revoke_team_token", target: team.slug, details: { tokenId } });
  sendApiSuccess(res, {});
});
