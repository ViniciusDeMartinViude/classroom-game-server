const csrfToken = document.querySelector('meta[name="csrf-token"]').content;
let data = JSON.parse(document.getElementById("initial-data").textContent);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function api(path, options = {}) {
  const method = options.method || "GET";
  const headers = { ...(options.headers || {}) };
  if (method !== "GET") headers["X-CSRF-Token"] = csrfToken;
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const res = await fetch(path, { ...options, method, headers, credentials: "include" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.error?.message || `Request to ${path} failed.`);
  }
  return json;
}

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await api("/api/v1/auth/logout", { method: "POST" });
  window.location.href = "/teacher/login";
});

// ---------- tabs ----------
const tabButtons = [...document.querySelectorAll("nav.tabs button")];
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => activateTab(btn.dataset.tab));
});

const renderers = {
  dashboard: renderDashboard,
  teams: renderTeams,
  games: renderGames,
  rooms: renderRooms,
  leaderboards: renderLeaderboards,
  setup: renderSetup,
};

let roomsRefreshTimer = null;

function activateTab(name) {
  tabButtons.forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.style.display = panel.id === `tab-${name}` ? "block" : "none";
  });
  if (roomsRefreshTimer) {
    clearInterval(roomsRefreshTimer);
    roomsRefreshTimer = null;
  }
  renderers[name]?.();
}

// ---------- dashboard ----------
function renderDashboard() {
  const el = document.getElementById("tab-dashboard");
  const s = data.stats;
  el.innerHTML = `
    <div class="stat-row">
      <div class="stat"><div class="value">${s.teamCount}</div><div class="label">Teams</div></div>
      <div class="stat"><div class="value">${s.publishedGameCount}</div><div class="label">Published games</div></div>
      <div class="stat"><div class="value">${s.activeRoomCount}</div><div class="label">Active rooms</div></div>
      <div class="stat"><div class="value">${s.connectedPlayers}</div><div class="label">Connected players</div></div>
    </div>
    <div class="card">
      <h3>Recent publishing activity</h3>
      ${
        data.recentActivity.length
          ? `<table><thead><tr><th>Type</th><th>Message</th><th>When</th></tr></thead><tbody>
              ${data.recentActivity.map((e) => `<tr><td>${escapeHtml(e.type)}</td><td>${escapeHtml(e.message)}</td><td>${escapeHtml(e.at)}</td></tr>`).join("")}
            </tbody></table>`
          : `<p class="muted">No publishing activity yet.</p>`
      }
    </div>`;
}

