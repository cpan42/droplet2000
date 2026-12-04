# Engineering Architecture & Module Guide

**English** | [简体中文](./ARCHITECTURE.zh-CN.md)

> Applies to **V4.8** · Zero External Images / Audio / Runtime Dependencies · Pure Vanilla JS (ES Modules) + HTML5 Canvas 2D + Web Audio API

---

## 1. Module Layout

```text
droplet-vs-human-battleship/
├── src/                           # 18 pure ES modules (runnable directly via any static server)
│   ├── index.html                 # Page shell, HUD, settlement modal, My Battles vault & tutorial overlay
│   ├── style.css                  # Deep-space HUD, responsive layout & mobile safe-area styles
│   ├── main.js                    # Fixed 60Hz loop, unified input state machine, replay & onboarding orchestrator
│   ├── core/
│   │   ├── rng.js                 # FNV-1a + mulberry32 dual-stream PRNG (strict logic / fx isolation)
│   │   ├── spatial.js             # Uniform spatial hash grid (fast 2,000-ship queries, raycasts & collisions)
│   │   ├── names.js               # 35 bilingual canon flagships + procedural three-fleet roster generator
│   │   ├── world.js               # Deterministic simulation kernel (physics, Postman routing, skills & scoring)
│   │   ├── replay.js              # Integer action sanitizer, 24-match vault, DDR1: Base64URL & .json I/O
│   │   ├── featuredReplays.js     # Built-in 100% Bit-Exact AI Masterclass replays (CEIL-01 & AI-F03)
│   │   ├── i18n.js                # Full EN / 中文 dictionary (aligned with The Dark Forest English translation)
│   │   └── platform.js            # Lightweight cross-platform adapter (Web / mobile WebView / mini-game hooks)
│   ├── ai/
│   │   ├── fleetAI.js             # Joint Fleet AI (4-phase awakening, readable waves & 3-lane endgame split)
│   │   ├── dropletAI.js           # Full-kit Droplet AI (all 3 skills, thermal aggro & blind-wander blackout)
│   │   └── masterCoach.js         # Legal-input dual-faction Grandmaster Coach (live seed coaching & subtitles)
│   ├── render/
│   │   ├── camera.js              # 2D camera (zoom, pan, screen shake & 90° portrait coordinate rotation)
│   │   ├── renderer.js            # Main Canvas 2D viewport, optical macro scope, RTS minimap & offscreen sprites
│   │   └── fx.js                  # Fixed-capacity particle ring buffers (nukes, molten trails, crits & callouts)
│   ├── audio/
│   │   └── audio.js               # Procedural Web Audio synth (pentatonic jade chimes, blasts & dynamic BGM)
│   ├── ui/
│   │   ├── shareCard.js           # Vertical star-map trajectory PNG battle-report card renderer
│   │   └── tutorial.js            # 4-tab inline-SVG Illustrated Field Manual + 5-beat Live In-Battle Onboarding
│   └── variants/
│       └── config.js              # Base configuration metadata
├── tools/                         # Zero-dependency Node.js build, test & multi-core balance audit toolchain
│   ├── build.mjs                  # Recursive ES-module bundler producing single-file dist/index.html
│   ├── smokeTest.mjs              # Natural-finish, 2,000-ship conservation & dual-run determinism smoke tests
│   ├── audit800.mjs               # Multi-core worker_threads 800-match (8 profiles × 100 seeds) statistical audit
│   ├── recordMasterReplay.mjs     # Records dual-faction Masterclass replays & verifies 100% bit-exactness
│   ├── ceilingBench.mjs           # Fast 4-tier dual-faction benchmark runner
│   ├── balanceLab.mjs             # Early parameter sensitivity & balance sweep utility
│   └── chromePlaytest.mjs         # Zero-package headless Chrome CDP desktop + iPhone playtest & screenshot check
└── dist/
    └── index.html                 # Self-contained single-file production bundle (~545 KB, double-click ready)
```

---

## 2. Key Architectural Highlights

### 2.1 Fixed 60Hz Deterministic Simulation Kernel
- **Strict Logic / FX RNG Isolation (`src/core/rng.js`)**: Every campaign seed derives two orthogonal `mulberry32` streams (`rng.logic` and `rng.fx`) via FNV-1a. Toggling reduced FX, panning the camera, or scrubbing replays never touches `rng.logic`.
- **Fixed Timestep `DT = 1/60`**: Completely decoupled from 60Hz / 120Hz displays. The `0.28×` Tactical Slow-Mo while dragging boxes scales only the frame `accumulator`, never `DT` — guaranteeing 100% bit-exact replay parity.
- **Unified Sanitized Command Pipe (`dispatchPlayerAction`)**: Live inputs and replay playback share one integer-quantized action tuple format, keeping complete 5-minute 2,000-ship battle logs at **`2–10 KB`**. See [REPLAY_SYSTEM.md](./REPLAY_SYSTEM.md).

### 2.2 High-Throughput 2,000-Ship Rendering & Hybrid Postman Routing
- **Offscreen Procedural Warship Sprites**: At startup, 3 fleet hull designs × 7 ship states (`21` supersampled `160×68` textures with baked hull/engine glow) are rendered once to offscreen canvases, keeping per-frame draw calls ultra-light on both desktop and mobile.
- **Uniform Spatial Hash Grid (`src/core/spatial.js`)**: Powers real-time penetration raycasts, box queries, outer-ring anti-stacking separation, and ship-to-ship panic collisions at only **`~0.11–0.13 ms/tick`** pure simulation time.
- **Hybrid Postman Solver (`buildPostmanRoute`)**: Automatically switches between **boustrophedon S-strip sweeps** for intact columns and **2-Opt crossing-free TSP** for scattered clusters, layered strictly under `P0 Ahead Four → P1 Deep-Sea → P2 Regular → P3 Abandoned Hulks`.

### 2.3 Procedural Web Audio Soundscape & Zero-Dep Single-File Bundler
- **Zero Audio Files**: All sound effects (pentatonic jade-chime kill chains, Droplet halo pulses, distance-attenuated fusion blasts, Ahead-Four shrieks, EM brakes, and crit chords) are synthesized in real time via `OscillatorNode`, `BiquadFilterNode`, noise buffers, and a master compressor.
- **Zero-Dependency Bundler (`tools/build.mjs`)**: Topologically inlines all 18 ES modules, CSS, and HTML using pure Node.js into a single offline-playable `dist/index.html`, then runs self-containment and syntax checks.

---

## 3. Development & Verification Commands

Requires **Node.js ≥ 18** (zero `npm install` needed):

```bash
# 1. Build single-file bundle dist/index.html
node tools/build.mjs

# 2. Run natural-finish, conservation & dual-run determinism smoke tests
node tools/smokeTest.mjs

# 3. Run multi-core 800-match (8 profiles × 100 seeds) balance audit (pass N for seeds/profile)
node tools/audit800.mjs 100

# 4. Re-record and 100% bit-exact verify built-in Masterclass replays
node tools/recordMasterReplay.mjs

# 5. Run headless Chrome desktop + iPhone playtest & screenshot verification (macOS Chrome)
node tools/chromePlaytest.mjs
```
