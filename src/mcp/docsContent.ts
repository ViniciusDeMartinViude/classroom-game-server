/**
 * Shared documentation content, served both as MCP resources (classroom://docs/*)
 * and as plain HTTP markdown (/ai/*.md) so the two surfaces never drift apart.
 */

export const gettingStarted = `# Getting Started with the Classroom Multiplayer Game Server

You are connected to a local classroom LAN server that lets you publish browser-based
multiplayer games for students to play from any computer on the same network.

## Workflow

1. Read \`classroom://docs/security-rules\` and \`classroom://docs/package-format\` before writing code.
2. Build a static browser game (HTML/CSS/JS only - no backend of your own).
3. Use the Classroom Multiplayer SDK (\`classroom://docs/multiplayer-sdk\`) for rooms, input, state and leaderboards.
4. Validate your \`game.json\` with the \`validate_game_manifest\` tool.
5. Create a publish session with \`create_publish_session\`.
6. Run the classroom CLI (\`classroom-cli.mjs publish\`) in your project folder to upload the package.
7. Check \`get_publish_status\` for the validation report and final play URL.

## What this server is

- A single teacher-operated Node.js process running on the classroom Wi-Fi/Ethernet network.
- A static file host for student games (never a code execution environment).
- A Socket.IO multiplayer relay with host-authoritative rooms.
- A SQLite-backed store for teams, games and leaderboards.

## What this server is not

- Not an internet-facing service. It only needs to be reachable on the LAN.
- Not able to read files on your (the student's) computer. Publishing always goes
  through the classroom CLI running locally in your project, never through MCP directly.
`;

export const multiplayerSdkDoc = `# Classroom Multiplayer SDK Reference

Load the SDK in your game's HTML:

\`\`\`html
<script src="/sdk/classroom-multiplayer.js"></script>
\`\`\`

## Creating a client

\`\`\`javascript
const multiplayer = ClassroomMultiplayer.create({
  serverUrl: window.location.origin,
  gameId: "team07-desert-race",
  playerName: "Player 1",
});
\`\`\`

## Core methods

- \`connect()\` / \`disconnect()\` - manage the underlying Socket.IO connection.
- \`createRoom({ maximumPlayers, spectator })\` -> Promise<Room> - becomes host.
- \`joinRoom(code, { spectator })\` -> Promise<Room>.
- \`leaveRoom()\`.
- \`sendInput(payload)\` - any player, broadcast to the room (esp. the host).
- \`publishState(payload)\` - **host only**, broadcast as the authoritative \`state\` event.
- \`sendEvent(name, payload)\` - custom gameplay events (crashes, pickups, etc).
- \`submitScore({ playerName, score, metadata })\` - **host only**, writes to the leaderboard.
- \`getRoom()\` / \`isHost()\`.

## Events (\`.on(name, handler)\`)

\`status\`, \`error\`, \`roomUpdate\`, \`roomClosed\`, \`playerJoined\`, \`playerLeft\`,
\`input\`, \`state\`, \`event\`, \`start\`, \`end\`, \`leaderboard\`, \`hostChanged\`, \`reconnected\`.

## Important rules

- Only the current room host may call \`publishState()\` and \`submitScore()\`; the server
  rejects these from non-host sockets.
- Payloads are capped (4 KB by default) - keep game state compact.
- The SDK never needs your team's publishing token; multiplayer connections are anonymous
  per-player sessions.
- Host-authoritative browser games are great for classroom activities but are **not**
  cheat-proof: a technically savvy player could still tamper with their own client.
`;

