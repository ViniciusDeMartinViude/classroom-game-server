import type { Namespace, Server, Socket } from "socket.io";
import { config } from "../config/index.js";
import { gameRepository } from "../database/repositories/gameRepository.js";
import { leaderboardRepository } from "../database/repositories/leaderboardRepository.js";
import { logger } from "../utilities/logger.js";
import { payloadSizeBytes, SocketRateLimiter } from "./rateLimiter.js";
import { roomManager, serializeRoom, type Room, type RoomPlayer } from "./roomManager.js";
import {
  gameEventSchema,
  gameStateSchema,
  leaderboardSubmitSchema,
  playerInputSchema,
  roomCreateSchema,
  roomJoinSchema,
} from "./schemas.js";

interface SocketData {
  playerId: string;
  playerName: string;
  roomCode: string | null;
  spectator: boolean;
  limiter: SocketRateLimiter;
}

function socketData(socket: Socket): SocketData {
  if (!(socket.data as Partial<SocketData>).limiter) {
    socket.data.playerId = roomManager.newPlayerId();
    socket.data.playerName = "";
    socket.data.roomCode = null;
    socket.data.spectator = false;
    socket.data.limiter = new SocketRateLimiter(config.maxSocketEventsPerSecond);
  }
  return socket.data as SocketData;
}

function checkRate(socket: Socket): boolean {
  const data = socketData(socket);
  if (!data.limiter.allow()) {
    socket.emit("server:error", { code: "RATE_LIMITED", message: "Too many events. Slow down." });
    if (data.limiter.shouldDisconnect()) {
      logger.warn({ socketId: socket.id }, "disconnecting abusive socket");
      socket.disconnect(true);
    }
    return false;
  }
  return true;
}

function checkSize(socket: Socket, payload: unknown): boolean {
  if (payloadSizeBytes(payload) > config.maxSocketMessageBytes) {
    socket.emit("server:error", { code: "PAYLOAD_TOO_LARGE", message: "Message payload exceeds the size limit." });
    return false;
  }
  return true;
}

function migrateHostIfNeeded(io: Namespace, room: Room, departingSocketId: string): void {
  if (room.hostSocketId !== departingSocketId) return;
  const nextHost = [...room.players.values()].find((p) => p.connected && !p.spectator && p.socketId !== departingSocketId);
  room.hostSocketId = nextHost ? nextHost.socketId : null;
  if (nextHost) {
    io.to(room.code).emit("host:changed", { playerId: nextHost.playerId, name: nextHost.name });
  }
}

/** Explicit, intentional room departure (room:leave): removes the player immediately. */
function leaveCurrentRoom(io: Namespace, socket: Socket, reason: string): void {
  const data = socketData(socket);
  if (!data.roomCode) return;
  const room = roomManager.get(data.roomCode);
  data.roomCode = null;
  if (!room) return;

  const timer = room.disconnectTimers.get(socket.id);
  if (timer) {
    clearTimeout(timer);
    room.disconnectTimers.delete(socket.id);
  }

  const player = room.players.get(socket.id);
  room.players.delete(socket.id);
  socket.leave(room.code);

  if (player) {
    io.to(room.code).emit("player:left", { playerId: player.playerId, name: player.name, reason });
  }

  migrateHostIfNeeded(io, room, socket.id);
  roomManager.touch(room);
  if (room.players.size === 0) {
    io.to(room.code).emit("room:closed", { reason: "empty" });
    roomManager.removeRoom(room.code);
  } else {
    io.to(room.code).emit("room:update", { room: serializeRoom(room) });
  }
}

/**
 * Unexpected socket disconnect: the player is kept in the room (marked disconnected) for a
 * grace period so a quick reconnect doesn't look like they left, then fully removed.
 */
function handleUnexpectedDisconnect(io: Namespace, socket: Socket): void {
  const data = socketData(socket);
  if (!data.roomCode) return;
  const room = roomManager.get(data.roomCode);
  if (!room) return;
  const player = room.players.get(socket.id);
  if (!player) return;

  player.connected = false;
  migrateHostIfNeeded(io, room, socket.id);
  roomManager.touch(room);
  io.to(room.code).emit("room:update", { room: serializeRoom(room) });

  const timer = setTimeout(() => {
    room.disconnectTimers.delete(socket.id);
    const current = room.players.get(socket.id);
    if (!current || current.connected) return;
    room.players.delete(socket.id);
    io.to(room.code).emit("player:left", { playerId: current.playerId, name: current.name, reason: "disconnected" });
    if (room.players.size === 0) {
      io.to(room.code).emit("room:closed", { reason: "empty" });
      roomManager.removeRoom(room.code);
    } else {
      io.to(room.code).emit("room:update", { room: serializeRoom(room) });
    }
  }, config.disconnectGraceSeconds * 1000);
  timer.unref();
  room.disconnectTimers.set(socket.id, timer);
}

