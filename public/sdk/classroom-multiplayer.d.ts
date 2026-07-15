// Type declarations for the Classroom Multiplayer SDK (v1)

export interface ClassroomMultiplayerOptions {
  serverUrl?: string;
  gameId: string;
  playerName?: string;
}

export interface RoomPlayerInfo {
  playerId: string;
  name: string;
  spectator: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomInfo {
  code: string;
  gameSlug: string;
  maximumPlayers: number;
  hostId: string | null;
  started: boolean;
  createdAt: number;
  lastActivityAt: number;
  players: RoomPlayerInfo[];
}

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting";

export interface ServerErrorPayload {
  code: string;
  message: string;
}

export interface CreateRoomOptions {
  maximumPlayers?: number;
  spectator?: boolean;
}

export interface JoinRoomOptions {
  spectator?: boolean;
}

export interface SubmitScoreInput {
  playerName?: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export type ClassroomMultiplayerEvent =
  | "status"
  | "error"
  | "roomUpdate"
  | "roomClosed"
  | "playerJoined"
  | "playerLeft"
  | "input"
  | "state"
  | "event"
  | "start"
  | "end"
  | "leaderboard"
  | "hostChanged"
  | "reconnected";

export class ClassroomMultiplayer {
  static create(options: ClassroomMultiplayerOptions): ClassroomMultiplayer;

  readonly serverUrl: string;
  readonly gameId: string;
  readonly playerName: string;
  readonly status: ConnectionStatus;
  readonly playerId: string | null;
  readonly room: RoomInfo | null;

  connect(): Promise<void>;
  disconnect(): void;

  createRoom(options?: CreateRoomOptions): Promise<RoomInfo>;
  joinRoom(code: string, options?: JoinRoomOptions): Promise<RoomInfo>;
  leaveRoom(): void;

  sendInput(payload: unknown): void;
  publishState(payload: unknown): void;
  sendEvent(name: string, payload?: unknown): void;
  sendEvent(payload: unknown): void;

  startGame(): void;
  endGame(): void;

  submitScore(data: SubmitScoreInput): Promise<{ success: true; entry: unknown }>;

  getRoom(): RoomInfo | null;
  isHost(): boolean;

  on(event: "status", handler: (status: ConnectionStatus) => void): this;
  on(event: "error", handler: (error: ServerErrorPayload) => void): this;
  on(event: "roomUpdate", handler: (room: RoomInfo) => void): this;
  on(event: "roomClosed", handler: (data: { reason: string }) => void): this;
  on(event: "playerJoined", handler: (data: { playerId: string; name: string; spectator: boolean }) => void): this;
  on(event: "playerLeft", handler: (data: { playerId: string; name: string; reason: string }) => void): this;
  on(event: "input", handler: (data: { playerId: string; payload: unknown }) => void): this;
  on(event: "state", handler: (payload: unknown) => void): this;
  on(event: "event", handler: (data: { playerId: string; name?: string; payload: unknown }) => void): this;
  on(event: "start" | "end" | "reconnected", handler: () => void): this;
  on(event: "leaderboard", handler: (entries: unknown[]) => void): this;
  on(event: "hostChanged", handler: (data: { playerId: string; name: string }) => void): this;
  on(event: ClassroomMultiplayerEvent, handler: (payload: unknown) => void): this;

  off(event: ClassroomMultiplayerEvent, handler: (...args: unknown[]) => void): this;
}

export default ClassroomMultiplayer;
