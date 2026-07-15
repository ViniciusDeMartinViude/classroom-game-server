import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { config } from "../config/index.js";

const TOKEN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Generates a high-entropy opaque bearer token, e.g. one-time publish upload tokens. */
export function generateBearerToken(prefix: string): string {
  const bytes = crypto.randomBytes(32);
  let body = "";
  for (const byte of bytes) {
    body += TOKEN_ALPHABET[byte % TOKEN_ALPHABET.length];
  }
  return `${prefix}_${body}`;
}

/**
 * Generates a short, student-friendly team bearer token: 8 characters from the same
 * non-confusing alphabet as multiplayer room codes (excludes 0/O/1/I/L). This is easier
 * to read and type than a long opaque token, at the cost of lower entropy (32^8, ~1.1e12
 * combinations) - an accepted trade-off for a classroom LAN tool, not a public service.
 */
export function generateTeamToken(): string {
  return generateRoomCode(8);
}

/** HMAC-hashes a bearer token/secret for storage; never store raw tokens. */
export function hashSecret(secret: string): string {
  return crypto.createHmac("sha256", config.tokenHashSecret).update(secret).digest("hex");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Non-confusing room code: excludes 0/O/1/I/L and vowel-heavy runs are fine for classroom use. */
const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function generateRoomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (const byte of bytes) {
    code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function sha256Buffer(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function randomId(bytes = 16): string {
  return crypto.randomBytes(bytes).toString("hex");
}