export const packageFormatDoc = `# Game Package Format

A publishable game package is a zip file containing:

\`\`\`
game.json
index.html
src/
assets/
README.md   (optional)
\`\`\`

## game.json

\`\`\`json
{
  "schemaVersion": 1,
  "slug": "team07-desert-race",
  "name": "Desert Race",
  "description": "A four-player racing game.",
  "version": "1.0.0",
  "entryPoint": "index.html",
  "maximumPlayers": 4,
  "minimumPlayers": 1,
  "multiplayer": true,
  "leaderboard": true,
  "sdkVersion": "1"
}
\`\`\`

## Validation rules

- \`slug\`: lowercase letters, digits and hyphens only; must belong to your team.
- \`maximumPlayers\`: between 1 and 16.
- \`entryPoint\` must exist in the package.
- Package size, extracted size and file count are capped by the server administrator.
- Allowed file extensions: .html .css .js .mjs .json .png .jpg .jpeg .webp .gif .svg
  .mp3 .ogg .wav .woff .woff2 .txt .md
- Absolute paths, \`..\` path traversal, symbolic links, \`node_modules\`, hidden/dotfiles
  (including \`.env\`), nested archives and executable/server-side files are all rejected.
`;

export const publishingDoc = `# Publishing Workflow

Publishing always happens in two steps so that your team's bearer token never has to be
embedded in a browser game and Claude never needs direct filesystem access to your machine:

1. **create_publish_session** (MCP tool, requires your team token) - returns a short-lived,
   one-time upload session: \`{ sessionId, uploadUrl, uploadToken, expiresAt }\`.
2. **classroom CLI** (\`node classroom-cli.mjs publish\`, run locally in your project) packages
   your local files into a zip and uploads it to \`uploadUrl\` using \`uploadToken\`.

Then call **get_publish_status** with the \`sessionId\` to retrieve the validation report and,
on success, the final play URL: \`/play/<slug>\`.

Publish sessions:
- Expire after a short time window (default 10 minutes).
- Can only be used once.
- Are scoped to the team that created them - another team's token cannot use your session.
`;

export const securityRulesDoc = `# Security Rules for Student Games

- Your game is **static content only** - HTML, CSS and client-side JavaScript. The server
  never executes anything you upload; it only serves the files to browsers.
- Never include real secrets, passwords or your team's publishing token in game code -
  it would be visible to anyone who views the page source.
- Do not attempt to call teacher administration endpoints, read other teams' data, or
  access the server's filesystem. These are blocked by the server regardless.
- Your game runs inside a sandboxed iframe on \`/play/:slug\`. It cannot read the teacher
  portal's cookies or session.
- This is a LAN classroom tool, not a public production service. Treat it accordingly.
`;

export const troubleshootingDoc = `# Troubleshooting

**"Slug already published by another team"** - choose a different, team-specific slug
(e.g. prefix it with your team name).

**"Entry point missing"** - make sure \`game.json\`'s \`entryPoint\` (default \`index.html\`)
exists at the root of the package.

**"Publish session expired"** - create a new one with \`create_publish_session\` and publish
again promptly; sessions are short-lived on purpose.

**Multiplayer events not arriving** - confirm you loaded \`/sdk/classroom-multiplayer.js\`
before your game script, and that you called \`await multiplayer.connect()\` (or
\`createRoom\`/\`joinRoom\`, which connect automatically) before sending events.

**Can't reach the server from a student laptop** - confirm both computers are on the same
network and ask the teacher to check the Windows Firewall rule (see \`configure-firewall.ps1\`).
`;

export const claudeWorkflowDoc = `# Recommended Claude Code Workflow

1. Consult \`classroom://docs/getting-started\`, \`classroom://docs/multiplayer-sdk\` and
   \`classroom://docs/package-format\` (or the equivalent \`list_game_templates\` /
   \`get_template_information\` tools) before writing game code.
2. Scaffold the game as static files only, using the Classroom Multiplayer SDK for any
   multiplayer behaviour. Never create a Node/Express/etc backend of your own.
3. Run \`validate_game_manifest\` on your \`game.json\` before packaging.
4. Call \`create_publish_session\` for your game's slug.
5. Run the local classroom CLI (\`npm run classroom:publish\` / \`node classroom-cli.mjs publish\`)
   in the project directory to package and upload the game to that session.
6. Call \`get_publish_status\` to confirm success and obtain the play URL.
7. Report the play URL and any validation warnings back to the student.
`;
