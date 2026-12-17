# E2.7 Meshlets

Teaches: cut one huge mesh into small clusters and cull each on its own, by the frustum and by which way it faces: the
idea underneath modern virtual-geometry systems. Needs: full

## Beats

- Hook: one enormous, detailed model, a moon of 327,680 triangles, every cluster a different color, turning slowly in
  front of the camera. The headline is the triangles drawn, about half of them, and it stays near half however the moon
  turns: the clusters facing away are never drawn.
- Reveal: Freeze. The culling camera stays where it was and the observer swings round to the far side: the moon is a
  shell open at the back, with the missing clusters as blue hatched ghosts (a face that cannot be seen, in E6.3's color)
  and the ones outside the view as red hatched ghosts. In the normal view the Lens shows the same ghosts through the
  surface. Hatched, not wire: the moon's triangles are a pixel or two across, so wire would fill them solid.
- Break it: "Cluster culling" off. Every cluster is drawn; triangles drawn jumps to all 327,680. A second switch, "Cone
  test", turns off only the facing-away test, so the frustum's share and the cone's share can be told apart.
- Play: cluster size (32, 64 or 124 triangles, each baked): small clusters hug the silhouette and cull more triangles,
  but there are more of them to test and more of each is wasted padding. Distance: fly in until the moon fills the
  screen, and the frustum starts to cull too.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The bake (`tools/bake/src/meshlets.ts`) makes the moon from a seed, cuts it into clusters with the meshopt clusterizer
that ships in three's addons, and writes a bounding sphere and a normal cone per cluster: an axis and a cutoff such that
no triangle of the cluster can face a camera inside the cone behind it.

`technique.ts` is the test, one cluster at a time: outside the frustum (E2.2's sphere test against six planes), or
facing away (meshoptimizer's cone test, which needs only the sphere and the cone), or drawn. The GPU runs the same test
in a compute pass, one thread per cluster, appending survivors to a list and counting them into the indirect draw's own
instance count (E2.4's pattern, D53). The draw is one indirect draw with an instance per surviving cluster; the vertex
shader pulls its triangle from the cluster's tables, and a cluster with fewer triangles than the size pads with
degenerate ones.

What three feature is switched off: three's own culling, as everywhere, and three's own meshlet pipeline
(`MeshletDrawingPipeline` in r187's addons), which is the thing being taught. Only the clusterizer is borrowed, at bake
time.

## Targets

- Headline: about 160,000 of 327,680 triangles drawn from outside, with every cluster in view; 327,680 with culling off.
- Budgets at risk: GPU memory (the moon and three cluster sizes are small, a few MB), the vertex stage (pulling each
  vertex through three storage reads), and wasted padding in small clusters.

## Spikes

None new: compute writing an indirect draw's count is S4, which passed on the iPhone 18 Pro Max.

## Prediction (before building)

## Measurements

| Device                                                    | Headline number                    | CPU ms | GPU ms                         | Notes                                                                                                                                                                                                                                  |
| --------------------------------------------------------- | ---------------------------------- | ------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software WebGPU, off screen, 960 x 540 | 144,896 of 327,680 triangles       |        | cull 0.6, scene 503 (software) | 2,856 of 5,120 clusters face away; GPU and CPU agree                                                                                                                                                                                   |
| iPhone                                                    | 157,248 of 327,680 triangles drawn | 1.0    | 3.2                            | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 602. Pixel ratio 2.00. clustersDrawn 2,457, facingAway 2,663, outside 0, clusters 5,120, padding 0, disagree 0, drawCalls 1, triangles 1 |
| iPhone                                                    | 157,568 of 327,680 triangles drawn | 1.0    | 3.3                            | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 602. Pixel ratio 2.00. clustersDrawn 2,462, facingAway 2,658, outside 0, clusters 5,120, padding 0, disagree 0, drawCalls 1, triangles 1 |

## What surprised me

## Explanation, in my own words

## Build notes

- **The bake.** 0.9 s in Node for the moon and all three sizes. Clusters: 10,240 of 32, 5,120 of 64, 3,363 of 124. A
  closed, even mesh fills clusters of 64 completely, so padding is 0 there; at 124 the 64-vertex limit stops clusters at
  about 97 triangles, and the padding shows.
- **The cone's sign.** meshoptimizer's cutoff is the sine of the widest angle between a triangle's normal and the axis,
  not a cosine past 90 degrees. A bake test drives sixty cameras round a small moon and checks that no culled cluster
  has a triangle facing the camera.
- **Cluster size, measured in the capture from the same camera.** 32: 137,056 triangles drawn, 10,240 clusters tested.
  64: 144,896 drawn, 5,120 tested. Smaller clusters fit the silhouette more tightly, by about 5% here, and cost twice
  the tests.
- **Ghosts are hatched, not wire.** The first capture drew a line along every edge of every culled triangle; at a pixel
  or two a triangle, that was a solid blue disk. A hatch in the shared color reads as culled.
- **Counting.** three does not count indirect draws, so the kit's "draw calls" and "triangles" read 1; the HUD counts
  its own triangles from the cull's atomic counter, read back a frame or two late.
- **Where the drawing lives.** Since E2.8 draws clusters the same way, what does not depend on the test moved to gfx
  (`cluster-draw.ts`, `cluster-draw.tsl.ts`): the storage buffers, the three lists and their indirect draws, the append
  a kernel calls, vertex pulling and the ghost material. What is left in `meshlets.tsl.ts` is this exhibit's own: the
  cull kernel with its bounds and uniforms, and the colored material. The move changed no counter and no pixel of the
  seven captures outside the HUD's frame-time strip.

## For the device pass

Only a phone can confirm: 60 fps with the moon in view after a two-minute warm-up; the cull pass's and the scene's GPU
times by timestamp query (the vertex stage pulls three storage reads a corner, which is the cost to watch); a drag round
the moon and Freeze with one thumb in portrait; whether the hatched ghosts read in daylight.

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-04);
the device checklist is still open.
