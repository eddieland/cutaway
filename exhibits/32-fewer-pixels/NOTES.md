# E32 Fewer Pixels

Teaches: dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more than
desktops: heat. Needs: basic

## Beats

- Hook: fog rolls in over a town and thins again, by itself, in a slow cycle. Each layer of fog is a sheet of blended
  pixels over most of the screen, so the frame gets slower as it thickens. A plot stands in the sky: the pixel ratio as
  a staircase and the frame time as a line against its budget. As the fog thickens the staircase steps down and the
  frame time comes back under the line; as it clears, the staircase climbs again. The headline reads "pixels drawn N of
  M", M being the screen at its own resolution. If the device never slows, the next cycle brings twice the fog.
- Reveal: the Lens, as a wipe or a circle. Its side of the screen is drawn at the device's own resolution; the rest is
  what the governor is really showing, scaled up. This costs a second render of the scene while the Lens is out.
- Break it: Governor off. The resolution is locked at native; raise the fog and the frame-time strip climbs over its
  budget and stays there.
- Play: fog, from none to 96 layers (moving the slider takes it off autopilot; Auto hands it back), and the floor the
  governor may not go below (half, three quarters, or all of the screen's CSS resolution).
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The governor has run in every exhibit since Phase 1, and it is the page to read: `packages/core/src/governor.ts`, about
sixty lines. Feed it one frame time a frame. Twenty frames more than a fifth over budget and it lowers the pixel ratio a
quarter; three calm seconds and it tries a quarter higher, waiting twice as long after each raise that had to be undone.
`src/technique.ts` is the exhibit's half: the two settings it changes, the fog that is the load, and the autopilot that
pushes the device until the governor has something to do.

What the governor changes is the size of the canvas's drawing buffer (`renderer.setPixelRatio`); the browser scales the
canvas back up to the page. Nothing of three's is switched off here: three has no dynamic resolution of its own.

## Targets

- Headline: with the governor on, the frame time returns under its budget within a second or two of the fog thickening,
  on both reference phones; locked at native it does not.
- Budgets at risk: the frame, by design. The fog is one draw call however thick it is.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                                          | Headline number                   | CPU ms | GPU ms | Notes                                                                                                                                                                                               |
| ----------------------------------------------- | --------------------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | pixels drawn 129,600 of 518,400   | n/a    | n/a    | The capture names the pixel ratio (0.5 here); its frame times, seconds each, mean nothing                                                                                                           |
| iPhone 18 Pro Max                               | 337,040 of 1,348,160 pixels drawn | 2.0    | 6.4    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 30.0 ms; 1 long of 601. Pixel ratio 1.00. ratio 1, layers 12, changes 1, overBudget 0, drawCalls 23, triangles 2,105,349 |
| Reference phone 2                               |                                   |        |        |                                                                                                                                                                                                     |

Counts from the capture shots (960 x 540, seed 1, 20,000 objects, twelve layers of fog): 23 draw calls and 2.1 million
triangles at either resolution, since the technique changes neither. With the Lens out, 47 draw calls and 4.2 million
triangles: the scene is drawn twice (D39). In the phone-shaped capture (390 x 844, device pixel ratio 2) the headline
reads 329,160 of 1,316,640 at a ratio of 1.

One live run, not a capture: 75 seconds in headless Chromium with the governor on and 1,000 objects. At half a second a
frame on the software renderer every frame is "slow", and the governor stepped from 1 down to its floor of 0.5 in two
changes, as it should. That is the only time the governor has been seen to act in a browser.

### What a modelled phone does

From `src/technique.test.ts`, which runs the governor and the fog's autopilot against a made-up device whose frame costs
4 ms plus so much for every million pixels of every layer of fog, on a 390 x 844 screen at a pixel ratio of 2, for six
cycles of fog (216 seconds). "Over budget" is the governor's own measure: more than a fifth over 16.7 ms.

| Device (ms per layer per megapixel) | Governor | Resolution changes | Lowest ratio | Frames over budget | Slowest frame | Fog's peak |
| ----------------------------------- | -------- | ------------------ | ------------ | ------------------ | ------------- | ---------- |
| Fast (0.15)                         | on       | 10                 | 1.75         | 0.8%               | 23 ms         | 96 layers  |
| Middling (1.5)                      | on       | 18                 | 1.5          | 1.5%               | 22 ms         | 12 layers  |
| Middling (1.5)                      | locked   | 0                  | 2            | 39.8%              | 28 ms         | 12 layers  |
| Slow (40)                           | on       | 16                 | 0.5          | 35.5%              | 109 ms        | 4 layers   |
| Slow (40)                           | locked   | 0                  | 2            | 100%               | 636 ms        | 12 layers  |

The fast device shrugs off the first three cycles, so the autopilot doubles the fog until the governor has work. The
slow one cannot hold its frames even on the floor, so the autopilot thins the fog to four layers; a floor is a floor.
These are a model's numbers. No real GPU was asked.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

## For the device pass

Everything this exhibit claims is about frame time, and only a real GPU has one:

- Does the fog slow the frame at all? It is meant to be the frame's whole cost. If twelve layers do nothing on a phone,
  note how many it takes; if the autopilot reaches 96 and the staircase is still flat, the load needs to be heavier.
- With the governor on, does the frame-time strip come back under its line within a second or two of the fog thickening?
  Does the staircase climb back as it clears?
- Governor off, Fog at 96: does the strip stay over the line? Does the phone get warm, and does the same scene then run
  slower than it did cold (the catalogue's "heat")?
- Can a change of resolution be felt as a hitch? The drawing buffer is reallocated at each step.
- Lens out: is the difference between the two sides visible at 0.75? At 0.5? On a phone's small, dense screen the honest
  answer may be "barely", which is the reason phones can afford this.
- The plot: can it be read in portrait, in daylight? Are its labels clear of the HUD?
- Does a pixel ratio below 1 look acceptable on a desktop screen whose own ratio is 1?
- Everything on the WebGPU backend: every check so far ran on WebGL 2 (D13). The off-screen frame the Lens compares with
  is a half-float, four-sample render target, which has only been made there.
