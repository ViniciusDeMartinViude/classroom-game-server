import type { Request, Response } from "express";
import { gameRepository } from "../database/repositories/gameRepository.js";
import { teamRepository } from "../database/repositories/teamRepository.js";
import { renderPage } from "./render.js";

export function renderPublicPortal(_req: Request, res: Response): void {
  const games = gameRepository.allPublished().map((game) => {
    const team = teamRepository.findById(game.team_id);
    return {
      slug: game.slug,
      name: game.name,
      description: game.description,
      team: team?.name ?? "Unknown team",
      maximumPlayers: game.maximum_players,
      multiplayer: !!game.multiplayer,
      leaderboard: !!game.leaderboard,
    };
  });

  const bodyHtml = `
<header class="top">
  <h1>Classroom Game Portal</h1>
  <a href="/teacher">Teacher portal &rarr;</a>
</header>
<main>
  <div class="row" style="margin-bottom:16px">
    <input id="search" placeholder="Search games..." style="flex:1;min-width:200px" />
    <select id="filter">
      <option value="all">All games</option>
      <option value="multiplayer">Multiplayer only</option>
      <option value="leaderboard">Has leaderboard</option>
    </select>
  </div>
  <div id="games" class="grid cols-3"></div>
  <p id="empty" class="muted" style="display:none">No published games match your search yet.</p>
</main>
<script id="games-data" type="application/json">${JSON.stringify(games)}</script>
`;

  res.send(renderPage({ title: "Classroom Game Portal", bodyHtml, scripts: ["/portal/public-portal.js"] }));
}
