# Game rules and scoring

**English** · [简体中文](GAME_DESIGN.zh-CN.md) · [Architecture](ARCHITECTURE.md)

## The opening

Choose the Droplet to contain the fleet or command the Joint Fleet to save crews. Normal play uses a shared ruleset. A seed fixes the entry vector and initial formation. The opening quote waits for Space, Enter, a click or a tap. Training uses a separate `TUT-01` match. Each full lesson has 14 steps, or eight without the shared tour. Once you finish the six shared HUD and camera steps, both sides open with just their own lessons. Choose **Review HUD tour** to bring the tour back.

In the Droplet drill, four ships prepare on one flank while a lone ship on the other turns gold. Press E once to stall both groups, box the lone ship and use Q after it enters Ahead Four. Box the remaining ships to double back. The drill ends when all five targets are destroyed.

The fleet drill starts with first contact. Box 20 ships to draw the Droplet toward one flank, then box five ships on the opposite flank while the first group is still preparing. Overpressure boosts both groups. Brake and blind the returning Droplet to cover the five ships. After the cloud clears, the Droplet dashes again. Training pauses at the red brackets so you can press Q to interrupt. The drill ends once all five crews escape. In a live match the Droplet may choose a different target.

The 100 × 20 grid contains 40 squadrons of 50 ships. The Asian, North American and European fleets start with 800, 650 and 550 ships respectively. The dashed circle is the 3,200 km escape boundary. A crew must survive an Ahead Four breakout to count as a living escape.

Both sides see the same six flagship positions for a given seed. Quantum and Bronze Age share a row in the far corner squadron, five to nine columns apart in one of the outer three rows. Northern stays in the Asian fleet, Eternal Roc and Ark in the North American fleet, and Einstein on the flank opposite the pair. These four ships draw slots in separate squadrons outside the maximum opening kill box and a two-cell margin. They can still take damage before the player gains command. Quantum and Bronze Age always display their names. Hover over any of the other four flagships to see its name. Moving off the hull or starting a drag hides the label.

Live Fleet matches, full Fleet replays and same-seed Fleet AI demos start with the same 10-second countdown. The opening runs at 1.5× simulation speed until command unlocks. Replay speed applies on top of this, and the timeline always shows simulation time. Fleet orders unlock after 15 simulation seconds (about 10 real seconds) or when more than 18% of the fleet has been destroyed, whichever comes first. When the AI commands the fleet the thresholds are 13 seconds and 5%. The [simulation](../src/core/world.js) advances at 60 ticks per second. Battles normally end when all 2,000 ships are accounted for. There is a 900-second safety limit.

## Controls and feedback

| Action | Desktop | Touch |
| --- | --- | --- |
| Assign a group | Right-drag and release | Drag one finger |
| Quick intercept or compact breakout | Right-click | Tap |
| Pan | Left/middle drag or arrow keys | Two-finger drag |
| Zoom | Wheel | Pinch |
| Activate a skill | Q, E, Space or skill button | Skill button |

Order drags ease the clock toward 0.28×. Shift plus right-drag queues one subsequent Droplet box. V changes the optical view, M toggles the minimap, Esc pauses and R restarts. Use the pause menu to request control hints. The illustrated pause tips rotate every three seconds and are also available in the Field manual.

The top row shows losses, surviving formations and escapes. Skill buttons distinguish ready, active, cooling, insufficient energy and blocked. The blue preparation rings turn yellow during ignition. The Droplet sees red interception rings during Ahead Four. Fleet commanders see a brief pale launch ripple.

## The Droplet

Try a long, narrow box across a row. The router prioritizes urgent breakouts, sweeps ordered rows in alternating directions and shortens paths through scattered ships with local 2-opt improvements. It does not guarantee a globally shortest path.

Base speed rises from 355 to 615 km/s at 45 seconds (or 28% destroyed) and to 910 at 115 seconds (or 62% destroyed). Transit between boxes (2.10×), in-box long-hop assist (for hops > 160 km), endgame acceleration (from 62% resolved, regular cap 2,150 km/s) and skills modify it. The first matching row below determines manual box grade. Density is `10,000 × targets / max(12,000, area)` in world coordinates.

