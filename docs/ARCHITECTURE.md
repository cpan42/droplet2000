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
| Playback and export | [Playback controls](../src/ui/replayControls.js), [replay sharing](../src/ui/replaySharing.js) |
| Daily Arena | [Leaderboard and submission](../src/ui/dailyArena.js), [verification widget](../src/ui/turnstile.js) |
| State transitions, energy, scoring | [world.js](../src/core/world.js), [spatial index](../src/core/spatial.js), [deterministic math](../src/core/detMath.js) |
| Opponents and same-seed demonstrations | [Droplet AI](../src/ai/dropletAI.js), [Fleet AI](../src/ai/fleetAI.js), [coach](../src/ai/masterCoach.js) |
| Rendering and camera | [renderer](../src/render/renderer.js), [camera](../src/render/camera.js), [effects](../src/render/fx.js) |
| Training, manual and pause tips | [training](../src/ui/training.js), [manual](../src/ui/fieldManual.js), [tips](../src/ui/pauseNotes.js) |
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

Screenshots in `docs/` only appear in documentation. The production page permits the Turnstile loader. The offline game has no loader. The site build uses `SITE_ORIGIN` and `TURNSTILE_SITEKEY` for public values.

The [site header template](../site/_headers) allows the two inline scripts by their SHA-256 hashes. Build the HTML and headers together. Changes to either script, including whitespace and site configuration, change the hashes. [Replay links](../worker/replays.js) pass the code in a meta tag and preserve the asset policy. The page allows Turnstile scripts and frames, the Cloudflare Web Analytics script injected at the edge, same-origin API calls, Blob workers for reports and inline styles for the HUD. Use `make test-worker-local` to check the policy on the home page, valid shares and missing shares.

## Online boundary

[worker/index.js](../worker/index.js) routes requests using [wrangler.jsonc](../wrangler.jsonc). Static files are served through `ASSETS`. D1 uses `DB` and the ordered [SQL migrations](../migrations). Use `make dev-worker` with Wrangler for local integration. The local configuration and D1 state are separate from production.

| Route | Role |
| --- | --- |
| `/api/daily`, `/api/daily/submit`, `/api/daily/replay/:id` | Daily boards, submissions and public recordings |
| `/api/replays/share`, `/api/replays/:code`, `/r/:code` | Replay uploads, retrieval and HTML with per-replay Open Graph metadata |
| `/api/likes`, `/api/metrics`, `/api/feedback` | Site interactions, aggregate analytics and feedback |
| `/api/internal/pending`, `/api/internal/verify-results` | Authenticated queue used by the [scheduled verifier](../tools/verifyDailyReplays.mjs) |
| `/api/health` | Service readiness |

The scheduled workflow runs every 15 minutes and skips verification when its admin secret is absent. Never place a verification token in browser code, logs or example URLs. The service can be unavailable during offline play. Test the archive, player and share-code fallback independently of the online API.

Apply [migration 0009](../migrations/0009_verified_bests.sql) to D1 before updating the Worker and verifier. The daily board shows provisional improvements. The Hall of Fame uses `daily_verified` to keep the previous verified replay available. Verdicts must match the row ID, replay hash, active engine and pending status. Jobs missing a hash leave the run for the next pass. Approval retires the prior run and rejection restores it.

## Online measurements

Active, completed Fleet matches include counts in `match_end`. The daily `fleet_tactics` row for `brake` records matches, actionable warnings, interrupts and rescued ships in that order. The `cloud` row records matches and Cloud Blackout casts. Minute keys are `fleet:brake:0..3` and `fleet:cloud:0..1`. Count one warning per Snap and one rescue per crewed ship that escaped. Training, AI demos and replays are excluded.

[Page timing](../src/core/journey.js) accumulates visible time per page load across menus, training, battles and replays. A visibility change or page exit saves the current bucket. A checkpoint runs after one visible minute and every five minutes thereafter. Restoring a page resumes its clock. Measurements stop after 24 hours from first visibility. Abrupt termination can lose the last interval. Starting a match moves that page into the played group.

[First match](../src/core/firstMatch.js) groups outcomes by homepage arrival. Only accepted commands count as activation. Completion, completion with input, opening the report and starting again are separate marks. Formal match activity, training and diagnostics use event time. Returns are grouped by the minute of the first observed formal start on this browser. Another formal start on UTC day one or seven qualifies. No persistent visitor identifier is used.

[Telemetry](../worker/telemetry.js) accepts individual events and envelopes of up to eight items within 4096 bytes. Both use existing minute and UTC day tables. Only the online build enables client telemetry. DNT and GPC disable it. For QA, set `window.__DROPLET_NO_METRICS__ = true` before initialization. Run `make check` and verify both build targets after changes.
