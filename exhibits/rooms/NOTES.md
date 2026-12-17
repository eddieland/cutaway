# E6.5 Rooms

Teaches: a level is a graph first and geometry second. Split space, put a room in each leaf, then join the rooms so
every one can be reached. Needs: basic

## Beats

- Hook: a dungeon assembles itself on the dark stage. The floor splits into regions, a room rises in each, corridors run
  between them. Tap the floor, or New, for another.
- Reveal: the Lens (on from the start, as a wipe) shows the plan under the geometry: the split tree as nested boxes, the
  room graph as lines from room to room, the spanning tree solid and the extra loops dashed.
- Break it: Connect off skips the connection pass. Only the chance loops are carved; sealed rooms get a red hatched
  outline and the headline falls from "reachable 16 of 16" to something like "5 of 16".
- Play: split depth, room size, loop chance. More loops means fewer dead ends: a design choice, not a rendering one.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts`, headless, in four steps a reader can follow in order (since E6.6, steps 1 to 4 live in `core`):

1. `split`: binary space partition of a grid of tiles, to a chosen depth, never below a minimum leaf size.
2. Doors before rooms. Walking back up the tree, each split joins one leaf on each side of its line and fixes the tile
   where a straight corridor will cross. A leaf's room must cover every crossing it was given, which is what guarantees
   the corridor can be straight and that the tree of splits is also a spanning tree of rooms.
3. `placeRooms`: a room in each leaf, as small as the size slider and the crossings allow, one tile clear of the leaf's
   edge.
4. `connect`: the spanning tree's corridors, plus a loop between any other pair of facing rooms with the loop chance.
   Then `carve` writes rooms and corridors into the tile grid, and `flood` walks the grid from the first room to count
   what can actually be reached.

Every random choice is a hash of (seed, node or pair), so the same seed gives the same dungeon, and changing the loop
chance does not move a single room.

Walls and floors are built from the tile grid as one mesh, colored from the kit's palette. The kit has no wall or floor
pieces (it is a city kit), so "kit pieces" in the catalog becomes "kit colors", plus kit props in the rooms.

three has nothing that does this job. Its culling is off, as everywhere.

Headless tests, on counts: a thousand seeds all fully reachable; rooms never overlap and stay inside their leaves;
corridors touch only the two rooms they join; the same seed gives the same dungeon; with the connection pass skipped,
some seeds seal rooms off and the flood fill says how many.

## Targets

- Headline: "reachable 16 of 16", which the break-it switch visibly breaks.
- Budgets at risk: none per frame. The generator runs once per dungeon; the mesh is one draw.

## Spikes

None.

## Build notes

- **The reveal is the Lens, not the observer.** The catalog asks for "the observer view from above". This exhibit's own
  view is already from above and there is no second camera to step out of, so the plan (cuts, graph, reachability) is
  drawn inside the Lens instead, over darkened geometry. While a dungeon assembles, the cuts are shown to everyone.
- **Corridors are straight, by construction.** Step 2 fixes where each corridor crosses its cut before any room exists,
  and step 3 makes the two rooms cover that row or column. So a corridor never bends, never meets another, and never
  clips a third room: the tests check all three on a thousand seeds. The price is that a room can be stretched larger
  than the size slider asked, to reach a doorway.
- **Loops are few.** A loop needs two rooms in neighboring regions that happen to share a row or column. At the default
  settings a 16-room dungeon has 2 at a loop chance of 0.25 and 7 at a chance of 1.
- **No kit walls.** The kit is a city kit. Walls and floors are one mesh built from the tile grid, with its UVs pointed
  at the kit's palette; kit boxes, benches and bins furnish the rooms.
- Sealed rooms are hatched red on the floor and outlined red in every view, Lens or not. Two palette entries were added
  for the catalog's "room reachable" and "room unreachable".
- The geometry is built cell by cell, recording where each cell's triangles are, which E6.6 needs and this exhibit does
  not use.
- **Moved when E6.6 arrived.** Steps 1 to 4 are now `packages/core/src/dungeon.ts`, the mesh builder is
  `packages/core/src/dungeon-mesh.ts`, and the material and mesh are `DungeonView` in `gfx`. This exhibit's
  `technique.ts` keeps the fifth step, the flood fill that proves reachability, and points at the rest.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                    | CPU ms                                            | GPU ms | Notes                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------- | ------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agent's cloud machine, Node 26       | 16 of 16 on 1,000 seeds            | 0.11 to generate, 0.71 to mesh (48 x 48, depth 4) | n/a    | 80 x 80 at depth 6: 0.28 and 2.6 ms, 64 rooms, 9,200 triangles                                                                                                                       |
| Headless Chromium, WebGL 2, software | 16 of 16; 2 of 16 with Connect off | not meaningful                                    | n/a    | 9 draw calls, 3,619 triangles                                                                                                                                                        |
| iPhone 18 Pro Max                    | 16 of 16 rooms reachable           | 1.0                                               | 0.6    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 35.0 ms; 1 long of 600. Pixel ratio 2.00. corridors 17, loops 2, deadEnds 1, drawCalls 9, triangles 3,619 |
| iPhone                               | 16 of 16 rooms reachable           | 1.0                                               | 0.7    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. corridors 17, loops 2, deadEnds 1, drawCalls 9, triangles 3,619 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.
