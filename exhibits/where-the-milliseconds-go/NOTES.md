# E5.1 Where the Milliseconds Go

Teaches: a frame is a sequence of passes, each with a cost, and the GPU can time them. Needs: full (a device without
timestamp queries still runs it, with every number marked as the CPU's time to submit)

## Beats

- Hook: a small town at dusk, its street lamps glowing through bloom, the sun swinging slowly so the shadows sweep. Tap
  Explode: the picture lifts off the screen and separates into floating layers, one per pass, back to front in the order
  they ran: the shadow map, the lit scene, the bloom, the composite. Each is labeled with its milliseconds.
- Reveal: the gaps between the layers are the milliseconds. The stack runs from the frame's first instant at the back to
  its last at the front, along a ruler marked in milliseconds, so the space each pass takes up is its time on the GPU.
  Toggle Shadows and the shadow map's layer drops out and the stack shortens by its width; toggle Post and the bloom and
  composite layers go, and the scene draws straight to the screen.
- Break it: Per-pass timing off. The same frame, timed only as a whole, as a frame-time strip does: the layers fuse into
  one slab labeled with the total, and there is no longer any way to say which pass to cut.
- Play: the shadow map's size (512 to 4,096 texels a side). The shadow layer's width follows the choice; the others do
  not move.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`: the frame plan (which passes run, in what order, reading what, for the three switches) and the
exploded layout (where each layer stands on the stack, from the milliseconds per pass). The timing itself is the pass
ledger built for Phase 7 (`packages/core/src/pass-ledger.ts`, D57): three writes a timestamp pair around every pass it
encodes, under an id of its own; the exhibit says which label each stretch of drawing belongs to, and the ledger sums
the answers by label once they come back, a frame or two later.

Switched off: three's own shadow maps and its post-processing stack. Both would hide their passes inside one
`renderer.render`, where they cannot be labeled apart. The shadow map here is a depth render from the sun and four taps
of a comparison in the scene's material; the bloom is a bright pass and a two-pass blur at half resolution; the
composite adds them, tone maps and vignettes.

## Targets

- Headline: GPU time for the frame in microseconds, from timestamp queries. On the reference iPhone at pixel ratio 2, an
  estimate before measuring: about 2,000 to 4,000 µs, the scene the largest layer and the bloom second.
- Budgets at risk: the frame (bloom is three full-screen passes at half resolution) and GPU memory: a half-float color
  target at the drawing buffer's size, two half-resolution bloom targets, and the shadow map (64 MB at 4,096 a side with
  its depth, which is why that size is a choice and not the default).

## Spikes

None: the timing spike was step 1 of Phase 7 (D57). Off screen on the software adapter, timestamp queries exist and
answer per pass.

## Prediction (before building)

_For the human._

## Measurements

| Device                                                | Headline number                 | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software WebGPU off screen (agent) | GPU microseconds: about 230,000 | n/a    | 229.8  | Capture `hook`, 960 x 540. Per pass, software ms: scene 88.1, composite 84.2 (the last pass, to the screen), bloom 32.2, shadow 25.4. Shadows off: no shadow pass; Post off: no bloom or composite. A software renderer's shares, not a phone's                                                                                                 |
| iPhone 18 Pro Max                                     | 3,876 GPU microseconds          | 2.0    | 4.1    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. passes 4, timed 4, shadowMs 0.21, sceneMs 0.64, bloomMs 1.84, compositeMs 1.19, passDraws 39, drawCalls 2, triangles 3. Passes, p50 / p95: bloom 1.91 / 2.01, composite 1.17 / 1.55, scene 0.66 / 0.69, shadow 0.21 / 0.22 |
| iPhone                                                | 3,697 GPU microseconds          | 2.0    | 3.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 24.0 ms; 0 long of 601. Pixel ratio 2.00. passes 4, timed 4, shadowMs 0.21, sceneMs 0.63, bloomMs 1.75, compositeMs 1.10, passDraws 39, drawCalls 2, triangles 3                                                                                                     |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found
