# DOOMSDAY: THE DROPLET — Game Design & Balance Spec (V4.8)

**English** | [简体中文](./GAME_DESIGN.zh-CN.md)

> Authoritative gameplay specification for **V4.8**, covering asymmetric faction rules, unified controls, Three Stellar Fleets composition, core mechanics, AI behavior, scoring formulas, and 800-match statistical balance benchmarks.

---

## 1. Core Identity & Match Framework

- **Setting**: Adapted from the Doomsday Battle in Cixin Liu's ***The Dark Forest*** — **1 invincible Strong-Interaction Probe ("The Droplet")** vs. **2,000 human stellar-class warships**.
- **Single Standard Ruleset**: No difficulty sliders. Every player competes under identical physics and AI rules, enabling fair seed challenges, replays, and score comparisons.
- **Asymmetric Dual-Faction Mirror**:
  - **The Droplet (Postman Hunter)**: Right-drag rectangular Kill Boxes + automatic optimal Postman routing inside each box + 3 shared-energy skills. Objective: annihilate the fleet in the shortest distance and time while sealing Ahead-Four escapes.
  - **Human Joint Fleet (Desperate Breakout)**: Endure the opening **15-second Canon Hubris Lock** (The Droplet is completely invisible while the rectangular parade array burns) → unlock full command as the fleet fans out across the **360° outer ring** + identical Right-Drag **Deep-Sea Breakout Boxes** (3 slots normally / 4 in Last-Stand; auto-launches into Ahead Four; big boxes lure Droplet via thermal aggro while compact boxes stay stealthy) + **shared Command Power (`0–100⚡`) and 3 zero-overlap skills**. Objective: surpass canon history (only 2 surviving ships).
- **Natural Finish**: No hard 5-minute cutoff. A match ends naturally once all **2,000 warships** are resolved (`destroyed + livingEscaped + overGEscaped === 2,000`, with a 15-minute safety ceiling).

---

## 2. Battlefield Scale & Three Stellar Fleets

- **Space Perimeter**: Escape ring radius `escapeRadius = 3600 u` (`1 u = 1 km`). Only ships at **120G Ahead Four** can pierce the dashed ring into deep space; standard-drive ships orbit tangentially in staggered outer-ring layers (`r ∈ [2860, 3300]`) with anti-stacking separation forces.
- **360° Seeded Entry**: Each 6-character campaign seed randomizes The Droplet's entry angle from the *Mantis* probe and aligns the initial Kill Box accordingly.
- **2,000-Ship Three-Fleet Composition** (`100 × 20` matrix, `40` squads of `50` ships; unified silhouettes & colors across Main Viewport, Optical Scope, and RTS Minimap):

| Fleet | Ships (Share) | Sector | Procedural Hard-Sci-Fi Hull (`160×68`) | Primary Accent |
| :--- | :---: | :--- | :--- | :--- |
| **Asian Fleet** | **800** (40.0%) | Left 16 squads | Twin-Prong Railgun Battlecruiser | Warm Titanium + Amber Gold `#f6bd60` |
| **North American Fleet** | **650** (32.5%) | Center 13 squads | Needle-Tip Heavy Star Destroyer | Cold Forged Steel + Ice Blue `#62c4ff` |
| **European Fleet** | **550** (27.5%) | Right 11 squads | Swept-Wing Trimaran Fast Cruiser | Platinum Cyan + Emerald Teal `#48ebb8` |

---

## 3. Unified Dual-Faction Controls

### 3.1 Desktop PC (100% Unified Mouse & Keyboard)
- **Right-Drag**: Draws a **Kill Box** (Droplet) or **Deep-Sea Breakout Box** (Fleet) — smoothly enters **`0.28×` Tactical Slow-Mo** while aiming (scales only the frame accumulator; preserves bit-exact 60Hz determinism), snapping back to `1.0×` on release.
- **Right-Click**: Instant surgical intercept box (Droplet) or compact **S-grade** Breakout Box (Fleet).
- **`Shift + Right-Drag` (Droplet)**: Queues 1 next Kill Box (violet-cyan dashed preview + handoff vector) for seamless transition when the active box clears.
- **Left-Drag / Middle-Drag / Arrow Keys (`↑↓←→`)**: Pan the battlefield freely; **Scroll Wheel**: Smooth zoom.
- **Hotkeys**: `Q` / `E` / `Space` (Faction skills), `V` (Toggle Optical Scope `Synced Zoom / 2× Macro`), `M` (Toggle RTS Minimap), `R` (Instant new-seed restart), `Esc` (Pause / Skip Onboarding / Close modal).

