# Game rules and scoring

**English** · [简体中文](GAME_DESIGN.zh-CN.md) · [Architecture](ARCHITECTURE.md)

## Playing a match

Both sides care about the same number, **crewed ships that escape**. Keep it low as the Droplet or high as the Fleet. Empty hulls and lifeboat rescues are counted separately.

A seed fixes the entry vector and initial formation. Press Space or Enter, click or tap to dismiss the opening quote. From there, either side can fight to the end without input.

- **Droplet.** If you give it no targets, it sweeps nearby groups automatically at 0.78× speed inside the box.
- **Fleet.** Ships scatter after first contact. From 28 seconds onward, captains check every 1.5 seconds for a chance to break out. If you have issued no orders for at least 10 seconds and fewer than two groups are active, they can start one group of up to four ships. Manual orders take priority.

## Training

[Training](../src/ui/training.js) uses a separate `TUT-01` match with scripted opponents and its own timing. For example, the Ahead Four flight timer lasts 6.3 seconds in training and 5.8 seconds in live play. The Droplet lesson has 14 steps and the fleet lesson has 15, including its opening wait for command. Skipping the shared tour leaves eight and nine steps respectively. Once you finish the six shared HUD and camera steps, both sides open with just their own lessons. Choose **Review HUD tour** to bring the tour back.

Each side has six actions. After a demonstration you can retry that action before giving the next order. The recap tracks how many you completed yourself.

In the Droplet drill, draw a narrow S-grade box along at least 12 ships in the center. Press **Space** for Silver Dragon as you enter the cluster. After the blast, press **E** to delay ignition on both flanks while you finish the nearby pair. The drill pauses about 0.7 seconds before a lone ship on the far flank ignites. Box it. Once it enters Ahead Four and you have 30 energy, press Q. Double back for the two ships still preparing. Destroy all five to finish the drill.

The fleet drill starts with first contact. Box about 20 ships to draw the Droplet toward one flank, then box five ships on the opposite flank while the first group is still preparing. Overpressure boosts both groups. Press Q to slow the returning Droplet. Brake takes seven seconds to recharge. Both training and live matches start with 50 power. The drill grants an extra 50 before Cloud Blackout. Save that power yourself in live play. Press Space to send interceptors. The first impact blinds the Droplet. After the cloud clears, the Droplet dashes again. Training pauses at the red brackets so you can press Q to interrupt. The drill ends once all five crews escape. In a live match the Droplet may choose a different target.

## Formation and first contact

The 100 × 20 grid contains 40 squadrons of 50 ships. The Asian, North American and European fleets start with 800, 650 and 550 ships respectively. The dashed circle is the 3,200 km escape boundary. A crew must survive an Ahead Four breakout to count as a living escape.

Both sides see the same six flagship positions for a given seed. Quantum and Bronze Age share a row in the far corner squadron, five to nine columns apart in one of the outer three rows. Northern stays in the Asian fleet, Eternal Roc and Ark in the North American fleet, and Einstein on the flank opposite the pair. These four ships draw slots in separate squadrons outside the maximum opening kill box and a two-cell margin. They can still take damage before the player gains command. Quantum and Bronze Age always display their names. Hover over any of the other four flagships to see its name. Moving off the hull or starting a drag hides the label.

Live Fleet matches, full Fleet replays and same-seed Fleet AI demos start with the same 10-second countdown. The opening runs at 1.5× simulation speed until command unlocks. Replay speed applies on top of this, and the timeline always shows simulation time. Fleet orders unlock after 15 simulation seconds (about 10 real seconds) or when more than 18% of the fleet has been destroyed, whichever comes first. When the AI commands the fleet the thresholds are 13 seconds and 5%. The [simulation](../src/core/world.js) advances at 60 ticks per second. Battles normally end when all 2,000 ships are accounted for. There is a 900-second safety limit.

## Controls and feedback

| Action | Desktop | Touch |
| --- | --- | --- |
| Assign a group | Left-drag and release | Drag one finger |
| Quick intercept or compact breakout | Left-click | Tap |
| Pan | Right/middle drag or arrow keys | Two-finger drag |
| Zoom | Wheel | Pinch |
| Activate a skill | Q, E, Space or skill button | Skill button |

