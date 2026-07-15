import type { Request, Response } from "express";
import { gameRepository } from "../database/repositories/gameRepository.js";
import { publishEventRepository } from "../database/repositories/publishEventRepository.js";
import { teamRepository } from "../database/repositories/teamRepository.js";
import { teamTokenRepository } from "../database/repositories/teamTokenRepository.js";
import { roomManager } from "../multiplayer/index.js";
import { config } from "../config/index.js";
import { getLanAddresses, buildUrl } from "../utilities/network.js";
import { randomId } from "../utilities/crypto.js";
import { renderPage } from "./render.js";

export function renderLoginPage(_req: Request, res: Response): void {
  const bodyHtml = `
<main style="max-width:360px;margin:80px auto">
  <div class="card">
    <h1>Teacher Login</h1>
    <form id="loginForm">
      <p><label>Username<br/><input name="username" autofocus required style="width:100%" /></label></p>
      <p><label>Password<br/><input name="password" type="password" required style="width:100%" /></label></p>
      <p id="loginError" style="color:#ff8787"></p>
      <button class="primary" type="submit">Log in</button>
    </form>
  </div>
</main>
<script src="/portal/login.js" defer></script>`;
  res.send(renderPage({ title: "Teacher Login", bodyHtml }));
}

export function renderDashboardPage(req: Request, res: Response): void {
  if (!req.session.csrfToken) req.session.csrfToken = randomId(16);

  const teams = teamRepository.all();
  const games = gameRepository.all();
  const rooms = roomManager.list();
  const lan = getLanAddresses();
  const primaryLan = lan[0]?.address ?? "localhost";

  const initial = {
    stats: {
      teamCount: teams.length,
      publishedGameCount: games.filter((g) => g.status === "published").length,
      activeRoomCount: rooms.length,
      connectedPlayers: rooms.reduce((sum, r) => sum + roomManager.activePlayerCount(r), 0),
    },
    recentActivity: publishEventRepository.recentAcrossAll(15).map((e) => ({
      type: e.event_type,
      message: e.message,
      at: e.created_at,
    })),
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      gameCount: gameRepository.listForTeam(t.id).length,
      tokens: teamTokenRepository.listForTeam(t.id).map((tok) => ({
        id: tok.id,
        label: tok.label,
        createdAt: tok.created_at,
        revoked: !!tok.revoked_at,
      })),
    })),
    games: games.map((g) => ({
      slug: g.slug,
      name: g.name,
      team: teamRepository.findById(g.team_id)?.name ?? "?",
      status: g.status,
      currentVersion: g.current_version,
      maximumPlayers: g.maximum_players,
      publishedAt: g.published_at,
    })),
    server: {
      localUrl: buildUrl("localhost", config.port),
      lanUrls: lan.map((a) => buildUrl(a.address, config.port)),
      mcpUrl: `${buildUrl(primaryLan, config.port)}/mcp`,
    },
  };

  const bodyHtml = `
<header class="top">
  <h1>Classroom Teacher Portal</h1>
  <div class="row">
    <span class="muted">Signed in as ${req.session.adminUsername}</span>
    <button id="logoutBtn">Log out</button>
  </div>
</header>
<main>
  <nav class="tabs">
    <button data-tab="dashboard" class="active">Dashboard</button>
    <button data-tab="teams">Teams</button>
    <button data-tab="games">Games</button>
    <button data-tab="rooms">Active Rooms</button>
    <button data-tab="leaderboards">Leaderboards</button>
    <button data-tab="setup">Setup</button>
  </nav>
  <section id="tab-dashboard" class="tab-panel"></section>
  <section id="tab-teams" class="tab-panel" style="display:none"></section>
  <section id="tab-games" class="tab-panel" style="display:none"></section>
  <section id="tab-rooms" class="tab-panel" style="display:none"></section>
  <section id="tab-leaderboards" class="tab-panel" style="display:none"></section>
  <section id="tab-setup" class="tab-panel" style="display:none"></section>
</main>
<script id="initial-data" type="application/json">${JSON.stringify(initial)}</script>`;

  res.send(
    renderPage({
      title: "Teacher Portal",
      bodyHtml,
      meta: { "csrf-token": req.session.csrfToken },
      scripts: ["/portal/teacher.js"],
    }),
  );
}