### 3.2 Warcraft-Style RTS Tactical Minimap
- Displays the 3,600 km escape ring, all three fleets, blinking Deep-Sea ships, crimson Ahead-Four spears, active/queued boxes, Droplet trail (respecting the 15s Hubris fog on Fleet side), and the live white viewport frame.
- **Left-Click / Drag**: Jump or pan the main camera; **Right-Click**: Surgical intercept (Droplet) or instant compact Breakout Box (Fleet).

### 3.3 Mobile Touch Adaptation
- Portrait screens automatically rotate the battlefield `90°` with notch/Dynamic Island safe areas. Both factions share **one-finger box-drag (auto slow-mo) / tap quick-box + two-finger pinch-zoom & pan + 3 large bottom skill buttons**.

---

## 4. The Droplet Mechanics & Skills

### 4.1 Speed Tiers & Hybrid Postman Router (`buildPostmanRoute`)
- **Three Base Speed Tiers**: `[305, 490, 810] u/s` (scaling at `0s / 65s / 165s` or `≥72%` attrition), with `2.00×` cross-box transit boost.
- **Phase-4 Endgame Sweep Acceleration**: Above `72%` resolved ratio, smoothly scales up to `2.20×` in-box and `3.00×` transit boost (capped at `2700 u/s`).
- **Four-Tier Target Priority**: **`P0` Ahead Four (living ships before Over-G dead ships) → `P1` Deep-Sea (Yellow ignition countdown → Blue prep) → `P2` Active Formation** (boustrophedon S-sweep for intact columns / 2-Opt crossing-free TSP for scattered clusters) → **`P3` Abandoned Hulks**.
- **Kill Box Efficiency Grading**:

| Grade | Criteria | In-Box Speed | Clear Refund (≥8 ships) |
| :---: | :--- | :---: | :---: |
| **S (Strip Skewer)** | Aspect ≥ 3.0, short side ≤ 230, ships ≥ 12, density ≥ 2.0 | **`1.30×`** | **`+14⚡`** |
| **S (Surgical Cut)** | Area ≤ 210,000 (with Deep-Sea/Ahead-Four or density ≥ 1.1) or compact dense box | **`1.24×`** | **`+14⚡`** |
| **A (Efficient Postman)** | Density ≥ 2.0 and area ≤ 780,000 | **`1.12×`** | **`+6⚡`** |
| **B (Standard Sweep)** | Density ≥ 0.9 and area ≤ 1,450,000 | **`1.00×`** | `0` |
| **C (Wide Sweep)** | Remaining loose/wide boxes (gentle floor) | **`0.90×`** | `0` |
| **Auto-Sweep Box** | Auto-generated nearby when idle | **`0.78×`** | `0` |

### 4.2 Shared Propulsion Energy (`0–100⚡`) & 3 Core Skills
- Starts at `55⚡`, passive regen `2.8⚡/s`; active refunds: S-box clear **`+14⚡`**, A-box clear **`+6⚡`**, Deep-Sea kill **`+3⚡/ship`**, Ahead-Four Spear Cut **`+20⚡`**.
- **`Q` Apex Snap (`30⚡`)**: Instant **`2300 u/s`** straight-line silver spear into your Kill Box or the most urgent Ahead-Four / Deep-Sea ship (net **`10⚡`** after `+20⚡` Spear-Cut refund).
- **`E` Deep-Sea Flare (`25⚡`, `5.2s` duration, `15.5s` CD)**: Reveals every Deep-Sea ship map-wide with exact countdowns, rolls back prep **`-20%`**, stalls them for **`2.6s`** (`14s` per-ship immunity), and cleanses EM slow.
- **`Space` Silver Dragon (`65⚡`, `4.6s` duration, `8.5s` CD)**: Unstoppable overdrive (immune to EM slow, `1.18×` speed, `64u` fuel-core chain blasts up to 3 ships) and ignites molten debris clouds into blazing firestorms.
- **3 Manual Crit Surges** (never triggered by auto-boxes; slow-immune while active): Box-Clear Resonance (`+50% · 3.0s`), Clutch Ahead-Four Pursuit (`+100% · 2.2s`), and 35-Chain Fusion Blast (`+50% · 2.2s` + 4-ship chain + `+8⚡`).

