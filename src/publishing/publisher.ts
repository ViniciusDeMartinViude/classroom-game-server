import fs from "node:fs";
import path from "node:path";
import { config } from "../config/index.js";
import { withTransaction } from "../database/connection.js";
import { gameRepository } from "../database/repositories/gameRepository.js";
import { gameVersionRepository } from "../database/repositories/gameVersionRepository.js";
import { publishEventRepository } from "../database/repositories/publishEventRepository.js";
import { publishSessionRepository } from "../database/repositories/publishSessionRepository.js";
import type { GameRow } from "../database/types.js";
import { logger } from "../utilities/logger.js";
import { randomId } from "../utilities/crypto.js";
import { SLUG_PATTERN } from "../validation/manifestSchema.js";
import { extractPackage, validateGamePackage, type ValidationIssue } from "../validation/packageValidator.js";

export interface PublishOutcome {
  success: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  gameSlug?: string;
  version?: string;
  playUrl?: string;
}

function fail(sessionId: string, errors: ValidationIssue[], resultJson?: unknown): PublishOutcome {
  publishSessionRepository.markStatus(sessionId, "failed", resultJson ? JSON.stringify(resultJson) : undefined);
  return { success: false, errors, warnings: [] };
}

export async function publishFromSession(
  sessionId: string,
  teamId: number,
  zipBuffer: Buffer,
): Promise<PublishOutcome> {
  const session = publishSessionRepository.findById(sessionId);
  if (!session || session.team_id !== teamId) {
    return {
      success: false,
      errors: [{ code: "SESSION_NOT_FOUND", message: "Publish session not found." }],
      warnings: [],
    };
  }
  if (session.status !== "pending") {
    return {
      success: false,
      errors: [{ code: "SESSION_ALREADY_USED", message: `This publish session was already ${session.status}.` }],
      warnings: [],
    };
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    publishSessionRepository.markStatus(sessionId, "expired");
    return {
      success: false,
      errors: [{ code: "SESSION_EXPIRED", message: "Publish session has expired. Create a new one." }],
      warnings: [],
    };
  }

  const validation = validateGamePackage(
    zipBuffer,
    {
      maxUploadBytes: config.maxUploadBytes,
      maxExtractedBytes: config.maxExtractedBytes,
      maxFilesPerGame: config.maxFilesPerGame,
    },
    session.game_slug,
  );

  if (!validation.valid || !validation.manifest) {
    publishEventRepository.record(
      sessionId,
      "validation_failed",
      validation.errors.map((e) => e.message).join("; ") || "Validation failed",
    );
    return fail(sessionId, validation.errors, validation);
  }

  const manifest = validation.manifest;
  if (!SLUG_PATTERN.test(manifest.slug)) {
    return fail(sessionId, [{ code: "INVALID_SLUG", message: "Slug format invalid." }]);
  }

  const existingGame = gameRepository.findBySlug(manifest.slug);
  if (existingGame && existingGame.team_id !== teamId) {
    return fail(sessionId, [
      { code: "SLUG_OWNED_BY_ANOTHER_TEAM", message: "This slug is already published by another team." },
    ]);
  }

  const tempDir = path.join(config.uploadStoragePath, `tmp-${randomId(8)}`);
  try {
    extractPackage(zipBuffer, tempDir);
  } catch (err) {
    logger.error({ err }, "package extraction failed");
    return fail(sessionId, [{ code: "EXTRACTION_FAILED", message: "Failed to extract the package." }]);
  }

  const versionDir = path.join(config.gameStoragePath, manifest.slug, manifest.version);
  try {
    fs.mkdirSync(path.dirname(versionDir), { recursive: true });
    if (fs.existsSync(versionDir)) {
      fs.rmSync(versionDir, { recursive: true, force: true });
    }
    fs.renameSync(tempDir, versionDir);
  } catch (err) {
    logger.error({ err }, "atomic publish move failed; previous version left untouched");
    fs.rmSync(tempDir, { recursive: true, force: true });
    return fail(sessionId, [{ code: "PUBLISH_MOVE_FAILED", message: "Failed to publish the new version." }]);
  }

  let game: GameRow;
  try {
    game = withTransaction(() => {
      const created = gameRepository.createOrGetDraft({
        teamId,
        slug: manifest.slug,
        name: manifest.name,
        description: manifest.description,
        maximumPlayers: manifest.maximumPlayers,
        minimumPlayers: manifest.minimumPlayers,
        multiplayer: manifest.multiplayer,
        leaderboard: manifest.leaderboard,
      });
      gameVersionRepository.create({
        gameId: created.id,
        version: manifest.version,
        manifestJson: JSON.stringify(manifest),
        storagePath: versionDir,
        archiveHash: validation.archiveHash!,
        validationResultJson: JSON.stringify(validation),
      });
      gameRepository.markPublished(created.id, {
        name: manifest.name,
        description: manifest.description,
        maximumPlayers: manifest.maximumPlayers,
        minimumPlayers: manifest.minimumPlayers,
        version: manifest.version,
      });
      return created;
    });
  } catch (err) {
    logger.error({ err }, "database publish transaction failed");
    return fail(sessionId, [{ code: "DATABASE_ERROR", message: "Failed to record the published version." }]);
  }

  const playUrl = `/play/${manifest.slug}`;
  const resultJson = { gameSlug: manifest.slug, version: manifest.version, playUrl };
  publishSessionRepository.markStatus(sessionId, "consumed", JSON.stringify(resultJson));
  publishEventRepository.record(sessionId, "published", `Published ${manifest.slug}@${manifest.version}`, game.id);

  return {
    success: true,
    errors: [],
    warnings: validation.warnings,
    gameSlug: manifest.slug,
    version: manifest.version,
    playUrl,
  };
}
