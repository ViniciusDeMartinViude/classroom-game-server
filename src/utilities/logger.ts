import pino from "pino";
import { config } from "../config/index.js";

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.token",
      "*.passwordHash",
      "*.password_hash",
      "*.tokenHash",
      "*.token_hash",
      "*.oneTimeToken",
      "*.sessionSecret",
      "*.tokenHashSecret",
    ],
    censor: "[REDACTED]",
  },
});
