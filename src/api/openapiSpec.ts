const errorResponse = {
  description: "Error response",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          success: { type: "boolean", enum: [false] },
          error: {
            type: "object",
            properties: {
              code: { type: "string" },
              message: { type: "string" },
              details: { type: "array", items: { type: "object" } },
            },
          },
        },
      },
    },
  },
};

const bearerAuth = [{ teamToken: [] }];

export const openapiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Classroom Multiplayer Game Server API",
    version: "1.0.0",
    description: "REST API for publishing and managing classroom browser games. See /ai/instructions.md for the recommended workflow.",
  },
  servers: [{ url: "/" }],
  components: {
    securitySchemes: {
      teamToken: { type: "http", scheme: "bearer", description: "Team bearer token issued by the teacher portal." },
      adminSession: { type: "apiKey", in: "cookie", name: "connect.sid", description: "Teacher administrator session cookie." },
    },
  },
  paths: {
    "/health": {
      get: { summary: "Health check", responses: { "200": { description: "Server is healthy" } } },
    },
    "/server-info": {
      get: { summary: "Public server information (LAN addresses, limits)", responses: { "200": { description: "Server info" } } },
    },
    "/api/v1/auth/login": {
      post: {
        summary: "Teacher administrator login",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["username", "password"], properties: { username: { type: "string" }, password: { type: "string" } } } } },
        },
        responses: { "200": { description: "Logged in" }, "401": errorResponse },
      },
    },
    "/api/v1/auth/logout": {
      post: { summary: "Teacher administrator logout", responses: { "200": { description: "Logged out" } } },
    },
    "/api/v1/games": {
      get: { summary: "List published games", responses: { "200": { description: "Games list" } } },
    },
    "/api/v1/games/{gameSlug}": {
      get: {
        summary: "Get a game's details and version history",
        parameters: [{ name: "gameSlug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Game details" }, "404": errorResponse },
      },
    },
    "/api/v1/games/publish-session": {
      post: {
        summary: "Create a one-time publish session for a game slug owned by your team",
        security: bearerAuth,
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["gameSlug"], properties: { gameSlug: { type: "string" } } } } } },
        responses: { "201": { description: "Publish session created" }, "401": errorResponse, "409": errorResponse },
      },
    },
    "/api/v1/games/publish/{sessionId}": {
      post: {
        summary: "Upload a validated game package to a publish session (one-time upload token, not the team token)",
        parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { package: { type: "string", format: "binary" } } } } } },
        responses: { "200": { description: "Published" }, "422": errorResponse },
      },
    },
    "/api/v1/publish/{sessionId}/status": {
      get: {
        summary: "Check the status of a publish session",
        security: bearerAuth,
        parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Session status" }, "404": errorResponse },
      },
    },
    "/api/v1/games/validate": {
      post: {
        summary: "Validate a game package without publishing it",
        security: bearerAuth,
        requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { package: { type: "string", format: "binary" } } } } } },
        responses: { "200": { description: "Validation result" } },
      },
    },
    "/api/v1/games/{gameSlug}/unpublish": {
      post: {
        summary: "Unpublish a game (own team via bearer token, or any game as teacher admin)",
        parameters: [{ name: "gameSlug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Unpublished" }, "403": errorResponse, "404": errorResponse },
      },
    },
    "/api/v1/leaderboards/{gameSlug}": {
      get: {
        summary: "Get the leaderboard for a game",
        parameters: [
          { name: "gameSlug", in: "path", required: true, schema: { type: "string" } },
          { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100 } },
        ],
        responses: { "200": { description: "Leaderboard entries" } },
      },
    },
    "/api/v1/leaderboards/{gameSlug}/reset": {
      post: {
        summary: "Reset a game's leaderboard (teacher administrator only)",
        parameters: [{ name: "gameSlug", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Reset" } },
      },
    },
    "/api/v1/teams": {
      get: { summary: "List teams (teacher administrator only)", responses: { "200": { description: "Teams" } } },
      post: {
        summary: "Create a team (teacher administrator only)",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["name"], properties: { name: { type: "string" }, slug: { type: "string" } } } } } },
        responses: { "201": { description: "Team created" } },
      },
    },
    "/api/v1/teams/{teamId}/tokens": {
      post: { summary: "Generate a new bearer token for a team (teacher administrator only)", responses: { "201": { description: "Token created (shown once)" } } },
    },
    "/api/v1/teams/{teamId}/tokens/revoke": {
      post: { summary: "Revoke a team token (teacher administrator only)", responses: { "200": { description: "Revoked" } } },
    },
    "/api/v1/rooms": {
      get: { summary: "List active multiplayer rooms (teacher administrator only)", responses: { "200": { description: "Rooms" } } },
    },
    "/api/v1/rooms/{roomCode}": {
      delete: { summary: "Close an active room (teacher administrator only)", responses: { "200": { description: "Closed" } } },
    },
  },
};
