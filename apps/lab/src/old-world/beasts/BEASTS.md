# The north road

Start the lab with `npm run dev`. Open `/old-world.html?skip` for the market. Tap the brown head above the north arch or
walk north using the map. The gold marks follow the road into Crownfrost. All three let you pass. Inspect one to frame
it, tap × to keep walking, or press Fight. Drag to orbit. The kit and weapon on the card are buttons.

| Start in front with the 5 h kit | Who lives there                 | Win         | Why here                                     |
| ------------------------------- | ------------------------------- | ----------- | -------------------------------------------- |
| `/old-world.html?boss=ape`      | Brinehand, a 5.7 m ape          | Salt bell   | The salt bell sounds like his missing troop. |
| `/old-world.html?boss=2`        | Sievewing, a salt fisher        | Sieve plume | She fans the drifts for salt flies.          |
| `/old-world.html?boss=3`        | Ninth Toll, a stone road shrine | Toll weight | The old road still collects its bread toll.  |

The figure, cart, oak and residents are in town's scene. The clock advances every 0.6 seconds during a fight. The same
resolver runs the yard, this road and the tests. The default Pure has two bells and 30 health. Choosing the yard's Half
kit gives one bell, 10 Defense and 35 health. Both have two hearth rolls and the usual Blade, Bow, Spark, Answer, Eat,
Flare, Back and Close. Press to queue. Press the queued order again to cancel it. A swing comes automatically. Answer
still risks a guaranteed return from a survivor.

## Brinehand

He sits on his heels, scratches and leans into the oak. He lifts his head to follow a visitor. At the gate, two people
run back through the arch, two archers hold the road and a lookout calls from the wall.

| Read the body                                | Reach |                 On contact | Try this                                           |
| -------------------------------------------- | ----: | -------------------------: | -------------------------------------------------- |
| Long sweep, one shoulder opens wide          |     2 | 4–7 with brass, 10–14 bare | Answer the wrist wearing the salt bell.            |
| Two fists high over his head                 |     1 |                      24–29 | Back on the last tick. Answer leaves you in reach. |
| Low scoop, opposite fist curls under the jaw |     2 | 10–14 bare, 4–7 with brass | Save a bell for this after the change.             |

The first swing arrives on tick 4. Sweep, fists, scoop, fists repeat, starting with either sweep or scoop. Each pose
starts two ticks out. If you Answer the brass wrist in reach, the archers put two shafts into the opening for 10 damage
and two extra ticks. They can do that once per half. At half health he finishes any committed windup, brings both fists
to his chest and slips the bell onto his other arm. The new opening is the scoop.

Stand by the salt cart. Close at the start with Bow or Spark to keep him there. Back out when the fists come down. If he
misses at the cart (his tile 4), the cart flips, six gulls scatter and a shower of salt buys three ticks and 7 damage.
That works once. Back too soon and he can follow. Close again to make room for another retreat.

Sievewing hops back before fanning salt across every tile except the nearest one. Close under her wings, then watch for
the beak. Ninth Toll reaches the entire road. Eat while hurt on the exact tick of a toll and the shrine accepts the roll
in payment. Eating early spends bread without settling the toll.

The end shows the last blow or prize and the cost in rolls, shafts, chips and weapon wear. Same rolls immediately
replays the same dice. Otherwise the player gets up at the site after 2.5 seconds. A fresh fight refills the loaned kit.
Nobody takes items out of the town satchel. Trophies stack there for this page session. A double fall pays nothing.

## What changed the result

Run `node --test apps/lab/src/old-world/beasts/road.test.ts` from the repository root. Each cell counts outright wins in
6,000 trials, 2,000 per starting weapon. Each column uses the same seeds from stream 631 and the same weapon order. A
double fall or reaching tick 120 counts against the player. The policies see no dice or future moves.

| Kit             | Click and eat | Fixed Answer | Watch | Watch and move |
| --------------- | ------------: | -----------: | ----: | -------------: |
| New pure        |             0 |            0 |    17 |          2,098 |
| About 5 h pure  |             0 |            2 |    63 |          4,268 |
| About 5 h mail  |             0 |           21 |    36 |          2,321 |
| About 15 h pure |             8 |          114 |   594 |          5,949 |
| About 15 h mail |            45 |          522 |   763 |          5,782 |

