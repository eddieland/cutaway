# A World Is a Function

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

## Why this wing

Cutaway began as a gallery of rendering techniques. D17 widened it to how games build places out of rules instead of
files, for two reasons: the owner asked for it, and the wing pays rendering back, since voxel meshing and portal culling
need a generated world to stand on. Every generator here is a pure function of a seed and a position, tested headless.

D17 also notes the line was already crossed: E21 Flow is pathfinding and E41 Siege a playable slice. The wing keeps what
makes any exhibit here, one idea, a switch that breaks it, a number on screen, determinism; a generator that cannot be
switched off or shown is a tech demo, not an exhibit. A separate project would have thrown away the shell, the X-ray kit
and the learning loop, the expensive parts.

> **For you: why you wanted it.** If you want to add your own reason for the wing, a sentence or two goes here.

## Nothing stored

[E50 Seed](?x=50-seed) places objects by hashing (seed, x, z). On the iPhone 18 Pro Max's device pass the island held
20,360 objects from 0 stored bytes, and all 9,729 returning cells matched their first visit. The break-it draws from one
shared random stream instead; in headless Chromium on a software renderer, 0% of returning cells then matched.

[E51 Octaves](?x=51-octaves) smooths that hash into value noise and sums six octaves into terrain. In the software
capture, one octave gives a mean slope of 18%, six give 35%, and raw hash gives 547%, where only 4 town pieces can stand
against 331.

A stream hands out its numbers in order, so a cell filled from it gets whatever the stream had reached when its turn
came, and that depends on every cell filled before it: on the path the camera walked. Seeding the stream (D9) makes a
whole run repeat, not a cell. E50 forgets each cell the disc leaves, so a returning cell is made at a different point in
the stream and gets different numbers; that is the 0%. A hash of (seed, x, z) reads nothing else, so it can be asked in
any order, any number of times, and the world can store 0 bytes and still be the same place when you come back.

The rest of the wing stands on that. E51's noise blends hashes at a grid's corners, so terrain is a function of position
too, and a voxel chunk can be meshed in a worker in any order because its border comes from the same function as its
neighbour's (D27).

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

The frustum's question is about the camera, not the walls. Indoors most of the pyramid is behind a wall: a random pose
in this dungeon has 18 rooms in the frustum, where the walk draws 1.3 on average. The frustum also asks every cell, so
its cost grows with the dungeon. A line of sight can only leave a room through a doorway, and E54's straight corridors
make every opening between two cells one doorway rectangle (D26). So the walk starts in the camera's cell, steps only
through doorways still on screen, narrows the window at each, and never looks at a room it cannot reach. Its cost
follows what is visible, not how many rooms there are: in Node a traversal tested 15 doorways in 0.005 ms.

## Rules beyond height

[E56 Tiles That Fit](?x=56-tiles-that-fit) is wave function collapse. In Node over 200 seeds, 168 towns kept a hole
without backtracking and none did with it. The first, looser rules never contradicted at all; contradictions came only
from rules that reach round corners, such as a house that must face a street (D48).

[E57 Caves](?x=57-caves) asks whether a point is inside rock, not how high the ground is. On the phone, 1,928 blocks had
air beneath them; with 2D noise the count is 0. [E58 Biomes](?x=58-biomes) blends five recipes by two slow noise fields.
On the phone the worst seam at a border was 1.02 m; the notes record 7 to 13 m without blending, over seeds 1 to 4.

Two results are worth a second look. E56's loose rules, where each socket fits only itself, never fail because checking
that each neighbour keeps a tile that fits (arc consistency) is enough when every edge has one partner. Where rules
reach round corners, the order of choice sets the cost: in Node over 200 towns, the most constrained cell first met 3.7
contradictions a town and one fresh start in all 200; a cell at random met 1,075 a town and 724 fresh starts. And E58's
seam needed a second measure: for seed 1 the steepest step at a border fell only from 8.7 m to 2.1 m with blending,
because a mountain's own edge is steep; less the step the recipes ask for, it fell to 1.0 m (D50).

## What the phone said

On the iPhone 18 Pro Max every Worlds exhibit held 60 fps. Building the land the first time took 62 ms in E57 and 35 ms
in E58, on the main thread; a change of control builds it again. The second reference phone has not run the pass yet.
