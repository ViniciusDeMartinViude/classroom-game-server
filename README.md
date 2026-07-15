# Classroom Multiplayer Game Server

A local LAN platform that lets a teacher publish and manage browser-based multiplayer
games created by students (with Claude Code) and lets students play them from any
computer on the same classroom network.

## 1. System overview

The server runs on the teacher's Windows 11 computer and exposes, on the classroom LAN:

- A **public game portal** (`/`) where students browse and play published games.
- A **teacher administration portal** (`/teacher`) for managing teams, tokens, games,
  active multiplayer rooms, and leaderboards.
- A **REST API** (`/api/v1/...`) used by the teacher portal, the student CLI, and the
  Classroom Multiplayer SDK.
- A **remote MCP server** (`/mcp`) that Claude Code connects to for documentation,
  validation and publishing tools.
- A **Socket.IO multiplayer relay** (`/games` namespace) for real-time rooms.

Student games are **static files only** (HTML/CSS/JS/assets). The server never executes
uploaded code - it only validates, stores, and serves it.

## 2. Architecture

```mermaid
flowchart LR
  subgraph Teacher["Teacher's Windows 11 computer"]
    Server["Classroom Server (Node.js / Express / Socket.IO)"]
    DB[("SQLite\nstorage/classroom.db")]
    Games[("Published games\nstorage/games/")]
    Server --- DB
    Server --- Games
  end

  subgraph Student["Student computer"]
    Claude["Claude Code"]
    CLI["classroom-cli.mjs"]
    Browser["Browser (game / portal)"]
  end

  Claude -- "MCP over HTTP (/mcp)" --> Server
  Claude -- "runs locally" --> CLI
  CLI -- "REST API upload" --> Server
  Browser -- "HTTP + Socket.IO" --> Server
```

## 3. Requirements

- Windows 11 (or any OS with Node.js, for development)
- [Node.js](https://nodejs.org) **22.5 or newer** (the server uses the built-in
  `node:sqlite` module - no native build tools required)
- npm (bundled with Node.js)
- All computers on the same Wi-Fi or Ethernet LAN

## 4. Windows installation

```powershell
git clone <this repository>   # or copy the folder to the teacher's computer
cd classroom-game-server
npm install
npm run setup
npm run build
npm start
```

`npm install` never needs a C++ build toolchain - every dependency is either pure
JavaScript or uses Node's built-in SQLite support.

## 5. First-time setup

`npm run setup` will:

