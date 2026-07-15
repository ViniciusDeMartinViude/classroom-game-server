# My Classroom Game (Starter Kit)

## Setup

```powershell
npm install
```

Then give the CLI your team token, using **either** of these (you don't need both):

- **Paste it into a file (easiest):** open `classroom.token` and replace the placeholder
  text with your team token. This file is already listed in `.gitignore`, so it's never
  committed to git and never uploaded when you publish.
- **Or set an environment variable:**
  ```powershell
  $env:CLASSROOM_GAME_TOKEN = "<your team token>"
  ```
  (only lasts for the current terminal session; useful if you don't want it saved to disk)

Edit `classroom.config.json` and set `serverUrl` to your teacher's server address, e.g.
`http://192.168.1.50:8080`.

## Develop

```powershell
npm run dev
```

Edit `game.json` (pick a unique `slug`, prefixed with your team name, e.g. `team07-my-game`),
`index.html` and `src/game.js`.

## Validate

```powershell
npm run classroom:validate
```

## Publish

```powershell
npm run classroom:publish
```

This packages your project into a zip (excluding `node_modules`, `.git`, and secrets),
creates a publish session and uploads it. On success it prints the play URL, e.g.
`http://192.168.1.50:8080/play/team07-my-game`.

## Ask Claude Code to do all of this for you

Connect Claude Code to the classroom MCP server (see the teacher's setup instructions), then
ask something like:

> Create a four-player multiplayer game using the Classroom Multiplayer SDK. Consult the
> classroom MCP documentation, validate the project, create a publishing session and publish it.