---

## 5. Human Joint Fleet Mechanics & Skills

### 5.1 Deep-Sea Breakout Boxes (Organic Thermal Decoy Play)
- **15s Canon Hubris Lock (Phase 0)**: The Droplet is hidden across all three viewports while the fleet suffers initial losses; at `T+15s` command unlocks and ships fan outward across the 360° outer ring.
- **Size & Timing Thermal Grading** (3 slots normally / 4 in Last-Stand; ships automatically complete ignition countdown and fire Ahead Four):
  - **`S` Stealth Fast**: Normally `4–12` ships & area `≤290k` (`1.24×` prep speed, stealth aggro `0.45`, hidden until `74%` without Flare); in Last-Stand, `1–8` lone ships & area `≤360k` earn **`S 1.34×` Lone-Ark Speed** (`0.35` aggro).
  - **`A` Standard**: `4–17` ships & area `≤580k` (`1.04×` / Last-Stand `1.14×`, exposed at `54%`).
  - **`B` Wide Lure / `C` High-Heat Beacon**: `0.86× / 0.70×` prep speed + high thermal signature (exposed at `34% / 16%`) — deliberately draw a wide box on one flank to lure The Droplet while an opposite-corner S-box escapes!
  - **`T` Tiny Penalty** (regular phase only, `1–3` ships): `0.88×` speed + `0.25` aggro. Drawing any box within `950u` of The Droplet spikes aggro to `≥2.5`.

### 5.2 Shared Command Power (`0–100⚡`) & 3 Zero-Overlap Skills
- Starts at `50⚡`, passive regen `2.3⚡/s` → **`3.8⚡/s`** in Last-Stand, **`+6⚡` refund per manual Breakout Box launch**, **`+2⚡` per escaped living ship**.
- **`Q` EM Brake (`30⚡`, `8.0s` CD)** — *Target: Droplet*: Up to 16 nearby ships fire converging beams braking The Droplet to **`32%` (`2.6s`)**; Crit (`26%`): **`20%` (`3.4s`) & shatters Apex Snap**.
- **`E` Overpressure (`35⚡`, `10.0s` CD)** — *Target: Your Boxes*: Instantly cleanses all enemy Flare stalls map-wide and surges every active Breakout Box by **`+28%`**; Crit (`26%`): **`+44%`** instant launch push.
- **`Space` Kamikaze Cloud (`50⚡`, `14.0s` CD)** — *Target: Vision (Global Range)*: Recruits **`8` mid-range (`450–1450u`) non-hero ships** (conserves `2–5` when `<24` ships remain). After a `0.18s` lock-on flare, they unconditionally ignite **120G Ahead Four (`1550 u/s`)** and ram The Droplet, **shattering its active Kill Box, Flare, and Snap Dash** and trapping it inside a **`600u` molten cloud blackout (`4.5s`; Crit `680u · 5.5s + 20⚡`)** where it zig-zags blindly inside the cloud.
- **`<18%` Endgame Climax ("Last-Stand Overdrive")**: Triggers at `≥82%` resolved ratio — unlocks a **4th Breakout Slot**, removes `T`-box penalty, compresses Yellow ignition to **`1.75s`**, boosts regen to **`3.8⚡/s`** and skill CDs by **`1.38×`**, and raises Clutch Escape Crit to **`46%`** (`+85%` engine turbo when chased).

---

## 6. Canon Atmosphere & Shared Battlefield Events

