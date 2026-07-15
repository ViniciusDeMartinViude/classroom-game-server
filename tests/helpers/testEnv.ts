import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpRoot = path.join(os.tmpdir(), `classroom-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.HOST = "127.0.0.1";
process.env.DATABASE_PATH = path.join(tmpRoot, "classroom.db");
process.env.GAME_STORAGE_PATH = path.join(tmpRoot, "games");
process.env.UPLOAD_STORAGE_PATH = path.join(tmpRoot, "uploads");
process.env.BACKUP_STORAGE_PATH = path.join(tmpRoot, "backups");
process.env.SESSION_SECRET = "test-session-secret-0123456789abcdef";
process.env.TOKEN_HASH_SECRET = "test-token-hash-secret-0123456789abcdef";
process.env.MAX_UPLOAD_MB = "5";
process.env.MAX_EXTRACTED_MB = "10";
process.env.MAX_FILES_PER_GAME = "50";
process.env.MAX_ROOMS = "20";
process.env.MAX_PLAYERS_PER_ROOM = "8";
process.env.MAX_SOCKET_MESSAGE_BYTES = "2048";
process.env.MAX_SOCKET_EVENTS_PER_SECOND = "20";
process.env.ROOM_IDLE_MINUTES = "30";
process.env.DISCONNECT_GRACE_SECONDS = "1";
process.env.MAX_LEADERBOARD_SUBMISSIONS_PER_MINUTE = "10";

for (const dir of [process.env.GAME_STORAGE_PATH, process.env.UPLOAD_STORAGE_PATH, process.env.BACKUP_STORAGE_PATH]) {
  fs.mkdirSync(dir!, { recursive: true });
}
