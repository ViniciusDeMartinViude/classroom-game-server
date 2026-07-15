# Instructions for Claude Code

This is a student project for the classroom Multiplayer Game Server. Follow these rules:

1. **Consult the classroom MCP resources first** - read `classroom://docs/getting-started`,
   `classroom://docs/multiplayer-sdk` and `classroom://docs/package-format` (or call
   `get_student_instructions` / `list_game_templates`) before writing game code.
2. **Use only static browser code** - HTML, CSS and client-side JavaScript. Nothing in this
   project should require a Node.js server, database, or build step beyond bundling static
   assets.
3. **Use the official Classroom Multiplayer SDK** (`/sdk/classroom-multiplayer.js`) for any
   multiplayer behaviour - rooms, input, state sync and leaderboard submission.
4. **Never create a separate backend.** Do not add Express, WebSocket servers, or any server
   process of your own - the classroom server is the only backend.
5. **Never include secrets in browser code.** The team token belongs in `classroom.token`
   (a gitignored file the CLI reads directly) or the `CLASSROOM_GAME_TOKEN` environment
   variable - never in `game.json`, HTML or JS files, and never in `classroom.config.json`.
6. **Validate before publishing** - run `npm run classroom:validate` (or the
   `validate_game_manifest` / package validation tools) and fix any reported errors first.
7. **Create a publish session through MCP** - call the `create_publish_session` tool for
   your game's slug once validation passes.
8. **Publish through the supplied classroom CLI** - run
   `node classroom-cli.mjs publish --upload-url <uploadUrl> --upload-token <uploadToken>`
   using the values returned by `create_publish_session` (or just `npm run classroom:publish`
   to let the CLI create its own session).
9. **Preserve the required `game.json`** fields (`schemaVersion`, `slug`, `entryPoint`,
   `maximumPlayers`, etc.) - the server rejects packages that don't match the schema.
10. **Test the game locally** (`npm run dev`, or open `index.html` directly) before publishing,
    and again at the final `/play/<slug>` URL after publishing.

See `README.md` for the full workflow and `classroom.config.json` for this project's server URL.
