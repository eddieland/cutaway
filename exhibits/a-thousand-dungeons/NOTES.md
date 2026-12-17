# E6.14 A Thousand Dungeons

Teaches: a generator is tuned by looking at everything it makes, not at one result. Measure every level, look at the
spread, and test each one: what fails is made again. Needs: basic

## Beats

- Hook: a floor of 1,024 dungeon plans, seeds 1 to 1,024, drawn in one call. Drag a slider and every one of them is made
  again, 128 a tick.
- Reveal: Sort. Every plan slides from its place on the floor to its place in a chart that stands in the world: dead
  ends across, the walk to the farthest room up, and the plans of one bin stacked behind each other, so that the depth
  of a stack is how common that kind of level is. The odd ones are the short stacks at the edges. Tap a plan and it
  opens full size beside the chart, with its seed and its numbers. Under the Lens every plan is tinted by how far its
  farthest room is, cold for short levels and warm for long ones, so the spread shows on the floor too.
- Break it: Test off. The plans whose farthest room is too near stay, hatched red: "unfit plans on the floor 70 of
  1,024". With the test on each is made again from its next seed until one passes: 0 unfit, and "made again 74" is what
  that cost. A dashed red line across the chart is where the test cuts the cloud.
- Play: E6.5's loop chance, room size and split depth, which move the whole cloud; how far the far room must be, which
  moves the line.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`. `measure` reads four numbers off a dungeon's graph: dead ends, the farthest room in corridors,
loops, and how many of E6.13's three locks found a bridge (E6.13's `designLevel`, now in `core`). `Floor` makes the
plans a slice at a time: generate, measure, test, and while the test fails make again from the seed 1,024 on, at most
twelve times. `sortIntoBins` gives each plan its bin and its place in the bin's stack.

Each plan's tiles go into one 1,536 by 1,536 single-channel texture, a 48 by 48 square each, with mipmaps.

three's culling is off, and nothing of three's is the lesson.

Things the brief did not say, or said differently, chosen here:

- _One mesh of 1,024 quads, not 1,024 instances of one quad._ The brief says instanced quads in one call. Each card
  needs two places of its own, on the floor and in the chart, for all four corners, and a plain mesh with a second
  position attribute does that with no instancing at all. It is still one draw.
- _The chart has depth._ "Each plan a tile in its bin" would put ninety-seven tiles in the fullest bin; they stand
  behind each other, 45 cm apart, and less when a slider makes one bin very full.
- _A plan made again takes the seed 1,024 on,_ so that no two plans on the floor ever share a seed.
- _A test that cannot be passed is given up on_ after twelve tries, and the plan is left unfit and counted. "Far room at
  least 8" fails 721 plans at first, costs 2,405 dungeons, and still leaves 5.
- _E6.13's solver as a measure_ became "locks that found a bridge", 0 to 3: with E6.13's rules on, every level can be
  finished, so "finishable" would be the same for all of them. It is measured and kept, and not yet on the chart.

## Targets

- Headline: 0 unfit with the test, 70 of 1,024 without it (D74's number).
- Budgets at risk: script while a slider is dragged. 1,024 dungeons with their measures take 80 ms in Node (D74 measured
  34 ms without E6.13's level design), 100 ms in the capture's browser, spread over eight ticks; and each slice uploads
  the 2.4 MB atlas again.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                     | CPU ms | GPU ms | Notes                                                                                                                                                                                                |
| ------------------------------------ | ----------------------------------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 0 of 1,024                          | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 70 failed at first, 74 made again; 2 draws, 2,049 tris                                                                                            |
| Headless Chromium, software renderer | 70 of 1,024                         | n/a    | n/a    | Shot `untested`: the test off                                                                                                                                                                        |
| Headless Chromium, software renderer | 440 of 1,024                        | n/a    | n/a    | Shot `loops`: loop chance 1, test off                                                                                                                                                                |
| iPhone                               | 0 of 1,024 unfit plans on the floor | 1.0    | 1.0    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. failed 70, again 74, tries 2, made 1,024, work 71, drawCalls 2, triangles 2,049 |
| iPhone                               | 0 of 1,024 unfit plans on the floor | 1.0    | 1.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 40.0 ms; 1 long of 601. Pixel ratio 2.00. failed 70, again 74, tries 2, made 1,024, work 73, drawCalls 2, triangles 2,049 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found
