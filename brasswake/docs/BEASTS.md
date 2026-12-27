# The north road

Run `npm run dev` and open `/`. In Bellwick the **North road · Giant ape** sign starts the walk through the arch.
You can also walk there yourself. The map lists all three stops. Approaching Brinehand brings up his story, the salt
bell you can win and a choice. **Fight** borrows a kit and automatically swings when ready. Tap the kit or weapon to
change it first. **Walk on** continues to Sievewing, then Ninth Toll at the end of the road in Crownfrost. The × closes the offer.
Choose **World map**, then **Bellwick**, to walk back to the market.

One fresh playtester tried the horn and headed west to Brambleholt looking for the ape. The sign, map stops and Walk on came
out of that attempt. A second player, given only the front page and the goal, found the sign, took the default blade
and landed 6 damage, leaving 95 of 101 health. They also tried W and wondered what “New” meant. The sign now reports
“Walking to Brinehand” and the loan reads “Starter kit”. A touch run followed the same route, passed all three, then
returned via the map and struck without movement keys.

[Market before](road/before.jpg) · [Eight builds](road/after.jpg) · [Sign from the market](road/street-final.jpg) ·
[The gate and the crowd](road/gate-1440-high.jpg)

Direct starts for testing use level 15 light gear (the 5 h pure row). Walking from the market starts with the beginner's kit.

| Test start        | Who lives there                 | Win         | Why here                                     |
| ----------------- | ------------------------------- | ----------- | -------------------------------------------- |
| `/?boss=ape`      | Brinehand, a 5.7 m ape          | Salt bell   | The salt bell sounds like his missing troop. |
| `/?boss=2`        | Sievewing, a 6.1 m salt fisher  | Sieve plume | She still feeds the empty nest.              |
| `/?boss=3`        | Ninth Toll, a 6.4 m road shrine | Toll weight | He takes bread for eight sealed mouths.      |

The cart, oak and residents are in the town scene. Each tick lasts 600 ms. The yard resolver runs the road and
the tests. The default light kit (Pure) has two bells and 30 health. Choosing the yard’s mail (Half)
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

A fall to Two fists with no room left now advises closing earlier to make space. The live warning and the lesson
both check the wall. The combat numbers, cart, archers, wrist switch and all twenty win counts are unchanged.

## Sievewing and Ninth Toll

See [the first ten observations, studies, pictures, playtests and win tables](NORTH.md).

Sievewing has 105 health. The number after the arrow forecasts the gap after both steps, including automatic movement.
She advances before committing to a stab or a hook. She plants her feet for the last two ticks of those attacks.
At the wall she leaves just enough room to hold the hook’s safe gap. A blade will stay there until the hook lands.

| Read the body | On contact | Try this |
| --- | ---: | --- |
| Salt wind, both wings spread | 18–23 in the open, 9 at one apart | Close early and follow the hop into shelter. |
| Needle bill, head low between folded wings | 19–24 | Get three or more apart. From one, Back on both ticks. |
| Hook step, one foot lifted and wings high | 17–21 | Hold exactly two apart, between claw and wing. |

A short bill catches the drying rack once. The red cloth falls across the pans and she bends into it.
It costs her 12 health and buys three ticks. The nest stays up.

Ninth Toll has 91 health. His voice reaches every tile. Watch for the clapper to swing out and the halo to close.
The last tick turns the rim white. The hands tell you which clock to follow.

| Read the body | On contact | Try this |
| --- | ---: | --- |
| Bread toll, low open palms and bell left | 20–24 | Wait, then Eat exactly on the toll. He takes a roll even at full health. |
| Knell, one hand and bell to the right | 8–11 | Answer with the borrowed weapon in reach when you can survive the return. |
| Vow, both hands above the hood and bell still | 20–24 | Close on the first warning, then leave the last tick empty. |

The first Answer that connects on Knell drops the beam if both survive the exchange. The keeper reels for
three extra ticks and loses 12 health. Save both rolls for the first two tolls. Use Flare when the warnings leave a free tick.

## After the fight

