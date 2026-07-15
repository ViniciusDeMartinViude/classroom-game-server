import type { TeamRow } from "../database/types.js";

export interface AuthenticatedTeam {
  id: number;
  name: string;
  slug: string;
}

declare module "express-session" {
  interface SessionData {
    adminId?: number;
    adminUsername?: string;
    csrfToken?: string;
  }
}

declare global {
  // Standard Express type-augmentation pattern; requires a namespace here.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      team?: AuthenticatedTeam;
    }
  }
}

export function toAuthenticatedTeam(team: TeamRow): AuthenticatedTeam {
  return { id: team.id, name: team.name, slug: team.slug };
}
