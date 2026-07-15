import { createServer, type Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import type { Express } from "express";
import { registerMultiplayerNamespace } from "../../src/multiplayer/index.js";

export interface MultiplayerHarness {
  port: number;
  httpServer: HttpServer;
  io: SocketIOServer;
  close: () => Promise<void>;
}

export async function startMultiplayerHarness(app: Express): Promise<MultiplayerHarness> {
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, { cors: { origin: true } });
  registerMultiplayerNamespace(io);

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const address = httpServer.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    port,
    httpServer,
    io,
    close: () =>
      new Promise<void>((resolve) => {
        io.close(() => httpServer.close(() => resolve()));
      }),
  };
}

export function connectPlayer(port: number): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(`http://127.0.0.1:${port}/games`, { transports: ["websocket"], reconnection: false, forceNew: true });
    const timer = setTimeout(() => reject(new Error("connect timeout")), 4000);
    socket.on("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export function waitForEvent<T = unknown>(socket: ClientSocket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for "${event}"`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

export function emitWithAck<T = unknown>(socket: ClientSocket, event: string, payload: unknown, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ack on "${event}"`)), timeoutMs);
    socket.emit(event, payload, (response: T) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}
