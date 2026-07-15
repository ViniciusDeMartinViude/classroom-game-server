import { createServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { createApp } from "./app.js";
import { config } from "./config/index.js";
import { closeDb, runMigrations } from "./database/connection.js";
import { registerMultiplayerNamespace } from "./multiplayer/index.js";
import { logger } from "./utilities/logger.js";
import { buildUrl, getLanAddresses } from "./utilities/network.js";

function printStartupBanner() {
  const lan = getLanAddresses();
  const localUrl = buildUrl("localhost", config.port);
  const lanUrls = lan.map((a) => buildUrl(a.address, config.port));

  console.log("");
  console.log("Classroom Multiplayer Server is running");
  console.log("");
  console.log("Local:");
  console.log(`  ${localUrl}`);
  console.log("");
  if (lanUrls.length > 0) {
    console.log("LAN:");
    for (const url of lanUrls) console.log(`  ${url}`);
  } else {
    console.log("LAN: no private network interface detected. Students on other computers will not be able to connect.");
  }
  console.log("");
  console.log("Teacher portal:");
  console.log(`  ${lanUrls[0] ?? localUrl}/teacher`);
  console.log("");
  console.log("MCP:");
  console.log(`  ${lanUrls[0] ?? localUrl}/mcp`);
  console.log("");
  console.log("Claude Code connection command:");
  console.log(`  claude mcp add --transport http classroom-games ${lanUrls[0] ?? localUrl}/mcp --header "Authorization: Bearer TEAM_TOKEN"`);
  console.log("");
  if (lanUrls.length > 0) {
    console.log("If students on other computers cannot connect, Windows Firewall may be blocking the port.");
    console.log("Run scripts/configure-firewall.ps1 as Administrator to open it.");
  }
  console.log("");
}

function main() {
  runMigrations();

  const app = createApp();
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: true, credentials: true },
    maxHttpBufferSize: config.maxSocketMessageBytes * 4,
  });
  registerMultiplayerNamespace(io);

  httpServer.listen(config.port, config.host, () => {
    printStartupBanner();
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "shutting down");
    io.close();
    httpServer.close(() => {
      closeDb();
      logger.info("shutdown complete");
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();