On the battlefield, a left drag of less than 18 pixels counts as a click. Option/Alt + left-drag pans. On the minimap, left-click or drag to move the camera and right-click to give a remote order. Hold Shift when giving a mouse or trackpad order to queue one more Droplet box.

The Droplet hunts on its own. A narrow S-grade box along a row of ships can raise its speed from 0.78× in an automatic zone to 1.30×. Fleet ships scatter and attempt small breakouts on their own. Direct groups on both flanks to help more ships escape. Training pauses for you to practice each order.

Order drags ease the clock toward 0.28×. V changes the optical view, M toggles the minimap, Esc pauses and R restarts. A brief drag example returns every ordinary match until you learn or dismiss it for that side. It appears at the start for the Droplet and when orders unlock for the Fleet. Drag around any group of ships and the example disappears while you aim. While your first Fleet group prepares, the guide suggests distant positions for a second and third group so the Droplet has to choose whom to chase. Each follow-up lasts up to six seconds of battle time. A successful drag, dismissal or completed training disables automatic drag examples for that side in future matches. You can still enable full hints from the pause menu. The illustrated pause tips rotate every three seconds and are also available in the Field manual.

In ordinary matches, a zoom tip appears on the right, followed by a pan tip on the left. The Fleet sees these tips during the opening countdown. They clear as soon as orders unlock so the breakout example can take over. The Droplet sees them after the drag example. Each tip appears in at most two matches across both sides and stops once you use the gesture.

The HUD shows losses, remaining ships by fleet and escapes. At viewport widths of 760 px or less, the fleet bars move to a second row. Skill buttons distinguish ready, active, cooling, insufficient energy and blocked. The blue preparation rings turn yellow during ignition. The Droplet sees red interception rings during Ahead Four. Fleet commanders see a brief pale launch ripple.

## The Droplet

Try a long, narrow box across a row. The router prioritizes urgent breakouts, sweeps ordered rows in alternating directions and shortens paths through scattered ships with local 2-opt improvements. It does not guarantee a globally shortest path.

Base speed rises from 355 to 615 km/s at 45 seconds (or 28% destroyed) and to 910 at 115 seconds (or 62% destroyed). Transit between boxes (2.10×), in-box long-hop assist (for hops > 160 km), endgame acceleration (from 62% resolved, regular cap 2,150 km/s) and skills modify it. For both sides, each dimension counts as at least 40 world units when grading a box. The first matching row below determines the grade. Density is `10,000 × targets / max(12,000, area)` in world coordinates.

| Grade | Conditions for a nonempty box | Speed |
| --- | --- | --- |
| S strip | Aspect ≥ 3, short side ≤ 230, ≥ 12 targets, density ≥ 2 | 1.30× |
| S precision | Area ≤ 210,000 with Deep-Sea, Ahead Four or density ≥ 1.1, or density ≥ 4 and area ≤ 420,000 | 1.24× |
| A | Density ≥ 2 and area ≤ 780,000 | 1.12× |
| B | Density ≥ 0.9 and area ≤ 1,450,000 | 1.00× |
| C | Other manual boxes | 0.90× |

Propulsion starts at 55/100 and recovers 3.25 per second. All three skills share a 0.48 s cooldown. Clearing a manual box that started with at least eight ships refunds 14 for S or 6 for A. A direct Deep-Sea kill awards 3 and a spear cut awards 20. Manual play can trigger a box-clear surge, a pursuit burst against a living Ahead Four target or a chain burst at multiples of 35 hits.

| Skill | Cost | Effect |
| --- | ---: | --- |
| Q · Apex Snap | 30 | Dash at 2,450 km/s to intercept a target |
| E · Deep-Sea Flare | 25 | Reveal for 4.8 s, blue loses up to 20 percentage points and stalls for 2.6 s, gold returns to 86% blue and stalls for 1.95 s, with 14 s immunity per ship and 13.6 s cooldown |
| Space · Silver Dragon | 65 | Gain 1.18× speed and ignite debris for 4.3 s, with a 7.4 s cooldown |

## Joint Fleet

You start with three breakout slots. Up to 24 eligible targets nearest the center are retained per player box. Small groups are harder to spot. A broad group can draw the probe away from another breakout. Normal preparation takes 12.6 seconds before modifiers, followed by a 2.8-second ignition countdown. The ship then accelerates toward 495 km/s (escaping at 5.8 s or across the 3,200 km line). Overloaded ships may cross without living crews. Lifeboat rescues are tracked separately.

