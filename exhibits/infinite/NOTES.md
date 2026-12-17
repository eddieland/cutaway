# E3.6 Infinite

Teaches: streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker instead of
downloaded, through the same scheduler. Needs: basic

## Beats

- Hook: the voxel world of E6.3 and E6.4, with no edge. Walk in any direction for as long as you like. The headline
  counts "chunks generated" and the line under it reads "bytes downloaded 0".
- Reveal: the Observer. It is E3.3's view from above: the load ellipse and the keep circle, chunks colored by lifecycle
  state, the queue scrolling in the HUD. One color is new: a chunk being generated is lime with a bar sweeping across
  it, where E3.3's fetching chunk was blue and pulsing.
- Break it: Workers off. The same schedule generates on the main thread, inside the frame. E3.4's seismograph spikes and
  a red flag stands on every chunk whose making cost a frame.
- Play: travel speed up to 40 m/s; the memory budget, which is E3.3's least-recently-used eviction with nothing changed.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The rules are E3.3's, in `packages/stream/src/policy.ts` and `streamer.ts`, untouched. The swap is
`packages/stream/src/generator.ts`: a `Transport` whose `fetch` parses a chunk's coordinates out of its "URL" and calls
a generator. The streamer cannot tell.

`technique.ts` is the generator and the exhibit's numbers:

1. `generateColumn(seed, cx, cz)`: one streamed chunk, a column 32 x 32 blocks across and 64 tall. `fillChunk` (E6.3)
   twice, `greedyQuads` (E6.4) twice, then the rectangles written out as vertices in slices of 512 quads, all in one
   buffer that crosses from the worker without a copy. It needs nothing from its neighbors.
2. `parseColumn`: the streamer's decode stage, which here is making views of that buffer.
3. `applySettings`: the concurrency cap is the number of workers; the radii are E3.3's shape at this chunk size.

What each of the streamer's stages means with a generator behind it is written at the top of `generator.ts`.

three has nothing that does this job. Its culling is off, as everywhere; which chunks are drawn is the crude cone test
E3.3 uses.

Headless tests, on counts. The generator: a column is exactly the quads E6.4 makes of the same two chunks; slices are
whole and inside the column; the same seed and place give the same bytes from any scratch memory, and another seed or
place does not. The transport (`packages/stream/src/generator.test.ts`): nothing is counted as downloaded; the cap
bounds generation and the nearest chunk is made first; a chunk that leaves the keep region while waiting is never made.
The journeys are below.

## Targets

- Headline: chunks generated, with bytes downloaded at 0 beside it. Expected before building: no holes ahead at any
  speed the slider allows, since generating a chunk is quicker than fetching one.
- Budgets at risk: draw calls in the observer's view (every live chunk, twice over with the inset); the main thread, by
  design, when the switch is off.

## Spikes

None listed. One answer was needed part-way and is recorded under "No edge" below.

## Journeys

`node tools/journeys/src/infinite.ts`, simulated time, three workers at 20 ms a chunk unless the row says otherwise. The
first five rows generate every chunk for real and fingerprint it. "Hole-ticks" is the sum over ticks of chunks missing
in front of the camera; "Twice at once" counts a chunk asked for while its request was still running or while it was
still in memory.

| Journey                                        | Distance | Hole-ticks | Generated | Made again | Mismatches | Twice at once | Peak in memory | Mean wait | Bytes downloaded |
| ---------------------------------------------- | -------- | ---------- | --------- | ---------- | ---------- | ------------- | -------------- | --------- | ---------------- |
| Weave, 8 m/s, 5 min                            | 2.4 km   | 0          | 496       | 0          | 0          | 0             | 55 chunks      | 60 ms     | 0                |
| Straight, 40 m/s, 5 min                        | 12.0 km  | 0          | 2388      | 0          | 0          | 0             | 51 chunks      | 52 ms     | 0                |
| Wander, 20 m/s, 5 min                          | 6.0 km   | 0          | 1252      | 235        | 0          | 0             | 58 chunks      | 54 ms     | 0                |
| There and back 400 m, 20 m/s, 4 min            | 4.8 km   | 0          | 932       | 809        | 0          | 0             | 51 chunks      | 56 ms     | 0                |
| Pacing 12 m, 8 m/s, 2 min                      | 1.0 km   | 0          | 43        | 0          | 0          | 0             | 43 chunks      | 179 ms    | 0                |
| Weave, 8 m/s, 2 MB of memory                   | 2.4 km   | 403        | 549       | 138        | 0          | 0             | 21 chunks      | 4885 ms   | 0                |
| Straight, 40 m/s, one worker at 80 ms a chunk  | 4.8 km   | 0          | 959       | 0          | n/a        | 0             | 50 chunks      | 170 ms    | 0                |
| Straight, 40 m/s, one worker at 200 ms a chunk | 4.8 km   | 28067      | 553       | 0          | n/a        | 0             | 24 chunks      | 1920 ms   | 0                |

