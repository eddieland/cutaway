# E6.4 Bigger Quads

Teaches: greedy meshing: neighboring faces that look the same merge into one large rectangle. Needs: basic

## Beats

- Hook: E6.3's landscape, turning on the dark stage. The headline reads "triangles 61,692 of 186,782": what is drawn,
  beside what one quad per face would be. The picture is E6.3's.
- Reveal: the Lens outlines every quad. Flat ground that was a grid of unit squares is a handful of big rectangles;
  slopes stay small.
- Break it: Greedy meshing off. Every face is its own quad again, which is E6.3's mesh. The picture does not change;
  triangles and vertices, each shown beside its one-quad-per-face figure, triple.
- Play: Merge across colors, which merges faces of different blocks and paints the rectangle one color, so it shows what
  "looks the same" has to mean. Terrain roughness, since rough ground merges badly.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The rule is in `packages/core/src/greedy.ts`, because E3.6 Infinite builds every chunk with it too:

1. `buildFaceMask`: for one direction and one layer of a chunk, a 32 x 32 sheet saying which cells have a visible face
   and of which block. A face is visible when E6.3 says so: solid here, air beyond.
2. `mergeMask`: cover the sheet with rectangles. Start at the first uncovered cell, grow right while the cells look the
   same, grow down while the whole row does, cross the rectangle off, repeat.
3. `greedyQuads`: all 32 layers, all six directions.

`technique.ts` is the exhibit's half: four corners and two triangles per rectangle, the per-corner data the Lens outline
needs, and the counts.

Chunks are filled (`fillChunk`, E6.3's step 1, now in `core`) and meshed in the worker pool, as in E6.3. three has
nothing that does this job, so there is no built-in to avoid. Its culling is off, as everywhere.

Headless tests, on counts: a flat floor is 2,176 faces and 6 quads; every visible face is covered by exactly one quad
and no hidden one is; greedy on and off have the same area and face count; every triangle faces along its normal; faces
of different blocks stay apart unless told to merge; rough ground makes more quads; only the merged mesh has
T-junctions.

## Targets

- Headline: triangles drawn against two per visible face. Expected before building: a half to a quarter.
- Budgets at risk: none new. Draw calls are E6.3's (one per chunk with any surface). The worker does more per chunk than
  E6.3's, which matters only as latency.

## Spikes

None.

## Build notes

- **The numbers.** The world is E6.3's 256 x 64 x 256 blocks. Its 93,391 visible faces become 30,846 quads: 61,692
  triangles for 186,782, and 123,384 vertices for 373,564. A factor of 3.03.
- **The terrain gained a second grass.** On E6.3's terrain every flat stretch was one block kind, so Merge across colors
  changed two quads in thirty thousand and showed nothing. `core/voxel.ts` now puts patches of moss in the grass, from a
  second noise. E6.3 shows them too; its face counts are unchanged. With the patches the switch takes 30,846 quads to
  28,969 and paints moss as grass, or grass as moss, in rectangles.
- **Roughness.** The slider is E6.2's gain. At 0.3 the saving is a factor of 4.8; at 0.75 the ground has nearly twice
  the faces and the saving is 1.46.
- **The failure mode, measured and not drawn.** A corner of one quad part-way along another's edge is a T-junction: the
  long edge has no vertex there, and the rasterizer may round the two sides differently. The HUD counts them (21,829
  merged, 0 with greedy off). The capture harness compares the hook with the break-it shot pixel by pixel: 5,565 of
  518,400 pixels are not exactly equal, 2,057 of them by more than 2 levels of 255, all single pixels along edges. A
  control shot (the same mesh in a second page) differs by 0. So "pixel-identical", as the catalog has it, is not what
  greedy meshing gives: it gives the same picture but for the cracks, and the count of cracks is the lesson. The exhibit
  does not mark T-junctions in the scene; the Lens shows the quads, and the cracks have to be looked for.
- **Why flat shading hides them.** A crack shows whatever is behind the gap. On flat-shaded terrain of one color that is
  nearly always the same color, from the quad beside it. They show against a different color: a side face behind a top
  face, or the stage.
- **The outline costs four floats a vertex.** Each corner carries where it is in its quad and the quad's size, so the
  fragment shader can find the nearest edge. E3.6 will not carry it.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                                  | CPU ms                                                 | GPU ms | Notes                                                                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------ | ------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agent's cloud machine, Node 26       | 30,846 quads for 93,391 faces                    | 1.2 a chunk to fill, mask, merge and count T-junctions | n/a    | Main-thread numbers from Node, for scale                                                                                                                                                                                                                           |
| Headless Chromium, WebGL 2, software | 61,692 of 186,782 triangles; 186,782 with it off | 0.9 to 1.6 per chunk, in a worker                      | n/a    | 114 draw calls; 2,057 pixels differ from E6.3's                                                                                                                                                                                                                    |
| iPhone 18 Pro Max                    | 61,692 of 186,782 triangles                      | 2.0                                                    | 1.4    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 603. Pixel ratio 2.00. vertices 123,384, plainVertices 373,564, quads 30,846, faces 93,391, tJunctions 21,829, chunks 128, meshMs 1, drawCalls 114, triangles 61,693 |
| iPhone                               | 61,692 of 186,782 triangles                      | 3.0                                                    | 1.5    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. vertices 123,384, plainVertices 373,564, quads 30,846, faces 93,391, tJunctions 21,829, chunks 128, meshMs 2, drawCalls 114, triangles 61,693 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.
