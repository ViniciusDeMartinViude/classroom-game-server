import { z } from "zod";

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const gameManifestSchema = z.object({
  schemaVersion: z.literal(1),
  slug: z
    .string()
    .min(3)
    .max(64)
    .regex(SLUG_PATTERN, "Slug must use only lowercase letters, digits and hyphens (e.g. team07-desert-race)."),
  name: z.string().min(1).max(120),
  description: z.string().max(500).default(""),
  version: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, "Version must use semantic versioning, e.g. 1.0.0"),
  entryPoint: z.string().min(1).max(200).default("index.html"),
  maximumPlayers: z.number().int().min(1).max(16),
  minimumPlayers: z.number().int().min(1).max(16).default(1),
  multiplayer: z.boolean().default(true),
  leaderboard: z.boolean().default(true),
  sdkVersion: z.string().default("1"),
});

export type GameManifest = z.infer<typeof gameManifestSchema>;
