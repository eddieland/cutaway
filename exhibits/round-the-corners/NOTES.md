# E6.18 Round the Corners

Teaches: a density field holds a surface between its samples. Surface nets put one vertex in every cell the surface
crosses and slide it to the middle of the crossings, and blocks become slopes. Needs: basic

## Beats

- Hook: E6.8's hill once more, as faceted rock instead of cubes: the same ledges, arch and caves, with slopes where it
  had steps. The headline reads "vertices, one per crossed cell": 29,748 at seed 1.
- Reveal: the Lens cuts the hill open at a slice (a slider moves it). On the cut are the grid's cells that the surface
  crosses, each as the square of its near face; its corners, a green cross where the sample is rock and a hollow diamond
  where it is air; its one vertex, in yellow; and a yellow line from vertex to vertex wherever a quad joins two cells.
  The line follows the rock's edge.
- Break it: Slide vertices off. Every vertex goes to the middle of its cell, the same quads join them, and the hill is
  blocks again. "Mean gap to surface" goes from 0.01 of a block to 0.32. Under the Lens the yellow line is a staircase.
- Play: tap the rock to dig. Brush on, a drag digs and the hill holds still under the thumb; "Fill, not dig" adds rock.
  The brush moves density, not blocks, so the surface gives a little with each touch. The threshold. New hill.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`. Two steps over E6.8's density field from `core/hill.ts`, one sample a block. For every cell (eight
samples at its corners) with corners on both sides of the threshold: on each of its twelve edges with one end solid and
one end air, find the crossing by the two densities, and average the crossings into the cell's one vertex. For every
grid edge with one end solid and one end air: one quad, joining the vertices of the four cells round the edge, wound to
face the air. There is no table of cases, which is why this and not marching cubes.

The quads are drawn as loose triangles, flat-shaded and colored from the kit's palette by which way they face: the
wing's second look (EXHIBITS, art direction). The hill is meshed in 48 chunks of 16 samples cubed, each its own mesh. A
chunk makes the quads of the edges that start in it and reads one row of its neighbors' cells to do so, so two chunks
compute the vertices they share alike, and a test says the chunks' meshes add up to the whole hill's. A brush stroke
meshes the chunks it could have changed, at most eight.

The outermost samples are air, so the surface closes round the diorama's sides instead of stopping there.

three's culling is off; nothing of three's is the lesson here.

## Things the brief did not say

- **The break-it shows the blocks, and the gap is a mean.** The catalog's break-it is vertices at cell centers, which
  draws the blocks again, as the build's instructions asked. Its number was "worst gap, about a tenth of a block to
  half". The worst gap is set by a handful of cells where the field is nearly flat, and reads over a block either way;
  the mean is steady: 0.012 slid, 0.32 centered, at three seeds.
- **Triangles against E6.4.** Asked for with the build. Seed 1: 59,632 triangles smooth, 25,092 for the same hill as
  blocks through E6.4's greedy mesher, 64,988 as blocks with nothing merged. A slope has no two facets in one plane, so
  there is nothing to merge: smooth costs what unmerged blocks cost.
- **About 30,000 vertices, not 41,000.** The catalog's figure was a guess.
- **Not every edge has two triangles.** The catalog's test said every edge of the mesh is shared by two triangles. On a
  ball it is. On the hill a few hundred cells are crossed by the surface twice and have one vertex to give both sheets;
  there four quads share an edge. The test asserts what holds: no edge is left open.
- **The Lens is the full Lens over a slice,** as in E6.8, not a wipe over every crossed cell: 30,000 cells of marks is a
  haze, and one layer of them can be read.
- **A tap digs; a drag digs only with Brush on.** E6.3's tap, kept, because a drag turns the hill. The catalog's "drag a
  thumb across it and a tunnel follows" is the Brush switch.

## Targets

- Headline: 29,748 vertices at seed 1, one per crossed cell.
- Budgets at risk: draw calls, 46 of 150 (48 chunk meshes, two of them empty). Main-thread time for a stroke: a chunk
  takes about a millisecond in headless Chromium on the agent's machine, and a stroke meshes up to eight; the whole hill
  (a new seed, the threshold, the switch) takes 40 to 50 ms. The exhibit's "done when" is a stroke inside the phone's 5
  ms of script, and only the phone can say.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number                       | CPU ms | GPU ms | Notes                                                                                                                                                                                                                               |
| ------ | ------------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone | 29,748 vertices, one per crossed cell | 1.0    | 2.6    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. netTriangles 59,632, blockTriangles 25,092, gap 0.01, meshMs 0, chunksMeshed 0, drawCalls 46, triangles 59,633 |
| iPhone | 29,748 vertices, one per crossed cell | 2.0    | 1.5    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 601. Pixel ratio 2.00. netTriangles 59,632, blockTriangles 25,092, gap 0.01, meshMs 0, chunksMeshed 0, drawCalls 46, triangles 59,633 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-04);
the device checklist is still open.
