# Contributing to Droplet 2000

[English overview](README.md) · [中文介绍](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.md)

## Set up a branch

Start from the latest `main` and use a dedicated branch for each pull request. Use a recent Node.js 22 release (22.13 or later), npm, Make and Python 3. Chrome is needed for the interactive checks.

```sh
npm ci
make dev
```

Open http://localhost:8080/ to work on the ES modules in `src/`. Reload after editing. For another port use `make dev PORT=8081`. The game runs without third-party scripts or external assets. esbuild is a build dependency.

To preview the Twin Lights flight log, open http://127.0.0.1:8080/?preview=twin-lights with `make dev` running. This loopback-only shortcut leaves achievements untouched. Refresh to restart the scene.

## Test your change

```sh
make check
make build-site
make playtest
git diff --check
git status --short
```

- `make check` regenerates `dist/index.html` and tests the source, content and packaged replay worker. Commit the regenerated file when it changes. Keep `site-dist/` out of Git.
- `make build-site` also checks the online build against the size budgets.
- `make playtest` exercises the packaged game in desktop and mobile viewports. Set `CHROME_BIN` to your Chrome executable if needed. For UI changes, also check both languages and include screenshots when useful.
- For service changes, install the Wrangler CLI separately. Use `make dev-worker` for the local Worker and D1 database, or `make test-worker-local` for the integration suite. Keep local secrets in an untracked `.dev.vars` or `.env` file. Use your own D1 binding for a separate deployment. Never include credentials or player records in commits, screenshots or test logs.

## Preserve replay compatibility

Read the [rules](docs/GAME_DESIGN.md) and [replay contract](docs/REPLAY_SYSTEM.md) before changing simulation code. Check both sides. Investigate any changed result before considering a baseline update. Reserve `make test-update` for intentional balance changes and include the old and new results and the reason in the pull request.

## Review master replays and training

For engine or UI changes, check both factions’ master replays and practical training. Check first-match guidance, the tactical manual, demonstration targets, HUD cues and completion conditions. Report which examples and lessons needed updates and how you verified them.

When a recording falls behind the current engine or stops demonstrating its intended tactic, run `node tools/recordMasterReplay.mjs`. Select new seeds if needed. Verify the outcomes, highlights and seeking in both languages. Update affected training sequences and the bilingual replay tables. Preserve the archived compatibility fixtures.

## Open a pull request

Write the title and description in English. Explain the player impact, how you verified it and any remaining risks. Keep bilingual guides in sync. Wait for CI to pass before merging.