The end shows the last blow or prize and the cost in rolls, shafts, chips and weapon wear. **Retry · same dice** immediately
replays the same dice. Otherwise the player gets up after [2.5 seconds of visible game time](NORTH.md#slow-frames-and-hidden-tabs). **Leave fight** or Escape
puts the loaned gear down and returns control during a bout. Press an order again to clear it. The fight clock pauses while the tab is hidden and keeps the order already queued.
A fresh fight refills the loaned kit.
Nobody takes items out of the town satchel. Trophies stack there for this page session. A double fall pays nothing.

## What changed the result

Run `node --test src/beasts/road.test.ts` from the repository root. Each cell counts outright wins in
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
near shadow. Sievewing uses 761 triangles close and 379 at distance, the keeper 940 and 388.
The cart uses 270 and each of six instanced gulls 33. All share the existing
hard facets, light and rig palette. Landscape sectors now use bounds measured from all their vertices once at load time
so flat terrain can be culled sooner.

## At the wall

The old camera climbed above the gate when Back pushed it into the building. The gate view now looks along the road.
It fits the full overhead arc, side reach and falling player. Drag and zoom are bounded while inspecting or fighting
Brinehand. The arch and watchtowers still cast shadows. The oak fades out over 0.45 seconds when combat starts
and fades back in when it ends. Its shadow stays. Damage numbers sit under the two health bars so a hit cannot hide the player
or the wrist exchange.

[Long sweep](road/sweep.jpg) · [Two fists at the wall](road/wall-fists.jpg) · [Impact at the wall](road/wall-impact.jpg)
· [Changing wrists after the cart tips](road/change.jpg)

Run `node --test src/beasts/camera.test.ts`. The test advances the road at 60 Hz. The first fight tips the cart, changes
wrists and ends in a win. The second queues Back repeatedly, hits the wall and ends in defeat. Both run through the
fall and result display. Each size covers 1,265 winning frames and 617 losing frames, including 546 against the wall.

The test projects the rigged player coat, both upper arms including the shoulders, and both fists. It checks every
vertex against the sides of the viewport and reserves 124 px above and 155 px below for the interface. No part left
this region in any of the 3,764 views. Minimum spare margin was 16.7 px at 1440 × 900 and 39.8 px at 390 × 844.

A second test within the sweep rasterizes both figures on a four-pixel grid. Each percentage is the smallest fraction
of that part's projected silhouette still visible after depth testing against both figures. The two shoulders are
identified by their upper-arm joints. A forearm briefly covers much of one shoulder as the fists rise.

| View and outcome       | Player | Screen-left shoulder | Right shoulder | Left fist | Right fist |
| ---------------------- | -----: | -------------------: | -------------: | --------: | ---------: |
| 1440 × 900, victory    |  50.7% |                 6.3% |           9.7% |     43.6% |      49.3% |
| 1440 × 900, wall       |  98.1% |                 7.0% |          12.8% |     45.5% |      71.0% |
| 390 × 844, victory     |  48.9% |                 5.9% |           8.8% |     42.3% |      48.6% |
| 390 × 844, wall        | 100.0% |                 7.0% |          12.5% |     44.7% |      70.0% |

That test omits props, scenery, particles and shading. For a separate browser check we gave each tracked group its
own flat colour in the WebGL pass, kept the scene geometry and depth test, and read the central play area at a quarter
of each dimension every 200 ms. All five colours survived in every sample, 105 in the win and 51 at the wall per size.
The smallest visible patch was 41 samples on desktop and 24 on the phone layout. The overlay is separate from WebGL.
The linked captures show the lit scene with its interface.

## Rendering samples

The samples below describe the original gate. See [the new road measurements](NORTH.md#rendering) for this branch.

The [gate view](road/gate-1440-high.jpg) includes Brinehand, the castle-bearing beast and the crowd. These samples
used a production build in Chromium with WebGL 2, SwiftShader, pixel ratio 1 and 1,200 residents. Start at
`/?boss=ape&quality=high` or `/?boss=ape&quality=low`. Count each indexed or instanced draw once in both passes.
Check for the 1,633-triangle ape and 861-triangle castle carrier in the colour pass. Advance the game by 1/60 s
per animation callback. Discard six warmup frames, then measure 24 consecutive frames with all draws enabled.

| View               | Peak calls incl. shadows | Peak shadow calls | Median triangles | Callback ms, median / p95 | Frame interval ms, median / p95 |
| ------------------ | -----------------------: | ----------------: | ---------------: | ------------------------: | ------------------------------: |
| 1440 × 900 High    |                       93 |                51 |          230,032 |               7.7 / 11.7  |               4,766.4 / 7,949.7 |
| 390 × 844 Low      |                       72 |                42 |          155,691 |               3.85 / 8.3  |                 683.3 / 1,216.6 |

A second run counted calls without executing the draws, over 1,264 frames of the win and 615 of the wall loss at
each size. Both creatures were drawn throughout. High peaked at 100 calls in the win and 98 at the wall. Low peaked at
81 and 78. These counts include the shadow pass. Each is below the 150-call ceiling.

The callback measures simulation and submission with `performance.now()`. The interval is the difference between
successive animation frame timestamps. The software renderer missed the 16.7 ms frame target by a wide margin.
The shared host has no hardware graphics device. Sustained delivery on a phone and desktop still needs a device trace.

## Ground contact

Run `node --test src/fall.test.ts`. The test reads the final joint matrices and measures the distance from the
paving to vertices and points along triangle edges. Across 61 poses per fall it checks the shortest and tallest
residents in robes, both suits of yard mail and both road coats on the yard, slope and at the wall. The blade,
bow and rod use the in-game models. A separate case fits a test shield to the free hand alongside the blade.
At rest both a heel and the upper body must touch within 0.025 tiles. The test also checks all three foes,
including Brinehand across the crest, and replays Back through defeat at 60 Hz. The worst depth below ground
over 7,664 poses was zero.

## Remaining rough edges

The crowd can stipple between detail levels. The high guard briefly hides most of one upper arm behind the
forearm. The falling fighter relaxes the stance but still tips backwards as a unit.
