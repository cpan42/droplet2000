# Doomsday: The Droplet

**English** · [简体中文](README.zh-CN.md) · [Play in your browser](https://droplet2000.com/) · [Download the offline game](https://github.com/cpan42/droplet2000/raw/refs/heads/main/dist/index.html)

One probe faces 2,000 ships. In Liu Cixin’s *The Dark Forest*, only two ships escape the battle. Can you bring more of them home? Or can you catch them all?

[![The Droplet and Joint Fleet at the faction selection screen](docs/screenshots/title-en.jpg)](https://droplet2000.com/)

## Your first battle

**The Droplet** · Right-drag along a single row and release. A narrow box gives the probe a short path through the formation. Hold Shift while drawing another box to queue it. Save a burst of speed for ships about to cross the outer ring.

**Joint Fleet** · Watch the probe enter. Once command unlocks, right-drag around a small group near the edge. Start another breakout on the opposite side. Ships must finish Deep-Sea preparation and ignite before they can escape.

On a touchscreen, drag with one finger to give orders and use two fingers to pan and zoom. On desktop, pan with the left or middle button and zoom with the wheel. Press **Esc** to pause. **Training** walks you through either side. The **Field manual** includes illustrated tactics and a searchable glossary.

When red brackets appear around a ship, press **Q** to interrupt the incoming Snap. Training pauses at the warning. In a live battle you have up to **0.7 seconds**. The rescue counts when the crew escapes.

| Practice a rescue | Review the Fleet breakout |
| --- | --- |
| [![Red brackets mark a ship under threat during EM Brake training](docs/screenshots/battle-en.jpg)](docs/screenshots/battle-en.jpg) | [![A Fleet report showing escape routes, survivors and command highlights](docs/screenshots/report-en.jpg)](docs/screenshots/report-en.jpg) |

## Play again

- **Daily Arena** gives both sides a shared seed that resets at midnight UTC. Yesterday’s map remains available for practice. Online results are replayed on the server for verification.
- **My battles** keeps up to 24 local recordings alongside two master demonstrations. Open Details to see the battle duration and log, trace the probe’s route or find a surviving ship on the breakout map. Jump to a highlight or export the recording before switching devices.
- Track personal bests and 24 achievements. Try the other side on the same seed to see how differently the battle unfolds.

**Sharing a run** from a report or My battles creates a link to that recording. Arena links follow the player's best run for that day and side. If browser storage is full or disabled, export the replay as JSON before leaving.

## Run locally

For offline play, save [dist/index.html](dist/index.html) and open it directly. The game draws ships, backgrounds and effects with Canvas 2D and synthesizes sound with Web Audio. It needs no external game assets or runtime packages. Rankings, short replay links and feedback require the online service.

For development use a current Node.js 22 release (22.13+), npm, Make and Python 3.

```sh
npm ci
make dev            # http://localhost:8080
make check          # Build and test simulation, content and packaged replays
make build-site     # Generate site-dist/ for Cloudflare Workers
make playtest       # Exercise both sides in Chrome
```

[Architecture](docs/ARCHITECTURE.md) · [Game rules and scoring](docs/GAME_DESIGN.md) · [Replay format](docs/REPLAY_SYSTEM.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

## Data and credits

Offline play makes no network requests. Local saves belong to this browser and origin. The website uses cookie-free aggregate analytics that respect DNT and GPC. These include play milestones and visible time ranges. This browser stores the minute of the first observed formal start and a return-day marker to count day-one and day-seven returns. Clearing site data resets these markers. Sharing a short link uploads the replay. Arena submissions include the input log for verification. Feedback can include an optional reply address and is stored separately from analytics.

![The credits roll over drifting wreckage near Jupiter](docs/screenshots/credits-en.jpg)

A non-commercial fan tribute to Liu Cixin’s *The Dark Forest*. The setting and brief quotations belong to their respective rights holders. English renderings of the quotations are by the project. See [the credits](src/config/credits.js) or open **About** in the game.
