# Deterministic War Replay & Playback System

**English** | [简体中文](./REPLAY_SYSTEM.zh-CN.md)

> Applies to **V4.8** (evolved continuously since V2.6) · Core Modules: [`src/core/rng.js`](../src/core/rng.js), [`src/core/world.js`](../src/core/world.js), [`src/core/replay.js`](../src/core/replay.js), [`src/core/featuredReplays.js`](../src/core/featuredReplays.js), [`src/main.js`](../src/main.js), [`tools/recordMasterReplay.mjs`](../tools/recordMasterReplay.mjs)

---

## 1. Core Concept & Architectural Trade-offs

A single ~5-minute battle in **DOOMSDAY: THE DROPLET** simulates **2,000 stellar warships**, a dynamic spatial hash grid, expanding molten debris clouds, EM salvos, Ahead-Four spears, and emergent panic collisions. Enabling local saving, 1-click sharing, and free-camera theater playback inside a zero-backend, single-file frontend offers three possible approaches:

| Approach | Mechanism | 5-Min File Size | Free Zoom / Pan / Scope / Minimap? | CPU / Memory Overhead |
| :--- | :--- | :---: | :---: | :---: |
| Video Recording (`MediaRecorder`) | Encode Canvas frames | `40 – 150 MB` | ❌ Fixed camera only | High |
| Full State Snapshots | Dump 2,000 ship states/frame | `~80 – 200 MB` | ✅ Yes | Very high (GC pressure) |
| **Deterministic Input-Log Replay (Ours)** | **Store seed + quantized player input stream; re-simulate live** | **`2 – 10 KB`** | **✅ 100% free zoom, pan, macro scope, minimap & `1×–8×` speed** | **Minimal (identical to live play)** |

Following the same lockstep input-log architecture pioneered by *Warcraft III* (`.w3g`) and *StarCraft II* (`.SC2Replay`):

> **Core Equation**:
> $$\text{Full 2,000-Ship Battle} = F_{\text{engine}}\big(\text{Seed},\ \text{Side},\ \text{Difficulty},\ \{(\text{tick}_i,\ \text{cmd}_i,\ \text{args}_i)\}_{i=1}^{M}\big)$$

Because $F_{\text{engine}}$ is strictly deterministic, saving just dozens to a few hundred sparse player commands reproduces every single random ship wobble, panic collision, fusion fireball, and Ahead-Four escape **bit-for-bit** on any browser or device.

---

## 2. Architecture & Data Flow

### 2.1 Module Collaboration

```mermaid
flowchart LR
    subgraph Input["Input & Recording"]
        Live["Player Input<br/>(Mouse / Keys / Touch / Minimap)"] --> Dispatch["dispatchPlayerAction()<br/>Sanitize + Execute + Log"]
        Dispatch --> Recorder["ReplayRecorder<br/>[tick, code, ...args]"]
    end

    subgraph Engine["Deterministic 60Hz Kernel"]
        RNG["createSeededRNG(seed)<br/>FNV-1a + mulberry32<br/>logic / fx Stream Isolation"] --> World["BattleWorld (DT = 1/60s)<br/>2,000 Ships + Postman + Enemy AI"]
        Dispatch --> World
        Player["ReplayPlayer<br/>Inject Commands at Exact Tick"] --> World
    end

    subgraph Vault["Storage & Sharing (replay.js)"]
        Recorder -->|Settlement| Finalize["finalizeReplayRecord()"]
        Finalize --> Local["localStorage<br/>dd_my_battles_v1 (Last 24)"]
        Finalize --> Codec["Share Codec<br/>DDR1:Base64URL / .json"]
        Featured["featuredReplays.js<br/>Built-in Masterclasses (CEIL-01 & AI-F03)"] --> UI["My Battles Vault"]
        Local --> UI
        Codec --> UI
        UI -->|Play / Hash URL| Player
    end

    World --> Render["BattleRenderer<br/>Main Viewport + Scope + RTS Minimap"]
```

### 2.2 Record & Playback Sequence

