# DOOMSDAY: THE DROPLET (《末日之战：水滴》)

**English** | [简体中文](./README.zh-CN.md)

> **1 Invincible Strong-Interaction Probe vs. 2,000 Human Stellar-Class Warships**  
> A **zero-external-asset, zero-dependency, single-file** asymmetric space tactics game inspired by the Doomsday Battle in Cixin Liu's ***The Dark Forest*** (*Remembrance of Earth's Past*, Book II).

---

## Highlights

- **100% Self-Contained & Zero External Assets**: Zero external images, audio files, fonts, or third-party runtime libraries. Built purely with Vanilla JavaScript ES Modules, HTML5 Canvas 2D procedural warship sprites/FX, and a Web Audio API pentatonic jade-chime synthesizer. Compiles into a single offline-playable [`dist/index.html`](./dist/index.html) (~545 KB) — double-click to play locally or drop straight onto GitHub Pages.
- **Asymmetric Dual-Faction Mirror Gameplay (One Deterministic Engine, Two Seats)**:
  - **💧 Play as The Droplet (Postman Hunter)**: Right-drag Kill Boxes and watch The Droplet carve optimal Postman routes (S-strip skewers for intact columns / 2-Opt TSP for scattered clusters). Combine **`Q` Apex Snap**, **`E` Deep-Sea Flare**, **`Space` Silver Dragon**, and manual crit surges to chase the canon ceiling (**≤2 escaped ships = SSS**).
  - **🛡️ Command the Human Joint Fleet (Desperate Breakout)**: Endure the opening **15-second Canon Hubris Lock** (The Droplet is invisible while Queue 1 burns), then unleash the exact same Right-Drag gesture to draw **Deep-Sea Breakout Boxes** (compact **S** boxes stay stealthy & fast; wide **B/C** boxes spike thermal aggro to lure The Droplet as decoys; launching a manual box refunds **`+6⚡`**). Master **`Q` EM Brake**, **`E` Overpressure**, **`Space` Kamikaze Cloud** (8 warships ignite 120G Ahead Four to shatter Droplet's lock & trap it in 4.5s blind wander), and the **`<18%` Last-Stand Overdrive** climax to rewrite humanity's fate.
- **2,000 Warships Across Three Stellar Fleets + RTS Multi-View HUD**: Asian Fleet (`800` · pale brass), North American Fleet (`650` · slate blue), and European Fleet (`550` · sage), complete with a **synchronized optical macro scope (`V`)**, **Warcraft-style RTS tactical minimap (`M`)**, automatic **`0.28×` Tactical Slow-Mo** while dragging boxes, an **immersive 5-beat Live In-Battle Onboarding**, and a **five-tab Illustrated Field Manual with a searchable 60-term glossary and 40 tactical tips per side**.
- **60Hz Deterministic War Replays, AI Masterclasses & Shareable Star-Map Cards**: Full 2,000-ship battles compress into **`2–10 KB`** input logs supporting `1×–8×` playback, `<0.5s` timeline scrubbing, `DDR1:` share codes/URLs, two built-in **100% Bit-Exact AI Masterclass replays** (Droplet `0` escapes / Fleet `248` escapes), live **"Watch AI Play Your Exact Seed"** coaching, and vertical PNG trajectory battle reports.
- **Bilingual (`EN / 中文`) & Mobile-First Portrait Adaptation**: Instant in-game language switching (using official *The Dark Forest* English terminology) and automatic `90°` world rotation on iOS/Android portrait screens with one-finger box-drag controls.

---

## Quick Start

### Option 1: Play Immediately (Zero Setup)
Download and open [`dist/index.html`](./dist/index.html) directly in any modern browser.

### Option 2: Local Development & Verification (Node.js ≥ 18, Zero `npm install`)

```bash
# 1. Serve the repository locally to run modular src/ directly
npx serve .
# Open http://localhost:3000/src/index.html

# 2. Rebuild the self-contained single-file bundle dist/index.html
node tools/build.mjs

# 3. Run full-difficulty natural-finish & determinism smoke tests
node tools/smokeTest.mjs

# 4. Run multi-core 800-match (8 profiles × 100 seeds) statistical balance audit
node tools/audit800.mjs 100
```

---

## Controls (Unified Across Both Factions)

Desktop mouse & keyboard bindings are **100% identical** on both sides:

| Input | The Droplet | Human Joint Fleet |
| :--- | :--- | :--- |
| **Right-Drag** | Draw rectangular **Kill Box** (auto `0.28×` slow-mo) | Draw **Deep-Sea Breakout Box** (auto `0.28×` slow-mo; big box lures, compact S-box steals escapes) |
| **Right-Click** | Instant surgical intercept box | Instant compact **S-grade** Breakout Box |
| **`Shift` + Right-Drag** | Queue next Kill Box for seamless handoff | — |
| **Left-Drag / Middle / Arrows** | Pan battlefield freely | Pan battlefield freely |
| **Scroll Wheel** | Smooth zoom in / out | Smooth zoom in / out |
| **`Q` Skill** | **Apex Snap** (`30⚡` · `+20⚡` Spear-Cut refund) | **EM Brake** (`30⚡` · sharp speed brake on Droplet) |
| **`E` Skill** | **Deep-Sea Flare** (`25⚡` · map-wide reveal & stall) | **Overpressure** (`35⚡` · cleanse Flare & `+28%` surge) |
| **`Space` Ultimate** | **Silver Dragon** (`65⚡` · chain blasts & cloud firestorms) | **Kamikaze Cloud** (`50⚡` · 8-ship Ahead-Four charge, `4.5s` blind wander) |
| **`V` / `M` / `R` / `Esc`** | Toggle Scope / Minimap / Restart / Pause or Skip Tutorial | Toggle Scope / Minimap / Restart / Pause or Skip Tutorial |

---

## Repository Structure

```text
├── src/                    # 18 pure Vanilla JS + Canvas 2D + Web Audio ES modules
│   ├── core/               # 60Hz deterministic engine, dual-stream RNG, spatial hash, replay codec, i18n
│   ├── ai/                 # Joint Fleet AI, full-kit Droplet AI & dual-faction Master Coach
│   ├── render/             # Main viewport, offscreen warship sprites, optical scope, RTS minimap & FX pool
│   ├── audio/              # Procedural Web Audio pentatonic jade-chime & space synth
│   └── ui/                 # Vertical star-map PNG share cards, inline-SVG manual & live onboarding
├── tools/                  # Zero-dependency Node.js bundler, smoke test, 800-match audit & replay verifier
├── docs/                   # Bilingual (EN & 中文) Game Design, Architecture & Replay System specs
└── dist/
    └── index.html          # Self-contained single-file production bundle (ready to play / deploy)
```

---

## Documentation

| Topic | English | 简体中文 |
| :--- | :--- | :--- |
| **Game Design & Balance Spec (V4.8)** | [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) | [docs/GAME_DESIGN.zh-CN.md](./docs/GAME_DESIGN.zh-CN.md) |
| **Engineering Architecture & Modules** | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | [docs/ARCHITECTURE.zh-CN.md](./docs/ARCHITECTURE.zh-CN.md) |
| **Deterministic War Replay System** | [docs/REPLAY_SYSTEM.md](./docs/REPLAY_SYSTEM.md) | [docs/REPLAY_SYSTEM.zh-CN.md](./docs/REPLAY_SYSTEM.zh-CN.md) |

---

## Privacy & Telemetry

- **Offline standalone bundle (`dist/index.html`)**: 100% network-free — makes **zero** HTTP requests and sets zero cookies.
- The online site uses first-party, cookie-free aggregate analytics and honors browser **Do Not Track (DNT)** and **Global Privacy Control (GPC)** signals.
- **About → Feedback** lets you send up to 300 characters to the site administrators. The site saves your message, submission time, a random submission ID for retries and an optional email address for replies. Feedback and contact details stay separate from analytics.

## Disclaimer

- This is a non-commercial, open-source sci-fi fan tribute inspired by Cixin Liu's ***The Dark Forest***. All original novel IP and trademarks belong to their respective copyright holders.
- The game includes short quotations from *The Dark Forest* and English renderings prepared for the game. All visuals and audio are generated procedurally.
