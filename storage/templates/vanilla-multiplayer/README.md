# Star Catch (Vanilla JS Multiplayer Example)

A minimal two-to-four player game built with plain HTML/CSS/JS and the Classroom
Multiplayer SDK. Everyone moves a colored dot around the board with the arrow keys
(or WASD) collecting stars before the timer runs out. Whoever has the most stars wins.

## What this example demonstrates

- Creating and joining rooms with `ClassroomMultiplayer`.
- Sending movement input from every player (`sendInput`).
- Host-authoritative game state (`publishState`) computed once per animation frame.
- Submitting scores to the leaderboard at the end of a match.
- Handling reconnection and host-change notifications.

## Files

- `game.json` - manifest (update the `slug` and the `GAME_SLUG` constant in
  `src/game.js` together if you fork this).
- `index.html` / `src/style.css` - page shell and styling.
- `src/game.js` - all of the game and networking logic.
