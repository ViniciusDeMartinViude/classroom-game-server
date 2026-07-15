import { publishSessionRepository } from "../database/repositories/publishSessionRepository.js";
import type { PublishSessionRow } from "../database/types.js";
import { generateBearerToken, hashSecret, randomId } from "../utilities/crypto.js";

const SESSION_TTL_MINUTES = 10;

export interface NewPublishSession {
  session: PublishSessionRow;
  uploadToken: string;
  expiresAt: string;
}

export function createPublishSession(teamId: number, gameSlug: string): NewPublishSession {
  const id = randomId(12);
  const uploadToken = generateBearerToken("upl");
  const tokenHash = hashSecret(uploadToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MINUTES * 60_000).toISOString();
  const session = publishSessionRepository.create({
    id,
    teamId,
    gameSlug,
    oneTimeTokenHash: tokenHash,
    expiresAt,
  });
  return { session, uploadToken, expiresAt };
}

export function isSessionExpired(session: PublishSessionRow): boolean {
  return new Date(session.expires_at).getTime() < Date.now();
}

export function verifyUploadToken(session: PublishSessionRow, token: string): boolean {
  return hashSecret(token) === session.one_time_token_hash;
}
