import { z } from "zod";

export const playerNameSchema = z.string().trim().min(1).max(24);
export const roomCodeSchema = z.string().trim().min(4).max(10).transform((s) => s.toUpperCase());

export const roomCreateSchema = z.object({
  gameSlug: z.string().min(1).max(80),
  playerName: playerNameSchema,
  maximumPlayers: z.number().int().min(1).max(16).optional(),
  spectator: z.boolean().optional().default(false),
});

export const roomJoinSchema = z.object({
  roomCode: roomCodeSchema,
  playerName: playerNameSchema,
  spectator: z.boolean().optional().default(false),
});

export const playerInputSchema = z.object({
  payload: z.unknown(),
});

export const gameStateSchema = z.object({
  payload: z.unknown(),
});

export const gameEventSchema = z.object({
  name: z.string().min(1).max(64).optional(),
  payload: z.unknown(),
});

export const leaderboardSubmitSchema = z.object({
  playerName: playerNameSchema,
  score: z.number().finite(),
  metadata: z.record(z.unknown()).optional(),
});

export type RoomCreateInput = z.infer<typeof roomCreateSchema>;
export type RoomJoinInput = z.infer<typeof roomJoinSchema>;
export type PlayerInputInput = z.infer<typeof playerInputSchema>;
export type GameStateInput = z.infer<typeof gameStateSchema>;
export type GameEventInput = z.infer<typeof gameEventSchema>;
export type LeaderboardSubmitInput = z.infer<typeof leaderboardSubmitSchema>;
