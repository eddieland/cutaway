# E2.8 Near and Far

Teaches: virtual geometry: one mesh drawn at many levels of detail at once, each part as fine as its distance needs,
with no seam where two levels meet. It pays when one view holds near and far; seen whole from far off, a plain LOD chain
does as well. Needs: full

## Beats

- Hook: from a low hill you look across an island that is one mesh of 524,288 triangles, the ground some 17 to 21 m
  below you on a phone and the far shore 150 m off in the same frame. The camera drifts round the island's center. The
  Lens starts as a wipe: on one side the island is smooth, on the other are the triangles really drawn, tinted by level,
  and the bands of color hold still on the screen while hills and craters slide through them. The headline is the
  triangles drawn: about 12,000 of 524,288 on a phone. Two more numbers stay beside it: what one level for the whole
  island would draw with the same culling (about 86,000), and what a plain LOD chain of the island would draw, one model
  of all of it (all 524,288, while any ground is this near).
- Reveal: Freeze. The camera that chooses stays where it was and the observer rises behind it, looking the way it looks.
  The island below is hatched (the clusters the frozen camera culled, as in E2.7) except a wedge that runs from the
  palest at the camera (white from a quarter of the turn or less on a phone, pale yellow from the rest) through orange
  to red at the far shore: five to eight levels of one mesh, and no seam. The inset shows what the frozen camera draws.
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
  weakest form, and the "whole island, one model" number is that same rule on a chain simplified in one piece. For a
  heightfield, tiles and clipmaps are the better tools: a clipmap needs the island's 263,169 heights, about 1 MB, where
  this hierarchy is 10.6 MB.
- The island is a heightfield because the bake can make one and its error can be measured exactly, not because the
  technique needs one. What the hierarchy adds is that it needs no grid and no skirts on any mesh, and this exhibit does
  not show that.
- On a compact object the hierarchy buys nothing, as here from far away. E2.7's moon from its orbit has two levels in
  view; that is why the model is not the moon.

## Targets

What the exhibit prints: its HUD counters, the GPU's own counts read back, in headless Chromium on WebGPU with a
software adapter, which proves what is counted and drawn, never how fast. `npm run capture` prints the 960 by 540 column
and the hook at 390 by 844; the rest is the same page in each state at 390 by 844 and at 440 by 766, the reference
phone's canvas. The camera is still, at the hill and the default yaw, with 1 px allowed unless a row says otherwise. In
every state "GPU and CPU disagree by" read 0 and nothing swapped, and no edge is open but in the row that counts them.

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

The vertex stage pays for triangles pulled, not drawn: 64 for every cluster in a list, whatever it holds. Until Freeze
only the drawn list is pulled; frozen, the observer pulls all three lists and the inset pulls the drawn list again.
Clusters, and that times 64, counted in Node with `technique.ts` at the same poses, where its counts are the GPU's:

| State                                        | 390 by 844     | 440 by 766      | 960 by 540      |
| -------------------------------------------- | -------------- | --------------- | --------------- |
| Hook: the drawn list                         | 234: 14,976    | 258: 16,512     | 382: 24,448     |
| "Level per part" off: the drawn list         | 1,553: 99,392  | 1,856: 118,784  | 2,643: 169,152  |
| Far end: the drawn list                      | 50: 3,200      | 50: 3,200       | 53: 3,392       |
| Frozen: all three lists, and the drawn again | 1,256: 80,384  | 1,213: 77,632   | 1,449: 92,736   |
| Frozen, "Level per part" off: the same four  | 9,977: 638,528 | 10,280: 657,920 | 11,067: 708,288 |

- The worst state is frozen with "Level per part" off: the observer pulls all 8,424 clusters of level 0 and the inset
  pulls the drawn list again, 638,528 triangles on a 390 by 844 phone to draw 97,199 twice, more than the island has.
- Over a full turn at the hill (1 px, 360 yaws, in Node) the headline is 10,780 to 13,499 from five to seven levels at
  390 by 844, 11,965 to 15,246 from six to eight at 440 by 766, 18,270 to 21,534 from six or seven at 960 by 540; with
  "Level per part" off, 73,990 to 101,581, 90,610 to 119,299, 147,061 to 174,157. A level for each part is worth seven
  or eight times (7.0, 7.7 and 8.0 between the means); the rest down from 524,288 is E2.7's culling.
