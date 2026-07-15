# CLAUDE.md - Classroom Multiplayer Game Server (server codebase)

This file is for Claude Code sessions working **on this server's own codebase**. For
instructions aimed at student game projects, see `student-kit/CLAUDE.md` (that file is what
gets shipped inside the starter kit and student projects).

## Architecture

- `src/config` - environment loading/validation (Zod). Fails fast with a clear message if
  required secrets are missing.
- `src/database` - `node:sqlite`-backed connection, SQL migrations
  (`src/database/migrations/*.sql`), and one repository module per table.
- `src/auth` - admin session middleware (`requireAdmin`, `requireCsrf`) and team bearer
  token middleware (`requireTeamToken`).
- `src/validation` - the game package validator (zip inspection, manifest schema).
- `src/publishing` - publish-session lifecycle and the atomic publish pipeline.
- `src/multiplayer` - in-memory room manager + the `/games` Socket.IO namespace.
- `src/sdk` is not used at runtime - the actual shipped SDK lives in `public/sdk/` (plain
  browser JS + `.d.ts`) since it's served as a static asset, not compiled.
- `src/mcp` - the MCP server (resources, tools, stateless Streamable HTTP handler).
- `src/api/routes` - REST route handlers.
- `src/portal` - server-rendered teacher/public portal pages (client JS lives in
  `public/portal/`).
- `src/app.ts` / `src/server.ts` - Express wiring and the process entrypoint
  (HTTP server + Socket.IO + startup banner + graceful shutdown).

## Important commands

```powershell
npm run dev          # tsx watch mode
npm run build         # tsc -> dist/
npm start             # node dist/server.js
npm test              # vitest run (unit + integration)
npm run typecheck     # tsc --noEmit over src + tests + scripts
npm run lint           # eslint
npm run setup          # first-time env/db/admin setup
npm run seed-examples  # publishes the two example games
npm run backup / restore
```

## Database conventions

- Every table has a matching `src/database/repositories/<name>Repository.ts` - route
  handlers and MCP tools should go through repositories, never raw SQL inline.
- `node:sqlite`'s `DatabaseSync` is loaded via `createRequire` in
  `src/database/connection.ts` (not a static `import "node:sqlite"`) so it resolves
  correctly under both `tsx` and Vitest's Vite-based module runner. Keep it that way.
- Multi-statement writes that must succeed or fail together go through
  `withTransaction()` from `src/database/connection.ts`.
- Migrations are plain, additive `.sql` files tracked in `schema_migrations`. Never edit an
  already-applied migration file - add a new one instead.

## Security boundaries (do not weaken without discussion)

- Student game packages are validated in `src/validation/packageValidator.ts` before
  anything is extracted. This enforces the extension allowlist, rejects path traversal,
  absolute paths, symlinks, hidden/dotfiles, `node_modules`, and oversized packages/manifests.
  **Uploaded JavaScript is never executed by Node** - it is only ever served as static
  content to browsers.
- `/play/:gameSlug` renders games inside a sandboxed iframe
  (`sandbox="allow-scripts allow-forms allow-pointer-lock"`, deliberately without
  `allow-same-origin`) so a game cannot script its way into the parent portal or read its
  cookies.
- Team bearer tokens and the one-time publish-session upload tokens are stored only as
  HMAC hashes (`hashSecret()` in `src/utilities/crypto.ts`) - never log or persist a raw
  token. The admin password is bcrypt-hashed.
- Admin session cookies are `httpOnly`, `sameSite: "lax"`. State-changing admin REST
  endpoints require both the session cookie **and** the `X-CSRF-Token` header
  (`requireCsrf`) - team-token endpoints don't need CSRF since they carry no ambient
  browser credential.
- This server intentionally runs over plain HTTP on the LAN (see README "Security
  limitations"). Don't "fix" this by silently adding HTTPS requirements that would break
  the zero-config classroom setup - if TLS is wanted, it's an opt-in change.

## Testing expectations

- New REST routes: add a `supertest` case under `tests/http/`.
- New validation rules: add a case under `tests/validation/packageValidator.test.ts`,
  using `tests/helpers/rawZip.ts` if you need to construct a "hostile" archive that a
  well-behaved zip library would normally sanitize away on write.
- New Socket.IO events: add a case under `tests/multiplayer/`, using the harness in
  `tests/helpers/multiplayerHarness.ts` (spins up a real Socket.IO server + socket.io-client
  sockets on an ephemeral port).
- New MCP resources/tools: add a case under `tests/mcp/mcp.test.ts` using the official
  `@modelcontextprotocol/sdk` `Client` + `StreamableHTTPClientTransport` against a real
  running server (this project intentionally avoids hand-rolling protocol assertions).
- Run `npm run typecheck && npm run lint && npm test` before considering a change done.

## Files Claude must not overwrite casually

- `src/database/migrations/*.sql` - additive only, never edit a migration that may already
  be applied on a teacher's machine.
- `.env` - generated by `npm run setup`; contains live secrets. Don't regenerate it without
  being asked (existing team tokens depend on `TOKEN_HASH_SECRET` staying stable).
- `storage/templates/**` - the seed content for `list_game_templates` /
  `get_template_information` and the two example games (`npm run seed-examples` publishes
  them as-is); changing them changes what ships as "the" vanilla/Phaser examples.
- `public/vendor/phaser.min.js` - vendored so the Phaser example works offline; don't
  replace it with a CDN reference.

## How to add a future MCP resource or tool

1. Add content to `src/mcp/docsContent.ts` (if it's a doc) so the HTTP `/ai/*` routes and
   the MCP resource share one source of truth.
2. Register it in `src/mcp/resources.ts` or `src/mcp/tools.ts` using `server.registerResource`
   / `server.registerTool` with a Zod input shape.
3. If it's team-scoped or has a side effect, call `requireTeam(extra)` from
   `src/mcp/authContext.ts` and add an `auditLogRepository.record(...)` call.
4. Add a test case in `tests/mcp/mcp.test.ts`.

## How to add a future SDK event

1. Add the server-side emit/handler in `src/multiplayer/namespace.ts` (validate the payload
   with a new Zod schema in `src/multiplayer/schemas.ts`).
2. Wire the client-side event in `public/sdk/classroom-multiplayer.js` (`.on(...)` mapping
   and/or a new public method), and update `public/sdk/classroom-multiplayer.d.ts` to match.
3. Document the new event in `src/mcp/docsContent.ts` (`multiplayerSdkDoc`).
4. Add a room test in `tests/multiplayer/rooms.test.ts`.
