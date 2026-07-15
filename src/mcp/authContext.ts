import { teamRepository } from "../database/repositories/teamRepository.js";
import { teamTokenRepository } from "../database/repositories/teamTokenRepository.js";
import { toAuthenticatedTeam, type AuthenticatedTeam } from "../auth/types.js";
import { hashSecret } from "../utilities/crypto.js";

export interface McpRequestExtra {
  requestInfo?: {
    headers: Record<string, string | string[] | undefined>;
  };
}

export function resolveTeamFromExtra(extra: McpRequestExtra): AuthenticatedTeam | null {
  const headers = extra.requestInfo?.headers;
  if (!headers) return null;
  const raw = headers["authorization"];
  const headerValue = Array.isArray(raw) ? raw[0] : raw;
  if (!headerValue || !headerValue.startsWith("Bearer ")) return null;
  const token = headerValue.slice("Bearer ".length).trim();
  if (!token) return null;

  const tokenRow = teamTokenRepository.findActiveByHash(hashSecret(token));
  if (!tokenRow) return null;
  const team = teamRepository.findById(tokenRow.team_id);
  return team ? toAuthenticatedTeam(team) : null;
}

export class McpAuthError extends Error {}

/** Throws a descriptive error if no valid team bearer token was sent with this MCP request. */
export function requireTeam(extra: McpRequestExtra): AuthenticatedTeam {
  const team = resolveTeamFromExtra(extra);
  if (!team) {
    throw new McpAuthError(
      "This tool requires a valid team bearer token. Connect with " +
        '`claude mcp add --transport http classroom-games <url> --header "Authorization: Bearer TEAM_TOKEN"`.',
    );
  }
  return team;
}