- Backing away at 390 by 844 (1 px, 72 yaws) the headline peaks at 14,421 at 94 m and ends at 2,673 at 591 m. One model
  of the whole island first draws fewer than the cut at 231 m at some yaw and at 308 m at every yaw; near 426 and 444 m,
  just before it steps down from 4,095 to 2,048, the cut is ahead again at some yaws (31 of 72 at most).
- The same at 440 by 766: peak 15,805 at 65 m, the model below from 215 m at some yaw and 284 m at every yaw, the cut
  ahead again from 390 to 422 m. At 960 by 540: 25,314 at 46 m, 176 and 227 m, 304 to 327 m, ending at 2,673 to 2,894.
- One level for the island does not paint quite the same picture: `same` against `plain` at 960 by 540, on the software
  renderer, differs at all in 65,146 of 518,400 pixels and by more than 2 of 255 in 11,753, along ridges and contours.
- Under the Lens levels 6 to 13 are all deep red, the last of the ramp's seven colors: from the far end of the distance
  the whole island is that one color while "levels in this frame" reads 2 or 3.
- Budgets at risk: the download (4.8 MB gzipped, 10.6 MB in memory) and the vertex stage (19 values read from storage
  for every corner of every pulled triangle, 27 to 32 loads as three writes them; see the build notes). A phone can
  probably afford either side of the first switch: 97,199 triangles is about three fifths of what E2.7 holds at 60 fps
  on the iPhone.

## Spikes

- **Can the hierarchy be baked with what is installed, and is the cut free of cracks?** Answered before the build: yes
  to both, with the meshopt clusterizer and simplifier in three's addons and our own grouping. 1,664 cuts over five
  models, 384 of them on this island, at 0.5 to 4 px, in Node: no open edge. The numbers and what they chose (an island,
  not E2.7's moon; groups of eight; a lock array, not the simplifier's border flag) are in D89.

## Prediction (before building)

## Measurements

| Device | Headline number                   | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                   |
| ------ | --------------------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone | 14,241 of 524,288 triangles drawn | 2.0    | 1.2    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 601. Pixel ratio 2.00. oneLevel 115,576, chain 524,288, levels 7, outOfStep 0, swaps 0, disagree 0, openEdges 0, drawCalls 1, triangles 1 |

## What surprised me

## Explanation, in my own words

## Build notes

- **Where things are.** `src/technique.ts` is the rule and `src/near-and-far.tsl.ts` the kernel; the drawing is gfx's
  `cluster-draw.tsl.ts`, shared with E2.7. `src/ground.ts` finds the ground nearest the eye and `src/open-edges.ts`
  counts a cut's open edges: neither is the rule, and both are tested in `technique.test.ts`. The counts that
  `src/pose.ts` cites for its hill and far end are in D89.
- **Storage buffers.** The limit is 8 a stage. Counted in the WGSL three wrote, the kernel's compute stage has 7, each
  list's vertex stage 5 and no fragment stage any. A second `storage()` view of a buffer costs a second binding, so the
  kernel reads a cluster's level from the bounds and its triangle count through gfx's view.
- **19 values from storage a corner.** The instance's cluster (1); its vertex offset, triangle offset and triangle count
  (3); for each of three corners, the byte's word, the vertex it names and three floats (15). Every vertex reads all
  three, as the Lens's facet term wants the flat normal (9 without it), and the drawn list's level tint makes 20. Those
  are values, not loads: in the WGSL three r187 writes, the drawn list's vertex stage loads 27 to 32 times (its own
  corner twice, the two offsets twice, the level once for each color of the ramp it is held against) and a ghost
  list's 9. Whether a phone's compiler folds the repeats is not known.
