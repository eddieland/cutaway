# E2.8 Near and Far

Teaches: virtual geometry: one mesh drawn at many levels of detail at once, each part as fine as its distance needs,
with no seam where two levels meet. It pays when one view holds near and far; seen whole from far off, a plain LOD chain
does as well. Needs: full

## Beats

- Hook: from a low hill you look across an island that is one mesh of 524,288 triangles, the ground some 14 m below you
  and the far shore 150 m off in the same frame. The camera drifts round the island's center. The Lens starts as a wipe:
  on one side the island is smooth, on the other are the triangles really drawn, tinted by level, and the bands of color
  hold still on the screen while hills and craters slide through them. The headline is the triangles drawn: about 12,000
  of 524,288 on a phone. Two more numbers stay beside it: what one level for the whole island would draw with the same
  culling (about 86,000), and what a plain LOD chain of the island would draw, one model of all of it (all 524,288,
  while any ground is this near).
- Reveal: Freeze. The camera that chooses stays where it was and the observer rises behind it, looking the way it looks.
  The island below is hatched (the clusters the frozen camera culled, as in E2.7) except a wedge that runs from white at
  the camera through yellow and orange to red at the far shore: five to seven levels of one mesh, and no seam. The inset
  shows what the frozen camera draws.
- Break it: "Level per part" off. The whole island is drawn at one level, as E2.6 draws one object: the level its rule
  picks for the nearest ground. Frozen, the wedge turns one color, white, all the way to the far shore; the inset does
  not change, because the shading is read from the heights and not from the triangles; the count is about seven times
  higher. A second switch in the sheet, "Groups switch together", judges each cluster by its own bounding sphere instead
  of its group's: neighbors disagree, "clusters out of step" leaves 0 and the surface tears, with red hatching showing
  through the holes. The count falls when it tears: that difference is what agreeing costs.
- Play: the camera's distance, from 10 m to 0.7 m for every pixel of the screen's height (591 m on a phone), and the
  allowed error in pixels (an upper bound). Backing away, the headline rises to about 14,000 and then falls to about
  2,700 at the far end, while one level's count saws between 8,000 and 180,000, and the plain chain's falls from 524,288
  to meet the headline (between 230 and 310 m on a phone) and ends under it, 2,048 against 2,673: when everything in
  view is at one distance, the hierarchy buys nothing.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The bake (`tools/bake/src/cluster-hierarchy.ts`) starts where E2.7 stops, with the island cut into clusters of at most
64 triangles. Then, level by level: group about eight neighboring clusters; merge each group's triangles; simplify them
to half, with every vertex the group shares with another group locked; cut the result into clusters again. The groups
are chosen again at every level, so a border locked at one level lies inside a group at the next and is simplified
there. A tree of tiles (E3.5's, or a terrain's chunks) cannot do that: a tile's edge is its parent's edge, so it stays
at full detail all the way up or hides behind a skirt.