export function registerMultiplayerNamespace(io: Server): Namespace {
  const nsp = io.of("/games");

  nsp.on("connection", (socket: Socket) => {
    socketData(socket);
    socket.emit("server:connected", { playerId: socket.data.playerId });

    socket.on("room:create", (raw, ack?: (res: unknown) => void) => {
      if (!checkRate(socket)) return;
      const parsed = roomCreateSchema.safeParse(raw);
      if (!parsed.success) {
        const msg = { code: "INVALID_PAYLOAD", message: parsed.error.issues.map((i) => i.message).join("; ") };
        socket.emit("server:error", msg);
        ack?.({ success: false, error: msg });
        return;
      }
      const input = parsed.data;

      const game = gameRepository.findBySlug(input.gameSlug);
      if (!game || game.status !== "published") {
        const err = { code: "GAME_NOT_FOUND", message: "This game is not published on the server." };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }
      if (!roomManager.canCreateRoom()) {
        const err = { code: "TOO_MANY_ROOMS", message: "The server has reached its maximum number of active rooms." };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }

      const maxPlayers = Math.min(input.maximumPlayers ?? game.maximum_players, game.maximum_players, config.maxPlayersPerRoom);
      const room = roomManager.createRoom({ gameId: game.id, gameSlug: game.slug, maximumPlayers: maxPlayers });

      const data = socketData(socket);
      data.playerName = input.playerName;
      data.roomCode = room.code;
      data.spectator = input.spectator;

      const player: RoomPlayer = {
        playerId: data.playerId,
        socketId: socket.id,
        name: input.playerName,
        spectator: input.spectator,
        connected: true,
        joinedAt: Date.now(),
      };
      room.players.set(socket.id, player);
      room.hostSocketId = socket.id;
      socket.join(room.code);

      const payload = { room: serializeRoom(room) };
      socket.emit("room:created", payload);
      ack?.({ success: true, room: serializeRoom(room) });
    });

    socket.on("room:join", (raw, ack?: (res: unknown) => void) => {
      if (!checkRate(socket)) return;
      const parsed = roomJoinSchema.safeParse(raw);
      if (!parsed.success) {
        const msg = { code: "INVALID_PAYLOAD", message: parsed.error.issues.map((i) => i.message).join("; ") };
        socket.emit("server:error", msg);
        ack?.({ success: false, error: msg });
        return;
      }
      const input = parsed.data;
      const room = roomManager.get(input.roomCode);
      if (!room) {
        const err = { code: "ROOM_NOT_FOUND", message: `Room ${input.roomCode} was not found.` };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }

      if (!input.spectator && roomManager.activePlayerCount(room) >= room.maximumPlayers) {
        const err = { code: "ROOM_FULL", message: "This room has reached its maximum number of players." };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }

      const data = socketData(socket);
      data.playerName = input.playerName;
      data.roomCode = room.code;
      data.spectator = input.spectator;

      const player: RoomPlayer = {
        playerId: data.playerId,
        socketId: socket.id,
        name: input.playerName,
        spectator: input.spectator,
        connected: true,
        joinedAt: Date.now(),
      };
      room.players.set(socket.id, player);
      if (!room.hostSocketId) room.hostSocketId = socket.id;
      socket.join(room.code);
      roomManager.touch(room);

      socket.emit("room:joined", { room: serializeRoom(room) });
      socket.to(room.code).emit("player:joined", { playerId: player.playerId, name: player.name, spectator: player.spectator });
      nsp.to(room.code).emit("room:update", { room: serializeRoom(room) });
      ack?.({ success: true, room: serializeRoom(room) });
    });

    socket.on("room:leave", () => {
      leaveCurrentRoom(nsp, socket, "left");
    });

    socket.on("player:input", (raw) => {
      if (!checkRate(socket)) return;
      const parsed = playerInputSchema.safeParse(raw);
      if (!parsed.success || !checkSize(socket, parsed.success ? parsed.data.payload : raw)) return;
      const data = socketData(socket);
      if (!data.roomCode) return;
      const room = roomManager.get(data.roomCode);
      if (!room) return;
      roomManager.touch(room);
      socket.to(room.code).emit("player:input", { playerId: data.playerId, payload: parsed.data.payload });
    });

    socket.on("game:state", (raw) => {
      if (!checkRate(socket)) return;
      const parsed = gameStateSchema.safeParse(raw);
      if (!parsed.success || !checkSize(socket, parsed.success ? parsed.data.payload : raw)) return;
      const data = socketData(socket);
      if (!data.roomCode) return;
      const room = roomManager.get(data.roomCode);
      if (!room) return;
      if (room.hostSocketId !== socket.id) {
        socket.emit("server:error", { code: "NOT_HOST", message: "Only the current room host may publish official game state." });
        return;
      }
      roomManager.touch(room);
      nsp.to(room.code).emit("game:state", { payload: parsed.data.payload });
    });

    socket.on("game:event", (raw) => {
      if (!checkRate(socket)) return;
      const parsed = gameEventSchema.safeParse(raw);
      if (!parsed.success || !checkSize(socket, parsed.success ? parsed.data.payload : raw)) return;
      const data = socketData(socket);
      if (!data.roomCode) return;
      const room = roomManager.get(data.roomCode);
      if (!room) return;
      roomManager.touch(room);
      socket.to(room.code).emit("game:event", { playerId: data.playerId, name: parsed.data.name, payload: parsed.data.payload });
    });

    socket.on("game:start", () => {
      const data = socketData(socket);
      if (!data.roomCode) return;
      const room = roomManager.get(data.roomCode);
      if (!room || room.hostSocketId !== socket.id) return;
      room.started = true;
      roomManager.touch(room);
      nsp.to(room.code).emit("game:start", {});
    });

    socket.on("game:end", () => {
      const data = socketData(socket);
      if (!data.roomCode) return;
      const room = roomManager.get(data.roomCode);
      if (!room || room.hostSocketId !== socket.id) return;
      room.started = false;
      roomManager.touch(room);
      nsp.to(room.code).emit("game:end", {});
    });

    socket.on("leaderboard:submit", (raw, ack?: (res: unknown) => void) => {
      if (!checkRate(socket)) return;
      const parsed = leaderboardSubmitSchema.safeParse(raw);
      if (!parsed.success) {
        const err = { code: "INVALID_PAYLOAD", message: parsed.error.issues.map((i) => i.message).join("; ") };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }
      const data = socketData(socket);
      if (!data.roomCode) {
        const err = { code: "NOT_IN_ROOM", message: "Join a room before submitting a score." };
        ack?.({ success: false, error: err });
        return;
      }
      const room = roomManager.get(data.roomCode);
      if (!room || room.hostSocketId !== socket.id) {
        const err = { code: "NOT_HOST", message: "Only the current room host may submit the official score." };
        socket.emit("server:error", err);
        ack?.({ success: false, error: err });
        return;
      }

      const game = gameRepository.findById(room.gameId);
      if (!game || !game.leaderboard) {
        const err = { code: "LEADERBOARD_DISABLED", message: "This game does not have a leaderboard enabled." };
        ack?.({ success: false, error: err });
        return;
      }

      const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
      const recentCount = leaderboardRepository.countRecentByPlayer(game.id, parsed.data.playerName, oneMinuteAgo);
      if (recentCount >= config.maxLeaderboardSubmissionsPerMinute) {
        const err = { code: "RATE_LIMITED", message: "Too many leaderboard submissions. Try again shortly." };
        ack?.({ success: false, error: err });
        return;
      }

      const entry = leaderboardRepository.add({
        gameId: game.id,
        roomCode: room.code,
        playerName: parsed.data.playerName,
        score: parsed.data.score,
        metadataJson: parsed.data.metadata ? JSON.stringify(parsed.data.metadata) : null,
      });

      const top = leaderboardRepository.top(game.id, 10);
      nsp.to(room.code).emit("leaderboard:update", { entries: top });
      ack?.({ success: true, entry });
    });

    socket.on("disconnect", () => {
      handleUnexpectedDisconnect(nsp, socket);
    });
  });

  const idleMs = config.roomIdleMinutes * 60_000;
  setInterval(() => {
    const expired = roomManager.expireIdleRooms(idleMs);
    for (const room of expired) {
      logger.info({ roomCode: room.code }, "expired idle room");
    }
  }, 60_000).unref();

  namespaceRef = nsp;
  return nsp;
}

let namespaceRef: Namespace | null = null;

export function getGamesNamespace(): Namespace {
  if (!namespaceRef) throw new Error("Multiplayer namespace has not been initialized yet.");
  return namespaceRef;
}

/** Forcibly closes a room, e.g. from the teacher portal. */
export function closeRoomByCode(code: string, reason = "closed_by_teacher"): boolean {
  const room = roomManager.get(code);
  if (!room) return false;
  const nsp = getGamesNamespace();
  nsp.to(room.code).emit("room:closed", { reason });
  for (const player of room.players.values()) {
    nsp.sockets.get(player.socketId)?.leave(room.code);
  }
  roomManager.removeRoom(room.code);
  return true;
}
