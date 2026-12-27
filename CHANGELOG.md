# Changelog

## V5.8

- In normal Droplet matches, look for two ships preparing to escape from the 12-second mark. Click a blue ring to intercept. Regular waves keep their existing timing.
- The live Fleet coach waits for more separation and sizes orders by ship count. The Droplet coach responds as soon as blue rings become visible.
- Refresh the two demonstrations, keep V5.7 replay behavior and separate Arena standings by engine version.
- Browse bilingual release notes in About, with one list of changes per version.
- Keep live battles closer to real time at low frame rates and simplify distant ship silhouettes under load. Combat rules, scoring and the V5.8 replay format stay the same.

## V5.7

- Shorten the Droplet’s lead near an Ahead Four target so it can intercept the hull without repeatedly crossing the predicted point. The fixed scope shows the actual path.
- On Normal, the Fleet AI can prepare a third group earlier and attempts more late breakouts. The Droplet AI switches targets less often during coordinated waves. Speeds, skills, scoring and controls stay the same.
- Refresh both master demonstrations. Preserve V5.6 pursuit for older recordings and separate V5.7 Arena standings.

## V5.6

- In Droplet matches the Fleet can send one group to a side flank between 45 and 60 seconds. Late breakout attempts are slightly less frequent. Fleet matches, controls, slot limits and scoring are unchanged.
- Refreshed both master recordings. The new Droplet example intercepts the early flank and all 2,000 ships. V5.5 recordings replay with their original tactics. Daily and all-time standings are separate by engine version.

## V5.5

- The Fleet can protect a second flank, interrupt a Snap, boost stalled launches and send ships to ram the Droplet. A hit causes a two-second blackout. The red approach lines give the player time to dodge.
- The Droplet responds faster to two manual orders within three seconds while each group has at least six ships preparing. Stealth, player skill costs and scoring stay unchanged.
- Updated both drills and the field manual, recorded two new master demonstrations and added V5.3 and V5.4 to the packaged replay tests. Daily results use separate V5.5 standings.

## V5.4 maintenance

- Kept V5.4 simulation, scoring and replay compatibility. Fleet EM Brake training now distinguishes slowing the Droplet from interrupting a Snap in the final 0.7 seconds.
- Separated fixed replay shares from daily best links. Pending replacements retain the verified run in the Hall of Fame. Deploy [migration 0009](migrations/0009_verified_bests.sql) before updating the Worker.
- Added an explicit challenge exit and export on storage failure. Late shared replay responses can no longer replace a live match.
- Show the current Last Stand multiplier and keep portrait selection labels on screen. Chrome tests now issue touch orders for both sides.
- Added aggregate Fleet warning, interruption, rescue and Cloud Blackout counts to completed active matches. Updated both guides and screenshots.
- Shortened literal translation keys and private rendering names at build time. The single offline HTML file is about 728 KiB (275 KiB gzip).

## Earlier changes on main

- The skill dock shows five states and uses the compact battle layout. [#43](https://github.com/cpan42/droplet2000/pull/43) · [#47](https://github.com/cpan42/droplet2000/pull/47)
- My Battles restores reports and jumps to highlights using cached checkpoints. [#46](https://github.com/cpan42/droplet2000/pull/46)
- Ahead Four has clearer ignition and escape cues. [#44](https://github.com/cpan42/droplet2000/pull/44) · [#45](https://github.com/cpan42/droplet2000/pull/45)
- Added the Daily Arena, personal records, achievements and highlights. The departure scene plays after the first completed battle. [#41](https://github.com/cpan42/droplet2000/pull/41) · [#42](https://github.com/cpan42/droplet2000/pull/42)