A cluster remembers the group it was made from (its own error, and that group's sphere) and the group that later
consumed it (its parent's error and sphere). An error is measured by the bake, not taken from the simplifier: no point
of the island's ground under a cluster, at a vertex or between vertices, is further from the cluster than the error it
records. The error only grows up the levels and the spheres nest. Simplifying never moves a vertex, so every level
indexes the same positions.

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
- On a compact object the hierarchy buys nothing, as here from far away. E2.7's moon from its orbit has two levels in
  view; that is why the model is not the moon.

## Targets

What the exhibit prints: its HUD counters, which are the GPU's own counts read back, captured in headless Chromium on
WebGPU with a software adapter: `npm run capture` at 960 by 540 (every shot) and 390 by 844 (the hook), and the same
page opened in every shot's state at 390 by 844 and at 440 by 766, the reference phone's canvas. The camera is still, at
the hill and the default yaw; the allowed error is 1 px unless a row says otherwise. In every state the GPU's counts
were `technique.ts`'s for the same camera ("GPU and CPU disagree by" 0). The software adapter proves what is counted and
drawn, never how fast.

| State, and the counter                               | 390 by 844 | 440 by 766 | 960 by 540 |
| ---------------------------------------------------- | ---------- | ---------- | ---------- |
| Hook: triangles drawn, of 524,288                    | 12,903     | 14,287     | 21,412     |
| Hook: with Level per part off                        | 97,199     | 116,199    | 164,989    |
| Hook: whole island, one model                        | 524,288    | 524,288    | 524,288    |
| Hook: levels in this frame                           | 7          | 7          | 7          |
| "Level per part" off: triangles drawn                | 97,199     | 116,199    | 164,989    |
| 8 px: triangles drawn                                | 4,509      | 4,903      | 7,658      |
| 8 px, "Groups switch together" off: triangles drawn  | 1,063      | 1,220      | 1,669      |
| 8 px, "Groups switch together" off: out of step      | 442        | 421        | 526        |
| 8 px, "Groups switch together" off: open edges       | 740        | 647        | 956        |
| Far end of the distance (591 m, 536 m, 378 m): drawn | 2,673      | 2,673      | 2,869      |
| Far end: with Level per part off                     | 8,039      | 8,039      | 8,039      |
| Far end: whole island, one model                     | 2,048      | 2,048      | 2,048      |

Open edges are 0 in every other row, and "swapped in the last second" is 0 in all of them: a still camera swaps nothing.
Freeze changes no row, because the camera that chooses holds still: the `frozen` shot prints the hook's numbers and
`broken` (frozen, "Level per part" off) the fifth row's. The `near` shot is not a state of the lesson: 16 px allowed,
from 25 m at the lowest pitch, at 960 by 540, where 18 clusters are in the cut because their error is under the rule's
floor and not because of their distance. It prints 6,884 drawn, 25,732 with "Level per part" off and 16,384 for one
model, with no open edge; with that clause taken out of the kernel it prints "GPU and CPU disagree by" 6, and no other
shot notices.

What the vertex stage pays for is not the triangles drawn but the triangles pulled: 64 for every cluster in a list,
whatever the cluster holds. Until Freeze only the drawn list is pulled: the two ghost lists are on the observer's layer.
Frozen, the observer pulls all three lists and the inset pulls the drawn list again. Clusters, and that times 64, for
the same states (counted in Node with `technique.ts` at the same poses, where its counts are the GPU's):

| State                                        | 390 by 844     | 440 by 766      | 960 by 540      |
| -------------------------------------------- | -------------- | --------------- | --------------- |
| Hook: the drawn list                         | 234: 14,976    | 258: 16,512     | 382: 24,448     |
| "Level per part" off: the drawn list         | 1,553: 99,392  | 1,856: 118,784  | 2,643: 169,152  |
| Far end: the drawn list                      | 50: 3,200      | 50: 3,200       | 53: 3,392       |
| Frozen: all three lists, and the drawn again | 1,256: 80,384  | 1,213: 77,632   | 1,449: 92,736   |
| Frozen, "Level per part" off: the same four  | 9,977: 638,528 | 10,280: 657,920 | 11,067: 708,288 |

The worst state is frozen with "Level per part" off. The observer pulls every cluster of level 0 that the rule chose,
8,424 of them at every size, 539,136 triangles, and the inset pulls the drawn list again: 638,528 pulled on a 390 by 844
phone to draw 97,199 twice, more than the island has triangles.

One level for the island does not paint quite the same picture as a level for each part, though the shading is read from
the heights: the surface lies up to a pixel away, and so does what is painted on it. The `same` shot against `plain` at
960 by 540, on the software renderer: 65,155 of 518,400 pixels differ at all and 11,757 by more than 2 of 255, along
ridges that stand against further ground and along the contour lines.

What a still capture cannot show, counted in Node with `technique.ts` at the exhibit's own poses (`pose.ts`); at the
poses above these counts and the GPU's are the same numbers:

- Over a full turn at the hill, 1 px, 360 yaws. 390 by 844: 10,780 to 13,499 drawn from five to seven levels, and 73,990
  to 101,581 with "Level per part" off. 440 by 766: 11,965 to 15,246 from six to eight levels, 90,610 to 119,299 off.
  960 by 540: 18,270 to 21,534 from six or seven levels, 147,061 to 174,157 off. One level is level 0 at every yaw at
  all three sizes. So a level for each part is worth seven or eight times (7.0, 7.7 and 8.0 between the means), and the
  rest of the way down from 524,288 is E2.7's culling.
- Backing away along the distance control, 1 px, 72 yaws. 390 by 844: the headline peaks at 14,421 at 94 m and ends at
  2,673 at 591 m; one model of the whole island first draws fewer than the cut at 231 m at some yaw and at 308 m at
  every yaw, and ends at 2,048; near 426 and 444 m the cut is ahead again at some yaws (31 of 72 at most). 440 by 766:
  peak 15,805 at 65 m, ends 2,673 at 536 m; the model is below from 215 m at some yaw and 284 m at every yaw, ends at
  2,048, and from 390 to 422 m the cut is ahead again at some yaws. 960 by 540: peak 25,314 at 46 m, ends 2,673 to 2,894
  at 378 m; the model is below from 176 m and 227 m, ends at 2,048, and from 304 to 327 m the cut is ahead again at some
  yaws. In those stretches the model still draws 4,095 and the cut has fallen under that; past them the model steps down
  to 2,048 and stays below.
- Where the far end has to be for the last caption to be true (`pose.ts`, `far-end.test.ts`; 24 yaws at the hill's
  pitch, 1 px). At half again past the whole island in view, 273 m on any landscape canvas, the first build's far end:
  on a canvas 1,920 by 1,080 the model never catches up, at any yaw. At half a meter for each pixel of the canvas's
  height it catches up on the way out on every canvas counted, but at the far end itself the cut is ahead again from 12
  yaws of 24 at 1,920 by 1,080 and at 768 by 1,024. At 0.7 m a pixel, on 28 canvases from 568 by 320 to 3,840 by 2,160:
  the model catches up on the way out at every yaw (by 0.24 to 0.54 m a pixel), and at the far end it draws no more than
  the cut at every yaw; the same at the far end on 304 more canvases, seven shapes at heights from 320 to 1,600 px. The
  first build's far end also left the cut ahead at the far end on a large phone on its side: from 9 yaws of 24 at 932
  by 430.
- The hill on a phone held upright, counted with a depth-buffered rasterizer in Node over `technique.ts`'s cut: of the
  island's pixels on the Lens's side between the counters and the caption, the share in each level's color, at 48 yaws.
  From the first build's hill (41.8 m off at 18.9 degrees on 390 by 844) one color holds up to 91% of them: a third of
  the way round, the camera looks across one slope. From 54 m at 15 degrees one color holds 65% at most, two or more
  hold 8% each at every yaw, and 2.7 do on average; the same on 440 by 766 (95% before, 65% now). No hill tried, from 26
  to 56 m and 0.26 to 0.6 rad, shows three such colors at every yaw. On the GPU, at the two yaws that were flattest
  before (3.927 and 4.712): orange, yellow and pale yellow bands, six levels in the frame.
- Counted before the build at the brief's poses, and not counted again: asked for 1 px, the cut measures 0.79 px at
  worst from the ground on a phone, and asked for 4 px, 1.82 (the bound is from above: a cut can be finer than it was
  asked to be, never coarser); at 4 px and coarser the cut can draw more triangles than one level would, from far off or
  from above, where the counts are small (at worst 1,816 against 124).
- Budgets at risk: the download (4.8 MB gzipped, 10.6 MB in memory) and the vertex stage (19 storage reads a corner, for
  every corner of every pulled triangle; see the build notes).
- On this island a phone can probably afford either side of the first switch: 97,199 triangles is about three fifths of
  what E2.7 holds at 60 fps on the iPhone. The count is the lesson; whether the frame time moves at all is for the
  device pass.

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

- **Where things are.** `src/technique.ts`: the rule on the CPU. `src/counters.ts`: the counters buffer word by word,
  the CPU's side of each number, and the window behind "swapped in the last second". `src/pose.ts`: the hill, the far
  end of the distance, the control's steps, and where the observer stands on Freeze. `src/near-and-far.tsl.ts`:
  `createCut` (the kernel, its uniforms, the counters and the last-frame state). `src/heights.ts`: the island's heights
  packed into texels, headless. `src/island.tsl.ts`: the island's material, both ways, and the underlay's.
  `src/scene.ts`: the download, the height texture, the three list meshes, the underlay and the warm-up.
  `src/lesson.ts`: the captions, their gates and what each step sets. `src/index.ts`: controls, cameras, the frame, the
  read-back, the self-check, the HUD, the shots. The drawing is gfx's (`cluster-draw.tsl.ts`), shared with E2.7; for
  this exhibit `pullTriangle` also returns a cluster's word 2 (its level here) and the draw offers a kernel its
  cluster's triangle count (`triangles`), both through bindings that were already there.
- **Storage buffers, counted in the WGSL three wrote.** The limit is 8 a stage. The kernel's compute stage has 7: the
  bounds (read), the cluster table (read, for a cluster's triangle count), the indirect arguments (atomic), the three
  lists, gfx's own triangle count (atomic), this exhibit's counters (atomic) and the last-frame state. One is left. The
  drawn list's vertex stage has 5, all read: the lists, the cluster table, the vertex references, the triangle bytes and
  the positions. Each ghost list's vertex stage has the same 5. No fragment stage has any: the island's has one texture
  and one sampler (the heights), the ghosts' and the underlay's have neither. The two reset passes have 2 (gfx's) and 1
  (the counters). A second `storage()` view of a buffer costs a second binding, which is why the kernel reads a
  cluster's level from the bounds and its triangle count through gfx's view.
- **The 19 storage reads a corner.** Which cluster this instance is (1, from the list); that cluster's vertex offset,
  triangle offset and triangle count (3); and for each of the triangle's three corners, the word its byte is in, the
  vertex that byte names and three floats of position (5 a corner, 15). All three corners at every vertex, because the
  flat normal wants them. The level tint reads word 2 as well: 20 for the drawn list, in the vertex stage only (the tint
  is worked out once a triangle there and handed down). The Lens's facet term is what wants the flat normal; without it
  9 would do.
- **The heights are one texture.** 513 by 513 RGBA8, linear, a texel a vertex: R and G are the normal's x and z
  (`128 + round(n * 127)`), B and A the height as 16 bits over the island's own range, -0.17 to 13.24 m, so a step is
  0.2 mm. A fragment samples it once, at `((x / 153.6 + 0.5) * 512 + 0.5) / 513`, which puts vertex i at the middle of
  texel i (`heights.test.ts`). The sampler blends the two height bytes apart, and the blend of the bytes is still the
  byte pair of the blended height. Its smaller copies are made by three on the GPU (the page creates a
  `mipmap-rgba8unorm` pipeline at mount); they round each byte apart, which is at most 2.6 cm of height a level. 1.05
  MB, 1.4 MB with the copies.
- **How the island is painted.** From the blended height and slope, in the fragment stage: sand up to 0.45 m with a
  sharp edge; grass into forest across 4 to 6.4 m; pale stone from 8.8 to 10.4 m; rock where the normal's y is under
  0.91, blended over 0.05 either side. Three things were added to the plan after the first pictures, in which the island
  was a sheet of flat patches seen from its own hill. The light takes the ground to be three times as steep as it is
  (half of it slopes under 8 degrees). Steep ground is up to 30% darker whichever way it faces. And there is a contour
  line every meter of height, the lowest along the shore, which fades out where lines would be closer than a few pixels.
  Contour lines are the visual language's look for a generator's field under the Lens; here they are the ground's own
  paint, outside the Lens.
- **Under the Lens and for the observer** a drawn triangle is its level's color on the heat ramp times 0.75 to 1: 0.13
  of that range is its own facet (how far it leans toward the light's side, pressed hard, because neighboring facets
  differ by a degree or two) and 0.12 a shade of its cluster's. The ramp has seven colors and the island fourteen
  levels: levels 6 to 13 are all the last, deep red, as `lodRampHex` has it. From the far end of the distance the whole
  island is that one color while "levels in this frame" reads 2 or 3.
- **The Lens is switched off while frozen** (a uniform of the island's material). The observer's view is the triangles
  anyway, and the inset is then the frozen camera's own picture wherever it lies: on a wide screen it lies on the Lens's
  side of the wipe and would be tinted.
- **The ghosts** are gfx's hatched material in E2.7's colors, on layer 1, which only the observer's camera draws: a
  ghost is hidden by a mask in the fragment stage, so anywhere else its vertex stage would pull 64 triangles for every
  culled cluster to show none. They are not tinted by level between the hatch lines: the wedge reads because it is the
  only thing in color.
- **What shows through a tear** is one flat quad the island's size, 0.15 m under its lowest vertex, hatched in the
  failed red. Flat, because no level ever makes a vertex: nothing drawn at any level is lower than the lowest vertex,
  while a quad that followed the ground could come up through a coarse level. It is in the scene only while "Level per
  part" is on and "Groups switch together" is off (a whole level cannot tear), and never for the observer, whose ghosts
  are see-through. Its limit: a hole seen so flat that the line of sight leaves the island's square before it reaches
  the quad shows the stage and not red. None does in the `torn` shot.
- **Warm-up.** The ghosts are first drawn at the first Freeze and the underlay at the first tear, so `scene.ts` compiles
  the whole scene for the observer's camera at mount. Counted in the page, off screen: 13 pipelines made by the time the
  first frames are drawn, none at the first Freeze, none at the first tear. three r187's `compileAsync` makes pipelines
  for the target a frame is drawn into only while no render target is set; a capture's off-screen output counts as one,
  and with it left set every pipeline was made twice (for one sample of RGBA8 at mount, for four of RGBA16F at first
  use). So it is set aside for the compile. On a screen none is set, and that is not measured.
- **Where the observer stands** (`observerStand` in `pose.ts`): behind the frozen camera at the same yaw, 58 degrees up,
  so the wedge runs up the screen from the camera to the far shore. The distance and the target are worked out from
  where kit leaves the screen free, in three ways. On a phone held upright: the far shore 290 px from the top (under the
  counters), the camera 194 px from the bottom (over the caption), the wedge in the left of the screen beside the inset.
  On a wide screen: 150 px and 165 px, between the inset and the docked controls (the first build put it in the middle
  of the screen, which on a window 1,440 px wide is under the inset). On a phone on its side: 64 px from the top, 150 px
  from the bottom, between the counters, which end at x = 263, and the inset. The island's width has to fit the band as
  well as its length the rows, at its far shore and, for a camera standing off the island, at its near shore, which is
  nearer the observer and so wider on the screen. At the hill that is 356 m back and aimed 39 m ahead and 30 m to the
  right at 390 by 844, 304 m back at 960 by 540, 253 m back at 844 by 390. A camera further back than the island is wide
  is left off the bottom of the screen. The observer stands no further back than 1,200 m (its camera sees 2,000), which
  only a tall monitor on its side reaches, from the far end. Looked at, in pictures off screen: 390 by 844 at the
  default yaw and with the island square to the camera, from the hill and the far end; 844 by 390 the same four; 960 by
  540 both yaws; 1,280 by 720, 1,440 by 900 and 1,920 by 1,080 from the hill.
- **The lesson's steps set their own controls** (`enter`), except the first, which is current while the exhibit mounts
  and would undo a link's. A gate opens the moment it is met and the next step's `enter` runs at once. So the fourth
  gate is not "Groups switch together is off": it is met when the visitor has switched it off, with a level for each
  part, and then on again. Nothing mends the tear for them and no clock runs: on a phone the switch is in the sheet,
  which covers the ground, and the first build's six seconds were over before the sheet was closed. The hint changes
  once the surface has torn ("Find a hole, then switch it on"). The fourth step also switches the Lens off, because
  under it a hole's red is lost among the coarse levels' reds, and the fifth switches it back to the wipe. The last gate
  is met once and stays met: between where the model first catches up and the far end the cut is ahead again on some
  sides (Targets), and the hint would come back. The second step sets "Level per part" on again only when it is reached
  by stepping back, so that the back button is not undone at once by a gate that is still open; reached going forward,
  it leaves an answer already given, which is how a link with `freeze=1&part=0` (the `broken` shot) arrives at the third
  step. Stepping back to the first step from a frozen view still moves on again at once, as in every exhibit.
- **Threads past the last cluster.** three runs whole workgroups of 64 and 17,617 clusters leave 47 threads over. The
  plan was a guard as the kernel's first statement and another in gfx's `append`. three r187 already writes one:
  `ComputeNode` puts `if ( instanceIndex >= count ) { return; }` first in every compute shader unless the kernel has a
  workgroup barrier, and the generated WGSL shows it once in each of the three passes. So no second guard was added.
  What would catch a three that stopped doing it: E2.7's new `padded` shot (3,363 clusters, 29 threads over) and every
  shot here, where "GPU and CPU disagree by" sums all three lists.
- **`fits` is one shader function.** It is an `Fn` with a layout, and the generated WGSL has one `fn nearAndFarFits` and
  four calls (own and parent, as a group and alone). Without a layout three pastes an `Fn`'s code in at every call. A
  function with a layout may read only its inputs and constants, so the eye and the scale are passed in.
- **One read-back a frame.** The 21 counter words (7 and one for each of 14 levels) go into one `ReadbackBuffer` that is
  reused, one read in flight at a time, so the HUD is a frame or two late. gfx's lists and arguments are read back only
  by the self-check. What a read-back still allocates is the API's own: its promise, and the view of the mapped bytes.
- **The self-check** runs on the first four read-backs of a capture, or with `check=1` in the link. "GPU and CPU
  disagree by" is the sum of the differences of every counter the two share (the three lists, the triangles, one level,
  out of step, each level's triangles) and of each list's own count against its counter. "Open edges in the GPU's cut"
  is `openEdges` on the clusters read back from the three lists. It is counted with "Level per part" off too, where the
  plan left it out for its cost: measured, a whole level 0 is 67 ms in Node and a 19 MB table, four times and only when
  checking, and it then proves that the lists hold a whole level.
- **What open edges do not prove.** An edge counts as open when one triangle uses it. An edge with three or four, two
  sheets lying on each other, is not counted. The bake's fold guard (`tools/bake/src/cluster-groups.ts`) refuses groups
  that would make one; it is tested, on five models and on this island, and not proven.
- **Swaps.** The GPU keeps a running total that is never set back to zero, and the script turns it into "the last
  second" with a ring of 60 fixed steps (`createSwapWindow`), so a frame whose read-back was skipped loses no swap. It
  is simulated time: paused, the second stretches. A swap is a cluster drawn now that was not chosen a frame ago, so a
  cluster turning into view is not one, and flipping a switch is many. The first frame counts none.
- **One level, and the chain.** The row "with Level per part off" is counted by the GPU every frame, whichever way the
  switch is: the triangles of the clusters on the level `pickOneLevel` picks (E2.6's rule at the nearest ground, with
  its hysteresis) that pass the same two culling tests. The row "whole island, one model" is the plain LOD chain: the
  manifest's count for the chain level the same rule picks with no hysteresis, the whole mesh, no culling, as an object
  with a chain is drawn. The first build called the rows "one level for the island" and "a plain LOD chain", and a
  reader could not tell why two numbers for one level of the whole island differed sixfold; the labels now say what
  differs, the switch and the model, and neither is longer than the longest row there already was. "LOD" is no longer on
  the screen; the last caption says "one simpler model of the island".
- **The camera that chooses.** An orbit round the island's center (the ground there is at 8.24 m), no pan, pitch from
  0.26 to 1.3 rad, distance from 10 m to the far end. At the lowest pitch, over 720 yaws and 401 distances, the eye is
  never less than 2.68 m above the ground under it, so there is no ground-following code. The hill is at 15 degrees on
  every screen: 25 m back on a landscape one and 54 m back on a phone held upright, in proportion between a square and
  three by five. The first build's phone stood nearer and looked down more steeply (41.8 m and 18.9 degrees at 390 by
  844), which fitted the far shore in the frame and, a third of the way round, filled the Lens's side with one color;
  the count behind the 54 m is in Targets. The far end is 0.7 m for every CSS pixel of the canvas's height, and never
  nearer than half again past the whole island in view: 378 m at 960 by 540, 536 m at 440 by 766, 591 m at 390 by 844,
  756 m at 1,920 by 1,080. An error is judged in pixels, so a taller canvas has to back away further for one model to do
  as well; the first build's far end went by the screen's shape alone, and on a large window the last step could not be
  finished. The far end, the far plane and the control's steps are worked out again when the canvas changes size; the
  camera stays where it is and the control moves to show it. The hill is worked out once, at mount.
- **Freeze** holds the choosing camera completely still: the clock's turn stops and the stick, a drag and a pinch move
  the observer. E2.7's frozen camera keeps turning; this one must not, because the counts are the lesson. Measured in
  the page, live: after a tap on Freeze the headline holds its number and "swapped in the last second" falls to 0.
- **The links hold positions, not values.** `err` is the control's position over 0.25, 0.5, 1, 2, 4, 8 and 16 px, as in
  E2.6: `err=5` is 8 px. `d` is a step from 0 to 100, even in ratio from 10 m to the far end. Untouched, `d` means the
  hill exactly, which lies between two steps.
- **Counting.** three does not count indirect draws, so the kit's "draw calls" and "triangles" read 1 (3 and 2 when
  frozen). The HUD's numbers are the kernel's.
- **Disposal.** gfx's draw now frees its seven buffers and the exhibit frees its three; a storage buffer belongs to no
  geometry, and nothing else would. Leaving the exhibit leaves no storage buffer, geometry or texture in
  `renderer.info.memory`. A read-back in flight when the exhibit is left frees its buffer when it lands. The same fix
  reached E2.7, whose own bounds buffer was also never freed.
- **The visitor's HUD on a phone** is 203 px wide and ends at row 257 at 390 by 844, with "levels in this frame" on it;
  the caption and the buttons start at row 668. When checking it has two more rows and is wide enough that the inset
  lies over its values.
- **A tear at 1 px is nearly invisible.** With "Groups switch together" off at the default 1 px the surface looks whole
  (a reviewer counted 0.18% of the pixels red while "clusters out of step" read 811); at the lesson's 8 px about 18% are
  red. The switch does not move the allowed error for a visitor who finds it outside the lesson: at a pixel the counter
  carries it, and that a tear of a pixel is hard to see is true of the technique.
- **Red hatching means two things here**, both from the visual language: a cluster the camera culled, in the frozen
  view, and a hole where the surface tore. With Freeze on and "Groups switch together" off both are on one screen. Left
  as it is: which of the two should change is the human's choice.

## For the device pass

Only a phone can confirm these.

1. Frame time in four states, GPU ms by timestamp query and script ms, after a two-minute warm-up: the hook; "Level per
   part" off; frozen; frozen with "Level per part" off. The last is the worst state: 638,528 pulled triangles at 390 by
   844, the inset's among them. Is the cost linear in pulled triangles?
2. The three numbers at the hill over one full turn, against the Targets' row for the phone's canvas, and once in
   landscape.
3. "GPU and CPU disagree by" (open the exhibit with `check=1`): expected 0. On a real GPU it may leave 0 in a frame now
   and then, because a shader compiler may fuse a multiply and an add where the script does not, and that is allowed: it
   is a whole group flipping together. Both checks are made on the first four read-backs after the exhibit opens and
   then stop, so open the link in the state to be checked, and again for another pose.
4. "Open edges in the GPU's cut" (`check=1`): it must be 0 always, except with "Groups switch together" off. This is the
   proof to look for.
5. Can a swap be seen at 1 px of allowed error (2 drawn pixels) while the camera drifts? While dragging the distance
   back and forth? Do silhouettes against the sky crawl? Does "swapped in the last second" read as the same thing the
   eye sees?
6. Does the island read as ground from the hill, outdoors: hills, the craters' rims, the shore? Do the contour lines
   hold still as the camera drifts, or do they crawl, speckle or step? (The height is two bytes blended apart by the
   sampler, and its smaller copies are made on the GPU: both are exact on the software renderer and unproven on a
   phone's.) Does the far ground shimmer?
7. Under the Lens, do the level tints read in daylight, and can a triangle be told from its neighbor near the eye? Do
   the bands of color hold still while the ground slides through them? Do the hatched ghosts read in the frozen view?
8. Does the first Freeze hitch, or the first flip of each switch? The pipelines are made at mount; headless, none is
   made at the first Freeze or the first tear.
9. With "Groups switch together" off at 8 px, are the holes loud: red hatching through the ground? At 1 px, is the tear
   visible at all, or only the counter? Is there a hole anywhere that shows the dark stage instead of red?
10. Frozen, upright and on its side: is the wedge clear of the counters, the inset, the caption and the stick, with the
    camera at its tip and the far shore at its top? From the far end of the distance? On its side the wedge has a band
    of its own, between the counters and the inset, and it has only been seen in pictures made off screen at 844 by 390.
11. The lesson from the first caption to the last by its gates alone. On the fourth, nothing mends the tear but the
    visitor: after switching "Groups switch together" off, do they close the sheet, find a hole and switch it on again,
    or do they stall under "Find a hole, then switch it on"? On the last, does the hint clear before the far end of the
    distance, by the stick and by the control, and stay cleared?
12. Time from tap to first frame for the 4.8 MB file on cellular, and how long the inflate takes on the phone.
13. Memory: enter and leave the exhibit ten times; no growth in the GPU process and no reload. Then a five-minute soak
    at the hook with the frame time flat.
14. One-thumb orbit, the stick as distance, the distance control and Freeze in portrait and in landscape; the eye never
    goes under the ground at the pitch limit; frozen, the stick and a drag move the observer and the headline does not
    change.
15. With `check=1`, frozen in portrait, the inset lies over the HUD's column of values (E2.7's does too). Can the
    numbers be read? Without it the column ends left of the inset.
16. The same four states on one mid-tier Android phone if one is at hand.
17. While the sheet is open on a phone held upright the stick is hidden, because it lay over the right end of both
    sliders and took their touches. This is a rule in the shell's style sheet, so it holds in every exhibit. Can
    "Allowed error" and "Distance" be dragged along their whole length? Is the stick back when the sheet closes, and is
    it missed while the sheet is open?
18. A pill that is on now has a dark ground under its tint, and so has the hatched break-it pill (the shell's style
    sheet again, every exhibit). Over the island's pale sand in daylight, can "ON", "WIPE" and "OFF" be read?
19. Under 390 px of width the action bar does not fit: a reviewer's pictures show the "Controls" pill cut at 375 px and
    reading "Control" at 360 px. The bar scrolls sideways, as in other exhibits, and nothing was changed. Is a phone
    that narrow in use, and is a shorter label for "Level per part" wanted for it?
20. Not a phone's: on a large desktop window (1,920 by 1,080 or more) with a real GPU, does the last step finish before
    the far end of the distance? Headless it does, from a link, at 1,920 by 1,080.

## Device quirks found

None recorded yet.
