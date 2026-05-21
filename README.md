# daily-classic-game-2026-05-21-galaxian-dive-bomb-enemies

<div align="center">
  Deterministic Galaxian-inspired neon shooter with four escalating sectors, dive attacks, and a toggleable dive-bomb mode that burns charge for wider lane control.
</div>

<div align="center">
  <img src="assets/gifs/clip-01-opening-formation.gif" alt="Opening formation clip" width="220" />
  <img src="assets/gifs/clip-02-dive-bomb-burst.gif" alt="Dive-bomb burst clip" width="220" />
  <img src="assets/gifs/clip-03-pause-reset.gif" alt="Pause and reset clip" width="220" />
</div>

## Quick Start
1. `pnpm install`
2. `pnpm dev`
3. Open the local Vite URL and press `Enter` to launch the first sector.

## How To Play
1. Press `Enter` or click `Start` to launch the current sector.
2. Move with `ArrowLeft` and `ArrowRight` or `A` and `D`.
3. Fire with `Space` or the on-screen `Fire` button.
4. Toggle between single and dual mode with `X` or `Toggle Weapon`.
5. Use `P` to pause and `R` to reset back to the title state.

## Rules
1. Each run contains four sectors of deterministic formation enemies with scheduled dive attacks.
2. Enemy volleys and dive collisions cost one ship; the run ends when all three ships are lost.
3. Clearing a sector spawns a score bonus and a short reload break before the next formation arrives.
4. If the formation descends too far, it counts as a breach and can also take a life.

## Scoring
1. Formation kills award `80` to `180` points based on row.
2. Diving enemies award an extra `60` point intercept bonus.
3. Dive-bomb hits add a small lane-control bonus on top of the base kill.
4. Sector clears award a deterministic bonus based on sector number, lives remaining, and current dual charge.

## Twist
The selected twist is the `Dive-bomb option`: press `X` to swap from the classic single cannon into a twin-lane burst that spends charge, covers more airspace, and refills through time plus confirmed kills.

## Verification
1. `pnpm test`
2. `pnpm build`
3. `pnpm preview -- --host 127.0.0.1 --port 4173`
4. `pnpm capture`

## Project Layout
- `src/`: deterministic simulation, autopilot, rendering, and browser hook wiring
- `tests/`: deterministic coverage
- `scripts/`: self-check and Playwright capture automation
- `docs/plans/`: run plan
- `artifacts/playwright/`: screenshots, proof snapshots, and action payload output
- `assets/gifs/`: named GIF clips produced by the capture script

## GIF Captures
- `Opening Formation`: `assets/gifs/clip-01-opening-formation.gif`
- `Dive-Bomb Burst`: `assets/gifs/clip-02-dive-bomb-burst.gif`
- `Pause Reset Loop`: `assets/gifs/clip-03-pause-reset.gif`