- **Three-Stage Breakout Signal**: 🔵 Blue Deep-Sea Prep (`14.8s` base; *Quantum* & *Bronze Age* `1.18×`) → 🟡 Yellow 3s Ignition Countdown → 🚀 Red 2s Acceleration → Blazing Cyan-White 120G Ahead Four (`495 u/s`, slowed to `62%` through dense molten clouds).
- **Escalating Panic & Blind-Flight Collisions**: Real ship-to-ship collisions escalate across phases and inside debris clouds (up to `28` per match with named ship telemetry logs).
- **Over-G Dead Ships (Unprepped Ahead Four)**: `1–6` panicked non-hero ships per match fire Ahead Four before finishing Deep-Sea, instantly perishing from 120G acceleration. Marked with a **violet ghost plume**; counted separately in `overGEscaped` (never as living escapes), letting players choose whether to ignore them or Spear-Cut for `+20⚡`.

---

## 7. Scoring, Ranks & 800-Match Balance Benchmarks

### 7.1 Formulas & Rank Thresholds
- **The Droplet**:
  $$\text{Score}_{\text{Droplet}} = 6500 \cdot \frac{K}{N} + 1200 \cdot \min\!\left(1, \frac{\text{MaxChain}}{120}\right) + 320 \cdot \text{SpearCuts} + 120 \cdot \min(25, \text{DeepSeaKills}) + 120 \cdot \min(10, \text{SBoxes}) + \text{DistanceBonus} + \text{CanonCeilingBonus} - 180 \cdot \min(25, E)$$
  - **`SSS`**: `E ≤ 2` & `K ≥ 1880` ｜ **`S`**: `E ≤ 20` (`≥99%`) ｜ **`A`**: `E ≤ 65` (`≥96%`) ｜ **`B`**: `E ≤ 220` (`≥89%`) ｜ **`C`**: `≥78%` ｜ **`D`**: otherwise.
- **Human Joint Fleet**:
  $$\text{Score}_{\text{Fleet}} = 7000 \cdot \frac{E}{75} + 600 \cdot \text{HeroEscaped} + 1000 \cdot \frac{\text{LifeboatRescued}}{N} + 80 \cdot \min(18, \text{TacticalActions})$$
  - **`SSS`**: `E ≥ 120` living escapes ｜ **`S`**: `≥30` ｜ **`A`**: `≥10` ｜ **`B`**: `≥4` ｜ **`C`**: `≥1` or lifeboats saved ｜ **`D`**: total loss.

### 7.2 V4.8 Multi-Core Statistical Balance Audit (`tools/audit800.mjs`)
Verified across 100 independent 360° seeds × 8 play profiles (**800 full 2,000-ship matches**: `800/800` conserved `K+E+OverG===2000`, `0/800` timeouts, plus 200-match final `SSS ≥ 120` certification):

| Profile | Avg Time | Escapes (Avg / Med / P10–P90) | Avg km/Kill | Rank Distribution |
| :--- | :---: | :---: | :---: | :--- |
| **`droplet:afk`** | `311s` | `321.4` (`319` / `292–350`) | `81 km` | `C: 100%` |
| **`droplet:casual`** | `262s` | `196.2` (`196` / `169–226`) | `97 km` | `B: 83% · C: 17%` |
| **`droplet:skilled`** | `347s` | `31.3` (`31` / `17–45`) | `183 km` | `A: 83% · S: 17%` |
| **`droplet:master`** | `329s` | `2.4` (`1` / `0–6`) | `176 km` | `SSS: 67–80% · Avg ~16.6k` |
| **`fleet:afk`** | `293s` | `0.8` (`0` / `0–4`, `83% ≤2`) | `148 km` | `C: 85% · B: 15%` (Canon floor) |
| **`fleet:casual`** | `306s` | `15.8` (`13` / `4–29`) | `168 km` | `A/B dominant (0% accidental SSS)` |
| **`fleet:skilled`** | `342s` | `30.3` (`27` / `12–52`) | `194 km` | `S/A split (0% accidental SSS)` |
| **`fleet:master`** | `311s` | `149.2` (`145` / `101–194`) | `186 km` | `SSS: 76% · Avg ~15.9k · Space 7.5×/match` |
