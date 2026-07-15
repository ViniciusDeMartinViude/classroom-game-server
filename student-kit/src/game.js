// Starter script for the Classroom Multiplayer SDK.
// Replace this with your own game! See classroom://docs/multiplayer-sdk for the full API.

// Must match the "slug" field in game.json.
const GAME_SLUG = "team00-my-game";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");

let multiplayer = null;

async function ensureConnected() {
  if (multiplayer) return;
  multiplayer = ClassroomMultiplayer.create({
    serverUrl: window.location.origin,
    gameId: GAME_SLUG,
    playerName: document.getElementById("playerName").value.trim() || "Player",
  });

  multiplayer.on("status", (status) => (statusEl.textContent = `Connection: ${status}`));
  multiplayer.on("error", (err) => (statusEl.textContent = `Error: ${err.message}`));
  multiplayer.on("roomUpdate", (room) => console.log("room update", room));
  multiplayer.on("playerJoined", (p) => console.log("player joined", p));
  multiplayer.on("input", (msg) => console.log("input from another player", msg));
  multiplayer.on("state", (state) => render(state));

  await multiplayer.connect();
}

function render(state) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#4c6ef5";
  ctx.fillText(JSON.stringify(state), 10, 20);
}

document.getElementById("createBtn").addEventListener("click", async () => {
  await ensureConnected();
  const room = await multiplayer.createRoom({ maximumPlayers: 4 });
  statusEl.textContent = `Room created: ${room.code}`;
});

document.getElementById("joinBtn").addEventListener("click", async () => {
  await ensureConnected();
  const code = document.getElementById("roomCodeInput").value.trim();
  if (!code) return;
  const room = await multiplayer.joinRoom(code);
  statusEl.textContent = `Joined room: ${room.code}`;
});
