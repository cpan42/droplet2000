# Architecture

**English** · [简体中文](ARCHITECTURE.zh-CN.md) · [Start playing](../README.md)

## One simulation, three ways to run it

The browser runs a game, an isolated worker reconstructs a saved report, and a scheduled Node.js job checks Daily Arena submissions. All three import [world.js](../src/core/world.js) and the same AI. Changes to tick order, command rounding or random draws can affect all three.

```mermaid
flowchart TD
  Input[Mouse, touch and keyboard] --> Main[main.js]
  Main --> Actions[Validated commands and replay log]
  Actions --> Sim[60 Hz simulation and AI]
  Sim --> View[Canvas, HUD and Web Audio]
  Sim --> History[Local recording and report]
  History --> Rebuild[Report worker]
  Rebuild --> Sim
  Main -->|Online requests| Edge[Cloudflare Worker]
  Edge --> DB[(D1)]
  Check[Scheduled replay verifier] -->|Pending logs and verdicts| Edge
  Check --> Sim
```

## Where to change things

| Responsibility | Entry points |
| --- | --- |
| Screen transitions, keyboard, fixed-step accumulator | [main.js](../src/main.js), [DOM](../src/index.html), [styles](../src/style.css) |
| Battlefield gestures and status | [Pointer handling](../src/ui/battlePointer.js), [HUD and skills](../src/ui/battleHud.js) |
| Report and highlights | [Debrief](../src/ui/debrief.js), [star charts](../src/render/reportChart.js), [clip selection](../src/core/highlights.js), [checkpoints](../src/core/clipCheckpoints.js) |
| Playback and export | [Playback controls](../src/ui/replayControls.js), [replay sharing](../src/ui/replaySharing.js) |
| Daily Arena | [Leaderboard and submission](../src/ui/dailyArena.js), [verification widget](../src/ui/turnstile.js) |
| State transitions, energy, scoring | [world.js](../src/core/world.js), [spatial index](../src/core/spatial.js), [deterministic math](../src/core/detMath.js) |
| Opponents and same-seed demonstrations | [Droplet AI](../src/ai/dropletAI.js), [Fleet AI](../src/ai/fleetAI.js), [coach](../src/ai/masterCoach.js) |
| Rendering and camera | [renderer](../src/render/renderer.js), [camera](../src/render/camera.js), [effects](../src/render/fx.js) |
| Training, manual and pause tips | [training](../src/ui/training.js), [manual](../src/ui/fieldManual.js), [pause controls](../src/ui/pauseTips.js), [tip content](../src/ui/pauseNotes.js) |
| Language and attribution | [dictionary](../src/core/i18n.js), [quotes](../src/config/quotes.js), [credits](../src/config/credits.js) |
| Career, persistence and reports | [career](../src/core/career.js), [platform](../src/core/platform.js), [report store](../src/core/reportStore.js) |

The simulation advances by 1/60 second per tick. Rendering can sample multiple steps. Camera movement and particles must stay outside logic randomness. The existing low-performance path reduces visual effects when frame rates drop. Read [game design](GAME_DESIGN.md) before changing simulation parameters and [replay internals](REPLAY_SYSTEM.md) before changing serialization.

## Build outputs

[The build script](../tools/build.mjs) traverses the static relative imports of `core/reportWorker.js` first, then `main.js`, visiting shared modules once. Keep imports in the supported named, relative form. Top-level declarations share one function scope after flattening. A worker exits before any DOM initialization. The browser can serialize that function into a Blob without a second copy of the engine.

Run `npm ci` for the pinned build-time esbuild binary. Native class fields must stay inside the serialized function. The packaged replay test catches missing helpers and mismatched scores. The build checks separate raw and gzip budgets for the main page, flight log, shared battle report, five distant ships and precision brake cues in `reportSize`. CI reports both sizes and the offline byte change.

Only keys referenced exclusively by literal `t.t` calls can be shortened. Exclude any new dynamically composed key family in the build script. The bundle stores one set of translation keys and orders English values by the Chinese keys. The build checks both reconstructed dictionaries against the source. Hyphenated classes used only in static markup and CSS can be shortened. Use stable IDs or complete class names in script selectors. The property allowlist covers private interface and rendering state. Simulation, storage and replay fields keep their original names.

