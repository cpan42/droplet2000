# Doomsday: The Droplet

## [▶ Play now · https://droplet2000.com](https://droplet2000.com/)

**English** · [简体中文](README.zh-CN.md) · [Download the offline game](https://github.com/cpan42/droplet2000/raw/refs/heads/main/dist/index.html)

**One probe. Two thousand warships.** In Liu Cixin’s *The Dark Forest*, only two ships escape the Doomsday Battle. Can you intercept those last two ships or save a third?

Take on the AI in a lightweight, single-player RTS that runs in your browser. **Draw a box around a group of ships to hunt them down or send them to safety.**

- **The Droplet** · Cut through rows of ships and break off to intercept anyone about to launch. Let as few crewed ships escape as possible.
- **Joint Fleet** · Launch groups on different flanks, draw the Droplet away and get as many crews out alive as you can. Empty hulls don’t count.

[![The Droplet tears through a row of ships. The view pulls back to show the fleet breaking out on the opposite flank.](docs/gameplay/return-en.gif)](https://droplet2000.com/)

Watch the left flank as the camera pulls back. On the right, **Cloud Blackout** blinds the Droplet, giving *Bronze Age* and two other ships time to escape.

## Controls and skills

**Left-click for a quick intercept or breakout. Hold the left button and drag to select a group.** Time slows as you draw. Release to send the Droplet after the selected ships or order them to break out.

In the novel, crews must immerse themselves in protective fluid to survive the acceleration of Ahead Four. In the game, **blue rings** show Deep-Sea preparation and **yellow rings** count down to ignition. Each side gets three skills to influence that race.

| Key | Droplet | Joint Fleet |
| --- | --- | --- |
| **Q** | **Apex Snap**<br>Dash to intercept | **EM Brake**<br>Slow the Droplet or interrupt a dash |
| **E** | **Deep-Sea Flare**<br>Expose ships and delay launch | **Overpressure**<br>Clear stalls and speed up launches |
| **Space** | **Silver Dragon**<br>Speed up and ignite debris | **Cloud Blackout**<br>Sacrifice ships to break the Droplet’s lock and blind it |

Droplet skills cost propulsion energy. Fleet skills cost command power. As the Fleet, you start with 50 power. Do you spend 35 on **Overpressure** to speed up both flanks, or save all 50 for **Cloud Blackout** when the Droplet closes in?

New here? Start with **Training** in the main menu. Each side has a guided battle. Pause during play to open the **Field manual**.

<details>
<summary>Camera, trackpad and touch controls</summary>

- **Mouse** · Pan with the right or middle button, zoom with the wheel and pause with **Esc**.
- **Minimap** · Left-click or drag to move the camera. Right-click to give a remote order.
- **Trackpad** · Click or drag to give orders. Hold **Option/Alt** and drag to pan.
- **Touch** · Drag one finger to give orders, use two to pan or zoom and tap a skill to activate it.

</details>

## Tactics in action

The Droplet plots its route inside the box. Ships launch as soon as they’re ready. Both sides keep fighting between orders. While one group is moving, you can line up your next box.

### The Droplet · Sweep a row, then break off for the intercept

Aim for an S-grade speed boost by drawing a long, narrow box around at least 12 ships in a row. While the Droplet sweeps that row, hold **Shift** and draw a second box to queue the next attack.

[![Drag a box along two rows and watch the Droplet sweep back](docs/gameplay/order-en.gif)](docs/gameplay/order-en.gif)

On the far flank, a blue ring turns yellow. Press **E** to delay ignition, finish the nearby ships and box the distant target. Even if it reaches Ahead Four, you can still press **Q** to catch it before it escapes.

### Joint Fleet · Draw the Droplet to one flank and launch from the other

Watch where the Droplet strikes during the first **10 seconds**. When command unlocks, box about 20 ships on that flank as a diversion, then five on the other. Press **E** while both groups are preparing to speed them up together.

[![Watch the rings turn gold, then see EM Brake buy time for the escape](docs/gameplay/escape-en.gif)](docs/gameplay/escape-en.gif)

The Droplet doubles back. Red brackets flash around a fleeing ship. You have up to **0.7 seconds** to press **Q** and interrupt the dash. Use the time you’ve bought to launch another breakout.

You start with **three breakout slots** and gain a **fourth** late in the battle. Each box uses one slot until every ship in it has launched or been destroyed. Look for gold ticks next to the power bar to see how many slots are free.

## Battle reports, replays and Daily Arena

**Going for SSS?** As the Droplet, destroy at least 1,880 ships and let at most two crewed ships escape. As the Fleet, get at least 120 ships out with their crews alive.

| Hunt chart · Trace the attack | Breakout chart · Filter by fleet |
| --- | --- |
| [![The hunt chart draws the path and marks the named ships](docs/gameplay/chart-en.gif)](docs/gameplay/chart-en.gif) | [![The breakout chart highlights Asian, North American and European escape routes in turn](docs/gameplay/routes-en.gif)](docs/gameplay/routes-en.gif) |

- **Compare your tactics with the AI.** Choose **Watch AI play this battle** on the results screen. The AI plays your side on the same seed. See where it switched targets or when it opened a second breakout.
- **Follow a single ship.** In **My battles**, trace the Droplet’s path, look up a survivor by name or jump to a highlight. In the two built-in master replays, the Droplet destroys all 2,000 ships in one battle and the fleet saves 210 ships in the other.
- **Challenge a friend.** Keep up to 24 replays locally, watch at 1× to 8× speed and import or export recordings. Share a replay link online so a friend can watch and try the same opening.
- **Daily Arena.** Everyone gets the same seed at midnight UTC. Each side has daily and all-time standings. Scores appear immediately on the daily board. The server replays the daily top 10 and potential all-time top 20 runs. Only verified runs enter the all-time standings. Yesterday’s battle stays open for practice.
- **Achievements and secrets.** Chase personal bests and unlock 24 achievements. Look for *Bronze Age* and *Quantum* in the same row near a corner of the formation. Can you get both crews out alive?

**Sharing a run** from a report or My battles creates a link to that recording. Arena links follow the player's best run for that day and side. If browser storage is full or disabled, export the replay as JSON before leaving.

## How play style affects escapes

We simulated **1,056 battles** in V5.8. We tested four play styles on each side, using scripts to play the same 132 openings against the standard AI. Both columns show **average crewed escapes per battle**.

| Play style | As Droplet ↓ | As Fleet ↑ |
| --- | ---: | ---: |
| No orders | 260.56 | 0.29 |
| Casual | 173.88 | 8.31 |
| Skilled | 43.15 | 20.20 |
| Master | 2.03 | 153.17 |

The fleet saved at least three ships in **7 of 132** battles on its own and **100 of 132** with casual orders. On the other side, the master Droplet held escapes to two or fewer in **100 of 132** battles.

[How the scripts play, medians and full results](docs/GAME_DESIGN.md#v58-balance-benchmark)

## Play offline or build from source

Play in English or Simplified Chinese. Save [dist/index.html](dist/index.html) and open it in a browser. Rankings, short replay links and feedback require the online service.

The game runs a deterministic 60 Hz simulation in vanilla JavaScript. Canvas 2D draws the ships, starfields and explosions. Web Audio synthesizes the music and sound effects. A seed and a timed command log reproduce the battle. The offline build needs no external assets or runtime packages.

For development use a current Node.js 22 release (22.13+), npm, Make and Python 3.

```sh
npm ci
make dev            # http://localhost:8080
make check          # Build and test simulation, content and packaged replays
make build-site     # Generate site-dist/ for Cloudflare Workers
make build-itch     # Package the standalone itch.io browser game
make playtest       # Exercise both sides in Chrome
```

For itch.io, upload `itch-dist/droplet2000-itch.zip` as an HTML browser game. Preview `itch-dist/index.html` locally or test the ZIP in an unpublished itch.io project. The game keeps replays in the browser and sends no gameplay telemetry. Daily Practice uses the same seeds as the website. Ranked runs and shared links open on [droplet2000.com](https://droplet2000.com/). Rebuild and replace the ZIP when the game changes.

[Architecture](docs/ARCHITECTURE.md) · [Game rules and scoring](docs/GAME_DESIGN.md) · [Replay format](docs/REPLAY_SYSTEM.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE) · [Fan tribute notice](NOTICE.md)

<details>
<summary>Save data and privacy</summary>

- Offline play makes no network requests. Saves are local to this browser and origin. Export any recordings you want to keep before switching devices.
- The website uses cookie-free aggregate analytics that respect DNT and GPC. Homepage visits are counted separately by approximate state or province supplied by Cloudflare. These totals contain no IP address, city, session or browser ID. These include play milestones, first-game command counts by phase, time since the last command and tactics used, visible time ranges, frame rate and canvas size buckets, and slow frame counts. This browser stores the minute of the first observed formal start and a return-day marker to count day-one and day-seven returns. Clearing site data resets these markers.
- The website counts visits and first-game milestones for recognized promotion labels (e.g. `?source=youtube`) separately from browser referrals. Labels are stripped on load and kept out of session records. Arbitrary query values and UTM fields are ignored.
- **Share learning stats** in Settings is optional. The website asks before enabling it for visits identified as being in the EU. Other visits, including those with unknown location, start sharing automatically with a one-click option to turn it off. The site checks the edge country on page load independently of session eligibility. An automatic setting never counts as consent on an opt-in page. DNT and GPC take priority. While enabled, this browser stores the number of formal starts, latest UTC play day, total and consecutive play days, sides tried and milestone flags. These grouped reports exclude cross-visit IDs. Eligible seven-day sessions include the experience band at arrival. Turning it off removes the local learning counters, stops future learning reports and saves the choice on this browser. Previously submitted statistics remain. The offline and itch.io builds omit this feature.
- **Link visits on this browser** is a separate website setting. Without a saved choice, EU visitors are prompted before linking. Elsewhere, including unknown locations, linking starts automatically without a prompt. A saved refusal applies everywhere. Automatic linking never counts as explicit consent on an EU visit. To understand how players learn, the site saves a random browser ID locally and sends it with visit and match summaries (timing, build, side, mode and results). The server stores a keyed hash of the ID. Eligible subsequent visits can link to seven-day session details. After 90 days, the old summaries expire and the next visit uses a new ID if still enabled. Turning this off removes the local ID and stops linking. Previous summaries expire on schedule. DNT and GPC take priority. Offline and itch.io builds omit this feature.
- For game improvement, regions explicitly enabled on the server also send short-lived event sequences. A random identifier in memory groups each page load, with a fresh random ID for each formal match. Refreshing starts a new sequence. Records include timing, successful commands, selected menu actions, results, referral category, country, language, device class, build, prior play, guide stages, failed orders, selection grades and counts, concurrent groups, FPS bands, downscaling, error categories and page visibility. The dashboard limits access to seven days and an hourly job prunes older rows. This table excludes coordinates, raw URLs, IP addresses, names and arena credentials. DNT and GPC disable this collection. Missing deliveries can leave gaps. Anonymous totals count session initialization, validation and storage outcomes separately from the event sequences.
- Sharing a short link uploads the replay. Arena submissions include the input log for verification. Feedback can include an optional reply address and is stored separately from analytics.

</details>

## Credits

![The credits roll over drifting wreckage near Jupiter](docs/screenshots/credits-en.jpg)

A non-commercial fan tribute to Liu Cixin’s *The Dark Forest*. The setting and brief quotations belong to their respective rights holders. English renderings of the quotations are by the project. See [the credits](src/config/credits.js) or open **About** in the game.