- **The heights are one texture:** 513 by 513 RGBA8, 1.05 MB, or 1.4 MB with the smaller copies made on the GPU. R and G
  are the normal's x and z; B and A the height as 16 bits over -0.17 to 13.24 m. The sampler blends the two height bytes
  apart, which gives the blended height exactly where the full-size picture is read (so it was on the software renderer;
  a phone's sampler is unproven). Each smaller copy rounds the two bytes apart, and can be 2.6 cm off for each level
  down.
- **`fits` is one shader function:** an `Fn` with a layout, so the WGSL has one `fn nearAndFarFits` and four calls.
  Without one three pastes the code into every call, where a compiler may round each copy differently, and a group and
  the clusters made from it must get the same answer. It reads only its inputs, so the eye and the scale are passed in.
- **One read-back a frame:** the 21 counter words (7, and one for each of 14 levels) into one reused `ReadbackBuffer`,
  one read in flight at a time, so the HUD is a frame or two late. It still allocates the API's own promise and view.
  Kit's "draw calls" and "triangles" read 1 (3 and 2 when frozen, 2 and 3 when torn): three does not count indirect
  draws.
- **The self-check** runs on a capture's first four read-backs, or with `check=1`. "GPU and CPU disagree by" sums the
  differences of every counter the two share and of each list's own count against its counter. "Open edges in the GPU's
  cut" is `openEdges` on the lists read back, with "Level per part" off too (level 0: 67 ms in Node, a 19 MB table).
- **What open edges do not prove:** two sheets lying on each other, as an edge is open only when one triangle uses it.
  The bake's fold guard (`tools/bake/src/cluster-groups.ts`) refuses groups that would make one: tested, not proven.
- **Swaps.** The GPU keeps a running total; a ring of 60 fixed steps (`createSwapWindow`) makes it "the last second", in
  simulated time: paused, the second stretches. A cluster turning into view is not a swap; flipping a switch is many.
- **The comparison rows.** "With Level per part off": the GPU counts, every frame, the triangles of clusters on the
  level `pickOneLevel` picks (E2.6's rule at the nearest ground, with hysteresis) that pass both culling tests. "Whole
  island, one model": the manifest's count for the plain LOD chain's level by that rule without hysteresis, not culled.
- **The links hold positions, not values.** `err` is a position over 0.25, 0.5, 1, 2, 4, 8 and 16 px (`err=5` is 8 px);
  `d` is a step from 0 to 100, even in ratio from 10 m to the far end, and untouched it means the hill exactly.
- **Freeze** holds the choosing camera completely still: the clock's turn stops, and the stick, a drag and a pinch move
  the observer. E2.7's frozen camera keeps turning; this one must not, because the counts are the lesson.
- **The far plane follows the camera** (`farPlaneM` in `pose.ts`): past the island from the far end, or from the camera
  where a resize while frozen has left it beyond a new far end. Before, the far plane cut the island away: the headline
  read 0 at 960 by 540.
- **The last gate compares two counts of one frame.** "Whole island, one model" is kept with the read-back it was asked
  beside, so the hint cannot clear on this frame's model against an older frame's triangles.
- **Stepping back undoes what the later step staged:** the 8 px, the Lens and, from the last step, the distance. A step
  reached forward or by a link keeps what the visitor or the link set.
- **Where the observer stands** (`observerStand` in `pose.ts`): at the hill, 356 m back and aimed 39 m ahead and 30 m to
  the right at 390 by 844, 304 m back at 960 by 540, 253 m back at 844 by 390. Seen only in pictures made off screen.
  The card's film has no interface over it, so its wedge has the frame: where the film freezes, 191 m back at 640 by
  360, where a phone on its side of that size stands 466 m back.
- **Disposal.** gfx's draw frees its seven buffers and the exhibit its three: a storage buffer belongs to no geometry,
  and nothing else would. Leaving the exhibit leaves no storage buffer, geometry or texture in `renderer.info.memory`.
- **A tear at 1 px is small:** from the hill at 390 by 844 with the Lens off, 2.6% of the canvas's pixels are the holes'
  red while "clusters out of step" reads 755; at the lesson's 8 px, 22.7% and 442 (4.6% and 941, then 11.5% and 526, at
  960 by 540; the software renderer). Outside the lesson the switch does not move the allowed error: at a pixel there
  are a few red patches, and the counter carries the rest.
- **Red hatching means two things here:** a cluster the camera culled, in the frozen view, and a hole where the surface
  tore. Frozen with "Groups switch together" off, both are on one screen. Which should change is the human's choice.

## For the device pass

Only a phone can confirm these. `check=1` in the link adds the rows of items 3 and 4, worked out on the first four
read-backs after the exhibit opens: open the link in the state to be checked, and again for another pose.

1. Frame time in four states, GPU ms by timestamp query and script ms, after a two-minute warm-up: the hook; "Level per
   part" off; frozen; frozen with "Level per part" off, the worst. Is the cost linear in pulled triangles?
2. The three numbers at the hill over one full turn, against Targets for the phone's canvas, and once in landscape.
3. "GPU and CPU disagree by": expected 0. A real GPU may fuse a multiply and an add where the script does not, so it may
   leave 0 in a frame now and then: a whole group flipping together, which is allowed.
4. "Open edges in the GPU's cut" must be 0 always, except with "Groups switch together" off: the proof to look for.
5. Can a swap be seen at 1 px of allowed error (2 drawn pixels) while the camera drifts, or while dragging the distance
   back and forth? Do silhouettes against the sky crawl? Does "swapped in the last second" read as what the eye sees?
6. Outdoors, does the island read as ground from the hill: hills, the craters' rims, the shore? Do the contour lines
   hold still as the camera drifts, or crawl, speckle or step? Does the far ground shimmer?
7. Under the Lens, do the level tints read in daylight, and can a triangle be told from its neighbor near the eye? Do
   the bands of color hold still while the ground slides through them? Do the hatched ghosts read in the frozen view?
8. Does the first Freeze hitch, or the first flip of each switch? Headless, 13 pipelines are made by the time the first
   frames are drawn and none at the first Freeze or the first tear.
9. With "Groups switch together" off at 8 px, are the holes loud: red hatching through the ground? At 1 px, is the tear
   visible at all, or only the counter? Does any hole show the dark stage instead of red, as one seen very flat could?
10. Frozen, upright and on its side, from the hill and from the far end of the distance: is the wedge clear of the
    counters, the inset, the caption and the stick, with the camera at its tip and the far shore at its top?
11. The lesson by its gates alone. Fourth: with "Groups switch together" off, do they close the sheet, find a hole and
    switch it on, or stall? Last: does the hint clear before the far end, by stick and control, and stay cleared?
12. Time from tap to first frame for the 4.8 MB file on cellular, and how long the inflate takes on the phone.
13. Memory: enter and leave ten times, no GPU-process growth, no reload. Then five minutes at the hook, frame time flat.
14. One thumb, portrait and landscape: orbit, the stick as distance, the distance control, Freeze. The eye never goes
    under the ground at the pitch limit; frozen, the stick and a drag move the observer and the headline holds.
15. Frozen in portrait, the inset lies over the HUD's values, with or without `check=1` (E2.7's does too): can the
    numbers be read?
