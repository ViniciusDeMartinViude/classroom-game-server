import { config } from "../config/index.js";
import { generateRoomCode, randomId } from "../utilities/crypto.js";

export interface RoomPlayer {
  playerId: string;
  socketId: string;
  name: string;
  spectator: boolean;
  connected: boolean;
  joinedAt: number;
}

export interface Room {
  code: string;
  gameId: number;
  gameSlug: string;
  maximumPlayers: number;
  hostSocketId: string | null;
  players: Map<string, RoomPlayer>;
  createdAt: number;
  lastActivityAt: number;
  started: boolean;
  disconnectTimers: Map<string, NodeJS.Timeout>;
}

class RoomManager {
  private rooms = new Map<string, Room>();

  get size(): number {
    return this.rooms.size;
  }

  list(): Room[] {
    return [...this.rooms.values()];
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  canCreateRoom(): boolean {
    return this.rooms.size < config.maxRooms;
  }

  createRoom(params: { gameId: number; gameSlug: string; maximumPlayers: number }): Room {
    let code = generateRoomCode();
    let attempts = 0;
    while (this.rooms.has(code) && attempts < 20) {
      code = generateRoomCode();
      attempts += 1;
    }
    const room: Room = {
      code,
      gameId: params.gameId,
      gameSlug: params.gameSlug,
      maximumPlayers: params.maximumPlayers,
      hostSocketId: null,
      players: new Map(),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      started: false,
      disconnectTimers: new Map(),
    };
    this.rooms.set(code, room);
    return room;
  }

  removeRoom(code: string): void {
    const room = this.rooms.get(code.toUpperCase());
    if (room) {
      for (const timer of room.disconnectTimers.values()) clearTimeout(timer);
    }
    this.rooms.delete(code.toUpperCase());
  }

  touch(room: Room): void {
    room.lastActivityAt = Date.now();
  }

  activePlayerCount(room: Room): number {
    let count = 0;
    for (const p of room.players.values()) {
      if (!p.spectator && p.connected) count += 1;
    }
    return count;
  }

  newPlayerId(): string {
    return randomId(8);
  }

  expireIdleRooms(idleMs: number): Room[] {
    const now = Date.now();
    const expired: Room[] = [];
    for (const room of this.rooms.values()) {
      const empty = [...room.players.values()].every((p) => !p.connected);
      if (empty && now - room.lastActivityAt > idleMs) {
        expired.push(room);
      }
    }
    for (const room of expired) this.removeRoom(room.code);
    return expired;
  }
}

export const roomManager = new RoomManager();

export function serializeRoom(room: Room) {
  return {
    code: room.code,
    gameSlug: room.gameSlug,
    maximumPlayers: room.maximumPlayers,
    hostId: room.hostSocketId,
    started: room.started,
    createdAt: room.createdAt,
    lastActivityAt: room.lastActivityAt,
    players: [...room.players.values()].map((p) => ({
      playerId: p.playerId,
      name: p.name,
      spectator: p.spectator,
      connected: p.connected,
      isHost: p.socketId === room.hostSocketId,
    })),
  };
}
