/*
 * Classroom Multiplayer SDK (v1)
 * A small, student-friendly wrapper around Socket.IO for classroom browser games.
 * Usage:
 *   const multiplayer = ClassroomMultiplayer.create({ serverUrl, gameId, playerName });
 *   const room = await multiplayer.createRoom({ maximumPlayers: 4 });
 */
(function (global) {
  "use strict";

  function loadSocketIoClient(serverUrl) {
    return new Promise((resolve, reject) => {
      if (global.io) {
        resolve(global.io);
        return;
      }
      const script = document.createElement("script");
      script.src = serverUrl.replace(/\/$/, "") + "/socket.io/socket.io.js";
      script.async = true;
      script.onload = () => resolve(global.io);
      script.onerror = () => reject(new Error("Could not load the multiplayer connection library from the server."));
      document.head.appendChild(script);
    });
  }

  const MAX_PAYLOAD_BYTES = 4096;

  function payloadTooLarge(payload) {
    try {
      return new Blob([JSON.stringify(payload ?? null)]).size > MAX_PAYLOAD_BYTES;
    } catch {
      return false;
    }
  }

  class ClassroomMultiplayer {
    constructor(options) {
      if (!options || !options.gameId) {
        throw new Error("ClassroomMultiplayer.create() requires a gameId (the published game's slug).");
      }
      this.serverUrl = options.serverUrl || window.location.origin;
      this.gameId = options.gameId;
      this.playerName = options.playerName || "Player";
      this.socket = null;
      this.room = null;
      this.playerId = null;
      this.status = "disconnected";
      this._listeners = new Map();
      this._connectPromise = null;
    }

    static create(options) {
      return new ClassroomMultiplayer(options);
    }

    on(event, handler) {
      if (!this._listeners.has(event)) this._listeners.set(event, new Set());
      this._listeners.get(event).add(handler);
      return this;
    }

    off(event, handler) {
      this._listeners.get(event)?.delete(handler);
      return this;
    }

    _fire(event, payload) {
      const handlers = this._listeners.get(event);
      if (!handlers) return;
      for (const handler of handlers) {
        try {
          handler(payload);
        } catch (err) {
          console.error(`[ClassroomMultiplayer] "${event}" listener threw`, err);
        }
      }
    }

    _setStatus(status) {
      this.status = status;
      this._fire("status", status);
    }

    connect() {
      if (this.socket && this.socket.connected) return Promise.resolve();
      if (this._connectPromise) return this._connectPromise;

      this._connectPromise = (async () => {
        this._setStatus("connecting");
        const io = await loadSocketIoClient(this.serverUrl);
        const socket = io(this.serverUrl.replace(/\/$/, "") + "/games", {
          transports: ["websocket", "polling"],
          reconnection: true,
          reconnectionDelay: 500,
          reconnectionDelayMax: 5000,
        });
        this.socket = socket;

        socket.on("connect", () => this._setStatus("connected"));
        socket.on("disconnect", () => this._setStatus("disconnected"));
        socket.io.on("reconnect_attempt", () => this._setStatus("reconnecting"));
        socket.io.on("reconnect", async () => {
          this._fire("reconnected");
          if (this.room) {
            try {
              await this.joinRoom(this.room.code, { spectator: this._wasSpectator });
            } catch {
              this._fire("error", { code: "REJOIN_FAILED", message: "Could not rejoin the room after reconnecting." });
            }
          }
        });

        socket.on("server:connected", (data) => {
          this.playerId = data.playerId;
        });
        socket.on("server:error", (err) => this._fire("error", err));
        socket.on("room:update", (data) => {
          this.room = data.room;
          this._fire("roomUpdate", data.room);
        });
        socket.on("room:closed", (data) => {
          this._fire("roomClosed", data);
          this.room = null;
        });
        socket.on("player:joined", (data) => this._fire("playerJoined", data));
        socket.on("player:left", (data) => this._fire("playerLeft", data));
        socket.on("player:input", (data) => this._fire("input", data));
        socket.on("game:state", (data) => this._fire("state", data.payload));
        socket.on("game:event", (data) => this._fire("event", data));
        socket.on("game:start", () => this._fire("start"));
        socket.on("game:end", () => this._fire("end"));
        socket.on("leaderboard:update", (data) => this._fire("leaderboard", data.entries));
        socket.on("host:changed", (data) => this._fire("hostChanged", data));

        await new Promise((resolve, reject) => {
          socket.once("connect", resolve);
          socket.once("connect_error", (err) => reject(err));
        });
      })();

      return this._connectPromise;
    }

    disconnect() {
      this.socket?.disconnect();
      this.socket = null;
      this._connectPromise = null;
      this.room = null;
      this._setStatus("disconnected");
    }

    async _request(event, payload) {
      await this.connect();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for a response to "${event}".`)), 8000);
        this.socket.emit(event, payload, (response) => {
          clearTimeout(timer);
          if (!response) {
            reject(new Error("No response received from the server."));
            return;
          }
          if (!response.success) {
            reject(new Error(response.error?.message || "The request failed."));
            return;
          }
          resolve(response);
        });
      });
    }

    async createRoom(options = {}) {
      const res = await this._request("room:create", {
        gameSlug: this.gameId,
        playerName: this.playerName,
        maximumPlayers: options.maximumPlayers,
        spectator: !!options.spectator,
      });
      this.room = res.room;
      this._wasSpectator = !!options.spectator;
      return res.room;
    }

    async joinRoom(code, options = {}) {
      const res = await this._request("room:join", {
        roomCode: code,
        playerName: this.playerName,
        spectator: !!options.spectator,
      });
      this.room = res.room;
      this._wasSpectator = !!options.spectator;
      return res.room;
    }

    leaveRoom() {
      this.socket?.emit("room:leave");
      this.room = null;
    }

    sendInput(payload) {
      if (payloadTooLarge(payload)) {
        this._fire("error", { code: "PAYLOAD_TOO_LARGE", message: "Input payload is too large." });
        return;
      }
      this.socket?.emit("player:input", { payload });
    }

    publishState(payload) {
      if (payloadTooLarge(payload)) {
        this._fire("error", { code: "PAYLOAD_TOO_LARGE", message: "State payload is too large." });
        return;
      }
      this.socket?.emit("game:state", { payload });
    }

    sendEvent(name, payload) {
      if (typeof name === "object" && payload === undefined) {
        payload = name;
        name = undefined;
      }
      if (payloadTooLarge(payload)) {
        this._fire("error", { code: "PAYLOAD_TOO_LARGE", message: "Event payload is too large." });
        return;
      }
      this.socket?.emit("game:event", { name, payload });
    }

    startGame() {
      this.socket?.emit("game:start");
    }

    endGame() {
      this.socket?.emit("game:end");
    }

    async submitScore(data) {
      return this._request("leaderboard:submit", {
        playerName: data.playerName || this.playerName,
        score: data.score,
        metadata: data.metadata,
      });
    }

    getRoom() {
      return this.room;
    }

    isHost() {
      if (!this.room || !this.playerId) return false;
      const me = this.room.players.find((p) => p.playerId === this.playerId);
      return !!me && me.isHost;
    }
  }

  global.ClassroomMultiplayer = ClassroomMultiplayer;
})(window);