// ---------- teams ----------
function renderTeams() {
  const el = document.getElementById("tab-teams");
  el.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <h3>Create a team</h3>
      <form id="createTeamForm" class="row">
        <input name="name" placeholder="Team name (e.g. Team 07)" required />
        <button class="primary" type="submit">Create</button>
      </form>
    </div>
    <div id="teamTokenReveal"></div>
    <div class="grid cols-2" id="teamsGrid"></div>`;

  document.getElementById("createTeamForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = new FormData(e.target).get("name");
    try {
      const result = await api("/api/v1/teams", { method: "POST", body: JSON.stringify({ name }) });
      data.teams.push({ ...result.team, gameCount: 0, tokens: [] });
      renderTeamsGrid();
      e.target.reset();
    } catch (err) {
      alert(err.message);
    }
  });

  renderTeamsGrid();
}

function renderTeamsGrid() {
  const grid = document.getElementById("teamsGrid");
  grid.innerHTML = data.teams
    .map(
      (team) => `
    <div class="card">
      <h3>${escapeHtml(team.name)}</h3>
      <div class="muted">slug: ${escapeHtml(team.slug)} &middot; ${team.gameCount} game(s)</div>
      <table>
        <thead><tr><th>Token</th><th>Created</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${team.tokens
            .map(
              (t) => `<tr>
                <td>${escapeHtml(t.label || "(no label)")}</td>
                <td>${escapeHtml(t.createdAt)}</td>
                <td>${t.revoked ? "revoked" : "active"}</td>
                <td>${t.revoked ? "" : `<button data-team="${team.id}" data-token="${t.id}" class="revoke-btn danger">Revoke</button>`}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
      <div class="row" style="margin-top:8px">
        <input placeholder="Token label (optional)" id="label-${team.id}" />
        <button class="primary generate-btn" data-team="${team.id}">Generate token</button>
      </div>
    </div>`,
    )
    .join("");

  grid.querySelectorAll(".generate-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const teamId = Number(btn.dataset.team);
      const label = document.getElementById(`label-${teamId}`).value;
      try {
        const result = await api(`/api/v1/teams/${teamId}/tokens`, { method: "POST", body: JSON.stringify({ label }) });
        const team = data.teams.find((t) => t.id === teamId);
        team.tokens.unshift({ id: result.tokenId, label, createdAt: result.createdAt, revoked: false });
        renderTeamsGrid();
        document.getElementById("teamTokenReveal").innerHTML = `
          <div class="card token-reveal">
            <strong>New token for "${escapeHtml(team.name)}" (copy it now, it will not be shown again):</strong><br/>
            <code>${escapeHtml(result.token)}</code>
          </div>`;
      } catch (err) {
        alert(err.message);
      }
    });
  });

  grid.querySelectorAll(".revoke-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Revoke this token? Anything using it will lose access immediately.")) return;
      const teamId = Number(btn.dataset.team);
      const tokenId = Number(btn.dataset.token);
      try {
        await api(`/api/v1/teams/${teamId}/tokens/revoke`, { method: "POST", body: JSON.stringify({ tokenId }) });
        const team = data.teams.find((t) => t.id === teamId);
        const token = team.tokens.find((t) => t.id === tokenId);
        if (token) token.revoked = true;
        renderTeamsGrid();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// ---------- games ----------
function renderGames() {
  const el = document.getElementById("tab-games");
  el.innerHTML = `
    <table>
      <thead><tr><th>Name</th><th>Slug</th><th>Team</th><th>Version</th><th>Max players</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${data.games
          .map(
            (g) => `<tr>
              <td>${escapeHtml(g.name)}</td>
              <td><code>${escapeHtml(g.slug)}</code></td>
              <td>${escapeHtml(g.team)}</td>
              <td>${escapeHtml(g.currentVersion || "-")}</td>
              <td>${g.maximumPlayers}</td>
              <td>${g.status}</td>
              <td class="row">
                ${g.status === "published" ? `<a href="/play/${g.slug}" target="_blank"><button>Play</button></a>` : ""}
                <button data-slug="${g.slug}" class="unpublish-btn danger" ${g.status !== "published" ? "disabled" : ""}>Unpublish</button>
              </td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>`;

  el.querySelectorAll(".unpublish-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm(`Unpublish "${btn.dataset.slug}"? Students will no longer be able to play it.`)) return;
      try {
        await api(`/api/v1/games/${btn.dataset.slug}/unpublish`, { method: "POST" });
        window.location.reload();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// ---------- rooms ----------
async function renderRooms() {
  const el = document.getElementById("tab-rooms");
  el.innerHTML = `<div id="roomsTable"></div>`;
  await loadRooms();
  roomsRefreshTimer = setInterval(loadRooms, 5000);
}

async function loadRooms() {
  const result = await api("/api/v1/rooms");
  const el = document.getElementById("roomsTable");
  if (!el) return;
  el.innerHTML = `
    <table>
      <thead><tr><th>Code</th><th>Game</th><th>Players</th><th>Created</th><th>Last activity</th><th></th></tr></thead>
      <tbody>
        ${result.rooms
          .map(
            (r) => `<tr>
              <td><code>${r.code}</code></td>
              <td>${escapeHtml(r.gameSlug)}</td>
              <td>${r.activePlayerCount} / ${r.maximumPlayers}</td>
              <td>${new Date(r.createdAt).toLocaleTimeString()}</td>
              <td>${new Date(r.lastActivityAt).toLocaleTimeString()}</td>
              <td><button data-code="${r.code}" class="close-room-btn danger">Close</button></td>
            </tr>`,
          )
          .join("") || `<tr><td colspan="6" class="muted">No active rooms.</td></tr>`}
      </tbody>
    </table>`;

  el.querySelectorAll(".close-room-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm(`Close room ${btn.dataset.code}?`)) return;
      await api(`/api/v1/rooms/${btn.dataset.code}`, { method: "DELETE" });
      await loadRooms();
    });
  });
}

// ---------- leaderboards ----------
function renderLeaderboards() {
  const el = document.getElementById("tab-leaderboards");
  const publishedGames = data.games.filter((g) => g.status === "published");
  el.innerHTML = `
    <div class="row" style="margin-bottom:12px">
      <select id="lbGameSelect">
        <option value="">Select a game...</option>
        ${publishedGames.map((g) => `<option value="${g.slug}">${escapeHtml(g.name)}</option>`).join("")}
      </select>
      <button id="lbResetBtn" class="danger">Reset scores</button>
      <button id="lbExportBtn">Export CSV</button>
    </div>
    <div id="lbTable"></div>`;

  document.getElementById("lbGameSelect").addEventListener("change", loadLeaderboard);
  document.getElementById("lbResetBtn").addEventListener("click", async () => {
    const slug = document.getElementById("lbGameSelect").value;
    if (!slug) return;
    if (!confirm(`Reset the leaderboard for "${slug}"? This cannot be undone.`)) return;
    await api(`/api/v1/leaderboards/${slug}/reset`, { method: "POST" });
    await loadLeaderboard();
  });
  document.getElementById("lbExportBtn").addEventListener("click", exportLeaderboardCsv);
}

let lastLeaderboardEntries = [];

async function loadLeaderboard() {
  const slug = document.getElementById("lbGameSelect").value;
  const tableEl = document.getElementById("lbTable");
  if (!slug) {
    tableEl.innerHTML = "";
    return;
  }
  const result = await api(`/api/v1/leaderboards/${slug}?limit=100`);
  lastLeaderboardEntries = result.entries;
  tableEl.innerHTML = `
    <table>
      <thead><tr><th>#</th><th>Player</th><th>Score</th><th>Room</th><th>When</th></tr></thead>
      <tbody>
        ${result.entries
          .map((e, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(e.playerName)}</td><td>${e.score}</td><td>${escapeHtml(e.roomCode || "-")}</td><td>${escapeHtml(e.createdAt)}</td></tr>`)
          .join("") || `<tr><td colspan="5" class="muted">No scores yet.</td></tr>`}
      </tbody>
    </table>`;
}

function exportLeaderboardCsv() {
  const slug = document.getElementById("lbGameSelect").value;
  if (!slug || lastLeaderboardEntries.length === 0) {
    alert("Select a game with scores first.");
    return;
  }
  const header = "player_name,score,room_code,created_at";
  const rows = lastLeaderboardEntries.map((e) => [e.playerName, e.score, e.roomCode || "", e.createdAt].map(csvEscape).join(","));
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}-leaderboard.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value) {
  const str = String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// ---------- setup ----------
function renderSetup() {
  const el = document.getElementById("tab-setup");
  const lanUrl = data.server.lanUrls[0] || data.server.localUrl;
  el.innerHTML = `
    <div class="grid cols-2">
      <div class="card">
        <h3>1. Give students the starter kit</h3>
        <p><a href="/student/starter-kit.zip">Download starter-kit.zip</a></p>
      </div>
      <div class="card">
        <h3>2. Create a team token</h3>
        <p class="muted">Use the Teams tab, then set it on the student computer:</p>
        <pre>$env:CLASSROOM_GAME_TOKEN = "&lt;team token&gt;"</pre>
      </div>
      <div class="card">
        <h3>3. Connect Claude Code to MCP</h3>
        <pre>claude mcp add --transport http classroom-games \`
  ${lanUrl}/mcp \`
  --header "Authorization: Bearer TEAM_TOKEN"</pre>
      </div>
      <div class="card">
        <h3>4. Validate and publish</h3>
        <pre>npm run classroom:validate
npm run classroom:publish</pre>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>Server addresses</h3>
      <p>Local: <code>${data.server.localUrl}</code></p>
      <p>LAN: ${data.server.lanUrls.map((u) => `<code>${u}</code>`).join(" ")}</p>
      <p>MCP: <code>${data.server.mcpUrl}</code></p>
    </div>`;
}

activateTab("dashboard");
