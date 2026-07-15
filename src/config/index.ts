import { config as loadDotenv } from "dotenv";
import path from "node:path";
import { z } from "zod";

loadDotenv();

const envSchema = z.object({
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(8080),

  DATABASE_PATH: z.string().default("./storage/classroom.db"),
  GAME_STORAGE_PATH: z.string().default("./storage/games"),
  UPLOAD_STORAGE_PATH: z.string().default("./storage/uploads"),
  BACKUP_STORAGE_PATH: z.string().default("./storage/backups"),

  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
  MAX_EXTRACTED_MB: z.coerce.number().positive().default(75),
  MAX_FILES_PER_GAME: z.coerce.number().int().positive().default(500),

  ROOM_IDLE_MINUTES: z.coerce.number().positive().default(30),
  DISCONNECT_GRACE_SECONDS: z.coerce.number().positive().default(20),
  MAX_ROOMS: z.coerce.number().int().positive().default(200),
  MAX_PLAYERS_PER_ROOM: z.coerce.number().int().positive().default(16),
  MAX_SOCKET_MESSAGE_BYTES: z.coerce.number().int().positive().default(4096),
  MAX_SOCKET_EVENTS_PER_SECOND: z.coerce.number().int().positive().default(30),
  MAX_LEADERBOARD_SUBMISSIONS_PER_MINUTE: z.coerce.number().int().positive().default(10),

  SESSION_SECRET: z.string().optional().default(""),
  TOKEN_HASH_SECRET: z.string().optional().default(""),

  LOG_LEVEL: z.string().default("info"),
  NODE_ENV: z.string().default("development"),
});

function parseEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("Invalid environment configuration:");
    for (const issue of result.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
}

const env = parseEnv();

export const config = {
  host: env.HOST,
  port: env.PORT,
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === "production",
  logLevel: env.LOG_LEVEL,

  databasePath: path.resolve(env.DATABASE_PATH),
  gameStoragePath: path.resolve(env.GAME_STORAGE_PATH),
  uploadStoragePath: path.resolve(env.UPLOAD_STORAGE_PATH),
  backupStoragePath: path.resolve(env.BACKUP_STORAGE_PATH),

  maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
  maxExtractedBytes: env.MAX_EXTRACTED_MB * 1024 * 1024,
  maxFilesPerGame: env.MAX_FILES_PER_GAME,

  roomIdleMinutes: env.ROOM_IDLE_MINUTES,
  disconnectGraceSeconds: env.DISCONNECT_GRACE_SECONDS,
  maxRooms: env.MAX_ROOMS,
  maxPlayersPerRoom: env.MAX_PLAYERS_PER_ROOM,
  maxSocketMessageBytes: env.MAX_SOCKET_MESSAGE_BYTES,
  maxSocketEventsPerSecond: env.MAX_SOCKET_EVENTS_PER_SECOND,
  maxLeaderboardSubmissionsPerMinute: env.MAX_LEADERBOARD_SUBMISSIONS_PER_MINUTE,

  sessionSecret: env.SESSION_SECRET,
  tokenHashSecret: env.TOKEN_HASH_SECRET,
};

export function assertRuntimeSecretsConfigured(): void {
  const missing: string[] = [];
  if (!config.sessionSecret || config.sessionSecret.length < 16) missing.push("SESSION_SECRET");
  if (!config.tokenHashSecret || config.tokenHashSecret.length < 16) missing.push("TOKEN_HASH_SECRET");
  if (missing.length > 0) {
    console.error(
      `Missing or weak required secret(s): ${missing.join(", ")}.\n` +
        `Run "npm run setup" first to generate a .env file with secure secrets.`,
    );
    process.exit(1);
  }
}

export type Config = typeof config;
