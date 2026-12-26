.PHONY: build build-site build-itch itch play dev test test-update check playtest help turnstile-on turnstile-off turnstile-status

PORT ?= 8080

## Build single-file offline bundle (dist/index.html)
build:
	node tools/build.mjs

## Build Cloudflare Workers production site directory (site-dist/)
build-site:
	node tools/build.mjs --site

## Package the standalone itch.io browser game with index.html at the ZIP root
itch: build-itch
build-itch:
	node tools/build.mjs --itch
	python3 tools/packageItch.py

## Build and open dist/index.html in browser
play: build
	@if command -v open >/dev/null 2>&1; then \
		open dist/index.html; \
	elif command -v xdg-open >/dev/null 2>&1; then \
		xdg-open dist/index.html; \
	else \
		echo "Built dist/index.html — open it in your browser."; \
	fi

## Serve src/ locally for live ES module development (default PORT=8080)
dev:
	python3 -m http.server $(PORT) --directory src

## Run full deterministic smoke + balance/replay/UI/worker regression guard
test:
	node tools/contentTest.mjs
	node tools/smokeTest.mjs
	node tools/regressionTest.mjs
	node tools/frameQualityTest.mjs
	node tools/firstGuideTest.mjs
	node tools/opticalActionTest.mjs
	node tools/brakeTest.mjs
	node tools/fleetTacticsTest.mjs
	node tools/workerTest.mjs
	node tools/siteLikesTest.mjs
	node tools/siteLikeUiTest.mjs
	node tools/acquisitionTest.mjs
	node tools/commandDepthTest.mjs
	node tools/playHistoryTest.mjs
	node tools/playerHistoryTest.mjs
	node tools/timelineTest.mjs
	node tools/careerTest.mjs
	node tools/fleetReportTest.mjs
	node tools/arenaTest.mjs
	node tools/dailySubmitTest.mjs
	node tools/audioTest.mjs

## Change only the production Daily Arena verification flag
turnstile-on turnstile-off turnstile-status:
	node tools/turnstile.mjs $(patsubst turnstile-%,%,$@) --remote

## Apply local D1 migrations and run real Wrangler local E2E test
test-worker-local: build-site
	CI=1 wrangler d1 migrations apply droplet2000-db --local --config wrangler.local.jsonc
	node tools/turnstile.mjs off --local
	node tools/workerLocalE2E.mjs

## Run local Cloudflare Worker + D1 dev server on port 8787
dev-worker: build-site
	CI=1 wrangler d1 migrations apply droplet2000-db --local --config wrangler.local.jsonc
	wrangler dev --local --config wrangler.local.jsonc

## Explicitly refresh balance baseline ONLY after intentional balance tuning
test-update:
	UPDATE_BASELINE=1 node tools/regressionTest.mjs

## Build bundle and run full regression test suite
check: build build-itch test
	node tools/bundleTest.mjs
	node tools/bundleTest.mjs --itch

## Run headless Chrome playtest & visual verification
playtest: build build-itch
	node tools/chromePlaytest.mjs

## Show available targets
help:
	@echo "Available targets:"
	@echo "  make build        Build single-file dist/index.html"
	@echo "  make build-site   Build Cloudflare Workers production site (site-dist/)"
	@echo "  make build-itch   Build itch-dist/index.html and droplet2000-itch.zip (alias: make itch)"
	@echo "  make play         Build and open dist/index.html in browser"
	@echo "  make dev          Serve src/ via HTTP (PORT=$(PORT))"
	@echo "  make test         Run smoke + balance/replay/UI regression guard"
	@echo "  make test-update  Update tools/balance-baseline.json (intentional balance changes only)"
	@echo "  make check        Build dist/index.html and run full test suite"
	@echo "  make turnstile-status / turnstile-on / turnstile-off   Read or set production Daily Arena verification"
	@echo "  make playtest     Build and run headless Chrome playtest"