1. Create `.env` with secure, randomly generated secrets (if it doesn't already exist).
2. Create the required `storage/` directories.
3. Run database migrations.
4. Create the first teacher administrator account (prompts for a username/password in an
   interactive terminal, or generates a random password and prints it once).
5. Print the next steps, including the firewall command.

Re-running `npm run setup` is safe - it will not overwrite an existing `.env`'s secrets or
create a second administrator account.

## 6. Starting and stopping the server

```powershell
npm start          # production (uses the dist/ build)
npm run dev         # development (auto-reloads on file changes)
```

Stop the server with `Ctrl+C` - it shuts down gracefully (closes Socket.IO connections and
the database cleanly) within a few seconds.

## 7. Finding the LAN IP

The server prints its LAN address(es) on startup. You can also run:

```powershell
scripts\show-lan-address.ps1
```

or visit `/server-info` on the running server for a JSON summary.

## 8. Windows Firewall configuration

If students on other computers can't connect, run (as Administrator):

```powershell
scripts\configure-firewall.ps1
```

This adds **one** inbound rule that allows TCP traffic on the configured port only (default
8080, Private/Domain network profiles). It does not disable Windows Firewall or touch any
other rule.

## 9. Teacher portal usage

Open `http://<LAN-IP>:8080/teacher` from any computer on the network (including the
teacher's own) and log in with the administrator account created during setup. The portal
has tabs for:

- **Dashboard** - server status, counts, recent publishing activity.
- **Teams** - create teams, generate/revoke bearer tokens (tokens are shown once, at
  creation time only).
- **Games** - see all games, their team, version, and unpublish them if needed.
- **Active Rooms** - see live multiplayer rooms and close any of them.
- **Leaderboards** - view, reset, and export (CSV) scores per game.
- **Setup** - copyable commands for connecting Claude Code, downloading the starter kit,
  validating and publishing.

## 10. Team and token creation

In the Teams tab: click **Create team**, then **Generate token** for that team. Copy the
token immediately - it is never shown again (only its hash is stored). Give it to the
students on that team.

## 11. Student computer setup

On each student computer:

1. Download the starter kit from `http://<LAN-IP>:8080/student/starter-kit.zip` and unzip it
   (or ask Claude Code to create a new project using the same conventions).
2. `npm install` inside the project folder.
3. Give the team token to the CLI, using **either** approach:
   - Open `classroom.token` in the project and paste the token in, replacing the
     placeholder text (this file is gitignored and excluded from published packages -
     easiest for younger students).
   - Or set it as an environment variable for the current terminal session:
     ```powershell
     $env:CLASSROOM_GAME_TOKEN = "<team token>"
     ```
   Either way, never write the token into `game.json`, HTML/JS files, or `classroom.config.json`.
4. Edit `classroom.config.json` and set `serverUrl` to the teacher's LAN address.

## 12. Claude Code MCP setup

```powershell
claude mcp add --transport http classroom-games `
  http://<LAN-IP>:8080/mcp `
  --header "Authorization: Bearer TEAM_TOKEN"
```

Claude Code can then read `classroom://docs/*` resources and call tools like
`list_game_templates`, `validate_game_manifest`, `create_publish_session`, etc. See
`/ai/instructions.md` for the same guidance in plain HTTP form (useful for non-MCP clients).

## 13. Starter-kit workflow

The starter kit (`student-kit/`, downloadable as a zip) contains a minimal game, the
Classroom Multiplayer SDK usage example, `classroom-cli.mjs`, and a `CLAUDE.md` telling
Claude Code exactly how to work within the rules of this platform. See
`student-kit/README.md` for the full student-facing workflow.

## 14. Publishing workflow

1. `create_publish_session` (MCP tool, or `POST /api/v1/games/publish-session` with a team
   token) returns a short-lived, one-time `{ sessionId, uploadUrl, uploadToken, expiresAt }`.
2. The classroom CLI packages the local project (excluding `node_modules`, `.git`, secrets)
   and uploads it to `uploadUrl` with `uploadToken`.
3. The server validates the package, and on success atomically publishes it and returns the
   play URL: `/play/<slug>`.
4. `get_publish_status` (or `GET /api/v1/publish/:sessionId/status`) returns the outcome.

A publish session expires (10 minutes by default), is team-specific, and can be used once.

## 15. Multiplayer SDK reference

Load `/sdk/classroom-multiplayer.js` in your game and see
`classroom://docs/multiplayer-sdk` (or `/ai/instructions.md`) for the full API:
`create`, `connect`, `disconnect`, `createRoom`, `joinRoom`, `leaveRoom`, `sendInput`,
`publishState`, `sendEvent`, `submitScore`, `getRoom`, `isHost`, `on`, `off`. TypeScript
declarations are at `/sdk/classroom-multiplayer.d.ts`.

Only the current room host may call `publishState()`/`submitScore()` - this makes
gameplay **host-authoritative**, which is good enough for classroom activities but is
**not** a cheat-proof, competitive-esports-grade anti-cheat system.

## 16. Package format

```
game.json
index.html
src/
assets/
README.md   (optional)
```

See `/ai/game-package.schema.json` for the JSON Schema and
`classroom://docs/package-format` / `/ai/instructions.md` for the full rules (allowed
extensions, size limits, forbidden paths, etc).

## 17. Troubleshooting

See `classroom://docs/troubleshooting` or `GET /ai/instructions.md`. Common issues:

- **Students can't reach the server** - check both computers are on the same network and
  that `scripts\configure-firewall.ps1` has been run.
- **"Slug already published by another team"** - slugs must be unique server-wide; prefix
  them with the team name.
- **Publish session expired** - create a new one and publish again promptly.

## 18. Backup and restore

```powershell
npm run backup                              # creates storage/backups/backup-<timestamp>.zip
npm run restore -- path\to\backup.zip       # restores database, games and secrets
```

Backups include the SQLite database, published game files, and `.env` (so restored team
tokens keep working). **Treat backup files as sensitive** - they contain the server's
secrets. Restoring asks for explicit confirmation before replacing current data (pass
`--yes` to skip the prompt in a non-interactive context).

## 19. Security limitations

This is a **classroom LAN tool**, not a hardened production service:

- **HTTP, not HTTPS, is used by default.** On a LAN this is a deliberate, documented
  trade-off for simplicity (no certificates to manage). Anyone who can intercept LAN
  traffic (e.g. via ARP spoofing) can read bearer tokens, the admin session cookie, and
  request bodies in transit. Do not reuse these credentials anywhere sensitive.
  See "Adding TLS later" below if you want to remove this limitation.
- Student games run in a sandboxed iframe (`sandbox="allow-scripts allow-forms
  allow-pointer-lock"`, no `allow-same-origin`), which stops them from reading the parent
  page, teacher session cookies, or calling admin APIs with the teacher's session - but a
  technically inclined student could still find creative ways to misbehave within their
  own game. Don't treat this as a multi-tenant hosting platform for untrusted strangers.
- Host-authoritative multiplayer state means a modified client can still lie to its own
  game logic. Fine for classroom fun, not for grading competitive accuracy.
- Active multiplayer rooms **and teacher login sessions** are in-memory only and do not
  survive a server restart (teams, games, tokens, and leaderboards do, via SQLite) - the
  teacher will need to log back in after a restart.

### Adding TLS later (optional)

If you want HTTPS on the LAN: generate a self-signed certificate (or use your own CA),
then wrap the exported `createApp()` result with `https.createServer({ key, cert }, app)`
instead of `http.createServer(app)` in `src/server.ts`, and update the Socket.IO server
construction accordingly. This is intentionally not required for the first classroom
version.

## 20. Updating dependencies

```powershell
npm outdated
npm update
npm audit
```

Run `npm test` and `npm run typecheck` after updating. The dev-only `vitest`/`vite`/`esbuild`
toolchain has known moderate/high advisories in their dev-server code paths that don't
apply to the production server (`npm start` never runs a Vite dev server); review
`npm audit` output before running `npm audit fix --force`, since it may bump `vitest` to a
new major version.

## 21. Uninstallation

Stop the server, then simply delete the project folder. If you ran
`scripts\configure-firewall.ps1`, remove the firewall rule it created (Windows Defender
Firewall with Advanced Security -> Inbound Rules -> "Classroom Multiplayer Game Server
(TCP 8080)").

---

## Quick reference

| What | Where |
|---|---|
| Teacher portal | `http://<LAN-IP>:8080/teacher` |
| Public game portal | `http://<LAN-IP>:8080/` |
| MCP endpoint | `http://<LAN-IP>:8080/mcp` |
| Play a game | `http://<LAN-IP>:8080/play/<slug>` |
| Starter kit download | `http://<LAN-IP>:8080/student/starter-kit.zip` |
| HTTP docs for AI agents | `http://<LAN-IP>:8080/ai/instructions.md` |

See `CLAUDE.md` in this repository for architecture and conventions aimed at Claude Code
sessions working on the server itself (as opposed to student game projects).