```mermaid
sequenceDiagram
    participant User as Player / Viewer
    participant Main as main.js (60Hz Loop)
    participant Rep as replay.js (Codec/Recorder)
    participant World as world.js (Kernel)

    Note over User,World: Phase 1 — Live Recording
    User->>Main: Drag Box / Press Q · E · Space
    Main->>Rep: dispatchPlayerAction(world, recorder, 'B', x0, y0, x1, y1)
    Rep->>Rep: sanitizeActionArgs() quantizes to integers
    Rep->>World: applyReplayAction() executes immediately
    Rep->>Rep: recorder.actions.push([world.tick, 'B', ...])
    Main->>World: stepWorld(DT = 1/60)
    World-->>Main: Natural Finish (activeCount === 0)
    Main->>Rep: finalizeReplayRecord() -> save to localStorage

    Note over User,World: Phase 2 — Deterministic Playback
    User->>Main: Play / Paste DDR1: Code / Open #replay= URL
    Main->>World: createWorld({ seed, playerSide, difficulty })
    loop Every Frame (1x / 2x / 4x / 8x)
        Main->>Rep: Pop all actions with action.tick <= world.tick
        Rep->>World: applyReplayAction(world, action)
        Main->>World: stepWorld(DT = 1/60)
    end
```

---

## 3. Four Iron Laws of Determinism

1. **Zero `Math.random()` + Dual-Stream PRNG Isolation (`src/core/rng.js`)**:
   - Every seed derives two orthogonal `mulberry32` streams via FNV-1a: `rng.logic` (`baseHash ^ 0x9e3779b9`) for all gameplay/physics/AI rolls and `rng.fx` (`baseHash ^ 0x85ebca6b`) exclusively for visual particles, sparks, and shake.
   - Toggling reduced FX, moving the camera, or fast-forwarding never consumes a single roll from `rng.logic`.
2. **Fixed 60Hz Step Accumulator (`DT = 1/60`)**:
   - Decoupled from 60Hz/120Hz displays; all timers and triggers advance strictly by integer `world.tick` (never `Date.now()` or `performance.now()`).
   - The `0.28×` Tactical Slow-Mo while dragging boxes scales only `accumulator`, preserving bit-exact ticks.
3. **Single Sanitized Command Pipe (`dispatchPlayerAction`)**:
   - All live player inputs pass through `sanitizeActionArgs()` (integer rounding via `Math.round()`) **before** executing live — guaranteeing **live args === stored args === replayed args** with zero floating-point butterfly divergence.
4. **Record Only the Player Side**:
   - `stepWorld(world, updateDropletAI, updateFleetAI)` natively runs the opposing AI on deterministic tick intervals using `world.rng.logic`, so enemy behavior replays identically without recording AI commands.

---

## 4. Schema & Compact Action Protocol

### 4.1 Record Schema (`v: 1`)

```json
{
  "v": 1,
  "id": "featured_ai_master_ceil-01",
  "featured": true,
  "seed": "CEIL-01",
  "playerSide": "droplet",
  "difficulty": "normal",
  "totalTicks": 19140,
  "exactTicks": 19136,
  "summary": {
    "rank": "SSS",
    "score": 17507,
    "destroyed": 1999,
    "escaped": 0,
    "elapsedSec": 319
  },
  "actions": [
    [42, "B", -940, -135, -260, -3],
    [126, "F"],
    [252, "S"]
  ]
}
```

### 4.2 Compact Command Tuples (V4.8 Active + Legacy Compatibility)

