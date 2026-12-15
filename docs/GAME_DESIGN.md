# Game rules and scoring

**English** · [简体中文](GAME_DESIGN.zh-CN.md) · [Architecture](ARCHITECTURE.md)

## The opening

Choose the Droplet to contain the fleet or command the Joint Fleet to save crews. Normal play uses a shared ruleset. A seed fixes the entry vector and initial formation. The opening quote waits for Space, Enter, a click or a tap. Training uses a separate `TUT-01` match. Each full lesson has 14 steps, or eight without the shared tour. Once you finish the six shared HUD and camera steps, both sides open with just their own lessons. Choose **Review HUD tour** to bring the tour back.

In the Droplet drill, four ships prepare on one flank while a lone ship on the other turns gold. Press E once to stall both groups, box the lone ship and use Q after it enters Ahead Four. Box the remaining ships to double back. The drill ends when all five targets are destroyed.

The fleet drill starts with first contact. Box 20 ships to draw the Droplet toward one flank, then box five ships on the opposite flank while the first group is still preparing. Overpressure boosts both groups. Brake and blind the returning Droplet to cover the five ships. Watch the escape line after ignition. The drill ends once all five crews escape. In a live match the Droplet may choose a different target.

The 100 × 20 grid contains 40 squadrons of 50 ships. The Asian, North American and European fleets start with 800, 650 and 550 ships respectively. The dashed circle is the 3,600 km escape boundary. A crew must survive an Ahead Four breakout to count as a living escape.

Live fleet matches start at 1.5× speed. The countdown and skill buttons show the actual wait in seconds, starting at 10. Fleet orders unlock after 15 simulation seconds (about 10 real seconds) or when more than 18% of the fleet has been destroyed, whichever comes first. When the AI commands the fleet the thresholds are 13 seconds and 5%. The [simulation](../src/core/world.js) advances at 60 ticks per second. Battles normally end when all 2,000 ships are accounted for. There is a 900-second safety limit.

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

Base speed rises from 305 to 490 km/s at 65 seconds and to 810 at 165 seconds or 72% destruction. Transit between boxes, endgame acceleration and skills modify it. The first matching row below determines manual box grade. Density is `10,000 × targets / max(12,000, area)` in world coordinates.

| Grade | Conditions for a nonempty box | Speed |
| --- | --- | --- |
| S strip | Aspect ≥ 3, short side ≤ 230, ≥ 12 targets, density ≥ 2 | 1.30× |
| S precision | Area ≤ 210,000 with Deep-Sea, Ahead Four or density ≥ 1.1, or density ≥ 4 and area ≤ 420,000 | 1.24× |
| A | Density ≥ 2 and area ≤ 780,000 | 1.12× |
| B | Density ≥ 0.9 and area ≤ 1,450,000 | 1.00× |
| C | Other manual boxes | 0.90× |

Auto-sweep uses 0.78×. Propulsion starts at 55/100 and recovers 2.8 per second. Eligible S and A clears refund 14 and 6. A Deep-Sea kill awards 3 and a spear cut awards 20. Manual play can trigger a box-clear surge, a pursuit burst against a living Ahead Four target or a chain burst at multiples of 35 hits.

| Skill | Cost | Effect |
| --- | ---: | --- |
| Q · Apex Snap | 30 | Dash at 2,300 km/s to intercept a target |
| E · Deep-Sea Flare | 25 | Reveal for 5.2 s, set preparation back 20 percentage points and stall it for 2.6 s, with 14 s immunity per ship and 15.5 s cooldown |
| Space · Silver Dragon | 65 | Gain 1.18× speed and ignite debris for 4.6 s, with an 8.5 s cooldown |

## Joint Fleet

Breakout boxes use three channels. Up to 24 eligible targets nearest the center are retained per player box. Small groups are harder to spot. A broad group can draw the probe away from another breakout. Normal preparation takes 14.8 seconds before modifiers, followed by a 3-second ignition countdown. The ship then accelerates toward 495 km/s. Overloaded ships may cross without living crews. Lifeboat rescues are tracked separately.

| Box | Normal preparation speed | Conditions in priority order |
| --- | --- | --- |
| T | 0.88× | 1–3 ships outside the endgame |
| S | 1.24× | Up to 12 ships, area ≤ 290,000 |
| A | 1.04× | Up to 17 ships, area ≤ 580,000 |
| B | 0.86× | At most 26 original candidates, area ≤ 1,020,000 |
| C | 0.70× | Other nonempty boxes |

At 82% resolved, the player gains a fourth channel. A group of 1–8 ships in an area ≤ 360,000 gets 1.34×. Other S and A boxes reach 1.32× and 1.14×. Ignition shortens progressively with the remaining fleet. Command power starts at 50/100, with 2.3 per second recovery in normal play, 6 for a manual launch and 2 per living escape.

| Skill | Cost | Base cooldown | Use |
| --- | ---: | ---: | --- |
| Q · EM Brake | 30 | 8 s | Up to 16 nearby ships interrupt pursuit. Active boosts can resist slowing |
| E · Overpressure | 35 | 10 s | Clear stalls, advance preparation by 28 percentage points and shorten ignition |
| Space · Cloud Blackout | 50 | 14 s | Sacrifice a group to break the lock and obscure the probe in a metal cloud |

## Scores and rankings

Let `K` be destroyed ships, `E` living escapes and `G` over-G hulls that escaped. At a natural finish `K + E + G = 2,000`. A hull in G never counts toward E. Tactical scores round to the nearest integer with a floor of zero. See `computeMatchSummary` in [world.js](../src/core/world.js).

- **Droplet** earns `6500 × K/2000`, up to 1,200 for the longest chain (capped at 120), 320 per spear cut, 120 each for the first 25 Deep-Sea kills and first 10 S boxes. The distance bonus scales with the kill fraction and falls linearly from 1,800 at 95 km per kill to zero at 260. Subtract 180 for each of the first 25 living escapes. For E ≤ 2 add `1600 + 400 × (2 − E) + 15 × max(0, 260 − elapsedSeconds)`.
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

## After the battle

The departure sequence plays once for eligible completed games. The report contains the track, battle log, score and playable [highlights](REPLAY_SYSTEM.md). The same-seed coach uses your map. The two master examples in My battles have fixed seeds. Viewing a saved result does not submit a score again.

The [locked baseline](../tools/balance-baseline.json) covers five scenarios. Retain it for presentation and build changes. The historical benchmark below describes a separate tuning run.

## Historical benchmark · V4.8, 100 seeds and eight play styles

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
