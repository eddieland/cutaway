# E2.4 The Sieve

Teaches: GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes the
draw's instance count itself. CPU cost stops depending on how many objects exist. Needs: full

## Beats

- Hook: a field of a million crates and bushes, flown over at eye height. The HUD reads "drawn 9,800 of 1,000,000" and
  the main thread's culling cost is a hundredth of a millisecond.
- Reveal: a strip along the screen edge is the survival buffer drawn as pixels, one per instance in buffer order. The
  field is laid out in that order, so the strip is a map of it, and the frustum is a lit wedge sweeping across it as the
  camera turns. Freeze detaches the culling camera, as in E2.2, and the observer sees the wedge in the world.
- Break it: "Cull on GPU" off. E2.2's loop runs over all of them in script and uploads the survivors' list. A plot of
  main-thread cull time against object count draws two lines as the count is dragged (or swept): flat for the GPU,
  climbing for the CPU.
- Play: object count, 10,000 to 1,000,000; the far plane.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The GPU half is in `gfx` because the capstone will reuse it: `packages/gfx/src/gpu-cull.tsl.ts` is the page to read. A
compute pass runs one thread per instance, tests its bounding sphere against the six planes of the culling camera, and,
if it survives, takes a place in its kind's stretch of a visible-index list with an `atomicAdd` on the indirect draw's
own instance count. So the same pass compacts the list and writes the draw's arguments. One indirect draw per kind of
model reads its stretch: instance N of the draw is the Nth survivor.

`technique.ts` here is the rest: the field (a jittered grid, side √N, kind by instance number), the CPU path (E2.2's
loop over the same sphere buffer, filling the same list), and the plot's bookkeeping.

What three feature is switched off: three's own culling, as everywhere. And three's `renderer.info` does not count
indirect draws at all in r187, so the HUD counts them itself.

Headless tests on counts (`src/technique.test.ts`): the field is the same for the same seed; every instance's sphere
contains its model; the CPU path's lists hold exactly the spheres the frustum test keeps, each in its own kind's list;
the plot keeps one point per count and per path. The GPU path is checked against the CPU path by a device-pass probe
(`gpu-cull` in `gfx/probes.ts`) and by the exhibit itself, which reads the GPU's count back and compares it with a CPU
count of the same frame in the capture (`agree`).

## Targets

- Headline: "drawn 9,800 of 1,000,000", main-thread cull 0.01 ms on the GPU path against tens of milliseconds on the CPU
  path at a million.
- Budgets at risk: GPU memory (40 bytes an instance, 40 MB at the million), the vertex stage reading through two storage
  buffers, and a cull dispatch of a million threads on a phone.

## Spikes

S4, indirect on device: the probe has passed on headless Chromium's software adapter, and a third probe now checks the
whole culler against the CPU. Both passed on the iPhone 18 Pro Max on 2026-12-02 (the GPU kept 34,325 of 200,000, the
CPU the same, 0 disagree).

## Build notes

- **The arguments are the counter.** The cull pass's `atomicAdd` is made on the indirect draw's own instance count, so
  compacting the list and writing the draw are one step; a one-thread pass before it zeroes the counts. The probes in
  `gfx` used a separate counter and a second pass to copy it; this needs neither.
- **Kind by instance number.** Object i is of kind `i mod 3`, and each kind's survivors go to its own third of the list.
  So the count slider can change how many objects exist without anything being sorted.
- **A field that grows with the count.** One object every 0.6 m, side √N: dragging the count from 10,000 to a million
  makes the field bigger, not denser, and about 10,500 stay in view on the desktop capture either way (2,800 in
  portrait). That is the lesson's shape: the work that the CPU path does grows with what exists, what is drawn does not.
- **The strip is a map** because buffer order is the field's row order. Each strip pixel shows the share of the 16
  objects it samples that survived; the culling camera is a yellow dot. At a million the 60 m frustum is a small wedge
  of a 600 m field.
- **Agreement, checked live.** In a capture (or with `&check=1`) each read-back of the GPU's counts is compared with a
  CPU count for the same planes: "GPU and CPU disagree by 0" in every shot. The read-back is a frame or two behind the
  frame it describes, and only one is in flight at a time.
- **three's `renderer.info` does not count indirect draws** (r187: the indirect branches skip `info.update`). "draw
  calls 4, triangles 5" on the HUD are the ground and the strip; the field's draws and triangles are counted from the
  read-back counts.
- **The plot** is drawn with the debug lines, placed just in front of the view camera so that it sits still on the
  screen (`xray.ts`). The time plotted is the main thread's share of culling: on the GPU path, setting six planes and
  encoding two dispatches; on the CPU path, E2.2's loop and the list's copy into the upload buffer. Neither includes the
  upload itself.

## Prediction (before building)

## Measurements

| Device                       | Headline number           | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium (software) | 10,563 of 1,000,000 drawn | 0.9    | n/a    | `hook`, WebGPU off screen on SwiftShader, 960 x 540. CPU ms is the main thread's cull: six planes and two dispatches. 437,304 triangles in 3 indirect draws                                                                            |
| Headless Chromium (software) | 10,562 of 1,000,000 drawn | 12.8   | n/a    | `broken`: E2.2's loop over the million in script, and a 41 kB list uploaded                                                                                                                                                            |
| Headless Chromium (software) | plot, 22 points           |        |        | `plot`: the GPU line stays near 1 ms from 10,000 to 1,000,000; the CPU line climbs to about 11 ms                                                                                                                                      |
| iPhone 18 Pro Max            | 3,471 of 1,000,000 drawn  | 1.0    | 1.3    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 601. Pixel ratio 2.00. tested 1,000,000, cullMs 0.24, uploadKb 0, drawnTriangles 143,544, points 1, disagree 0, drawCalls 4, triangles 5 |
| iPhone                       | 3,448 of 1,000,000 drawn  | 2.0    | 2.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. tested 1,000,000, cullMs 0.32, uploadKb 0, drawnTriangles 142,756, points 1, disagree 0, drawCalls 4, triangles 5 |

## What surprised me

## Explanation, in my own words

## Device quirks found

- Headless Chromium's software adapter (SwiftShader): uploading only the first n entries of the survival buffer
  (`addUpdateRange`) on the CPU path lost the device within seconds, every time; uploading it whole did not. The same
  ranged upload of the visible list is fine. The CPU path uploads the survival buffer whole. Not seen on any phone yet.