| Command | Output | Contract |
| --- | --- | --- |
| `make dev` | HTTP server for `src/` | Uncompressed modules, no production bindings |
| `make build` | Tracked `dist/index.html` | Inline CSS and JS, no network dependency |
| `make build-site` | Ignored `site-dist/` | Online configuration, metadata, headers, favicon and social image |

Screenshots and gameplay GIFs in `docs/` are documentation assets. Neither build includes them. The site build uses `SITE_ORIGIN` for canonical and social links and `TURNSTILE_SITEKEY` for the challenge widget. It also sets `window.__DROPLET_REPO_URL__` in [the build script](../tools/build.mjs). A nonempty URL enables the GitHub button and About link. Check the destination while signed out before publishing. The offline build omits the site configuration and Turnstile loader.

Configure the site key in **Invisible** mode in Cloudflare. The client requests a fresh token on each submission. Worker Siteverify checks the token before accepting a score. Replay verification runs separately.

The [site header template](../site/_headers) allows the two inline scripts by their SHA-256 hashes. Build the HTML and headers together. Changes to either script, including whitespace and site configuration, change the hashes. [Replay links](../worker/replays.js) pass the code in a meta tag and preserve the asset policy. The page allows Turnstile scripts and frames, the Cloudflare Web Analytics script injected at the edge, same-origin API calls, Blob workers for reports and inline styles for the HUD. Use `make test-worker-local` to check the policy on the home page, valid shares and missing shares.

## Online boundary

[worker/index.js](../worker/index.js) routes requests using [wrangler.jsonc](../wrangler.jsonc). Static files are served through `ASSETS`. D1 uses `DB` and the ordered [SQL migrations](../migrations). With `wrangler` on your PATH, `make dev-worker` builds the site, applies the migrations to local D1 and starts the development server. `make test-worker-local` performs the same setup and runs the [integration suite](../tools/workerLocalE2E.mjs) on port 8791. Both use [local bindings](../wrangler.local.jsonc).

| Route | Role |
| --- | --- |
| `/api/daily`, `/api/daily/submit`, `/api/daily/replay/:id` | Daily boards, submissions and public recordings |
| `/api/replays/share`, `/api/replays/:code`, `/r/:code` | Replay uploads, retrieval and HTML with per-replay Open Graph metadata |
| `/api/likes`, `/api/metrics`, `/api/feedback` | Site interactions, aggregate analytics and feedback |
| `/api/internal/pending`, `/api/internal/verify-results` | Authenticated queue used by the [scheduled verifier](../tools/verifyDailyReplays.mjs) |
| `/api/health` | Service readiness |

The [verification workflow](../.github/workflows/verify-daily.yml) is scheduled every 15 minutes. It requests up to four batches of 25 submissions per run and skips verification when `VERIFY_ADMIN_TOKEN` is absent. Never place a verification token in browser code, logs or example URLs. The service can be unavailable during offline play. Test the archive, player and share-code fallback independently of the online API.

Apply D1 migrations through [0012](../migrations/0012_runtime_settings.sql) before updating the Worker and verifier. Each side and engine has its own rankings. All submissions go through rate limits and input checks. Turnstile is configurable. Ordinary daily scores are `listed`. Daily top 10 and potential all-time top 20 runs are `pending` and get a full replay and AI coach comparison. Only verified runs enter the Hall of Fame.

A browser player token has one callsign across dates, sides and engine versions. Migration 0011 keeps the most recently updated name. A new submission can rename the player and release the old name even when the best score stays unchanged. A collision rolls back the write. Boards and arena replay links resolve the current name by player token hash. Separately shared snapshots keep their original attribution.

Verdicts must match the pending row ID, replay hash and active engine. A replay mismatch goes to `review`. The latest disputed replay and reason are saved privately for each entry, and only its owner sees the review notice. Invalid recordings and AI copies are rejected. In both cases the previous verified best is restored when available and newly eligible daily leaders enter the queue.

## Online measurements

Active, completed Fleet matches include counts in `match_end`. The daily `fleet_tactics` row for `brake` records matches, actionable warnings, interrupts and rescued ships in that order. The `cloud` row records matches and Cloud Blackout casts. Minute keys are `fleet:brake:0..3` and `fleet:cloud:0..1`. Count one warning per Snap and one rescue per crewed ship that escaped. Training, AI demos and replays are excluded.

