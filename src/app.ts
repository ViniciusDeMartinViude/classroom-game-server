import cors from "cors";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import path from "node:path";
import { pinoHttp } from "pino-http";
import { assertRuntimeSecretsConfigured, config } from "./config/index.js";
import { authRouter } from "./api/routes/authRoutes.js";
import { teamRouter } from "./api/routes/teamRoutes.js";
import { gameRouter } from "./api/routes/gameRoutes.js";
import { leaderboardRouter } from "./api/routes/leaderboardRoutes.js";
import { roomRouter } from "./api/routes/roomRoutes.js";
import { playRouter } from "./api/routes/playRoutes.js";
import { studentKitRouter } from "./api/routes/studentKitRoutes.js";
import { aiDocsRouter } from "./api/routes/aiDocsRoutes.js";
import { mountMcpEndpoint } from "./mcp/httpHandler.js";
import { portalRouter } from "./portal/index.js";
import { sendApiError } from "./utilities/apiError.js";
import { logger } from "./utilities/logger.js";
import "./auth/types.js";

export function createApp() {
  assertRuntimeSecretsConfigured();
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);

  app.use(
    helmet({
      // This server intentionally runs over plain HTTP on the LAN (see README "Security
      // limitations"). HSTS and CSP's upgrade-insecure-requests both instruct browsers to
      // force HTTPS for this host, which breaks every browser here since there is no TLS
      // listener - Firefox surfaces that as an SSL error and Chromium-based browsers can
      // hang silently. Do not re-enable either without also adding real TLS support.
      hsts: false,
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          mediaSrc: ["'self'"],
          connectSrc: ["'self'", "ws:", "wss:"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'self'"],
          formAction: ["'self'"],
        },
      },
    }),
  );
  app.use(cors({ origin: true, credentials: true }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req: express.Request) => req.url === "/health" } }));

  app.use(
    session({
      secret: config.sessionSecret,
      name: "classroom.sid",
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false, // LAN classroom deployment uses plain HTTP; see README security limitations.
        maxAge: 8 * 60 * 60 * 1000,
      },
    }),
  );

  // MCP endpoint (parses its own JSON body; kept separate from the /api/v1 JSON parser below).
  mountMcpEndpoint(app);

  app.use("/api/v1", express.json({ limit: "2mb" }));
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/teams", teamRouter);
  app.use("/api/v1", gameRouter);
  app.use("/api/v1/leaderboards", leaderboardRouter);
  app.use("/api/v1/rooms", roomRouter);

  app.use("/student", studentKitRouter);
  app.use("/ai", aiDocsRouter);
  app.use(express.static(path.resolve(process.cwd(), "public")));
  app.use(playRouter);
  app.use(portalRouter);

  app.use((req, res) => {
    sendApiError(res, 404, "NOT_FOUND", `No route for ${req.method} ${req.path}.`);
  });

  // Express error-handling middleware must declare all four parameters.
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const asAny = err as { code?: string; message?: string };
    if (asAny?.code === "LIMIT_FILE_SIZE") {
      sendApiError(res, 413, "PACKAGE_TOO_LARGE", "Uploaded file exceeds the configured size limit.");
      return;
    }
    logger.error({ err }, "unhandled request error");
    sendApiError(res, 500, "INTERNAL_ERROR", "An unexpected error occurred.");
  });

  return app;
}
