# Dry Flag

Run the lab and open `/dry-flag.html`. The deployment also serves `/dry-flag`. Nothing in the gallery imports this page.
Use `?seed=15` to return to a particular beach. A restart advances the seed. The default first beach is 13.

Drag the shovel across the beach for a ditch or down the slope for a channel. The bucket heaps sand and the hand pats it
firm. Keys 1 through 4 select tools, including a washed-up find when one is available. R starts another beach.

Each run waits for a valid shovel or bucket mark before starting the tide. The first mark also unlocks the palm and
dismisses the blue line label. That dismissal persists in local storage. The headless bot clock starts immediately so
the idle baseline still measures wave survival without any edits.

## What to watch

- The bulge in the offshore foam shows where the next wave is strongest. A high wall can send the water around its ends.
  Close the back before the two streams meet. Pale streaks of loose sand slump and scour more readily.
- The orange meter holds 18 brush marks per wave. The blue countdown beside it shows time to refill. A find anchors a
  patch of ground for free. It can be saved. Separate random streams keep that choice from changing future waves.
- The score counts full waves survived. Water reaching the foundation under the pole ends the round. The five-second
  farewell then raises the surface, sinks the castle in pieces and releases the flag. The red trail follows the
  strongest incoming current upstream at the losing tick. It highlights one path even if two sides flooded together.
- The first beach introduces a second, tiny castle. It falls when the real flow reaches its base. The hand traces a
  practice cut without changing the terrain or spending sand. The best score stays in local storage if available.

## Model and tests

`tide.ts` runs at 30 Hz, independent of drawing. The 81 by 49 cells share signed fluxes with their neighbors. A limiter
prevents a cell from sending more than it holds. Water infiltrates, so even isolated pools eventually disappear. Moving
water entrains sand and carries it to a downstream neighbor. Sediment settles where the flow slows. This is an inertial
height-field model. It cannot represent an overturning wave or water under an overhang.

The dotted foam line marks the high-water estimate if the player stops editing. A worker runs the same solver on a
snapshot after the stroke, up to the end of this wave. The line smooths the furthest reach in each column. The warning
over the flag uses the unsmoothed depth at the pole. Keep the RNGs in private fields so snapshots can be cloned.

The standalone page uses Three.js WebGL 2. A single mesh carries sand and water, with a depth-dependent color blend for
the shallows. The distant panorama is painted at resize. The governor can reduce the drawing buffer under load while
leaving the controls and sky sharp.

Run `node --test tools/dry-flag/src/dry-flag.test.ts` for hydraulic and strategy regressions. Run
`node tools/dry-flag/src/bot.ts` for all nine plans on the same 50 beaches. The table counts ties as wins. All bots call
the same brush as the pointer, at most once every two simulation ticks. The random bot picks a new offset, depth and
angle each wave. A stroke that crosses the keep wastes part of its reach.

The straight wall uses a full pass seven cells seaward. The tight arc faces the forecast, spends every third wave
closing the back and places finds near the incoming crest. The outer bank and packing variants use some turns to build a
second barrier or firm up the first. None can inspect a future wave.