What they show:

- **No holes, at any speed the slider allows.** Twelve kilometers in a straight line at 40 m/s made 2,388 chunks, every
  one a new place, and never held more than 51.
- **Nothing is made twice while it is still held,** and a chunk dropped and made again (809 times in the there-and-back
  row) has the same bytes as the first time.
- **Hysteresis holds.** Pacing across one line for two minutes regenerates nothing.
- **The limits are still budgets.** With memory for 21 chunks, where the load region wants about 28, holes open and the
  budget is never exceeded. One worker is enough at 80 ms a chunk and not at 200 ms: 40 m/s needs about nine chunks a
  second. A phone's real figure is unknown.

## Build notes

- **What moved.** E3.3's observer overlay (`drawLifecycle`, `drawRings`, `drawSeams`) is in `kit` now, with a
  "generating" style, so both exhibits draw the same picture. E3.4's hitch log is in `stream`. The streamer counts
  generated bytes apart from downloaded ones (`Transport.generates`), which is the HUD's 0.
- **No edge (D29).** The first far-away capture, 300 km out, tore: three multiplies the view and model matrices on the
  GPU in 32-bit floats. So the scene lives in a small frame around an origin, in chunks, kept in the link as `at`; the
  generator adds it to a chunk's coordinates and nothing else knows. A link whose traveler is more than 2 km from the
  origin is re-centered when it opens. Within one sitting the frame does not move: after about 50 km of travel without
  reloading the picture will start to shimmer, and that is the honest size of "infinite" here. The terrain function
  itself is exact to about 2^31 blocks, where the hash's 32-bit inputs wrap.
- **Memory is charged by estimate.** Nobody knows a generated chunk's size before it is made, and the budget plans
  before that, so every chunk is charged 96 kB: the heaviest on this terrain. A typical one is 66 kB. The default budget
  of 12 MB is 128 chunks; the keep circle holds about 55.
- **Slices.** A slice is 512 quads, 66 kB. Most chunks are one slice and hilly ones two, so "sliced upload" is mostly
  "one chunk per slice" here: the bars in the observer's yellow squares rarely show. Smaller slices would be more draw
  calls, since a slice is a mesh (D24).
- **Generation is quick.** 2.3 ms a chunk in Node, 2 to 3 ms in a worker in headless Chromium. At 8 m/s about two chunks
  a second enter the load region, so the lime "generating" state lasts a frame or two and is easiest to see at the start
  and at speed. E3.3's fetch takes 165 ms on its 4G preset; this is the difference between the two sources, and a slower
  phone will show more of it.
- **The break-it switch.** With Workers off the concurrency cap still lets three chunks start per tick, and each is made
  on the spot. A capture charges a pretend 5 ms a chunk so its flags are repeatable: 15 flags for the 29 chunks around
  the start. On a real device the cost is whatever the device takes.
- **The eye follows the ground,** 8 m above the highest of three points ahead, eased. It is a low flight, not a walk
  with collision.
- **Not exercised in a capture:** travel. Captures stand still (shot mode has no autopilot); the journeys above are the
  evidence for motion. The seismograph and flags were seen only in the break-it shot.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                                    | CPU ms                                    | GPU ms | Notes                                                                                                                                                                                                                                                          |
| ------------------------------------ | -------------------------------------------------- | ----------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 2,388 chunks in 12 km, 0 holes, 0 bytes downloaded | 2.3 to generate a chunk                   | n/a    | Simulated time; real generation                                                                                                                                                                                                                                |
| Headless Chromium, WebGL 2, software | 29 chunks generated at the start, 0 bytes, 0 holes | 2 to 3 per chunk in a worker; 8 seen once | n/a    | 23 draw calls walking; 84 in the observer's view. Software-rendered                                                                                                                                                                                            |
| iPhone 18 Pro Max                    | 29 chunks generated                                | 1.0                                       | 0.7    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 602. Pixel ratio 2.00. downloaded 0, live 29, holes 0, inFlight 0, queued 0, memoryMb 2.72, traveledM 0, generateMs 4, hitches 0, drawCalls 23, triangles 14,871 |
| iPhone                               | 29 chunks generated                                | 1.0                                       | 0.8    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. downloaded 0, live 29, holes 0, inFlight 0, queued 0, memoryMb 2.72, traveledM 0, generateMs 3, hitches 0, drawCalls 23, triangles 14,871 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.