| Box | Normal preparation speed | Conditions in priority order |
| --- | --- | --- |
| T | 0.88× | 1–3 ships outside the endgame |
| S | 1.24× | Up to 12 ships, area ≤ 290,000 |
| A | 1.04× | Up to 17 ships, area ≤ 580,000 |
| B | 0.86× | At most 26 original candidates, area ≤ 1,020,000 |
| C | 0.70× | Other nonempty boxes |

The counter beside Command Power shows available breakout slots over total capacity. Each gold segment represents a free slot. Manual boxes each use one slot until the whole group launches or is lost. Automatic orders can be replaced and count as available. The two-box drill demonstrates the counter going from 3/3 to 2/3 to 1/3. Read individual ship progress from battlefield rings.

You can keep dragging while all slots are full. An orange dashed outline returns to normal as soon as a slot opens. The game checks slots and eligible ships when you release. Failed orders do not queue.

Command power starts at 50/100 and regenerates at 2.85 per second after command unlocks. A manual box refunds 6 once, when its first ship launches. Each crewed escape adds 2.

Two separate thresholds count destroyed ships and all exits, including empty hulls.

- **At 78% resolved** (440 ships left), the fourth slot opens. A group of 1–8 ships in an area ≤ 360,000 gets 1.34× preparation speed. Other S and A boxes reach 1.32× and 1.14×.
- **Above 82% resolved** (fewer than 360 left), all three skill cooldowns tick down at 1.38×. As the fleet thins, power recovery increases by up to 1.5 per second and the normal ignition countdown shortens by up to 42%.

| Skill | Cost | Base cooldown | Use |
| --- | ---: | ---: | --- |
| Q · EM Brake | 30 | 7.0 s | Up to 16 nearby ships fire to slow the Droplet. At least one eligible ship must be within 2,200 km. Press Q on red brackets to stop a Snap. |
| E · Overpressure | 35 | 8.6 s | Clear stalls, advance preparation by 28 percentage points (44 on a critical hit) and shorten ignition |
| Space · Cloud Blackout | 50 | 12.2 s | First impact breaks the lock and blinds for 4 s (5 s and +20 power on a critical hit). Later impacts do not extend it |

When Q is available and a Snap is projected to hit a crewed Ahead Four ship within 0.7 s, red brackets and two tones warn you to act. Press Q immediately to interrupt without a critical hit. The warning can be shorter than 0.7 s. The Droplet may catch up again, so a Clutch Rescue counts only after the ship escapes. Outside the warning, only a critical Q interrupts a Snap.

## How opponents respond

**Intercepting Ahead Four.** During normal pursuit the Droplet looks up to 80 ms ahead. Lead decreases at close range. Within one movement step it aims at the current hull. Snap and cloud blindness use their own movement rules.

**Playing the Droplet.** From 12 simulation seconds onward, once panic begins, the Fleet AI tries one two-ship breakout. It prefers an idle squadron about 1,500 km from the Droplet. Click a blue ring to intercept once preparation reaches 15%. Both ships use ordinary preparation and ignition rules. The Fleet normally considers regular waves from 45 seconds. If losses exceed 16%, it can start as early as the first decision after 34 seconds. It initially has two slots. From 45 to 60 seconds it can launch at most one flanking group while another group fills. The usual 65% nearby choice stays in place. The other 35% favors a group about 3,400 km from the first and far from the Droplet. At 60 seconds the Fleet starts coordinating distant wings and defensive skills. From then on, the AI can use a third slot at 60% destroyed or escaped with crews. Empty hulls do not count toward these AI thresholds.

At 72% destroyed or escaped with crews, or with 14 or fewer squads left, the AI enters its endgame and can use all three slots regardless of time. Every 0.4 seconds the Fleet has a 68% chance to try opening up to two groups of five ships each.

The Fleet can interrupt Snap with EM Brake, counter a stall with Overpressure or send ships to ram you. Red lines give 0.8 seconds of warning. Attackers commit to a heading for the last 0.32 seconds. Snap toward the other flank to dodge. A hit blinds you for two seconds, once per wave. You can still box targets while blind, but cannot use Snap.

