# E4.1 Swarm

Teaches: compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and the draw
reads it without the CPU touching it. Needs: full

## Beats

- Hook: half a million particles swarm round a point that follows your finger (or the mouse). Until you touch, the point
  flies a slow figure of eight by itself.
- Reveal: the Lens colors every particle by its speed, slow blue to fast white. A panel at the screen's edge shows the
  position buffer itself, one pixel per particle, changing as the compute pass rewrites it. Single-step time (Time,
  Single step) and watch the whole buffer move by one update.
- Break it: "Update on GPU" off. The same particles are stepped in script and the buffer is uploaded whole every frame.
  "Script per frame" goes from 0 to tens of milliseconds and the frame-time strip follows; drag the count down until the
  page breathes again, and that is how many a phone can afford this way.
- Play: particle count, 50,000 to 1,000,000; how hard they are pulled.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts` is the update rule, written once in script over typed arrays: pull towards the target, swirl round it,
drag, move. `swarm.tsl.ts` is the same rule as a compute kernel, line for line, so the two paths can be compared: the
capture holds the GPU-stepped and the script-stepped swarm to the same picture. Each particle's state is two `vec4`s in
two storage buffers (`instancedArray`): position plus a per-particle "temper", and velocity. The draw is one sprite per
particle whose vertex stage reads the position buffer by instance number, as a read-only storage buffer and not as an
instanced vertex attribute (the risks table in ARCHITECTURE).

What three feature is switched off: none does this job; three's own `Points` are one pixel wide under WebGPU, so each
particle is a small camera-facing sprite. Culling is off.

Headless tests on counts (`src/technique.test.ts`): the same seed gives the same swarm to the bit; no particle escapes a
bounded distance from the target over thousands of ticks; most particles gather near the target; moving the target moves
the swarm; speeds stay under the bound the rule implies.

## Targets

- Headline: "500,000 particles" with "updated on the GPU: 500,000 a frame", against script per frame climbing past the
  frame budget with the switch off.
- Budgets at risk: GPU memory (two buffers of 16 bytes a particle: 32 MB at the million), fill rate (half a million
  overlapping sprites), and with the switch off main-thread script (5 ms) and an 8 MB upload a frame at the default.

## Spikes

None of its own. It is the first exhibit built on S4's ground (compute, storage buffers, read back), which has passed on
headless Chromium's software adapter and, on 2026-12-02, on the iPhone 18 Pro Max in the device pass.

## Build notes

- **One rule, two places.** `stepSwarm` in `technique.ts` and the kernel in `swarm.tsl.ts` are the same arithmetic in
  the same order. The capture's `script` shot is the swarm stepped in script for the same 60 opening steps and 12 frames
  as the `hook` shot stepped on the GPU; the two pictures differ in 44 pixels of 518,400, one of them visibly, which is
  float rounding in a different order.
- **Switching paths.** From GPU to script, the GPU's buffers are read back once (`getArrayBufferAsync`) and the swarm
  waits for them, a frame or two, so the script starts where the GPU stopped. From script to GPU nothing is needed: the
  script path has just uploaded both buffers.
- **What the break-it uploads.** Both buffers, whole, every frame: 32 bytes a particle, 15.6 MB at the default. The
  velocity goes up too because the Lens colors by speed.
- **Speed colors** (slow blue, cyan, fast white) are not in the shared visual language: nothing else means speed.
- **Sprites, not points.** three's `Points` are one pixel under WebGPU. Each particle is a quad turned to the camera by
  `SpriteNodeMaterial`, 5 cm wide; at 16 cm the swarm was one solid shape overdrawn about forty-five times.
- **The panel is in clip space,** a quad whose vertex stage ignores the camera, laid where the frozen inset would be. It
  shows the whole buffer, a million slots; the slots past the count are dark.
- **The million is not a capture shot.** The software adapter took more than three minutes to reach the first frame of
  it.

## Prediction (before building)

## Measurements

| Device                       | Headline number   | CPU ms | GPU ms | Notes                                                                                                                                                                                                              |
| ---------------------------- | ----------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless Chromium (software) | 500,000           | 8      | n/a    | `hook`, WebGPU off screen on SwiftShader, 960 x 540. 5 draw calls, 1,000,075 triangles. CPU ms is the frame callback                                                                                               |
| Node 26, agent's machine     | 500,000           | 5.9    | n/a    | `stepSwarm` alone: 1.1 ms for 100,000, 5.9 ms for 500,000, 11.5 ms for 1,000,000. The break-it's cost before its 15.6 MB upload                                                                                    |
| iPhone 18 Pro Max            | 500,000 particles | 1.0    | 6.0    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. gpuUpdated 500,000, scriptUpdated 0, scriptMs 0, uploadKb 0, drawCalls 5, triangles 1,000,075 |
| iPhone                       | 500,000 particles | 1.0    | 6.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. gpuUpdated 500,000, scriptUpdated 0, scriptMs 0, uploadKb 0, drawCalls 5, triangles 1,000,075 |

## What surprised me

## Explanation, in my own words

## Device quirks found
