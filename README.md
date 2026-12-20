# Doomsday: The Droplet

## [▶ Play now · https://droplet2000.com](https://droplet2000.com/)

**English** · [简体中文](README.zh-CN.md) · [Download the offline game](https://github.com/cpan42/droplet2000/raw/refs/heads/main/dist/index.html)

**One probe. Two thousand warships.** In Liu Cixin’s *The Dark Forest*, only two ships escape the Doomsday Battle. Can you save a third?

Pick a side and face the AI in a real-time strategy game that runs in your browser. **The battle plays out even if you never issue an order.** The Droplet hunts nearby ships. The fleet scatters, and captains try to escape. A few well-timed orders can change who gets out.

- **The Droplet** · Destroy as many ships as you can. Your top priority is to keep crewed ships from escaping.
- **Joint Fleet** · Get as many ships as you can across the boundary with their crews alive. Empty hulls don’t count.

[![The Droplet cuts through one row of ships and doubles back along the next](docs/gameplay/return-en.gif)](https://droplet2000.com/)

**One drag, one keypress.** Right-drag a box around two rows of ships. The Droplet plots its own route. Hit **Space** on the return pass to trigger a chain reaction with Silver Dragon. *Gameplay shown at 1.9× speed.*

## How many ships get away?

We simulated **1,056 battles** in V5.6. We tested four play styles on each side, using scripts to play the same 132 openings against the standard AI. Both columns show **average crewed escapes per battle**.

| Play style | As Droplet ↓ | As Fleet ↑ |
| --- | ---: | ---: |
| No orders | 252.68 | 0.31 |
| Casual | 167.67 | 8.74 |
| Skilled | 41.05 | 21.50 |
| Master | 5.52 | 100.75 |

The fleet saved at least three ships in **6 of 132** battles on its own and **105 of 132** with casual orders. On the other side, the master Droplet held escapes to two or fewer in **56 of 132** battles.

[How the scripts play, medians and full results](docs/GAME_DESIGN.md#v56-balance-benchmark)

## When do you step in?

### The Droplet · Finish the row or chase one ship?

The shape of your box matters. A long, narrow selection sends the Droplet straight down a row with fewer detours. Hold **Shift** and draw a second box to queue the next attack.

[![Drag a box along two rows and watch the Droplet sweep back](docs/gameplay/order-en.gif)](docs/gameplay/order-en.gif)

Across the formation, a blue ring turns yellow. That ship is about to ignite its engines. Press **E** to delay ignition while you finish the row, then box the ship to give chase. Even at Ahead Four, you can still catch it with **Q** before it crosses the boundary.

### Joint Fleet · Draw the Droplet away

You have about **10 seconds** to watch the Droplet’s approach before command unlocks. Box a large group on one flank to draw it away, then a small group on the other. Each order uses one breakout slot, so both groups can prepare at once.

Blue rings show Deep-Sea preparation. Yellow rings count down to ignition. Ships then engage Ahead Four automatically and race toward the dashed outer ring. If red brackets flash around a fleeing ship, you have up to **0.7 seconds** to press **Q** and interrupt the Droplet’s dash.

[![Watch the rings turn gold, then see EM Brake buy time for the escape](docs/gameplay/escape-en.gif)](docs/gameplay/escape-en.gif)

### From the novel to the game

As in the novel, the Droplet punches straight through warships. Fleet crews must immerse themselves in protective fluid to survive the acceleration of Ahead Four.

The game adds three skills per side. Press **Q** as the Droplet to dash toward a fleeing ship. Press **Q** as the fleet at just the right moment and a salvo stops that same dash.

<details>
<summary>Controls, skills and SSS grades</summary>

| Key | Droplet | Joint Fleet |
| --- | --- | --- |
| **Q** | **Apex Snap** · Dash to intercept a target | **EM Brake** · Fire a slowing salvo. Press when red brackets flash around a fleeing ship to interrupt a Snap |
| **E** | **Deep-Sea Flare** · Reveal ships in preparation and delay ignition | **Overpressure** · Speed up preparation and ignition across all breakout groups |
| **Space** | **Silver Dragon** · Accelerate and ignite debris in dense formations | **Cloud Blackout** · Sacrifice ships to break the Droplet’s lock and briefly blind it |

**Going for SSS?** Destroy at least 1,880 ships and let at most two escape as the Droplet, or bring at least 120 ships out alive as the fleet.

- **Desktop** · Right-drag to give orders. Time slows while you draw. Pan with the left or middle button, zoom with the wheel and pause with **Esc**.
- **Trackpad and touch** · Enable trackpad mode in **Settings** to select with a left-drag. On touchscreens, drag one finger to give orders, use two to pan or zoom and tap a skill to activate it.
- **Training** · Try a guided battle for each side. Open the **Field manual** for skills and tactics, or pause to browse illustrated tips.

</details>

Play in English or Simplified Chinese with a mouse, trackpad or touchscreen. The whole game also runs offline in a single HTML file.

## What would you do differently?

| Hunt chart · Trace the attack | Breakout chart · Filter by fleet |
| --- | --- |
| [![The hunt chart draws the path and marks the named ships](docs/gameplay/chart-en.gif)](docs/gameplay/chart-en.gif) | [![The breakout chart highlights Asian, North American and European escape routes in turn](docs/gameplay/routes-en.gif)](docs/gameplay/routes-en.gif) |

- **Compare your tactics with the AI.** Choose **Watch AI play this battle** on the results screen. The AI plays your side on the same seed. See where it switched targets or when it opened a second breakout.
- **Follow a single ship.** In **My battles**, trace the Droplet’s path, look up a survivor by name or jump to a highlight. In the two built-in master replays, the Droplet destroys all 2,000 ships in one battle and the fleet saves 203 ships in the other.
- **Challenge a friend.** Keep up to 24 replays locally, watch at 1× to 8× speed and import or export recordings. Share a replay link online so a friend can watch and try the same opening.
- **Daily Arena.** Everyone gets the same seed at midnight UTC. Each side has daily and all-time standings. The server verifies submissions by replaying them. Yesterday’s battle stays open for practice.
- **Achievements and secrets.** Chase personal bests and unlock 24 achievements. Look for *Bronze Age* and *Quantum* in the same row near a corner of the formation. Can you get both crews out alive?

**Sharing a run** from a report or My battles creates a link to that recording. Arena links follow the player's best run for that day and side. If browser storage is full or disabled, export the replay as JSON before leaving.

## Play offline or build from source

Save [dist/index.html](dist/index.html) and open it in a browser. Rankings, short replay links and feedback require the online service.

The game runs a deterministic 60 Hz simulation in vanilla JavaScript. Canvas 2D draws the ships, starfields and explosions. Web Audio synthesizes the music and sound effects. A seed and a timed command log reproduce the battle. The offline build needs no external assets or runtime packages.

For development use a current Node.js 22 release (22.13+), npm, Make and Python 3.

```sh
npm ci
make dev            # http://localhost:8080
make check          # Build and test simulation, content and packaged replays
make build-site     # Generate site-dist/ for Cloudflare Workers
make playtest       # Exercise both sides in Chrome
```

[Architecture](docs/ARCHITECTURE.md) · [Game rules and scoring](docs/GAME_DESIGN.md) · [Replay format](docs/REPLAY_SYSTEM.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE) · [Fan tribute notice](NOTICE.md)

<details>
<summary>Save data and privacy</summary>

- Offline play makes no network requests. Saves are local to this browser and origin. Export any recordings you want to keep before switching devices.
- The website uses cookie-free aggregate analytics that respect DNT and GPC. These include play milestones and visible time ranges. This browser stores the minute of the first observed formal start and a return-day marker to count day-one and day-seven returns. Clearing site data resets these markers.
- Sharing a short link uploads the replay. Arena submissions include the input log for verification. Feedback can include an optional reply address and is stored separately from analytics.

</details>

## Credits

![The credits roll over drifting wreckage near Jupiter](docs/screenshots/credits-en.jpg)

A non-commercial fan tribute to Liu Cixin’s *The Dark Forest*. The setting and brief quotations belong to their respective rights holders. English renderings of the quotations are by the project. See [the credits](src/config/credits.js) or open **About** in the game.
