# E2.1 The Draw Call Tax

Teaches: every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call. Needs:
basic

## Beats

- Hook: a park of 20,000 objects, the bushes swaying, turning on the dark stage. The headline reads "draw calls 3".
- Reveal: the slider "Objects per draw call", or Sweep, which moves it for you. As it goes from 20,000 toward 10 the
  picture does not change, the headline climbs to 2,000, and a plot standing above the park draws itself: draw calls
  along the bottom, the renderer's time up the side. It is a straight line, and its slope is printed on it.
- Break it: Instancing off, which is the far end of that slider: ten objects per call, 2,000 calls. That is the cap; one
  call per object would be 20,000.
- Play: the slider itself.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

Instancing itself is `packages/gfx/src/instances.ts`, in use since E1.1 (D12). `technique.ts` is the arithmetic round
it:

1. `drawsFor`: cut a count into draw calls of at most so many objects, with a cap.
2. `TaxPlot`: one point per slider position visited, each a running average of the renderer's time at that many calls.
3. `fitTax`: the least-squares line through the points. Its slope is the cost of one draw call.

The many-meshes path, "purely for comparison" as the catalog has it, is `InstanceSet.setPerDraw`: the same instances
drawn by several meshes, each taking its own stretch of the slot list. three's `InstancedMesh` is not used, and its
culling is off.

Headless tests, on counts: 20,000 objects of three kinds are three calls; fewer per call is never fewer calls and no
object is left out; the cap holds; the park is the same for a seed; a line through costs that are "fixed plus so much
per call" gives back the price of a call.

## Targets

- Headline: draw calls, 3 against 2,000 for the same picture.
- Done when the plot shows the linear cost on the phone.
- Budgets at risk: draw calls, on purpose (the budget is 150 and the switch asks for 2,000), and triangles: the park is
  1.49 million, all in view.

## Spikes

None.

## Build notes

- **Bushes, not trees.** The kit is a city kit and has no tree (D15). The park is 17,000 bushes, 2,000 benches and 1,000
  street lights: three models, so three draw calls.
- **The time plotted is the renderer's call,** `gfx.lastFrame.renderMs`: the main-thread time three spends submitting
  the scene. It is where the per-call work is. A point's first frame is thrown away, since new meshes are being set up
  in it.
- **The cap.** Each kind is cut into at most 1,700 pieces, and the slider stops at ten objects per call: 2,000 calls.
- **The plot is in the world,** drawn with debug lines above the park and turned to face the camera. It is not a DOM
  widget, so it is in every capture and in the observer's language of thin bright lines.
- **Same picture.** The capture compares the break-it shot with the hook: 288 pixels differ, all of them the plot's own
  mark for where the slider is.
- **The Lens shows nothing new here.** Objects in a call are not near each other, so there is no shape to a call that
  could be drawn.
- **What the software renderer said.** In headless Chromium on WebGL 2 the line's slope is about 0.3 ms per call: 3
  calls cost 0.6 ms and 2,000 cost 110 ms. A real GPU's driver will be many times cheaper per call; the shape of the
  line is the claim, not the number.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                | CPU ms                                       | GPU ms | Notes                                                                                                                                                                                                                   |
| ------------------------------------ | ------------------------------ | -------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, WebGL 2, software | 3 draw calls; 2,000 at the cap | 0.6 in the renderer at 3 calls; 110 at 2,000 | n/a    | About 320 µs per call. Software-rendered                                                                                                                                                                                |
| iPhone 18 Pro Max                    | 3 draw calls                   | 1.0                                          | 4.3    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 602. Pixel ratio 2.00. objects 20,000, perDraw 20,000, renderMs 0.82, taxUs 0, points 1, drawCalls 6, triangles 1,488,065 |
| iPhone                               | 3 draw calls                   | 2.0                                          | 4.3    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 600. Pixel ratio 2.00. objects 20,000, perDraw 20,000, renderMs 0.91, taxUs 0, points 1, drawCalls 6, triangles 1,488,065 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The numbers to bring back: "per draw call, µs" after a Sweep, on each
phone, and whether 1.49 million triangles leave room to see it.
