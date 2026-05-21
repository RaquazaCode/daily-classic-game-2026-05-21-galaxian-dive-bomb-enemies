# Galaxian: Dive-Bomb Enemies

- Base inspiration: `Galaxian`
- Selected twist: `Dive-bomb option`
- Delivery target: deterministic fixed shooter with clean automation hooks, browser captures, and short unattended verification cycles.

## MVP Shape

- Four-sector arcade run with a fresh formation per sector.
- Horizontal ship movement, enemy volleys, dive-bombing attackers, pause/reset support, and restart from the title state.
- Dive-bomb mode as a tactical toggle instead of a permanent upgrade.

## System Notes

- `src/game-core.js` owns the deterministic simulation, seeded RNG, scoring, sector spawning, collisions, and browser proof payload.
- `src/autopilot.js` drives a scripted verification path that can clear sector one and prove dive-bomb usage without pointer input.
- `src/main.js` renders the stage, wires keyboard/button input, and exposes `window.advanceTime(ms)` plus `window.render_game_to_text()`.

## Twist Details

- Single mode is precise and free.
- Dual mode launches two offset shots per burst, drains the dual meter, and refills through passive charge plus successful kills.
- The autopilot prefers dual mode when multiple threats line up near the ship, which keeps the capture path deterministic.
