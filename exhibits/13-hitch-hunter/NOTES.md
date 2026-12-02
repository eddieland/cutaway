# E13 Hitch Hunter

Teaches: the enemy of streaming is the single slow frame. Where hitches come from (decoding on the main thread,
uploading too much at once, compiling a pipeline on first use) and the budget discipline that removes them. Needs: basic

## Beats

- Hook: the Conveyor's world at 16 m/s with a seismograph strip above the captions. Each column is a frame; the grey is
  everything the frame did, and the coloured part at its foot is streaming work (decode cyan, upload yellow, compile
  orange). With every protection on, the coloured part stays a sliver and "hitches" reads 0.
- Reveal: tap a flag. A card opens with that frame as a stacked bar and the milliseconds for decode, upload, compile and
  everything else. The arrows on the card step through the flags, for when a flag is too small to tap.
- Break it: three switches in the action bar, one per cause. Worker decode off: chunks are decoded inside the frame.
  Sliced upload off: every chunk that finished decoding is uploaded whole, the frame it arrives. Warm-up off: each
  district's material is thrown away and made again cold, so the next frame that draws it compiles its pipeline on the
  spot. Each plants red flags in the world at the chunk that cost the frame.
- Play: travel speed, the upload budget per frame, network latency, and "Clear flags".
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts` is the measuring side: what a frame cost, how the cost splits into the three causes, and when it
counts as a hitch (streaming work over 4 ms in one frame). The three protections themselves are shared code:

- Decode in a worker: `packages/stream/src/worker-pool.ts` and `decode-worker.ts`. The work is `expandChunk`, which also
  bakes ambient occlusion (D23).
- Sliced upload: the `#upload` step of `packages/stream/src/streamer.ts`, and `packages/gfx/src/uploader.ts`, which
  uploads a geometry at a moment of our choosing instead of whenever three first draws it (D24).
- Warm-up: `GeometryUploader.warm`, which is three's `compileAsync` on the material and the scene it will be drawn in.

How each cost is measured. Decode on the main thread and upload are timed directly around the calls. Compile cannot be:
three compiles inside its own render call. So it is inferred as the render call's time beyond its typical time, on
frames that drew a material for the first time. The card labels it "compile"; read it as "render call excess on a first
draw".

## Targets

- Headline: no flags in five minutes with all three protections on, and each switch reliably brings them back.
- Budgets at risk: main-thread script per frame (5 ms; streaming is allowed 4 of it here).

## Spikes

None of its own. S3's timings (D20) are where the decode numbers come from.

## Prediction (before building)

_For the human. Not written before this build._

## Measurements

| Device                                          | Headline number | CPU ms | GPU ms | Notes                                                                                                                                                                                                              |
| ----------------------------------------------- | --------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | see below       | n/a    | n/a    | A software renderer. Decode times are real CPU work; upload and compile times are not a GPU's.                                                                                                                     |
| iPhone 18 Pro Max                               | 0 hitches       | 1.0    | 1.6    | Device pass 2026-12-02, webgpu, shot `calm`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 603. Pixel ratio 2.00. worstMs 0, budgetMs 4, workerDecodeMs 2, uploadMs 0, live 32, drawCalls 56, triangles 211,489 |
| Reference phone 2                               |                 |        |        |                                                                                                                                                                                                                    |

Capture shots (960 x 540, standing still while the first 32 chunks load, on a pretend upload clock of 200 kB per
millisecond and a pretend 20 ms per cold pipeline, so the counts repeat): all protections on, 0 flags; worker decode
off, 6 flags (worst frame 59 to 69 ms of decode); sliced upload off, 12 flags, and never fewer than 8, because eight of
those chunks are over the allowance by themselves; warm-up off, 3 flags. The first version of the upload shot counted on
several chunks finishing in the same frame, and failed on a CI runner where they did not.

A real session in the same browser (ten seconds of autopilot, then each switch): 5 flags with everything on, 16 after
eight seconds of main-thread decode, 26 after cold pipelines. **The 5 with everything on are this machine, not the
design:** on a software renderer one upload slice costs 5 to 13 ms, which is over the 4 ms allowance by itself, and the
streamer always lets one slice through. Whether one slice fits in 4 ms on a phone is the first thing the device pass has
to find out.

Decode time per chunk, in a worker, from S3: 2.3 ms for the lightest chunk, 6.4 ms for a typical one, 11.6 ms for the
heaviest, in headless Chromium on this machine. On the main thread a typical chunk is therefore over the allowance by
itself.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

## For the device pass

- With all three switches on, travel for five minutes at 16 m/s. Are there any flags? If there are, open one: which
  colour is the bar? "upload, this frame" in the HUD is the number to watch.
- If upload is the cause with slicing on, one slice is too big. Lower `maxPartVertices` in `createWorldStream` (8,192
  vertices, about 260 kB, per slice now) and say so here.
- Switch each protection off in turn. Does each one bring flags back within a few seconds? Does switching it on again
  stop them?
- Warm-up off: is the hitch visible to the eye, or only on the strip? On WebGPU the compile path is different from the
  WebGL 2 one tested here.
- Can a flag be tapped with a thumb? If not, the card's arrows are the fallback.
- Does the seismograph, the card, the caption and the action bar fit in portrait without covering the view?
