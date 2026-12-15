# E2.8 Near and Far

Teaches: virtual geometry: one mesh drawn at many levels of detail at once, each part as fine as its distance needs,
with no seam where two levels meet. It pays when one view holds near and far; seen whole from far off, a plain LOD chain
draws fewer triangles. Needs: full

## Beats

- Hook: from a low hill you look across an island that is one mesh of 524,288 triangles, the ground some 15 m below you
  and the far shore 140 m off in the same frame. The camera drifts round the island's center. The Lens starts as a wipe:
  on one side the island is smooth, on the other are the triangles really drawn, tinted by level, and the bands of color
  hold still on the screen while hills and craters slide through them. The headline is the triangles drawn: about 14,000
  of 524,288 on a phone. Two more numbers stay beside it: what one level for the whole island would draw with the same
  culling (about 76,000), and what a plain LOD chain of the island would draw (all 524,288, while any ground is this
  near).
- Reveal: Freeze. The camera that chooses stays where it was and the observer rises behind it, looking the way it looks.
  The island below is hatched (the clusters the frozen camera culled, as in E2.7) except a wedge that runs from white at
  the camera through yellow and orange to red at the far shore: five to seven levels of one mesh, and no seam. The inset
  shows what the frozen camera draws.
- Break it: "Level per part" off. The whole island is drawn at one level, as E2.6 draws one object: the level its rule
  picks for the nearest ground. Frozen, the wedge turns one color, white, all the way to the far shore; the inset does
  not change, because the shading is read from the heights and not from the triangles; the count is about five times
  higher. A second switch in the sheet, "Groups switch together", judges each cluster by its own bounding sphere instead
  of its group's: neighbors disagree, "clusters out of step" leaves 0 and the surface tears, with red hatching showing
  through the holes. The count falls when it tears: that difference is what agreeing costs.
- Play: the camera's distance, from 10 m to half again past the whole island in view, and the allowed error in pixels
  (an upper bound). Backing away, the headline stays between about 10,000 and 18,000 while one level's count saws
  between 16,000 and 85,000, and the plain chain's falls from 524,288 through the headline (at about 190 m on a phone)
  to about 4,000 against 10,000: when everything in view is at one distance, the hierarchy loses.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The bake (`tools/bake/src/cluster-hierarchy.ts`) starts where E2.7 stops, with the island cut into clusters of at most
64 triangles. Then, level by level: group about eight neighboring clusters; merge each group's triangles; simplify them
to half, with every vertex the group shares with another group locked; cut the result into clusters again. The groups
are chosen again at every level, so a border locked at one level lies inside a group at the next and is simplified
there. A tree of tiles (E3.5's, or a terrain's chunks) cannot do that: a tile's edge is its parent's edge, so it stays
at full detail all the way up or hides behind a skirt.

A cluster remembers the group it was made from (its own error, and that group's sphere) and the group that later
consumed it (its parent's error and sphere). The error only grows up the levels and the spheres nest. Simplifying never
moves a vertex, so every level indexes the same positions.

`technique.ts` is the rule, one cluster at a time, with no walk down a tree: a cluster is drawn when its own error, seen
from the eye, is within the allowed pixels and its parent's is not. A group's clusters and the clusters made from it ask
the same question of the same numbers, so exactly one side of every group is drawn, and because a group's border never
moved, the two sides of every border fit: no crack. The GPU runs the rule in a compute pass, one thread per cluster, in
the same pass as E2.7's frustum and cone tests, and counts survivors into an indirect draw (E2.4's pattern, D53); the
vertex stage pulls each triangle from the cluster's tables, as E2.7 does (the drawing is shared, in gfx). Both questions
run the same shader function on the same numbers, so a group's clusters and the clusters made from it agree with each
other even where a GPU rounds differently from the script. Where it does, a whole group flips together: the count
changes and no edge opens. The proof is not the arithmetic but a count: the open edges in the GPU's own lists, read
back, which a capture checks and the device pass should.

The allowed error is in CSS pixels, as in E2.6 and E3.5: at a pixel ratio of 2, one pixel of error is two drawn pixels.

The rule keeps no state: no hysteresis and no cross-fade, E2.6's two remedies for popping. A swap moves the surface by
under the allowed error and the shading does not come from the triangles, so nothing hides a swap and, at a pixel,
nothing should need to; under the Lens every swap shows. Whether one can be seen on a phone is for the device pass.

The island is shaded from its heights, for each fragment: normal and color are looked up by position in the world, not
carried by the triangles. That is a heightfield's trick. A general mesh has to carry its normals through the simplifier,
which this bake does not do.

What three feature is switched off: three's own culling, its `LOD` object, and its meshlet pipeline
(`MeshletDrawingPipeline` in r187's addons). Only meshoptimizer's clusterizer and simplifier are borrowed, at bake time;
the grouping, the hierarchy and the rule are ours.

### What it is not compared with

- A terrain engine does not draw 153 m of ground as one mesh with one chain. It cuts the ground into tiles with a level
  each and hides the joins with skirts or stitches them, or draws nested rings from a height texture (a clipmap, D64's
  Direction C). Neither is built here. The first switch is E2.6's rule applied to the whole island, which is LOD's
  weakest form, and the "plain LOD chain" number is that same rule on a chain simplified in one piece. For a
  heightfield, tiles and clipmaps are the better tools: a clipmap needs the island's 263,169 heights, about 1 MB, where
  this hierarchy is 10.6 MB.
- The island is a heightfield because the bake can make one and its error can be measured exactly, not because the
  technique needs one. What the hierarchy adds is that it needs no grid and no skirts on any mesh, and this exhibit does
  not show that.
- On a compact object the hierarchy loses, as it does here from far away. E2.7's moon from its orbit has two levels in
  view; that is why the model is not the moon.

## Targets

Counted in Node by the spike and by two critics of this brief, with the same rule on the spike's hierarchy, at 1 px of
error. The build replaces them with what the exhibit prints.

- Headline, phone (390 by 844), from the hill, over a full turn: about 12,500 to 14,700 of 524,288 triangles drawn, from
  six levels. One level for the whole island with the same culling: 62,000 to 84,000. So the level rule is worth four to
  six times, and the rest of the way down from 524,288 is E2.7's culling.
- Backing away to the whole island in view: the headline stays between 10,000 and 18,000; one level ends near 15,600; a
  chain simplified in one piece, held to a measured pixel, ends near 4,100.
- The allowed error is an upper bound and a loose one: asked for 1 px the cut measures about 0.6 px at worst, asked for
  4 px about 1.3.
- Budgets at risk: the download (4.8 MB gzipped, 10.6 MB in memory) and the vertex stage (19 storage reads a corner, for
  every corner of every drawn cluster; that is E2.7's vertex pulling counted word by word, the same on both sides of
  every switch).
- On this island a phone can probably afford either side of the first switch: 76,000 triangles is half of what E2.7
  holds at 60 fps on the iPhone. The count is the lesson; whether the frame time moves at all is for the device pass.

## Spikes

- **Can the hierarchy be baked with what is installed, and is the cut free of cracks?** Answered before the build: yes
  to both, with the meshopt clusterizer and simplifier in three's addons and our own grouping. 1,664 cuts over five
  models, 384 of them on this island, at 0.5 to 4 px, in Node: no open edge. The numbers and what they chose (an island,
  not E2.7's moon; groups of eight; a lock array, not the simplifier's border flag) are in D89.

## Prediction (before building)

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Build notes

## For the device pass

## Device quirks found

None recorded yet.
