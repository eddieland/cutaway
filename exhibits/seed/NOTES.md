# E6.1 Seed

Teaches: a world can be a function of seed and position, so nothing is stored and any place can be made again,
identically. Needs: basic

## Beats

- Hook: an island of kit pieces grows out of an empty stage, cell by cell. The HUD reads "objects 20,000 · bytes stored
  0".
- Reveal: the Lens shows each cell's hash as a number over it. Nudge the seed by one and every number, and the whole
  island, changes.
- Break it: "one shared random stream". Cells are then filled in the order you visit them. Walk away, let the cells
  drop, come back: the place is different, and "matches first visit" falls from 100%.
- Play: seed; density (the threshold a cell's hash must pass to hold an object).
- Captions (max five): to be drafted by the agent in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts`: an integer hash of (seed, cellX, cellZ); a float in [0, 1) from a hash; and `fillCell`, which decides
from those alone whether a cell holds an object, which model, and its offset, yaw and scale. No noise; that is E6.2. The
break-it path is a second `fillCell` that draws from the context's seeded generator in call order instead, which is
still deterministic per run (D9) but depends on visiting order.

Cells live only while near the camera, so "nothing is stored" is literally true and the break-it switch has something to
break. three's culling is off, as everywhere; nothing in three does this job, so there is no built-in to avoid.

Headless tests, on counts: the same cell filled in two different visiting orders is identical; two seeds differ in most
cells; object count tracks the density threshold; the stream path fails the first test.

## Targets

- Headline: 20,000 objects from 0 stored bytes, with "matches first visit: 100%".
- Budgets at risk: main-thread script when many cells fill in one frame (cap cells filled per frame), and the
  instance-texture upload when the live set changes.

## Spikes

None. The hash should be checked for visible patterns (rows, diagonals) at the default density before the scene is
built; that is a test, not a spike.

_Done before any scene code._ `technique.test.ts` fills a 256 x 256 grid at density 0.8 and measures every row, column
and diagonal against chance, and every neighbor pair up to four cells apart; five seeds pass, and a plausible-looking
hash with no scrambling (a weighted sum of x and z) fails the same checks. Drawn as a picture the hash is even noise and
the weak one is diagonal stripes.

## Build notes

- The world is a disk of cells, 90 cells in radius (25,445 cells of 1.1 m), around the point the camera orbits. A cell
  is made when the disk reaches it and forgotten when the disk leaves: `src/live.ts`. That is what "bytes stored 0"
  counts. The one thing kept is the audit's ledger, a fingerprint of each cell's first making, which is an instrument
  and not part of the world; it covers 1,024 x 1,024 cells and the focus cannot leave it.
- The hook walks the focus 28 cells out and back every 24 seconds, so cells at the rim are always being forgotten and
  made again, and "cells made again" has something to count. A capture plays that walk before its first frame.
- Density does not remake anything. The cells keep their numbers and only the bar moves, so sliding it adds and removes
  objects in place.
- Changed cells get a red cross (the chunk-failed swatch): there was no color for "differs from its first making".
- Two small changes below the exhibit: `InstanceSet` can have its instance data rewritten (`data`, `commitData`), and a
  panel slider can take over a parameter that already exists, which is how the seed gets a slider.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number            | CPU ms                   | GPU ms | Notes                                                                                                                                                                                                        |
| ------------------------------------ | -------------------------- | ------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agent's cloud machine, Node 26       | 25,445 cells               | 2.1 (whole disk at once) | n/a    | 0.5 ms for a growth frame of 220 cells; a one-cell step of the focus is 0.4 ms mean, 2.6 ms worst                                                                                                            |
| Headless Chromium, WebGL 2, software | 20,360 objects, 100% match | not meaningful           | n/a    | 12 draw calls, 1.72 M triangles; with the shared stream 0% of 9,729 returning cells match                                                                                                                    |
| iPhone 18 Pro Max                    | 20,360 objects             | 1.0                      | 5.0    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 600. Pixel ratio 2.00. stored 0, cells 25,445, seenAgain 9,729, matches 100, drawCalls 12, triangles 1,723,584 |
| iPhone                               | 20,360 objects             | 1.0                      | 4.5    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 26.0 ms; 1 long of 602. Pixel ratio 2.00. stored 0, cells 25,445, seenAgain 9,729, matches 100, drawCalls 12, triangles 1,723,584 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The numbers to bring back: frame time with all 20,000 objects (1.7
million triangles) in view, and whether the 1.6 MB instance-texture upload on each step of the focus shows in the strip.
