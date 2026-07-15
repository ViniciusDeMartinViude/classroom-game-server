// Star Catch - a small vanilla-JS example of the Classroom Multiplayer SDK.
// Demonstrates: room create/join, movement input, host-authoritative state,
// score submission and reconnection handling.

// Must match the "slug" field in this game's game.json.
const GAME_SLUG = "examples-star-catch";

const BOARD_W = 600;
const BOARD_H = 400;
const PLAYER_SPEED = 180; // px/sec
const MATCH_SECONDS = 45;
const STAR_COUNT = 5;

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const roomInfoEl = document.getElementById("roomInfo");
const scoreboardEl = document.getElementById("scoreboard");
const leaderboardListEl = document.getElementById("leaderboardList");
const playerNameInput = document.getElementById("playerName");
const roomCodeInput = document.getElementById("roomCodeInput");

let multiplayer = null;
let localState = null; // authoritative state, either produced locally (host) or received (guest)
let keys = { left: false, right: false, up: false, down: false };
let matchTimer = null;
let matchEndsAt = null;

function randomColor(seed) {
  const hue = (seed * 67) % 360;
  return `hsl(${hue}, 70%, 60%)`;
}

function randomStar() {
  return { x: 20 + Math.random() * (BOARD_W - 40), y: 20 + Math.random() * (BOARD_H - 40) };
}

function initialHostState(room) {
  const players = {};
  room.players.filter((p) => !p.spectator).forEach((p, i) => {
    players[p.playerId] = { name: p.name, x: 60 + i * 80, y: BOARD_H / 2, score: 0, color: randomColor(i) };
  });
  return { players, stars: Array.from({ length: STAR_COUNT }, randomStar), timeLeft: MATCH_SECONDS };
}

function render(state) {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  if (!state) return;

  ctx.fillStyle = "#ffd43b";
  for (const star of state.stars) {
    ctx.beginPath();
    ctx.arc(star.x, star.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const id of Object.keys(state.players)) {
    const p = state.players[id];
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.name, p.x, p.y - 20);
  }

  scoreboardEl.innerHTML = Object.values(state.players)
    .sort((a, b) => b.score - a.score)
    .map((p) => `<span>${p.name}: ${p.score}</span>`)
    .join("");

  if (typeof state.timeLeft === "number") {
    statusEl.textContent = `Time left: ${Math.ceil(state.timeLeft)}s`;
  }
}

function applyInput(player, input, dt) {
  if (input.left) player.x -= PLAYER_SPEED * dt;
  if (input.right) player.x += PLAYER_SPEED * dt;
  if (input.up) player.y -= PLAYER_SPEED * dt;
  if (input.down) player.y += PLAYER_SPEED * dt;
  player.x = Math.max(14, Math.min(BOARD_W - 14, player.x));
  player.y = Math.max(14, Math.min(BOARD_H - 14, player.y));
}

function checkStarPickups(state) {
  for (const id of Object.keys(state.players)) {
    const p = state.players[id];
    state.stars = state.stars.filter((star) => {
      const dist = Math.hypot(star.x - p.x, star.y - p.y);
      if (dist < 20) {
        p.score += 1;
        return false;
      }
      return true;
    });
  }
  while (state.stars.length < STAR_COUNT) state.stars.push(randomStar());
}

const remoteInputs = new Map();

function startHostLoop(room) {
  localState = initialHostState(room);
  let last = performance.now();

  matchEndsAt = Date.now() + MATCH_SECONDS * 1000;
  const tick = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const myId = multiplayer.playerId;
    if (localState.players[myId]) applyInput(localState.players[myId], keys, dt);
    for (const [playerId, input] of remoteInputs.entries()) {
      if (localState.players[playerId]) applyInput(localState.players[playerId], input, dt);
    }
    checkStarPickups(localState);

    localState.timeLeft = Math.max(0, (matchEndsAt - Date.now()) / 1000);
    render(localState);
    multiplayer.publishState(localState);

    if (localState.timeLeft <= 0) {
      endMatch();
      return;
    }
    matchTimer = requestAnimationFrame(tick);
  };
  multiplayer.startGame();
  matchTimer = requestAnimationFrame(tick);
}

async function endMatch() {
  if (matchTimer) cancelAnimationFrame(matchTimer);
  multiplayer.endGame();
  statusEl.textContent = "Match ended!";
  if (!localState) return;
  for (const p of Object.values(localState.players)) {
    try {
      await multiplayer.submitScore({ playerName: p.name, score: p.score });
    } catch (err) {
      console.warn("Could not submit score for", p.name, err);
    }
  }
}

function stopKeysOnBlur() {
  window.addEventListener("blur", () => {
    keys = { left: false, right: false, up: false, down: false };
  });
}

function wireKeyboard() {
  window.addEventListener("keydown", (e) => setKey(e.key, true));
  window.addEventListener("keyup", (e) => setKey(e.key, false));
  stopKeysOnBlur();
}

function setKey(key, value) {
  const map = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };
  const dir = map[key];
  if (!dir) return;
  if (keys[dir] === value) return;
  keys[dir] = value;
  multiplayer.sendInput({ ...keys });
}

function wireLeaderboard(entries) {
  leaderboardListEl.innerHTML = entries
    .map((e) => `<li>${e.player_name ?? e.playerName} - ${e.score}</li>`)
    .join("");
}

async function setup() {
  wireKeyboard();

  document.getElementById("createBtn").addEventListener("click", async () => {
    await ensureConnected();
    const room = await multiplayer.createRoom({ maximumPlayers: 4 });
    roomInfoEl.textContent = `Room code: ${room.code} (share this with friends!)`;
    startHostLoop(room);
  });

  document.getElementById("joinBtn").addEventListener("click", async () => {
    await ensureConnected();
    const code = roomCodeInput.value.trim();
    if (!code) return;
    const room = await multiplayer.joinRoom(code);
    roomInfoEl.textContent = `Joined room: ${room.code}`;
  });
}

async function ensureConnected() {
  if (multiplayer) return;
  multiplayer = ClassroomMultiplayer.create({
    serverUrl: window.location.origin,
    gameId: GAME_SLUG,
    playerName: playerNameInput.value.trim() || "Player",
  });

  multiplayer.on("status", (status) => {
    statusEl.textContent = `Connection: ${status}`;
  });
  multiplayer.on("error", (err) => {
    statusEl.textContent = `Error: ${err.message}`;
  });
  multiplayer.on("reconnected", () => {
    statusEl.textContent = "Reconnected! Rejoining room...";
  });
  multiplayer.on("state", (state) => {
    if (!multiplayer.isHost()) render(state);
  });
  multiplayer.on("input", ({ playerId, payload }) => {
    if (multiplayer.isHost()) remoteInputs.set(playerId, payload);
  });
  multiplayer.on("leaderboard", wireLeaderboard);
  multiplayer.on("playerJoined", (p) => {
    roomInfoEl.textContent = `${p.name} joined the room.`;
  });
  multiplayer.on("hostChanged", (data) => {
    statusEl.textContent = `${data.name} is now the host.`;
  });

  await multiplayer.connect();
}

setup();
