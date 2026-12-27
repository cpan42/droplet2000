# Recordings, reports and highlights

**English** · [简体中文](REPLAY_SYSTEM.zh-CN.md) · [Game rules](GAME_DESIGN.md)

The portable recording is a sequence of player commands. The battle report and its highlight checkpoints are caches derived from those commands. Export the recording to transfer a match. Another browser can rebuild the report.

## From input to playback

1. [dispatchPlayerAction](../src/core/replay.js) normalizes inputs before executing them. It appends `[world.tick, code, ...args]` only if execution did not return `false`. Coordinates use integer world units.
2. Restore the recorded engine version, seed, faction and difficulty through [createReplayWorldInstance](../src/core/battleReport.js). Fleet playback restores the starting squad selection.
3. Apply all commands due at a tick in their original order **before** advancing the simulation. Recompute the opposing AI. Keep the [logic and effects random streams](../src/core/rng.js) separate. Use [deterministic math](../src/core/detMath.js) for simulation operations that need it.
4. At the end, compare the computed result with the stored summary. Changing frame rate, camera, visual effects or UI language must never change a battle outcome.

| Side | Code | Arguments | Meaning |
| --- | --- | --- | --- |
| Droplet | `B` / `N` | x0, y0, x1, y1 | Replace / queue box |
| Droplet | `Q` | x, y | Quick intercept |
| Droplet | `S` / `F` / `D` | None | Apex Snap / Deep-Sea Flare / Silver Dragon |
| Fleet | `O` | x0, y0, x1, y1 | Breakout box |
| Fleet | `H` / `R` / `Z` | None | EM Brake / Overpressure / Cloud Blackout |

Wire codes are independent of key bindings. For example, pressing Q as the Droplet records `S`. Retain legacy dispatch cases including `T`, `X` and `Y` for old recordings. Update both the sanitizer and dispatcher for new commands, then check the server validator.

## Formats and sharing

A v1 record holds an ID, creation time, localized titles and notes, seed, player side, difficulty, duration, summary and action array. Prefer `exactTicks` over `totalTicks`. The `DDR1:` string contains Base64URL-encoded UTF-8 JSON. Its short keys include `s` for seed, `p` for side, `d` for difficulty, `k` for ticks, `sm` for summary and `ac` for actions. Preserve the distinction between zero and an absent legacy field. Older files may omit `overGEscaped`.

The recording’s `engineVer` (`ev` in DDR1) selects the flagship layout. V5.0 and V5.1 use the original fixed slots. V5.2 and later derive a separate random stream from the normalized seed. Playback, report reconstruction and the same-seed coach preserve the original layout. The arena verifies only current-engine recordings.

Fleet replays through V5.2 retain the original 4.5/5.5 s cloud and impact extensions. Since V5.3 a fixed 4/5 s timer starts at first impact.

The Fleet Q command kept its `H` code when precision braking arrived in V5.4. From that version onward, playback reconstructs the interrupt window of up to 0.7 s from relative motion. Only a confirmed crewed escape can produce a Clutch Rescue highlight. Fleet Q in V5.3 and earlier recordings retains its critical-hit requirement.

Since V5.1, Droplet recordings set `summary.scoreVersion = 2`. [Report reconstruction](../src/core/battleReport.js) defaults a missing score version to 1. It checks rank, score, destroyed ships, crewed escapes, over-G escapes and total distance when present in the saved summary.

HUD reads and unsuccessful commands leave the simulation unchanged. Recovered V5.6 Fleet recordings can use the legacy four-tick refresh marker (`hud4`). The arena rejects submissions with this marker.

