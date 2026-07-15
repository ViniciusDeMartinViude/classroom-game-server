import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { gameRepository } from "../../database/repositories/gameRepository.js";
import { gameVersionRepository } from "../../database/repositories/gameVersionRepository.js";
import type { GameManifest } from "../../validation/manifestSchema.js";

export const playRouter = Router();

function currentVersionRow(gameId: number, version: string | null) {
  if (!version) return undefined;
  return gameVersionRepository.listForGame(gameId).find((v) => v.version === version);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

playRouter.get("/play/:gameSlug", (req, res) => {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game || game.status !== "published") {
    res.status(404).send(renderNotFoundPage(req.params.gameSlug));
    return;
  }
  const versionRow = currentVersionRow(game.id, game.current_version);
  if (!versionRow) {
    res.status(500).send(renderNotFoundPage(req.params.gameSlug));
    return;
  }
  const manifest = JSON.parse(versionRow.manifest_json) as GameManifest;
  const entrySrc = `/game-assets/${encodeURIComponent(game.slug)}/${manifest.entryPoint}`;

  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(game.name)}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin: 0; background: #0b0d14; height: 100vh; display: flex; flex-direction: column; font-family: system-ui, sans-serif; }
    header { color: #f2f4f8; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; background: #161a24; }
    header a { color: #9aa5b1; text-decoration: none; font-size: 0.85rem; }
    iframe { flex: 1; width: 100%; border: 0; background: white; }
  </style>
</head>
<body>
  <header>
    <strong>${escapeHtml(game.name)}</strong>
    <a href="/">&larr; Back to game portal</a>
  </header>
  <iframe
    src="${entrySrc}"
    sandbox="allow-scripts allow-forms allow-pointer-lock"
    allow="autoplay; fullscreen"
    referrerpolicy="no-referrer"
  ></iframe>
</body>
</html>`);
});

function renderNotFoundPage(slug: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Game not found</title></head>
<body style="font-family:system-ui;background:#0b0d14;color:#f2f4f8;padding:40px;">
<h1>Game not found</h1>
<p>"${escapeHtml(slug)}" is not currently published on this server.</p>
<p><a href="/" style="color:#4dabf7">Back to the game portal</a></p>
</body></html>`;
}

playRouter.get("/game-assets/:gameSlug/*", (req, res) => {
  const game = gameRepository.findBySlug(req.params.gameSlug);
  if (!game || game.status !== "published" || !game.current_version) {
    res.status(404).send("Game not found.");
    return;
  }
  const versionRow = currentVersionRow(game.id, game.current_version);
  if (!versionRow) {
    res.status(404).send("Game version not found.");
    return;
  }

  const requestedPath = (req.params as unknown as { "0": string })["0"] || "index.html";
  const root = path.resolve(versionRow.storage_path);
  const target = path.resolve(root, requestedPath);
  if (target !== root && !target.startsWith(root + path.sep)) {
    res.status(400).send("Invalid asset path.");
    return;
  }
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    res.status(404).send("Asset not found.");
    return;
  }
  res.sendFile(target);
});
