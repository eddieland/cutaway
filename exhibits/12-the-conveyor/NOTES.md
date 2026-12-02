# E12 The Conveyor

Teaches: world streaming: load what you are about to need, keep what you might return to, drop the rest. And the
scheduling rules that make it feel seamless. Needs: basic

## Beats

- Hook: a low flight over a town that never ends, steering itself in a slow weave until you take the stick (or W, A, S,
  D). The HUD reads "chunks in memory N of 1,024"; N stays near 60 while the world goes by.
- Reveal: Observer. The view lifts to look down on you. Every chunk the streamer is working on is outlined in its
  lifecycle colour and shape (queued: grey dashes; fetching: blue, pulsing; decoding: cyan double outline; uploading:
  yellow, one bar per slice landed; failed: red cross; evicted: a magenta flash). Two rings follow you: the load region
  (solid, an ellipse that leans the way you travel) and the keep circle (dashed). A second view shows what you yourself
  see. Then Fog: switch it off and the far edge of the world is plainly popping in.
- Break it: three switches under Controls, one rule each. Hysteresis off: shuttle back and forth and "reloaded (thrash)"
  climbs while the boundary flickers blue and magenta. Heading priority off: at speed on 3G, "holes ahead" stops
  being 0. Concurrency cap off: see "What the journeys showed" below, because this one does not do what the catalogue
  says.
- Play: travel speed (0 to 40 m/s), a network preset (4G, 3G, slow 3G) or bandwidth and latency directly, the share of
  requests that fail, and the memory budget. The "next up" list is the priority queue: in-flight work first, then what
  is waiting, nearest first.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The rules are reusable, so they live in `packages/stream`. The page to read is `packages/stream/src/policy.ts` (about
100 lines, most of them explanation): one number per chunk, its _effective distance_, decides whether it is loaded and
in what order; a plain-distance keep circle decides whether it may stay. `src/technique.ts` is the exhibit's half: the
numbers it picks and what each break-it switch does to them.

The machinery that carries the rules out is `packages/stream/src/streamer.ts`: one `tick` per frame, six steps in a
fixed order (accept, score, drop, fit the budget, start, upload). Nothing of three's is involved until the last step,
where `gfx`'s `ChunkMeshes` turns typed arrays into meshes. Those meshes have `frustumCulled = false`; which chunks are
drawn is decided by a deliberately crude cone test (`chunkInView`), because culling is E02's lesson, not this one's.

## Targets

- Headline: five minutes of travel at simulated 4G with no frame over budget and no visible hole.
- Budgets at risk: draw calls in the observer view (every live chunk at once, twice over because of the second view: 140
  to 190 at the defaults, against a budget of 150), GPU memory (about 30 MB of chunk geometry at the defaults, with a
  CPU copy of the same size that three keeps), triangles in the observer view (about 0.5 million per view).

## Spikes

S3 (payload format) was run for this exhibit. The answer is decision D20.

## Prediction (before building)

_For the human. Not written before this build._

## Measurements

| Device                                          | Headline number                               | CPU ms | GPU ms | Notes                                                                                                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | 60 to 66 chunks in memory, 0 holes, 0 reloads | n/a    | n/a    | 26 s of autopilot and keyboard travel at 24 m/s on simulated 4G. Frame time here means nothing.                                                                                                                               |
| iPhone 18 Pro Max                               | 32 of 1,024 chunks in memory                  | 1.0    | 1.6    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. holes 0, inFlight 0, queued 0, reloads 0, memoryMb 17.70, waitMs 342.71, drawCalls 33, triangles 211,489 |
| Reference phone 2                               |                                               |        |        |                                                                                                                                                                                                                               |

Counts from the capture shots (960 x 540, seed 1): standing still, 32 chunks are live, 0 holes, 16 KB downloaded; with
the cap off on a 2 s latency, 32 requests are in flight at once.

### What the journeys showed

Simulated journeys from `node tools/journeys/src/report.ts`, the same harness the tests assert on. A _hole-tick_ is one
chunk missing in front of the camera for one tick, counted after a six-second warm-up. These use a made-up catalogue
(1.2 to 2.8 kB per chunk on the wire, 0.25 to 0.55 MB decoded) so that they run without the bake; the real chunks are
smaller on the wire (0.35 to 0.7 kB).