| Grade | Conditions for a nonempty box | Speed |
| --- | --- | --- |
| S strip | Aspect ≥ 3, short side ≤ 230, ≥ 12 targets, density ≥ 2 | 1.30× |
| S precision | Area ≤ 210,000 with Deep-Sea, Ahead Four or density ≥ 1.1, or density ≥ 4 and area ≤ 420,000 | 1.24× |
| A | Density ≥ 2 and area ≤ 780,000 | 1.12× |
| B | Density ≥ 0.9 and area ≤ 1,450,000 | 1.00× |
| C | Other manual boxes | 0.90× |

Auto-sweep uses 0.78×. Propulsion starts at 55/100 and recovers 3.25 per second. Eligible S and A clears refund 14 and 6. A Deep-Sea kill awards 3 and a spear cut awards 20. Manual play can trigger a box-clear surge, a pursuit burst against a living Ahead Four target or a chain burst at multiples of 35 hits.

| Skill | Cost | Effect |
| --- | ---: | --- |
| Q · Apex Snap | 30 | Dash at 2,450 km/s to intercept a target |
| E · Deep-Sea Flare | 25 | Reveal for 4.8 s, set preparation back 20 percentage points and stall it for 2.6 s, with 14 s immunity per ship and 13.6 s cooldown |
| Space · Silver Dragon | 65 | Gain 1.18× speed and ignite debris for 4.3 s, with a 7.4 s cooldown |

## Joint Fleet

Breakout boxes use three channels. Up to 24 eligible targets nearest the center are retained per player box. Small groups are harder to spot. A broad group can draw the probe away from another breakout. Normal preparation takes 12.6 seconds before modifiers, followed by a 2.8-second ignition countdown. The ship then accelerates toward 495 km/s (escaping at 5.8 s or across the 3,200 km line). Overloaded ships may cross without living crews. Lifeboat rescues are tracked separately.

| Box | Normal preparation speed | Conditions in priority order |
| --- | --- | --- |
| T | 0.88× | 1–3 ships outside the endgame |
| S | 1.24× | Up to 12 ships, area ≤ 290,000 |
| A | 1.04× | Up to 17 ships, area ≤ 580,000 |
| B | 0.86× | At most 26 original candidates, area ≤ 1,020,000 |
| C | 0.70× | Other nonempty boxes |

The counter beside Command Power shows available breakout slots over total capacity. Each gold segment represents a free slot. Manual boxes each use one slot until the whole group launches or is lost. Automatic orders can be replaced and count as available. The two-box drill demonstrates the counter going from 3/3 to 2/3 to 1/3. Read individual ship progress from battlefield rings.

At 78% resolved, the player gains a fourth channel. A group of 1–8 ships in an area ≤ 360,000 gets 1.34×. Other S and A boxes reach 1.32× and 1.14×. Ignition shortens progressively with the remaining fleet. Command power starts at 50/100, with 2.85 per second recovery in normal play, 6 for a manual launch and 2 per living escape.

| Skill | Cost | Base cooldown | Use |
| --- | ---: | ---: | --- |
| Q · EM Brake | 30 | 7.0 s | Up to 16 ships slow pursuit. Press Q on red brackets to stop a Snap. |
| E · Overpressure | 35 | 8.6 s | Clear stalls, advance preparation by 28 percentage points and shorten ignition |
| Space · Cloud Blackout | 50 | 12.2 s | First impact breaks the lock and blinds for 4 s (5 s and +20 power on a critical hit). Later impacts do not extend it |

When Q is available and a Snap is projected to hit a crewed Ahead Four ship within 0.7 s, red brackets and two tones warn you to act. Press Q immediately to interrupt without a critical hit. The warning can be shorter than 0.7 s. The Droplet may catch up again, so a Clutch Rescue counts only after the ship escapes. Outside the warning, only a critical Q interrupts a Snap.

## Scores and rankings

Let `K` be destroyed ships, `E` living escapes and `G` over-G hulls that escaped. At a natural finish `K + E + G = 2,000`. A hull in G never counts toward E. Fleet scores round to the nearest integer with a floor of zero. See `computeMatchSummary` in [world.js](../src/core/world.js).

