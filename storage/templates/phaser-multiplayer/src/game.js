// Orbit Racers - a four-player Phaser example using the Classroom Multiplayer SDK.
// Demonstrates: room codes, multiple player sprites, host-authoritative state,
// a match timer, a scoreboard and end-of-match leaderboard submission.

// Must match the "slug" field in this game's game.json.
const GAME_SLUG = "examples-orbit-racers";

const WIDTH = 720;
const HEIGHT = 460;
const SPEED = 220;
const MATCH_SECONDS = 60;
const ORB_COUNT = 6;

let multiplayer = null;
let scene = null;
let latestRemoteState = null;
const remoteInputs = new Map();
let localKeys = null;
let matchEndsAt = null;
let hostState = null;

function randomOrb() {
  return { x: 30 + Math.random() * (WIDTH - 60), y: 30 + Math.random() * (HEIGHT - 60) };
}

function colorFor(index) {
  const palette = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c];
  return palette[index % palette.length];
}

class MainScene extends Phaser.Scene {
  constructor() {
    super("main");
    this.sprites = new Map();
    this.orbSprites = [];
    this.labels = new Map();
  }

  create() {
    scene = this;
    this.timerText = this.add.text(10, 10, "", { fontSize: "18px", color: "#ffffff" });
    this.scoreText = this.add.text(10, 34, "", { fontSize: "16px", color: "#ffd43b" });
    localKeys = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys("W,A,S,D");
  }

  ensureSprite(playerId, colorIndex) {
    if (this.sprites.has(playerId)) return this.sprites.get(playerId);
    const circle = this.add.circle(WIDTH / 2, HEIGHT / 2, 16, colorFor(colorIndex));
    const label = this.add.text(0, 0, "", { fontSize: "12px", color: "#ffffff" }).setOrigin(0.5, 1.5);
    this.sprites.set(playerId, circle);
    this.labels.set(playerId, label);
    return circle;
  }

  renderState(state) {
    if (!state) return;
    const ids = Object.keys(state.players);
    ids.forEach((id, i) => {
      const p = state.players[id];
      const sprite = this.ensureSprite(id, i);
      sprite.x = p.x;
      sprite.y = p.y;
      const label = this.labels.get(id);
      label.setText(`${p.name} (${p.score})`);
      label.x = p.x;
      label.y = p.y;
    });

    while (this.orbSprites.length < state.orbs.length) {
      this.orbSprites.push(this.add.star(0, 0, 5, 6, 10, 0xffd43b));
    }
    while (this.orbSprites.length > state.orbs.length) {
      this.orbSprites.pop().destroy();
    }
    state.orbs.forEach((orb, i) => {
      this.orbSprites[i].x = orb.x;
      this.orbSprites[i].y = orb.y;
    });

    this.timerText.setText(`Time left: ${Math.ceil(state.timeLeft ?? 0)}s`);
    this.scoreText.setText(
      Object.values(state.players)
        .sort((a, b) => b.score - a.score)
        .map((p) => `${p.name}: ${p.score}`)
        .join("   "),
    );
  }

  update(_time, deltaMs) {
    const dt = deltaMs / 1000;
    if (!multiplayer || !multiplayer.getRoom()) return;

    const keys = {
      left: localKeys.left.isDown || this.wasd.A.isDown,
      right: localKeys.right.isDown || this.wasd.D.isDown,
      up: localKeys.up.isDown || this.wasd.W.isDown,
      down: localKeys.down.isDown || this.wasd.S.isDown,
    };
    multiplayer.sendInput(keys);

    if (multiplayer.isHost()) {
      stepHostSimulation(dt, keys);
      this.renderState(hostState);
    } else if (latestRemoteState) {
      this.renderState(latestRemoteState);
    }
  }
}

function applyMovement(player, keys, dt) {
  if (keys.left) player.x -= SPEED * dt;
  if (keys.right) player.x += SPEED * dt;
  if (keys.up) player.y -= SPEED * dt;
  if (keys.down) player.y += SPEED * dt;
  player.x = Math.max(16, Math.min(WIDTH - 16, player.x));
  player.y = Math.max(16, Math.min(HEIGHT - 16, player.y));
}

