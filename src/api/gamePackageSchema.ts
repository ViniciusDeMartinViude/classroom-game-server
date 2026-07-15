/** Hand-maintained JSON Schema mirror of src/validation/manifestSchema.ts - keep them in sync. */
export const gamePackageJsonSchema = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "Classroom Game Manifest (game.json)",
  type: "object",
  required: ["schemaVersion", "slug", "name", "version", "maximumPlayers"],
  additionalProperties: false,
  properties: {
    schemaVersion: { const: 1 },
    slug: {
      type: "string",
      minLength: 3,
      maxLength: 64,
      pattern: "^[a-z0-9]+(-[a-z0-9]+)*$",
      description: "Lowercase letters, digits and hyphens only. Must be owned by the publishing team.",
    },
    name: { type: "string", minLength: 1, maxLength: 120 },
    description: { type: "string", maxLength: 500, default: "" },
    version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$", description: "Semantic version, e.g. 1.0.0" },
    entryPoint: { type: "string", minLength: 1, maxLength: 200, default: "index.html" },
    maximumPlayers: { type: "integer", minimum: 1, maximum: 16 },
    minimumPlayers: { type: "integer", minimum: 1, maximum: 16, default: 1 },
    multiplayer: { type: "boolean", default: true },
    leaderboard: { type: "boolean", default: true },
    sdkVersion: { type: "string", default: "1" },
  },
};
