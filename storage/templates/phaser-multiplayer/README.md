# Orbit Racers (Phaser Multiplayer Example)

A four-player top-down collector game built with [Phaser](https://phaser.io) and the
Classroom Multiplayer SDK. Phaser is served locally from `/vendor/phaser.min.js` so this
example works even without internet access.

## What this example demonstrates

- Room codes, joining as up to four players.
- Multiple player sprites positioned from host-authoritative state.
- A match timer and live scoreboard rendered with Phaser text objects.
- End-of-match leaderboard submission for every player.

## Files

- `game.json` - manifest (keep `slug` and the `GAME_SLUG` constant in `src/game.js` in sync).
- `index.html` - loads Phaser, the Classroom Multiplayer SDK, then the game script.
- `src/game.js` - Phaser scene plus all networking logic.
