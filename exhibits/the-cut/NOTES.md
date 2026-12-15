# E2.8 The Cut

Teaches: virtual geometry: clusters in a hierarchy, and a cut through it chosen for each view, so every part of one mesh
is drawn at its own level of detail with no seams. Triangles follow the screen, not the model. Needs: full

## Beats

- Hook: you stand on an island that is one mesh of 524,288 triangles. The camera drifts round a point on the ground at
  eye height, the near ground a couple of meters away and the far shore 150 m off, in the same frame. The headline is
  the triangles drawn: about 15,000 of 524,288 on a phone, and it hardly moves as you rise to see the whole island.
- Reveal: the Lens. Outside it the island is shaded from its heights, so it looks the same whatever is drawn; inside it
  are the triangles really drawn, flat-shaded and tinted by level on the heat ramp: white at your feet, yellow and
  orange further off, red at the far shore, six levels of one mesh in one frame and no seam between them. Freeze: the
  camera that chooses stays where it was and the observer lifts away; the levels lie in bands round the frozen camera,
  and the clusters it culled are hatched ghosts, as in E2.7.
- Break it: "A level for each part" off. The whole island is drawn at one level, the one E2.6's rule picks for the
  nearest ground: standing on it, level 0. The picture does not change and the count is about four times higher. A
  second switch, "Groups switch together", judges each cluster by its own bounding sphere instead of its group's:
  neighbors disagree and the surface tears. A third is E2.7's "Cluster culling": with it and the first both off the
  island is drawn the way a mesh with a discrete LOD chain is, all 524,288 triangles.
- Play: allowed error in pixels, and the camera's distance from the point it looks at, from standing on the ground to
  the whole island in view. Far enough away the two counts meet: a hierarchy buys nothing when everything in view is at
  one distance.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The bake (`tools/bake/src/cluster-hierarchy.ts`) starts where E2.7 stops, with the island cut into clusters of at most
64 triangles. Then, level by level: group about eight neighboring clusters; merge each group's triangles; simplify them
to half, with every vertex the group shares with another group locked; cut the result into clusters again. A cluster
remembers the group it was made from (its own error, and that group's sphere) and the group that later consumed it (its
parent's error and sphere). The error only grows up the levels and the spheres nest. Simplifying never moves a vertex,
so every level indexes the same positions.

`technique.ts` is the rule, one cluster at a time, with no walk down a tree: a cluster is in the cut when its own error,
seen from the eye, is within the allowed pixels and its parent's is not. A group's clusters and the clusters made from
it ask the same question of the same numbers, so exactly one side of every group is drawn, and because a group's border
never moved, the two sides of every border fit: no crack. The GPU runs the rule in a compute pass, one thread per
cluster, in the same pass as E2.7's frustum and cone tests, and counts survivors into an indirect draw (E2.4's pattern,
D53); the vertex stage pulls each triangle from the cluster's tables, as E2.7 does.

What three feature is switched off: three's own culling, its `LOD` object, and its meshlet pipeline
(`MeshletDrawingPipeline` in r187's addons). Only meshoptimizer's clusterizer and simplifier are borrowed, at bake time;
the grouping, the hierarchy and the rule are ours.

## Targets

From the spike (throwaway script, same rule, counted in Node; 1 px of error, eye 1.7 m above the ground near one edge
looking across):

- Headline, phone (390 by 844): about 15,700 of 524,288 triangles drawn, from six levels. One level for the whole
  island: about 64,000 with the same culling. Seeing the whole island from above: about 10,100 against 15,500.
- Headline, desktop (960 by 540): about 32,000 against 216,000 from the ground.
- Budgets at risk: the download (10.5 MB as E2.7 stores a model; see Build notes), the vertex stage (19 storage reads a
  corner, for every corner of every drawn cluster), and the first break-it with culling off: 524,288 triangles, three
  times what E2.7 holds at 60 fps on the iPhone.

## Spikes

- **Can the hierarchy be baked with what is installed, and is the cut free of cracks?** Answered before the build: yes
  to both, with the meshopt clusterizer and simplifier in three's addons and our own grouping. Five models, 1,664 cuts
  each, no open edge. The numbers and what they chose (an island, not E2.7's moon; groups of eight; a lock array, not
  the simplifier's border flag) are in D89.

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