- **Offline** users can export a JSON file, copy a DDR1 code and import it through My battles.
- **Snapshots and daily bests**. Reports, playback and the archive share recordings deduplicated by the full DDR1 payload in `shared_replays`. Arena links follow the daily best. Legacy links cannot recover recordings already overwritten on the board.
- **Online** sharing posts the replay to [the replay service](../worker/replays.js). A `/r/:code` page carries per-match social preview tags and starts the shared recording. Long `#replay=DDR1:…` links remain readable. A seed challenge starts a playable match rather than replaying the sender’s actions.
- **Daily Arena** lists accepted scores immediately. The daily top 10 and potential all-time top 20 enter the [verification queue](ARCHITECTURE.md#online-boundary). Only verified scores qualify for the all-time board.

[The scheduled verifier](../tools/verifyDailyReplays.mjs) replays queued runs with the current rules. It checks rank, score, all three ship counts and their sum, average distance per kill, elapsed seconds and the exact tick count. Opening a shared recording or rebuilding a local report does not certify a score.

## My battles

| Data | Where it lives | Lifetime |
| --- | --- | --- |
| Inputs and scores | localStorage `dd_my_battles_v1` | Up to 24 saved records, newest shown first |
| Master examples | [featuredReplays.js](../src/core/featuredReplays.js) | Two bundled examples after the personal list |
| Derived reports | IndexedDB `dd_battle_reports` → `reports` | Associated with saved recordings and invalidated on identity mismatch |
| Recent reports | In memory | Up to four per page |

[Report storage](../src/core/reportStore.js) checks the seed, side, difficulty, exact tick count and actions as well as the ID. For V5.2–V5.8, the key also includes the engine version. For score versions above 1, it includes the score version and score. [The loader](../src/core/reportLoader.js) warms recent records and examples during idle time, prioritizes visible rows and shares running jobs with explicit requests. Background reconstruction stops during gameplay or when the page is hidden. Recordings from V5.0 onward support reconstruction. For imports with a missing or unsupported engine version, Details requires an existing cached report. Without Worker support only an explicit request runs the simulation on the main thread.

[The report worker](../src/core/reportWorker.js) runs as a module in development. The single-file build uses a Blob created from the serialized bundle function. Keep its dependencies inside that function. The worker can finish without audio, DOM or a live match. Opening Details never awards achievements or resubmits an Arena result.

## Seeking

The theater offers 1×, 2×, 4× and 8× playback. Ordinary backward seeking rebuilds from the seed. Forward seeking consumes commands and simulation steps up to the target tick. The same-seed coach generates new commands live.

[Highlights](../src/core/highlights.js) are selected for the player’s side. Each report keeps up to five distinct event ticks and presents them in chronological order.

- **Droplet** candidates in priority order are the last direct hit on a crewed flagship, the strongest one-second Silver Dragon burst (at least five kills), peak chain, farthest interception, last direct hit on a crewed ship and first direct hit.
- **Fleet** preserves the first and last crewed escapes. The other candidates include a Clutch Rescue, the closest escape within 120 km of the Droplet, Cloud Blackout impact, the largest group of at least five escapes in ten seconds, the first flagship escape, the third escape and EM Brake. With no crewed escapes, the report includes the final transmission.

Both [debriefs](../src/ui/debrief.js) and downloaded PNGs use the [same chart renderer](../src/render/reportChart.js). The hunt chart plots recorded turns, impacts and exits. Its three-second animation starts once the report is opaque and the chart center is on screen. Reduced motion shows the completed chart immediately. Snapshots stop at the selected tick. Flagship replays follow the ship ID, resolved for older reports by matching unique ship names to the original seeded formation.

The [Fleet chart and roster](../src/core/fleetReport.js) exclude empty hulls. Lights show exit bearings with staggered radii to separate nearby ships. Players can search either language, filter by fleet and follow individual ships in replay. The loader removes obsolete escape clips from cached Droplet highlights. Older Fleet reports display recorded exits immediately. A background reconstruction fills in flagship losses and command highlights while preserving the original career and daily context.

Clips normally start seven seconds before the event, adjusted to fit an eleven-second window. Playback slows to 0.4× from 0.7 s before the event to 0.5 s after it. [Checkpoints](../src/core/clipCheckpoints.js) sample every 180 ticks and retain relevant lead-ins, including ship fields, spatial grid, RNG state and input cursor. Fleet reports retain up to eight additional sparse checkpoints for individual ships. Hunt reports reuse samples preceding the six flagship events. The player restores a nearby point and advances in interruptible batches. Missing checkpoints fall back to slower reconstruction.

## Regression fixtures

Both V5.8 examples face the standard AI. In the Droplet replay two ships start preparing at 12 seconds and a flank follows at 50 seconds. The Droplet destroys all 2,000 ships. The Fleet example reuses 99 curated commands on the current engine. Bronze Age escapes at 00:53 and Quantum at 00:54. The live coach makes its own decisions. Watching a replay grants no achievements. Recordings through V5.7 retain their original pursuit and breakout rules.

| Seed | Ticks | Destroyed | Living escapes | Over-G escapes | Score |
| --- | ---: | ---: | ---: | ---: | ---: |
| AUD-015 | 14,153 | 2,000 | 0 | 0 | 21,042 |
| AUD-218 | 12,988 | 1,789 | 210 | 1 | 22,249 |

To refresh the examples, check the two seeds in [the recorder](../tools/recordMasterReplay.mjs) first. Running `node tools/recordMasterReplay.mjs` records and verifies both matches, then overwrites `src/core/featuredReplays.js`. Review the actions, outcomes and highlights before committing.

Run `make check` for source and [packaged replay checks](../tools/bundleTest.mjs). In `make playtest`, verify archived details, the late highlight and return to the list. Keep the historical V5.0–V5.7 fixtures when refreshing the two playable examples.