16. The same four states on one mid-tier Android phone if one is at hand.
17. With the sheet open on an upright phone the stick is hidden (the shell's style sheet, every exhibit). Can "Allowed
    error" and "Distance" be dragged their whole length? Is the stick back when the sheet closes, and missed meanwhile?
18. A pill that is on now has a dark ground: over the pale sand in daylight, can "ON", "WIPE" and "OFF" be read?
19. Under 390 px of width the action bar scrolls sideways, as in other exhibits: "Controls" is cut at 375 px and reads
    "Control" at 360 px. Is a phone that narrow in use, and is a shorter label for "Level per part" wanted?
20. Not a phone's: on a real GPU in a window of 1,920 by 1,080 or more, does the last step finish before the far end?
21. On a phone on its side 568 px wide, this exhibit's counters lie over the first word of each caption line; at 480 by
    320 the frozen wedge is under the frame-time graph. Is a phone that small in use?
22. Turn the phone while frozen, and resize a desktop window while frozen at the far end: is the island still drawn, and
    the wedge clear of the counters in the new shape?

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-17);
the device checklist is still open. From the hill it drew 14,241 triangles in 7 levels with 0 clusters unlike the CPU's
and 0 open edges; the cut took 0.24 ms of GPU at p50 and the scene 0.99. Whether a swap can be seen was not judged:
nobody was looking.
