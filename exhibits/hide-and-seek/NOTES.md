# E2.5 Hide and Seek

Teaches: occlusion culling: objects inside the frustum but behind something else need not be drawn. A pyramid of depth
images makes the test cheap. It is also one frame out of date, and that has consequences. Needs: full

## Beats

- Hook: a city of tall blocks, about 190,000 objects, walked at street level. The HUD reads "in view 60,000, drawn
  3,000": everything the frustum keeps, and the few the buildings do not hide.
- Reveal: the Lens sees through walls: every object the occlusion test rejected is an orange wire ghost. A floating
  panel shows six levels of the depth pyramid, each half the size of the one before, lighter where the scene is near.
- Break it: two switches. Occlusion off: "drawn" equals "in view". Two-phase off: the test uses last frame's pyramid and
  last frame's camera, so when the camera whips sideways what it uncovers arrives a frame late. "Drawn a frame late"
  counts them; with two-phase on it is 0.
- Play: how fast the autopilot whips its head round; the far plane.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts` holds the occlusion test, written to be read and tested on the CPU: the eight corners of a sphere's box
projected to the screen, a rectangle and a nearest depth; the pyramid level at which that rectangle covers at most two
texels each way; and one comparison. `hide.tsl.ts` runs the same test in compute, for every object, every frame. The
pyramid is built by `gfx` (spike S5, D54) to the rule in `core/hiz.ts`.

Two-phase, each frame:

1. Draw what was visible last frame (and is in the frustum).
2. Build the pyramid from that depth.
3. Test everything in the frustum against it. Draw what passes and was not drawn in step 1. Remember what passed.

One-phase: test against the pyramid built at the end of last frame, projected with last frame's camera, and draw what
passes. Cheaper, and anything uncovered since last frame is missing for a frame.

What three feature is switched off: three's own culling, as everywhere. The catalog's contrast with three's per-object
occlusion queries is not built; see Build notes.

Headless tests on counts (`src/technique.test.ts`): a sphere behind a near wall in a synthetic depth image is occluded
and one in front of it is not; one that pokes past the wall's edge is not; one that crosses the near plane is never
occluded; the chosen level covers the rectangle in at most two texels each way; the city is the same for the same seed
and no prop stands inside a building.

## Targets

- Headline: drawn against in view, e.g. 3,000 of 60,000; "drawn a frame late" 0 with two-phase on and hundreds during a
  whip with it off.
- Budgets at risk: two renders of the scene a frame, about eleven pyramid dispatches and three cull dispatches, and the
  depth target at full resolution.

## Spikes

S5, depth pyramid: answered yes on the software adapter (D54), and on the iPhone 18 Pro Max on 2026-12-02 (6 levels, 683
texels, 0 wrong).

## Build notes

- **The exhibit draws its own frame.** Two-phase needs a render, a compute pass that reads its depth, and a second
  render over the first, inside one frame. `frame()` does all of that into a target of its own with a depth texture;
  kit's render then puts the picture on the screen with one quad, and draws the ghosts and the panel over it.
- **Passes per frame:** reset and first-phase cull (one dispatch each), the first render, the pyramid (about eleven
  dispatches), the second-phase cull and the second render (two-phase only), and `settle`, which counts what is visible
  now but was not drawn and remembers what is visible for next frame. Three object draws per render, all indirect.
- **"Drawn a frame late" is measured, not staged.** `settle` tests everything in the frustum against this frame's
  pyramid and counts what passes but was not drawn. In the capture, mid head-turn: 115 with one phase, 0 with two, where
  the second phase drew 132.
- **One-phase projects with last frame's camera** into last frame's pyramid, which is what makes it a frame late; and it
  draws more than two-phase (5,020 against 2,069 at the same moment), since last frame's depth fits this frame's view
  loosely.
- **The very first frame of two-phase draws nothing in its first phase** (nothing was visible "last frame") and then
  everything in view in its second. It settles on the next frame.
- **Ghosts are capped at 30,000** wire boxes; the count of hidden objects is not.
- **The panel shows six levels** of the pyramid, each in a cell the screen's shape, depth turned back into meters so the
  near walls are pale and the far end of the street dark.
- **Not built: the catalog's contrast with three's occlusion queries.** S5 answered yes, so the fallback was not needed,
  and a second technique in the same exhibit is a second idea. Recorded in D55.
- **Props stand on the pavements,** two meters either side of every street's middle stay clear. With props scattered
  over the whole street a bush at the camera's feet hid all but 33 objects: correct, and no lesson.

## Prediction (before building)

## Measurements

| Device                       | Headline number                      | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------ | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium (software) | 2,282 drawn of 73,840 in view        | 37     | 1,614  | `hook`, WebGPU off screen on SwiftShader, 960 x 540. 71,558 hidden; 115,064 triangles. GPU ms is the software adapter's timestamp: nothing to do with a phone                                                                               |
| Headless Chromium (software) | 73,840 of 73,840                     |        |        | `broken`: occlusion off, 3,814,020 triangles                                                                                                                                                                                                |
| Headless Chromium (software) | 115 drawn a frame late               |        |        | `popin`: one phase, mid head-turn. `fixed`, the same moment with two phases: 0 late, 132 drawn by the second phase                                                                                                                          |
| iPhone 18 Pro Max            | 54 of 25,269 drawn, of those in view | 2.0    | 2.5    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. inView 25,269, occluded 25,224, late 0, secondPhase 6, drawnTriangles 2,488, objects 193,600, drawCalls 3, triangles 5 |
| iPhone                       | 53 of 25,046 drawn, of those in view | 2.0    | 3.3    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. inView 25,046, occluded 25,001, late 0, secondPhase 5, drawnTriangles 2,416, objects 193,600, drawCalls 3, triangles 5 |

## What surprised me

## Explanation, in my own words

## Device quirks found
