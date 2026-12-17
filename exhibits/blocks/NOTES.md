# E6.3 Blocks

Teaches: a world of cubes is drawn as its surface. A face between two solid blocks is never seen, so it is never built.
Needs: basic

## Beats

- Hook: a voxel landscape, E6.2's terrain as blocks, turning on the dark stage. It is meshed chunk by chunk in the
  worker pool while you watch. The HUD reads "faces drawn 100,000 of 12,000,000".
- Reveal: the Lens cuts the terrain open along a plane facing the camera. The inside is hollow: there is only the back
  of the surface. Under the Lens center the blocks that exist but have no faces appear as blue wire ghosts.
- Break it: Hidden faces off. The four chunks at the middle are meshed again with all six faces of every solid block, on
  that small region only so that a phone survives. The triangle counter shows the ratio.
- Play: tap to dig a block, or to place one. The chunk it is in is meshed again and its face count follows the finger.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts`, headless:

1. `fillChunk`: the blocks of one 32-cubed chunk from E6.2's height field, with a border one block deep all round. The
   border is not fetched from the neighboring chunks; it is computed, because the world is a function (E6.1).
2. `meshChunk`: for every solid block, look at its six neighbors and emit a face only where the neighbor is air. Because
   the border is there, this is right across chunk edges with no special case.
3. `applyEdits`: dug and placed blocks, laid over the function's answer before meshing.

Chunks are meshed in workers, through the worker pool that Phase 3 built for decoding. `stream`'s pool becomes a general
`WorkerPool` (jobs in, transferable results out, one per worker, a queue, cancellation) with the decode pool as its
first user and this exhibit's mesh worker as its second. There is no main-thread meshing path.

three has nothing that does this job, so there is no built-in to avoid. Its culling is off, as everywhere.

Headless tests, on counts: a lone block has six faces and two touching blocks ten; a solid chunk in a solid world has
none; a chunk's faces equal the solid-to-air neighbor pairs counted by brute force; the two sides of a chunk border
never both draw, or both skip, the face between them; an edit changes only the faces around it; the same seed gives the
same mesh.

## Targets

- Headline: faces drawn against six per solid block. The catalog's "410,000 of 96,000,000" is for a 16-million-block
  world; this build's world is 256 x 64 x 256 blocks, about a quarter of that, to stay near a hundred draw calls.
- Budgets at risk: draw calls (one per chunk with any surface), and the main thread on an edit: the mesh itself is built
  in a worker, so what is left is one message each way and one buffer upload.

## Spikes

SW1, as the roadmap first had it, asked how long one chunk takes to mesh on the main thread, to decide whether this
exhibit could ship before the worker pool existed. The pool exists, so the exhibit uses it and the question changes: is
a main-thread fallback ever needed? See the roadmap.

## Build notes

- **The world.** 8 x 2 x 8 chunks of 32 cubed: 256 x 64 x 256 blocks of one meter, 4.2 million positions of which 2.08
  million are solid. The surface is 93,391 faces; as cubes it would be 12,487,824. 113 of the 128 chunks have any
  surface, so 113 draw calls plus the debug lines.
- **It is E6.2's terrain.** `surfaceHeight` is `fractalNoise2` in `core`, six octaves at a gain of 0.5 over a 64 m base,
  times 9. E6.2's tests assert that its summed layers equal that function, point for point.
- **Borders are computed, not fetched.** A chunk is filled with a border one block deep from the same function, so a
  worker can mesh any chunk alone and still judge its edge faces against the real neighbor. Edits travel with every job
  as a list and are laid over the function's answer, including in the border.
- **The worker pool.** `stream`'s `DecodePool` was a pool that only decoded. Its queue, one-job-per-worker rule and
  cancellation are now `WorkerPool`, general over the job; `DecodePool` is built on it and its tests pass unchanged.
  This exhibit's `mesh-pool.ts` is the second user, with its own worker file and protocol. See D27.
- **The reveal is a cut, not a wipe to a second look.** Under the Lens, fragments on the camera's side of a vertical
  plane through the orbit's center are discarded and the material is double-sided, so the view goes inside and sees the
  back of the shell and nothing else. Blue wire boxes mark fully buried blocks near the point the Lens center looks at:
  at most 99, not the two million there are.
- **Break it is local, as the catalog asks.** Hidden faces off re-meshes only the four middle columns (8 chunks) as
  whole cubes: 954,047 faces against 93,391, so 1.9 million triangles against 187 thousand.
- **Edits are not in the link.** Dug and placed blocks are an unbounded list. Everything else is in the URL.
- **Not exercised in a capture:** digging and placing. The capture harness cannot tap. The edit path is covered
  headlessly (`applyEdits`, `pickBlock`) and was not driven in a browser.
- No water. The low ground is sand.
- **Since E6.4.** Steps 0 and 1 (`surfaceHeight`, `fillChunk`) moved to `packages/core/src/voxel.ts` when E6.4 needed
  the same chunks, and the grass gained patches of moss so that E6.4's "merge across colors" has colors to merge. The
  face counts above are unchanged.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                                     | CPU ms                                                | GPU ms | Notes                                                                                                                                                                                                                 |
| ------------------------------------ | --------------------------------------------------- | ----------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 93,391 of 12,487,824 faces                          | 0.47 to fill a chunk, 2.8 to mesh it; worst chunk 6.2 | n/a    | Main-thread numbers from Node, for scale: in the exhibit this runs in a worker                                                                                                                                        |
| Headless Chromium, WebGL 2, software | 93,391 of 12,487,824; 954,047 with Hidden faces off | 1.8 to 5.3 per chunk, in a worker                     | n/a    | 114 draw calls, 187 k triangles; 1.9 M with Hidden faces off                                                                                                                                                          |
| iPhone 18 Pro Max                    | 93,391 of 12,487,824 faces drawn                    | 3.0                                                   | 2.9    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 602. Pixel ratio 2.00. blocks 2,081,304, chunks 128, meshMs 2, editedFaces 0, edits 0, drawCalls 114, triangles 186,783 |
| iPhone                               | 93,391 of 12,487,824 faces drawn                    | 3.0                                                   | 2.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 40.0 ms; 1 long of 603. Pixel ratio 2.00. blocks 2,081,304, chunks 128, meshMs 1, editedFaces 0, edits 0, drawCalls 114, triangles 186,783 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The numbers to bring back are in the roadmap under SW1.
