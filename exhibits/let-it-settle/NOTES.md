# E4.5 Let It Settle

Teaches: sleeping: simulate only what can still move. A cell of sand is checked only when its height, or a neighbor's,
changed in the last tick; the rest of the table costs nothing. Needs: basic

## Beats

- Hook: a kinetic sand table about a meter across. A steel ball, driven along a track, draws a star through a bed raked
  in a spiral by some earlier pattern. Behind it is a groove with a ridge on each side, slid to the angle of repose. The
  HUD reads "cells checked this tick: about 500 of 113,424".
- Reveal: the Lens turns the bed into a blueprint, relief-shaded with a contour every two millimeters. The only green is
  a thin band following the ball: hatched where a cell was checked, solid where grains moved. Lower the angle of repose
  and every cell wakes at once, the star's ridges slump, and the green drains away as the table settles.
- Break it: Sleeping sand off. Every cell is checked every tick. The picture does not change: the capture's `broken`
  shot is the `hook` shot pixel for pixel. The headline goes to 113,424 and the simulation's time goes up about a
  hundredfold.
- Play: angle of repose (15° to 50°), ball speed (3 to 30 cm/s), and the track: star, rose, or a spiral that rakes the
  table smooth. Changing the track sends the ball straight to the new one's start, plowing as it goes.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`src/technique.ts`, written to be read top to bottom.

- The bed is a 384 by 384 grid of 2.5 mm cells, with a round table of 113,424 cells inside a solid border. Each cell
  holds a whole number of grains, a quarter of a millimeter each: its height. Grains are only ever moved, so the total
  is exact, and the HUD and every capture shot show the same 2,778,980.
- Rule 1, the ball: sand above the ball's underside is pushed straight out from its center to a cell just past its edge.
  Cells under the ball refuse sand that would slide in, since the ball is in the way.
- Rule 2, repose: a cell standing more than the angle of repose above one of its eight neighbors offers half the excess
  to the one it stands highest above. A receiver accepts one offer a tick, the largest.
- Moves are decided from the heights at the start of the tick and applied afterwards, so the order cells are visited in
  cannot change the result. With one move in and one out per cell, the sum of height squared falls with every move, so
  every avalanche ends.
- Sleeping: a cell can only become unstable if its own height or a neighbor's changed, or if the ball has just rolled
  off a neighbor. Each tick therefore checks only the cells that changed in the last one, their neighbors, and the cells
  the ball has just left. A new angle of repose wakes every cell.

What three feature is switched off: none does this job. Culling is off as everywhere. The bed is one mesh with a vertex
per cell, and the vertex stage reads each height from a 384 by 384 RG8 texture (grains in red, awake or moved in green).

Headless tests, on counts (`src/technique.test.ts`): the starting bed is stable at 20° and above; no grain is made or
lost over 3,000 ticks of plowing and slumping; sleeping and checking every cell give the same table, cell for cell, over
400 ticks with a change of angle in the middle; with the ball moving, under 3% of the table is checked per tick; stop
the ball and the table falls asleep with no slope steeper than repose; a slump from 34° to 15° moves over a thousand
cells at once and then settles; the ball cuts a groove to the floor and heaps a ridge; every track keeps the ball inside
the rim at a steady speed.

## Targets

- Headline: "cells checked this tick: about 500 of 113,424", against "113,424 of 113,424" with sleeping off.
- Budget at risk: main-thread script, 5 ms, with sleeping off. A full check is 2 to 3 ms a tick on the agent's machine,
  and the clock may run up to four ticks a frame. With sleeping on, a tick is a few hundredths of a millisecond.
- Also at risk, whatever the switch says: the copy into the texture walks all 147,456 cells every frame (one loop of
  byte writes), and the 295 kB texture is uploaded every frame. The bed is 228,000 triangles in one draw.

## Spikes

None.

## Build notes

- **Cells, not loose particles.** A grain is counted, not tracked: a cell holds a stack, and the physics moves grains
  between stacks. Tracking every grain as its own body cannot resolve a groove 25 mm wide on a table a meter across at
  60 fps on a phone (D51). The rules are a sandpile model; the angle of repose is the one real material property.
- **Same answer, provably.** The break-it switch is only honest if sleeping changes the work and not the result. A test
  runs both modes side by side and compares every cell, and the capture compares the pictures. Two gaps the test found
  while this was built: a cell next to one the ball had just left could slide without any height changing, and waking
  covered cells every tick to cover that kept a resting ball awake forever. Waking only the cells the ball has just left
  closes both.
- **The ball is fast-forwarded.** A real table's ball crawls at a centimeter or two a second. The default here is 15
  cm/s, one cell a tick, so the hook moves.
- **Relief is exaggerated** two and a half times in the normals only, so a 10 mm ridge reads from a meter and a half.
  Heights are true.
- **The opening.** 2,400 ticks run before the first frame, about 70 ms in Node, so the hook opens on a pattern half
  drawn. An angle of repose from the link is applied on the first live tick, so the `slump` link shows the slump.
- The URL parameter for ball speed is `pace`: kit already owns `speed`, the clock's.

## Prediction (before building)

## Measurements

| Device                       | Headline number                        | CPU ms | GPU ms | Notes                                                                                                                                                                                                    |
| ---------------------------- | -------------------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium (software) | 519 of 113,424                         | 0.03   | n/a    | `hook` shot, WebGL 2 on SwiftShader, 960 x 540. Simulation 0.03 ms a tick, 113 cells sliding, 4 draw calls, 228,211 triangles. Not a frame time                                                          |
| Headless Chromium (software) | 113,424 of 113,424                     | 2.0    | n/a    | `broken` shot. Same 113 cells sliding; 0 pixels differ from `hook`                                                                                                                                       |
| Headless Chromium (software) | 39,544 of 113,424                      | 2.4    | n/a    | `slump` shot, 34° to 18°, twelve ticks on: 13,747 cells sliding                                                                                                                                          |
| Node 26, agent's machine     | 486 of 113,424 (avg)                   | 0.029  | n/a    | `tick` alone on the star track, 600 ticks after 600 of warm-up: at most 642 cells; every cell 2.8 ms. A slump to 20° settles in 48 ticks                                                                 |
| iPhone 18 Pro Max            | 427 of 113,424 cells checked this tick | 2.0    | 1.8    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 32.0 ms; 1 long of 601. Pixel ratio 2.00. sliding 77, pushed 50, simMs 0.11, grains 2,778,980, drawCalls 4, triangles 228,211 |
| iPhone                       | 427 of 113,424 cells checked this tick | 2.0    | 2.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 26.0 ms; 1 long of 601. Pixel ratio 2.00. sliding 77, pushed 50, simMs 0.05, grains 2,778,980, drawCalls 4, triangles 228,211 |

## What surprised me

## Explanation, in my own words

## Device quirks found
