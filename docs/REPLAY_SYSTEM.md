# Recordings, reports and highlights

**English** · [简体中文](REPLAY_SYSTEM.zh-CN.md) · [Game rules](GAME_DESIGN.md)

The portable recording is a sequence of player commands. The battle report and its highlight checkpoints are caches derived from those commands. Export the recording to transfer a match. Another browser can rebuild the report.

## From input to playback

1. [dispatchPlayerAction](../src/core/replay.js) normalizes inputs before executing them. It appends `[world.tick, code, ...args]` only if execution did not return `false`. Coordinates use integer world units.
2. Initialize the same seed, faction and difficulty through [createReplayWorldInstance](../src/core/battleReport.js). Fleet playback restores the starting squad selection.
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

- **Offline** users can export a JSON file, copy a DDR1 code and import it through My battles.
- **Online** sharing posts the replay to [the replay service](../worker/replays.js). A `/r/:code` page carries per-match social preview tags and starts the shared recording. Long `#replay=DDR1:…` links remain readable. A seed challenge starts a playable match rather than replaying the sender’s actions.
- **Daily Arena** verification is separate from opening a shared recording. [The scheduled verifier](../tools/verifyDailyReplays.mjs) replays pending submissions and sends verdicts to the service. A local report is never proof of rank.

## My battles

| Data | Where it lives | Lifetime |
| --- | --- | --- |
| Inputs and scores | localStorage `dd_my_battles_v1` | Up to 24 saved records, newest shown first |
| Master examples | [featuredReplays.js](../src/core/featuredReplays.js) | Two bundled examples after the personal list |
| Derived reports | IndexedDB `dd_battle_reports` → `reports` | Associated with saved recordings and invalidated on identity mismatch |
| Recent reports | In memory | Up to four per page |

[Report storage](../src/core/reportStore.js) checks the seed, side, difficulty, exact tick count and actions as well as the ID. [The loader](../src/core/reportLoader.js) warms recent records and examples during idle time, prioritizes visible rows and shares running jobs with explicit requests. Background reconstruction stops during gameplay or when the page is hidden. If storage is unavailable, an old recording may need rebuilding. Without Worker support only an explicit request runs the simulation on the main thread.

[The report worker](../src/core/reportWorker.js) runs as a module in development. The single-file build uses a Blob created from the serialized bundle function. Keep its dependencies inside that function. The worker can finish without audio, DOM or a live match. Opening Details never awards achievements or resubmits an Arena result.

## Seeking

The theater offers 1×, 2×, 4× and 8× playback. Ordinary backward seeking rebuilds from the seed. Forward seeking consumes commands and simulation steps up to the target tick. The same-seed coach generates new commands live.

[Highlight selection](../src/core/highlights.js) considers first impact, a Silver Dragon burst, peak chain, interception and the last living escape. A clip normally begins seven seconds before the event, adjusted to fit an eleven-second window. [Checkpoints](../src/core/clipCheckpoints.js) sample at 180-tick intervals and keep only relevant lead-ins. They capture ship fields, the spatial grid, RNG state and the input cursor. The player restores a nearby point and advances in interruptible batches. A missing checkpoint takes the slower reconstruction path.

## Regression fixtures

| Seed | Ticks | Destroyed | Living escapes | Over-G escapes | Score |
| --- | ---: | ---: | ---: | ---: | ---: |
| CEIL-01 | 18,935 | 1,999 | 0 | 1 | 17,209 |
| AI-F03 | 16,707 | 1,752 | 248 | 0 | 25,798 |

Run `make check` for source and [packaged replay checks](../tools/bundleTest.mjs). In `make playtest`, verify archived details, the late highlight and return to the list. Leave fixtures untouched for UI or packaging changes.
