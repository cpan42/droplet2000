# Doomsday: The Droplet

## [▶ Play now · https://droplet2000.com](https://droplet2000.com/)

**English** · [简体中文](README.zh-CN.md) · [Download the offline game](https://github.com/cpan42/droplet2000/raw/refs/heads/main/dist/index.html)

**One probe. Two thousand warships.** In Liu Cixin’s *The Dark Forest*, only two ships escape the Doomsday Battle. Can you save a third?

Pilot the Droplet through the formation or lead the Joint Fleet into deep space. In this single-player browser strategy game, the AI commands the other side in real time. Play in English or Simplified Chinese with a mouse, trackpad or touchscreen. The entire game also runs offline in one HTML file.

[![The Droplet cuts through one row of ships and doubles back along the next](docs/gameplay/return-en.gif)](https://droplet2000.com/)

One long box, two rows of ships. Hit **Space** on the return pass to trigger Silver Dragon. Gameplay shown at 1.9× speed.

## One battle, two ways to play

### The Droplet · Break the formation

**Right-drag** a narrow box along a row of ships. Release to let the Droplet plot a path through them. A tight box cuts down on detours. Hold **Shift** and draw a second box to queue your next attack.

[![Drag a box along two rows and watch the Droplet sweep back](docs/gameplay/order-en.gif)](docs/gameplay/order-en.gif)

Once the fleet scatters, watch for blue rings. Do you finish the row in front of you or turn back for the crew about to ignite its engines? Even after a ship reaches Ahead Four, you can still intercept it before it escapes. When red lines converge on you, box the opposite flank and press **Q** to dodge.

### Joint Fleet · Make the Droplet turn back

You have about **10 seconds** to study the Droplet’s approach before command unlocks. Right-drag around a large group on one flank to draw it away. Then box a handful of ships on the other flank. Multiple breakout slots let both groups prepare at once. Orders within three seconds draw a faster response while each group still has at least six ships preparing.

Blue rings show Deep-Sea preparation. Yellow rings count down to ignition. At Ahead Four, ships accelerate toward the dashed outer ring, **3,200 km** from the center. An escape only counts if the crew survives.

[![Watch the rings turn gold, then see EM Brake buy time for the escape](docs/gameplay/escape-en.gif)](docs/gameplay/escape-en.gif)

| Key | Droplet | Joint Fleet |
| --- | --- | --- |
| **Q** | **Apex Snap** · Dash to intercept a target | **EM Brake** · Fire a slowing salvo. Press when red brackets flash around a fleeing ship to interrupt a Snap |
| **E** | **Deep-Sea Flare** · Reveal ships in preparation and delay ignition | **Overpressure** · Speed up preparation and ignition across all breakout groups |
| **Space** | **Silver Dragon** · Accelerate and ignite debris in dense formations | **Cloud Blackout** · Sacrifice ships to break the Droplet’s lock and briefly blind it |

**Going for SSS?** Destroy at least 1,880 ships and let at most two escape as the Droplet, or bring at least 120 ships out alive as the fleet.

### First flight

- **Mouse** · Right-drag to give orders. Time slows while you draw. Pan with the left or middle button, zoom with the wheel and pause with **Esc**.
- **Trackpad and touch** · Enable trackpad mode in **Settings** to select with a left-drag. On touchscreens, drag one finger to give orders, use two to pan or zoom and tap a skill to activate it.
- **Training** · Try a guided battle for each side. Open the **Field manual** for skills and tactics, or pause to browse illustrated tips.

When red brackets appear around a ship, press **Q** to interrupt the incoming Snap. Training pauses at the warning. In a live battle you have up to **0.7 seconds**. The rescue counts when the crew escapes.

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