| Faction | Code | Args | Kernel Function | Description |
| :---: | :---: | :--- | :--- | :--- |
| Droplet | `'B'` | `x0, y0, x1, y1` (int) | `setDropletKillBox(..., false)` | Right-drag Kill Box |
| Droplet | `'N'` | `x0, y0, x1, y1` (int) | `queueDropletKillBox(...)` | `Shift + Right-Drag` queued next Kill Box |
| Droplet | `'Q'` | `x, y` (int) | `quickInterceptAt(x, y)` | Right-click / minimap surgical intercept |
| Droplet | `'S'` | none | `commandDropletSnapSkill()` | Skill: Apex Snap (`Q`, `30⚡`) |
| Droplet | `'D'` | none | `commandDropletDragonSkill()` | Skill: Silver Dragon (`Space`, `65⚡`) |
| Droplet | `'F'` | none | `commandDropletFlareSkill()` | Skill: Deep-Sea Flare (`E`, `25⚡`) |
| Fleet | `'O'` | `x0, y0, x1, y1` (int) | `setFleetBreakoutBox(..., false)` | Right-drag/click Deep-Sea Breakout Box |
| Fleet | `'H'` | none | `commandFleetFocusPin()` | Skill: EM Brake (`Q`, `30⚡`) |
| Fleet | `'R'` | none | `commandFleetOverpressure()` | Skill: Overpressure (`E`, `35⚡`) |
| Fleet | `'Z'` | none | `commandFleetCloudCage()` | Skill: Kamikaze Cloud (`Space`, `50⚡`) |
| Fleet (Legacy) | `'L'/'C'/'P'/'A'/'I'/'X'/'G'/'U'/'W'/'K'/'V'/'M'/'J'/'Y'` | Legacy args | Compat mapping | Retained for decoding older share codes |

> **Measured Size**: Both built-in V4.8 Masterclass replays combined (`CEIL-01` with `301` actions + `AI-F03` with `100` actions) total just **`12.3 KB`**; typical player matches (`40–120` actions) are **`2–4 KB`**.

---

## 5. Local Vault & Cross-Device Sharing

- **My Battles Vault**: Stored in `localStorage['dd_my_battles_v1']` (abstracted via [`src/core/platform.js`](../src/core/platform.js) for mini-game portability), auto-saving up to **`24` recent matches** alongside pinned built-in Masterclasses.
- **`DDR1:` Share Codec**: `encodeReplayToShareCode()` packs short keys (`s / p / d / k / sm / ac`) into UTF-8 safe **Base64URL** prefixed with `DDR1:`.
  - **HTTP/HTTPS**: Copies a direct `${origin}${pathname}#replay=DDR1:...` link that auto-imports and plays on open.
  - **Local `file://`**: Gracefully copies the raw `DDR1:...` string for pasting into **My Battles → Import**.
  - **`.json` Export / Import**: One-click export/import of `doomsday-replay-<seed>-<rank>.json`.

---

## 6. Theater Playback & Timeline Scrubbing

- **Variable Speed (`1× / 2× / 4× / 8×`)**: Scales `accumulator += rawDt * speed` with `maxSteps = Math.min(16, Math.max(4, speed * 2))`; automatically mutes SFX above `2×` to prevent audio saturation.
- **Instant Timeline Seeking (`seekReplayToTick`)**: Forward seeks step silently from the current tick; backward seeks re-initialize `createWorld()` at `tick = 0` and fast-forward headless without Canvas/FX/Audio. At **`~0.10 ms/tick`**, rewinding 3 minutes (`10,800` ticks) completes in **`~0.35–0.5s`**.
- **Read-Only Spectator Controls**: Full free-camera pan/zoom, optical scope (`V`), RTS minimap (`M`), `◎ Follow Droplet` toggle, live action callouts, and `⚔️ Challenge This Seed`.

---

## 7. Automated Bit-Exact Verification Pipeline

[`tools/recordMasterReplay.mjs`](../tools/recordMasterReplay.mjs) executes a strict dual-run `verifyReplayDeterminism()` gate after recording:
1. Run live via `dispatchPlayerAction()` to natural finish `(origTick, origSummary)`.
2. Rebuild a fresh `BattleWorld` from scratch and feed only `record.actions`.
3. Assert **`tick === exactTicks && destroyed === orig.destroyed && escaped === orig.escaped && score === orig.score && rank === orig.rank`**.

Current V4.8 verified Masterclasses:
- **Droplet `CEIL-01`**: `319s` · `1999/2000` destroyed · **`0` living escapes** · `SSS` (`17,507`) · `301` actions · **`100% BIT-EXACT PASS`**
- **Human Fleet `AI-F03`**: `278s` · **`248` living escapes** · `SSS` (`25,798`) · `100` actions · **`100% BIT-EXACT PASS`**