**Commanding the Fleet.** Two manual breakout orders within three seconds draw faster pursuit while each group still has at least six ships preparing. The Droplet prioritizes crewed ships. Stealth thresholds stay the same. On Normal, coordinated orders reduce the decision interval from 39 to 33 ticks and the lock timer from 96 to 80 ticks. The chance to pursue a visible preparation group is 68% during the wave. Otherwise it starts at 52% and varies by box grade. Stagger orders by more than three seconds or send a small group on the other flank, as in the drill with 20 decoys and five escaping ships.

Standard matches, challenges, daily battles and master demonstrations use the same opponent AI for a given engine version. Replays retain the recorded rules. Training uses scripted situations.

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

[Daily Arena](../worker/daily.js) sorts first by living escapes, ascending for the Droplet and descending for the fleet. Ties use higher score, then shorter average travel per kill for the Droplet, then shorter elapsed time. Remaining ties favor the entry created first, then the lower entry ID. Improving a daily best keeps the original entry’s creation time. Rankings and letter grades serve different purposes.

Both daily and all-time standings are scoped to the current engine version (V5.8).

## After the battle

For both sides, the game records the result and saves the replay as soon as a live match ends. The battlefield and final counts stay visible for 1.5 seconds while the last effects play out. This time is excluded from match duration. The departure sequence follows only after the first eligible match. The report contains the track, battle log, score and playable [highlights](REPLAY_SYSTEM.md). The same-seed coach uses your map. The two master examples in My battles have fixed seeds. Viewing a saved result does not submit a score again.

The Flagships tab compares each of the six ships with its fate in the novel’s Doomsday Battle. The archive shows all five flagship rescue goals before you earn them. Only crewed escapes in a single Joint Fleet battle count. Saving Quantum and Bronze Age unlocks the Twin Lights flight log even if other ships also escape.

The [regression baseline](../tools/balance-baseline.json) locks five scenarios. A separate set of openings measures the effect of player inputs.

## V5.8 balance benchmark

The [player scripts](../tools/ceilingBench.mjs) vary how often they assess the battle and which tactics they use. The opposing AI stays on normal difficulty. The intervals below are in simulation time. A check can result in several commands or none.

- **No orders** (`afk`) leaves the Droplet to hunt nearby targets or fleet captains to attempt their own breakouts.
- **Casual** checks every 6 seconds as the Droplet and every 4 seconds as the fleet. It favors nearby clusters or up to two manual breakout groups.
- **Skilled** checks every 2 seconds as the Droplet and every 1.5 seconds as the fleet. It prioritizes imminent escapes or spreads breakout groups across the available slots.
- **Master** uses the [in-game AI coach](../src/ai/masterCoach.js). It checks every 0.35 seconds as the Droplet and every 0.75 seconds as the fleet. The Droplet considers intercepts when blue rings appear. The Fleet starts giving orders at 19.5 seconds and sizes boxes by actual ship count, aiming for at most 12 ships each.

Run [the comparison](../tools/balanceCompare.mjs) with `node tools/balanceCompare.mjs 132` and select V5.8. Each row covers AUD-001 through AUD-132. Fewer crewed escapes are better for the Droplet, more for the Fleet. Ranks are counts. The master Droplet allowed at most two crewed escapes in 100 of 132 games.

| Profile | Mean duration | Crewed escapes, mean / median | Mean score | Ranks |
| --- | ---: | ---: | ---: | --- |
| `droplet:afk` | 226.9 s | 260.56 / 266 | 8,885 | B 11 · C 121 |
| `droplet:casual` | 196.8 s | 173.88 / 175 | 11,664 | B 131 · C 1 |
| `droplet:skilled` | 258.7 s | 43.15 / 43 | 15,897 | S 11 · A 110 · B 11 |
| `droplet:master` | 246.8 s | 2.03 / 0 | 20,198 | SSS 100 · S 32 |
| `fleet:afk` | 216.1 s | 0.29 / 0 | 54 | B 5 · C 127 |
| `fleet:casual` | 221.6 s | 8.31 / 7 | 2,242 | S 2 · A 46 · B 45 · C 39 |
| `fleet:skilled` | 247.3 s | 20.20 / 20 | 3,405 | S 26 · A 89 · B 13 · C 4 |
| `fleet:master` | 221.3 s | 153.17 / 152.5 | 16,079 | SSS 111 · S 21 |