All four eat with at least 8 health missing when free. The first lets the weapon swing automatically. The second tries
Answer on every fourth tick when available. The third instead waits for a brass wrist and an opening for the archers.
The fourth also steps Back on the due tick of Two fists and uses Close to hold the cart. The last three arm Flare when
charged. Orders have priority in the order movement, Answer, Flare, food, automatic swing.

The hour labels are estimates. This branch has no saved hours-to-level curve. I used main weapon skills 1, 15 and 40.
The trained rows also test trading a bell for mail, keeping the main skill constant so the effect is visible. Mail helps
the clicker. Trading away the second chance to call the archers hurts the moving player.

The first pass with 96 health and skill 20 in the middle kit gave the clicker three wins there. Raising health to 101
and using 15 for the middle kit closed that gap in this sample. Getting ranged players back to the cart made the early
win too easy. Cutting the salt hit from 13 to 7 brought it from 3,162 to 2,216. Then the one-bell kit exposed a flaw.
Both the watcher and the timer won 39 fights at 5 h and 793 at 15 h because the opener was always brass. The starting
arm now depends on the seed. This kept the full two ticks of warning, separated those policies and brought early moving
wins to 2,098. The final table covers 120,000 trials. Zero observed wins leaves room for rare luck on another set of
seeds.

## Art and checks

The rig solves elbows from the planted knuckles, with separate hips, ribs, face and hinged jaw. A blended forearm joint
carries the brass. The close, middle and distant ape use 1,633, 289 and 52 triangles. The middle mesh also casts the
near shadow. Sievewing uses 456, the shrine 388, the cart 270 and each of six instanced gulls 33. All share the existing
hard facets, light and rig palette. Landscape sectors now use bounds measured from all their vertices once at load time
so flat terrain can be culled sooner.

Three independent readers got two unlabeled stills each, at rest and with fists high. All three identified a giant
gorilla about 5–6 meters tall, predicted a two-handed ground slam and wanted to move clear. They described lateral
dodges or backing away. The available retreat is Back. This tested the silhouette and the overhead attack. The two
one-arm poses still need that same test in motion.

Run `node --test 'apps/lab/src/old-world/**/*.test.ts'` as well as `npm run verify`. The road tests include the walk
from the market through all sites, opting out, falls, a replay, a win, prizes, the two openings, cart placement, helper
timing, the other encounters, hand positions and mesh limits. The gallery capture command skips standalone pages.

### Rendering samples

Chromium, WebGL 2 with SwiftShader, 1,200 people, pixel ratio 1. Count indexed draws including shadow draws. At 1440 ×
900 High the opening market frame submitted 385,928 triangles in 129 calls. A camera sweep counted calls with GL draws
suppressed over 95 more frames per start. The maxima were 137 in town, 134 at the gate, 130 at the fisher and 132 at the
shrine. Actual rendered frames in a full 1040 × 696 High win used 87–99 calls.

At 390 × 844 Low in the market I compared the figures branch at `fece20b` against the road build, alternating road,
figures, figures, road. Following the FIGURES.md method, skip six frames then take 24 at a fixed 1/60 s game step. Each
pair below gives the median and 95th percentile in milliseconds. These short runs include shared host noise.

| Version | Presented interval, run 1 |       Run 2 | Callback, run 1 |     Run 2 | Median triangles | Median calls |
| ------- | ------------------------: | ----------: | --------------: | --------: | ---------------: | -----------: |
| Figures |               800 / 1,550 |   733 / 817 |      3.3 / 17.0 | 2.8 / 4.0 |          281,850 |          100 |
| Road    |               733 / 1,017 | 800 / 1,067 |       3.4 / 5.4 | 3.1 / 9.5 |          274,966 |          101 |

The median intervals overlapped. Callback time rose slightly. These development samples preceded final art and UI
polish. They cannot establish 16.7 ms, sustained performance, thermal behavior or parity on a physical phone.

The roughest part is the shrine. Its swinging clapper gives less warning than the ape's shoulders. Next I would test
both single-arm tells and the toll on a small phone in evening light, then tune them alongside a sustained on-device
frame trace.