Weave, 120 s (7,200 ticks) per cell: hole-ticks ahead of the camera.

| Network | Speed  | Default | No heading priority | No concurrency cap | Requests | Mean wait |
| ------- | ------ | ------- | ------------------- | ------------------ | -------- | --------- |
| 4G      | 8 m/s  | 0       | 0                   | 0                  | 332      | 0.27 s    |
| 4G      | 16 m/s | 0       | 0                   | 0                  | 656      | 0.24 s    |
| 4G      | 32 m/s | 0       | 61                  | 0                  | 1,230    | 0.22 s    |
| 3G      | 8 m/s  | 0       | 0                   | 0                  | 326      | 0.78 s    |
| 3G      | 16 m/s | 0       | 2,851               | 0                  | 645      | 0.71 s    |
| 3G      | 32 m/s | 9       | 17,193              | 0                  | 1,204    | 0.79 s    |
| slow 3G | 8 m/s  | 2,743   | 13,530              | 0                  | 310      | 2.98 s    |
| slow 3G | 16 m/s | 50,972  | 59,823              | 205                | 355      | 5.93 s    |
| thin    | 8 m/s  | 2,172   | 4,386               | 23,822             | 311      | 2.12 s    |
| thin    | 16 m/s | 49,495  | 58,188              | 76,938             | 364      | 5.84 s    |

Shuttling across a boundary, 120 s at 6 m/s on 4G: two radii make 52 requests and 0 reloads; one radius makes 515
requests, 463 of them reloads.

Five minutes (18,000 ticks) on 4G at default settings: weave at 8 m/s, straight at 16 m/s, wander at 12 m/s and weave at
40 m/s all finish with 0 hole-ticks, 0 duplicate requests and 0 bytes over the memory budget. The wander path reloads 78
chunks, all of them places it circled back to within ten seconds.

With one request in five failing (4G, 8 m/s): 96 failures, 93 retries, 0 hole-ticks. With the memory budget squeezed to
8 MB: 0 bytes over budget, 293 evictions for memory, and holes, because 8 MB cannot hold what the camera sees.

Three things in those numbers are worth knowing before the device pass:

1. **The concurrency cap helps only when bandwidth is the limit.** Chunk files are tiny (D20), so on every real preset
   the wait is round trips, not bytes, and a cap of six is the bottleneck: on slow 3G, removing it takes 2,743
   hole-ticks to 0. On the "thin" link (6 kB/s, not a real network class, there to show the other regime) the same
   switch makes things ten times worse, which is the catalogue's "everything arrives late". So this break-it switch
   breaks things only after you drag bandwidth down to a few kB/s. The catalogue entry's wording is left alone; the
   proposal is in D21.
2. **Heading priority earns its place from about 30 m/s on 4G, and from 16 m/s on 3G.** Below that, the static margin
   between the fog and the load radius is enough by itself.
3. **The keep region must not lean.** The first version leaned it like the load region, and the shuttle journey showed
   202 reloads with hysteresis _on_: turning round swung the keep region away from everything just loaded. It is a plain
   circle now (see `policy.ts`).

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

## For the device pass

Only a phone (or at least a real GPU) can answer these:

- Does five minutes of travel at the defaults hold 60 fps? Watch the frame strip, then "Send perf report".
- The observer view draws every live chunk in two views. Does the phone hold frame rate there? If not, the first thing
  to try is switching the second view off (`gfx.view.showInset`).
- Does memory stay flat over five minutes? three keeps a CPU copy of every vertex buffer, so real use is about twice the
  "memory" counter.
- Does the virtual stick steer comfortably with one thumb in portrait and in landscape, and does a drag look around
  without fighting it?
- With fog on, can you see any pop-in at 8 m/s? At 40 m/s?
- Do decode workers start on iOS Safari (module workers from a hashed URL)? The "next up" list should show chunks moving
  through "decoding".
- Does the WebGPU backend upload and draw the chunks at all? Every check so far ran on WebGL 2 (D13).