- **Droplet** scores always increase when one fewer crewed ship escapes. Write `[x]+ = max(0, x)`. The base is `B(E) = 2(2000−E) + 30[440−E]+ + 90[20−E]+ + 500[3−E]+`. Add a tactical bonus of `min(W−1, floor(W × T/10000))` where `W = B(E−1)−B(E)`.
  - T includes the kill fraction scaled to 2,000, up to 1,200 for the longest chain (120 hits), 120 each for the first 25 Deep-Sea kills and spear cuts combined, and 120 each for the first 10 S boxes. The distance bonus starts at 50 kills, scales with the kill fraction and falls linearly from 1,800 at 95 km per kill to zero at 260. For E ≤ 2, add 10 per second under 260 seconds, up to 800.
- **Fleet** earns `7000 × E/75 + 600 × escapedHeroes + 1000 × rescuedShipEquivalents/2000 + 80 × min(18, tacticalCount)`.

| Grade, first match wins | Droplet | Fleet |
| --- | --- | --- |
| SSS | E ≤ 2 and K ≥ 1,880 | E ≥ 120 |
| S | E ≤ 20 | E ≥ 30 |
| A | E ≤ 65 | E ≥ 10 |
| B | E ≤ 220 | E ≥ 4 |
| C | At least 78% contained | A living escape or a lifeboat rescue |
| D | Otherwise | Otherwise |

[Daily Arena](../worker/daily.js) sorts first by living escapes, ascending for the Droplet and descending for the fleet. Ties use higher score, then shorter average travel per kill for the Droplet, then shorter elapsed time and earlier submission. Rankings and letter grades serve different purposes.

V5.4 has separate daily and all-time standings. Fleet training uses live power regeneration and teaches saving 50 power for Cloud Blackout while two boxes fill. The report considers simultaneous manual boxes, successful casts and their timing.

## After the battle

The departure sequence plays once for eligible completed games. The report contains the track, battle log, score and playable [highlights](REPLAY_SYSTEM.md). The same-seed coach uses your map. The two master examples in My battles have fixed seeds. Viewing a saved result does not submit a score again.

The Flagships tab compares each of the six ships with its fate in the novel’s Doomsday Battle. The archive shows all five flagship rescue goals before you earn them. Only crewed escapes in a single Joint Fleet battle count. Saving Quantum and Bronze Age unlocks the Twin Lights flight log even if other ships also escape.

The [locked baseline](../tools/balance-baseline.json) covers five scenarios. Retain it for presentation and build changes. The historical benchmark below describes a separate tuning run.

## Benchmark · V5.0, 100 seeds and eight play styles (3,200 km arena)

| Profile | Avg Time | Escapes (Avg / Med) | Avg Score | Rank Distribution |
| :--- | :---: | :---: | :---: | :--- |
| **`droplet:afk`** | `228s` (`3:48`) | `257.5` (`258`) | `8,155` | `C: 98% · B: 2%` |
| **`droplet:casual`** | `199s` (`3:19`) | `156.2` (`153`) | `11,218` | `B: 100%` |
| **`droplet:skilled`** | `265s` (`4:25`) | `26.9` (`27`) | `13,934` | `A: 70% · S: 28% · SSS: 2%` |
| **`droplet:master`** | `249s` (`4:09`) | `3.2` (`1`) | `17,166` | `SSS: 60% · S: 39% · A: 1%` |
| **`fleet:afk`** | `218s` (`3:38`) | `0.1` (`0`) | `26` | `C: 100%` (Canon floor) |
| **`fleet:casual`** | `225s` (`3:45`) | `9.4` (`8`) | `2,371` | `A: 38% · B: 31% · C: 30% · S: 1%` |
| **`fleet:skilled`** | `252s` (`4:12`) | `22.1` (`21`) | `3,634` | `A: 64% · S: 19% · B: 14% · C: 3%` |
| **`fleet:master`** | `234s` (`3:54`) | `142.5` (`140`) | `15,136` | `SSS: 67% · S: 33%` |
