const games = JSON.parse(document.getElementById("games-data").textContent);
const gamesEl = document.getElementById("games");
const emptyEl = document.getElementById("empty");
const searchInput = document.getElementById("search");
const filterSelect = document.getElementById("filter");

function cardHtml(game) {
  const badges = [
    game.multiplayer ? '<span class="badge">Multiplayer</span>' : "",
    game.leaderboard ? '<span class="badge">Leaderboard</span>' : "",
    `<span class="badge">${game.maximumPlayers} players max</span>`,
  ].join("");
  return `
    <div class="card game-card">
      <h3>${escapeHtml(game.name)}</h3>
      <div class="muted">by ${escapeHtml(game.team)}</div>
      <p>${escapeHtml(game.description || "")}</p>
      <div>${badges}</div>
      <div class="row">
        <a class="button" href="/play/${encodeURIComponent(game.slug)}"><button class="primary">Play</button></a>
        ${game.leaderboard ? `<a href="/api/v1/leaderboards/${encodeURIComponent(game.slug)}"><button>Leaderboard</button></a>` : ""}
      </div>
    </div>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const filter = filterSelect.value;
  const filtered = games.filter((g) => {
    const matchesQuery = !query || g.name.toLowerCase().includes(query) || g.description.toLowerCase().includes(query) || g.team.toLowerCase().includes(query);
    const matchesFilter = filter === "all" || (filter === "multiplayer" && g.multiplayer) || (filter === "leaderboard" && g.leaderboard);
    return matchesQuery && matchesFilter;
  });
  gamesEl.innerHTML = filtered.map(cardHtml).join("");
  emptyEl.style.display = filtered.length === 0 ? "block" : "none";
}

searchInput.addEventListener("input", render);
filterSelect.addEventListener("change", render);
render();