Versioned finishes include the engine, side, input and training flags, escape count and actual rank. The Worker aggregates escape counts and records a six-bit crewed flagship rescue mask for Fleet games. One game can qualify for both rescue achievements. Opening the flight log is a separate UI action. Hacker News referrals use `news.ycombinator.com`. YouTube referrals include `youtube.com`, `youtu.be`, `youtube-nocookie.com` and their subdomains. X referrals include `x.com`, `twitter.com`, `t.co` and their subdomains. Missing referrers remain direct or unknown. URL tags are ignored. Only Other sites can include a coarse domain on first-match home, start and engaged events. The page discards paths, parameters, ports and subdomains (last two labels, three for common country-code suffixes, not a public suffix database). Both ends reject IPs, common private suffixes and keys over 43 characters. The first 32 domains per UTC arrival day share the existing minute and daily rollups, independent of country, device and session records. Omitted domains still count toward Other sites.

While a daily replay is pending, `updated_at` tracks when that replay entered the queue. A lower score does not reset the clock. The health endpoint reports the active verification engine.

[Page timing](../src/core/journey.js) accumulates visible time per page load across menus, training, battles and replays. Hiding or leaving the page saves the current bucket. Each visible interval schedules a checkpoint after one minute, then every five minutes. Restoring the page keeps accumulated visible time and restarts the checkpoint timer. Measurements stop after 24 hours from first visibility. Abrupt termination can lose the last interval. Starting a match moves that page into the played group.

[First match](../src/core/firstMatch.js) groups outcomes by homepage arrival. Only accepted commands count as activation. Completion, completion with input, opening the report and starting again are separate marks. Formal match activity, training and diagnostics use event time. Returns are grouped by the minute of the first observed formal start on this browser. Another formal start on UTC day one or seven qualifies. The aggregate funnel uses no persistent visitor identifier.

[Browser history](../src/core/playerHistory.js) has a separate preference from grouped learning metrics. The website asks in the EU and defaults to automatic linking elsewhere, including unknown regions. The automatic path leaves the saved choice unset and marks each beacon with `automatic`. Only an explicit choice sends `consent: true`. The receiving Worker rejects automatic beacons from EU requests. Turning linking off overrides both defaults. Only the website receives the regional prompt policy. The game Worker requires migration `0014_player_activity.sql` and a dedicated high-entropy `PLAYER_ID_KEY` secret (at least 32 characters). Apply the migration before deploying the scheduled cleanup. Set the secret on the game Worker alone. Without it the page has no linking controls and the endpoint ignores player events.

A separate same-origin beacon carries a random UUID and its creation timestamp. [The Worker](../worker/players.js) derives a keyed hash and stores one visit row and one cumulative row per formal match. Reordered updates cannot overwrite a final result. Elapsed wall time can include pauses. This client-reported data cannot authenticate players. Existing sessions are never backfilled. Eligible subsequent visits reference a seven-day trace. Withdrawal stops that trace and clears the local ID. The dashboard expires summaries at the original ID's 90-day deadline. Hourly cleanup prunes old rows and session references. Rotation, clearing storage and separate browser profiles all break continuity.

[Telemetry](../worker/telemetry.js) accepts individual events and envelopes of up to eight items within 4096 bytes. Both use existing minute and UTC day tables. Only the online build enables client telemetry. DNT and GPC disable it. For QA, set `window.__DROPLET_NO_METRICS__ = true` before initialization.

Visit depth uses anonymous milestones anchored to the homepage load and its first faction. A first valid order in a later match after a passive start is counted separately (`late`). Orders spanning 30 simulation seconds in one match or commands in two matches qualify for `span` unless an active first finish already qualified the visit. `overlap` marks a first active finish after `span`. Count deep visits as active first finishes plus spans minus overlaps. `multi` is the subset with commands in at least two matches. Each milestone fires once per page, including across retries. Training, auto-play and viewing replays do not issue qualifying orders.

For each quality sample with a valid eight-character build tag, the Worker also groups opening and later FPS bands, frame totals and intervals over 34 ms by build, viewport class and actual canvas pixel band. These counters reuse the quality envelope and the existing journey tables. Untagged clients contribute only to the original performance series.

