# A World Is a Function

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## Why this wing

Cutaway began as a gallery of rendering techniques. D17 widened it to how games build places out of rules instead of
files, for two reasons: the owner asked for it, and the wing pays rendering back, since voxel meshing and portal culling
need a generated world to stand on. Every generator here is a pure function of a seed and a position, tested headless.

> **For you: why you wanted it.** D17 records that you asked for this wing and that the drift towards game design is
> intended. Say why in your own words; a reader will want to know what the gallery is for.

## Nothing stored

[E50 Seed](?x=50-seed) places objects by hashing (seed, x, z). On the iPhone 18 Pro Max's device pass the island held
20,360 objects from 0 stored bytes, and all 9,729 returning cells matched their first visit. The break-it draws from one
shared random stream instead; in headless Chromium on a software renderer, 0% of returning cells then matched.

[E51 Octaves](?x=51-octaves) smooths that hash into value noise and sums six octaves into terrain. In the software
capture, one octave gives a mean slope of 18%, six give 35%, and raw hash gives 547%, where only 4 town pieces can stand
against 331.

> **For you: your explanation.** Why must a world be a hash of position and not a stream of random numbers? The notes
> show that it must, not why.

## Drawing only the surface

[E52 Blocks](?x=52-blocks) builds a face only where solid meets air: on the phone's pass, 93,391 faces against the
12,487,824 that whole cubes would need. Chunks are meshed in the worker pool with no main-thread path (D27); the price
is that an edit shows a frame or two late.

[E53 Bigger Quads](?x=53-bigger-quads) merges faces that look the same into rectangles: 61,692 triangles instead of
186,782 on the phone. It also makes 21,829 T-junctions, and in the software capture 2,057 pixels differ from E52's
picture by more than 2 levels, single pixels along edges. The catalogue asked for pixel-identical; greedy meshing does
not give it. [E15 Infinite](?x=15-infinite), in the Streaming wing, builds an endless world with the same mesher.

## Space as a graph

[E54 Rooms](?x=54-rooms) splits a grid, puts a room in each leaf, and joins them. A test in Node runs a thousand seeds
and every dungeon is fully reachable; in the software capture, skipping the connection pass leaves 2 of 16 rooms
reachable. Corridors never bend, and the price is rooms stretched past the size slider to reach a doorway, and few
loops.

[E55 Doorways](?x=55-doorways) walks that dungeon and draws only what can be seen through a chain of doors. On the
phone, 5 of 64 rooms were drawn; frustum culling alone drew 29 in the software capture. A test in Node marches rays from
480 camera poses, and no visible cell was ever dropped. Doorways are kept as screen rectangles, which errs towards
drawing a room too many.

> **For you: your explanation.** Why does following doors beat asking what is inside the frustum? The notes leave it to
> you.

## Rules beyond height

[E56 Tiles That Fit](?x=56-tiles-that-fit) is wave function collapse. In Node over 200 seeds, 168 towns kept a hole
without backtracking and none did with it. The first, looser rules never contradicted at all; contradictions came only
from rules that reach round corners, such as a house that must face a street (D48).

[E57 Caves](?x=57-caves) asks whether a point is inside rock, not how high the ground is. On the phone, 1,928 blocks had
air beneath them; with 2D noise the count is 0. [E58 Biomes](?x=58-biomes) blends five recipes by two slow noise fields.
On the phone the worst seam at a border was 1.02 m; the notes record 7 to 13 m without blending, over seeds 1 to 4.

> **For you: what surprised you.** That loose rules never fail, perhaps, or how wide a biome border has to be. The "What
> surprised me" sections are empty across the wing.

## What the phone said

On the iPhone 18 Pro Max every Worlds exhibit held 60 fps. Building the land the first time took 62 ms in E57 and 35 ms
in E58, on the main thread; a change of control builds it again. The second reference phone has not run the pass yet.
