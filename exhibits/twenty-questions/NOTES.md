# E5.7 Twenty Questions

Teaches: a ray does not ask every box. It asks a tree of boxes, and a box it misses rules out everything inside: E2.3's
hierarchy, asked by a ray instead of by a frustum. Needs: basic

## Beats

- Hook: E2.2's town of 50,000 objects, each as its own bounding box, drawn by rays from a rooftop near the middle. No
  triangle of the town is drawn. The headline is "box tests a ray": the mean over 576 rays of the picture, walked in
  script each time the picture is traced.
- Reveal: the Lens is a heat map of box tests a pixel, cool for a few and hot for many: the open ground is cool and the
  rays that graze the roofs towards the horizon are hot. Freeze, and the view flies out: the town is traced again from
  outside, the camera is an eye and a screen with rays leaving it, and one ray's boxes appear in the order it asked
  them, ten a second: a box it went inside yellow, a box it missed red and dashed, the box it stopped on green. Tap near
  a ray's end to follow another.
- Break it: Use the tree off. In a strip down the middle of the picture every box is asked for every ray. The picture in
  the strip is the same; under the Lens the strip is solid hot, and "tests a ray in the strip" reads the number of
  boxes.
- Play: Objects in the town, 1,000 to 100,000, beside a headline that about doubles. Steps a walk may take: turn it down
  and walks are cut off, counted, and their pixels hatched.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`: the test of one box (E5.6's), then the walk. E2.3's tree is laid out as a list in the order a walk
visits it, and each node carries one more number, `miss`: where to go when the ray misses it. A hit goes to the next
node, a miss follows the link, and the walk is one loop with no stack. A box only counts as met if the ray enters it
nearer than the nearest hit so far, which is what keeps the count small. `askEveryBox` is the break-it state.

The tree and its layout are `buildRayTree` in `core/ray-walk.ts`, the walk that spike SR1 checked on the phone. The
fragment stage's copy of the walk is `gfx/ray-town.tsl.ts`, shared with E5.8, and `core/ray-light.ts` is its reference
in script.

Track R's rules, as this exhibit keeps them:

1. _Rays are a budget._ The trace target is `traceSize(canvas, 1 ray a pixel, 740,000)` (D80). "Rays this frame" is on
   the HUD. While frozen the observer's view is a second trace of the same size, and its rays are counted too.
2. _Settle, then stop._ Neither picture is traced again until its camera, its size or a control changes.
3. _Every loop ends._ A walk has at most 512 steps, fewer with the slider. A walk that runs out is counted on the HUD
   (of the 576 sampled) and its pixel is hatched yellow and black. At 512 none is cut off, in any town size.
4. _Script is the reference._ A capture draws which box each pixel found and how many tests it took, reads it back and
   compares both with `technique.ts` for every pixel, strip included. 0 pixels differ in every shot, on WebGL 2 and on
   WebGPU (the `webgpu` shot).
5. _Nothing ahead of need._ `core/ray-light.ts` and `gfx/ray-town` hold a second ray towards the sun that this exhibit
   does not send: they were written once for E5.7 and E5.8 together (D82).

Things the brief did not say, or said differently, chosen here:

- _"Tests a ray stays in the tens" is not what was measured._ From this rooftop a ray asks about 34 boxes of 1,001 and
  about 75 of 50,001 and 84 of 100,001; the headless test's camera gives 42 and 101. A hundred times the boxes costs
  about twice the tests, which is the lesson, but the number passes a hundred.
- _Leaf size is not a control._ The walk that was checked has one box a leaf. The second play control is the step limit,
  which also makes rule 3 visible.
- _The observer's view is traced too,_ not drawn with triangles (D82): the same town from outside, on a backdrop behind
  the debug lines. 50,000 kit models unculled is E2.2's break-it state, and not something to draw for a reveal. The
  lines are therefore never hidden behind a building.
- _The strip is one column in 160, at least two:_ four pixels wide on the phone's target. At 50,000 boxes that is about
  230 million box tests a traced frame, which the phone has to measure.
- _The break-it capture uses 10,000 objects:_ at 50,000 the software renderer takes minutes over the strip.

## Targets

- Headline: the human's to predict (the brief leaves it as ??).
- Done when: the walk drawn in the world can be followed box by box, and the phone holds 60 fps while the view moves.
- Budgets at risk: fill, at about 75 box tests for each of 740,000 rays; and the break-it strip.

## Spikes

SR1 and SR2, answered on the iPhone on 2026-12-04 (D80). The walk here is the one they ran.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number    | CPU ms | GPU ms | Notes                                                                                                                                                                                                      |
| ------------------------------------ | ------------------ | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 75                 | n/a    | n/a    | Agent's capture, webgl2, shot `hook`: 50,001 boxes, 480 by 270, 0 unlike script                                                                                                                            |
| Headless Chromium, software renderer | 75                 | n/a    | n/a    | Shot `webgpu`: the same on the WebGPU backend, 0 unlike script                                                                                                                                             |
| Headless Chromium, software renderer | 34                 | n/a    | n/a    | Shot `small`: 1,001 boxes. Shot `large`, 100,001 boxes: 84                                                                                                                                                 |
| Headless Chromium, software renderer | 63                 | n/a    | n/a    | Shot `broken`: 10,001 boxes, every one asked in the strip, 0 unlike script                                                                                                                                 |
| Headless Chromium, software renderer | 48                 | n/a    | n/a    | Shot `cut`: 48 steps a walk; 517 of 576 sampled walks cut off                                                                                                                                              |
| Node                                 | n/a                | 51     | n/a    | `buildRayTree` over 50,001 boxes; 140 ms over 100,001                                                                                                                                                      |
| iPhone                               | 74 box tests a ray | 1.0    | 0.6    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. boxes 50,001, rays 0, strip 0, cutOff 0, disagree 0, drawCalls 2, triangles 3         |
| iPhone                               | 71 box tests a ray | 2.0    | 9.6    | Device pass 2026-12-17, webgpu, shot `moving`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 602. Pixel ratio 2.00. boxes 50,001, rays 739,211, strip 0, cutOff 0, disagree 0, drawCalls 2, triangles 3 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17): 60 fps
at rest and while tracing; the `moving` shot's 739,211 rays a frame took 5.44 ms of GPU at p50 (5.67 at p95), at 71 box
tests a ray into 50,001 boxes: about 136,000 rays a millisecond, under the 185,000 the ray budget assumes, so the rays
are over their 4 ms (D80). The pass that shows the picture took a further 4.24 ms, and the GPU frame was 9.6 ms. No walk
was cut off. The strip, where every box is asked, was not switched on.