function stepHostSimulation(dt, myKeys) {
  if (!hostState) return;
  const myId = multiplayer.playerId;
  if (hostState.players[myId]) applyMovement(hostState.players[myId], myKeys, dt);
  for (const [playerId, keys] of remoteInputs.entries()) {
    if (hostState.players[playerId]) applyMovement(hostState.players[playerId], keys, dt);
  }

  for (const player of Object.values(hostState.players)) {
    hostState.orbs = hostState.orbs.filter((orb) => {
      const hit = Math.hypot(orb.x - player.x, orb.y - player.y) < 22;
      if (hit) player.score += 1;
      return !hit;
    });
  }
  while (hostState.orbs.length < ORB_COUNT) hostState.orbs.push(randomOrb());

  hostState.timeLeft = Math.max(0, (matchEndsAt - Date.now()) / 1000);
  multiplayer.publishState(hostState);

  if (hostState.timeLeft <= 0) {
    endMatch();
  }
}

function buildHostState(room) {
  const players = {};
  room.players
    .filter((p) => !p.spectator)
    .forEach((p, i) => {
      const angle = (i / room.players.length) * Math.PI * 2;
      players[p.playerId] = {
        name: p.name,
        score: 0,
        x: WIDTH / 2 + Math.cos(angle) * 120,
        y: HEIGHT / 2 + Math.sin(angle) * 120,
      };
    });
  return { players, orbs: Array.from({ length: ORB_COUNT }, randomOrb), timeLeft: MATCH_SECONDS };
}

async function endMatch() {
  multiplayer.endGame();
  if (!hostState) return;
  for (const p of Object.values(hostState.players)) {
    try {
      await multiplayer.submitScore({ playerName: p.name, score: p.score });
    } catch (err) {
      console.warn("score submission failed", err);
    }
  }
}

function updateLeaderboard(entries) {
  const list = document.getElementById("leaderboardList");
  list.innerHTML = entries.map((e) => `<li>${e.player_name ?? e.playerName} - ${e.score}</li>`).join("");
}

async function connectIfNeeded() {
  if (multiplayer) return;
  const name = document.getElementById("playerName").value.trim() || "Player";
  multiplayer = ClassroomMultiplayer.create({ serverUrl: window.location.origin, gameId: GAME_SLUG, playerName: name });

  multiplayer.on("status", (s) => (document.getElementById("status").textContent = `Connection: ${s}`));
  multiplayer.on("error", (e) => (document.getElementById("status").textContent = `Error: ${e.message}`));
  multiplayer.on("reconnected", () => (document.getElementById("status").textContent = "Reconnected! Rejoining room..."));
  multiplayer.on("state", (state) => {
    latestRemoteState = state;
  });
  multiplayer.on("input", ({ playerId, payload }) => {
    if (multiplayer.isHost()) remoteInputs.set(playerId, payload);
  });
  multiplayer.on("leaderboard", updateLeaderboard);
  multiplayer.on("hostChanged", (data) => {
    document.getElementById("status").textContent = `${data.name} is now the host.`;
  });

  await multiplayer.connect();
}

document.getElementById("createBtn").addEventListener("click", async () => {
  await connectIfNeeded();
  const room = await multiplayer.createRoom({ maximumPlayers: 4 });
  document.getElementById("roomInfo").textContent = `Room code: ${room.code}`;
  hostState = buildHostState(room);
  matchEndsAt = Date.now() + MATCH_SECONDS * 1000;
  multiplayer.startGame();
});

document.getElementById("joinBtn").addEventListener("click", async () => {
  await connectIfNeeded();
  const code = document.getElementById("roomCodeInput").value.trim();
  if (!code) return;
  const room = await multiplayer.joinRoom(code);
  document.getElementById("roomInfo").textContent = `Joined room: ${room.code}`;
});

new Phaser.Game({
  type: Phaser.AUTO,
  width: WIDTH,
  height: HEIGHT,
  parent: "game-container",
  backgroundColor: "#0d1117",
  scene: [MainScene],
});