### Daily Arena verification switch

After installing dependencies and signing in to Wrangler, use `make turnstile-status`, `make turnstile-off` or `make turnstile-on` for the configured **production D1** database. These commands only read or set `runtime_settings.turnstile_enabled`. The widget and secret stay provisioned. No rebuild or deployment is needed after the initial rollout. For a development database, use `node tools/turnstile.mjs off --local` after migration if no local widget is configured. The local Worker test uses this setting.

Apply migration 0012 before deploying. It starts enabled and preserves an existing selection. Only the literal value `false` disables verification. With verification enabled, provision the site key, deployment-specific hostname allowlist and Worker secret. A missing secret blocks submissions.

On each submission, the site reads `GET /api/daily/config` without caching and loads the widget only if required. The Worker independently checks D1 on POST. If verification just became required, the client acquires a token and retries once. Pages loaded before this release need a refresh to use the new behavior. The switch does not affect replay verification.

### Battle resolution and performance

Only live matches adapt the battle canvas. Every three seconds of foreground play, sustained rates below 50, 45 or 35 FPS cap the backing scale at 1.5, 1.25 or 1 respectively. Recovery needs at least 18 seconds at 55 FPS or above and climbs one step at a time. The original device scale (at most 2) remains the ceiling. Camera, controls and HUD use CSS pixels. Simulation and replay ticks are unchanged.

Live play accepts up to 100 ms per frame. A stall over 250 ms contributes just 50 ms. After three simulation steps (five in the accelerated Fleet opening), the loop skips further catch-up if the step loop has already taken 12 ms. Only the fractional remainder carries over. Pausing resets the foreground clock. The simulation still advances one 60 Hz step at a time, with the same input ticks and 0.28× slow motion.

When the current window has at least 750 ms below 28 FPS, ordinary ships under 10 CSS pixels can share one directional path per fleet. Hidden preparations use the same shapes until their rings are visible. Heroes, launches and visible targets keep their full detail. Below 20 or 12 FPS, a canvas already at device scale 1 or lower and still covering at least 700,000 pixels can step down to 0.85 or 0.70 respectively. The optical window and minimap still show the current frame.

The Worker splits samples below 20 FPS at 5, 10 and 15 FPS and keeps the original buckets. It groups window averages for simulation loop and Canvas submission time, simulated time divided by foreground time, and time lost to frame limits or tactical slow motion. Compare two builds with the same Chrome version and hardware using `BENCH_HTML=dist/index.html BENCH_CPU=8 node tools/chromePlaytest.mjs`. This samples the first 12 seconds of each side in headless Chrome at 1200 × 750 with software rendering. CPU throttling is a local stress test.

The first window establishes a completion cohort. Later windows report about every 30 seconds, on a scale change or at match exit (minimum one second). The client sends FPS and megapixel buckets, frame counts and intervals over 34 ms. Pauses, hidden tabs and gaps over a second are excluded. Completion is counted in the first sample’s minute and viewport group (mobile up to 680 CSS pixels). No new identifier or raw dimensions are sent.

Local storage remembers a successful drag, dismissal or training completion per faction. Showing a hint alone never suppresses it in later matches. Each event counts once per match in the minute the initial hint appeared. Follow-up Fleet examples do not emit first-drag events. A successful drag is timed from the first hint, excluding the Fleet lock. Taps do not count. Two pans may be intentional.

After a reduction in actual canvas scale, the next complete foreground sampling window reports paired FPS bands for the two adjacent windows (about three seconds each). Pauses, resizes and long gaps discard pending pairs. Each pair counts once at completion. This measures observed changes, which can also reflect scene complexity.

## Verifying changes

- Run `make check` to rebuild the offline HTML and test the source and bundled replays. Run `make build-site` separately to check the online build.
- After engine or UI changes, run `make playtest` in desktop and mobile Chrome viewports. Review [both master recordings](REPLAY_SYSTEM.md#regression-fixtures), both training paths, first-match hints, demonstrations and the Field manual. Compare the seed, result, highlight timing, controls and HUD with the current game. Refresh affected examples and keep older replay fixtures.
