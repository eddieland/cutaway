# E6.10 Elbow Room

Teaches: natural scatter keeps its distance: no two things stand closer than a radius. It can still be a function of
seed and position, if every cell proposes one point and a point stays only where it outranks every rival within reach.
Needs: basic

## Beats

- Hook: a park of bushes, benches and lamps, 253 tiles of it round the camera, about 16,400 things and no two closer
  than 2 m. The camera walks a loop by itself and the park arrives at the rim and is forgotten behind. The headline
  reads "closest pair, m" and stays at 2.00; "match first visit" stays at 100%.
- Reveal: the Lens draws every candidate's disk, half the radius wide, so two disks overlap exactly when their points
  are too close. Kept ones are green and none overlap. Losers are violet ghosts with a dashed line to the rival that
  outranked them. The ground becomes the grid: a thin line round each cell, a bold one round each tile.
- Break it: Keep their distance off. E6.1's plain threshold on the same candidates, at the same count: clumps and bare
  patches, the closest pair falls to centimeters, three in four have a neighbor inside the radius, and under the Lens
  the crowded disks are red. The second switch, Ranked by hash off, is the textbook cure: darts thrown tile by tile in
  the order you arrive. The spacing holds, and "match first visit" falls, because a tile reached from another side is a
  different tile.
- Play: the radius, 1.5 to 3 m; passes, 1 to 3; the seed.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts`. A cell is √2 m wide and proposes one candidate: a point in the cell and a rank, both from E6.1's
hash. A pass keeps every open candidate that outranks each open rival within the radius, then strikes out every open
candidate within the radius of a kept one. Up to three passes. The world is made a tile of 16 by 16 cells at a time, and
a tile reads a margin of cells beyond its edge: two reaches a pass, which the file explains. Nothing made by another
tile is read, and a test makes the tiles in a scrambled order to show it.

`src/park.ts` is E6.1's live disk again, of tiles: made when the disk reaches them, forgotten when it leaves, with a
fingerprint of each kept from its first making.

three's culling is off, and nothing of three's is the lesson.

Three things the brief did not say, chosen here:

- _The cell's width._ D74's numbers (10,900, 15,800 and 16,700 kept of 65,536 at 2 m) are reproduced with cells of √2 m,
  to within a few dozen: 10,913, 15,799 and 16,627. With cells of 1 m the same radius keeps 5,231, 8,079 and 9,031. The
  script D74 ran was not kept, so the width is inferred from its counts.
- _The hook's walk is a loop, not out and back._ Darts thrown in the same order land the same, and a tile left and
  returned to along one line is reached in the same order both times: the first build of this exhibit showed "match
  first visit 100%" for the dart method. Round a loop a tile is reached from another side than the one it was first made
  from, and a third of them match.
- _The threshold park's share is counted, not looked up:_ four tiles of the ranked park at the current settings, so the
  two are compared at the same count whatever the sliders say.

## Targets

- Headline: closest pair 2.00 m, against a few centimeters for the threshold.
- Budgets at risk: script while the park arrives (a tile takes 0.2 to 0.6 ms in Node at 2 m and up to 1.5 ms at 3 m with
  three passes; five tiles a frame), and triangles: 16,400 kit pieces are 1.26 million triangles in four draws, the same
  order as E6.1's island.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number      | CPU ms | GPU ms | Notes                                                                                                                                                                                                                     |
| ------------------------------------ | -------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software renderer | 2.00 m closest pair  | n/a    | n/a    | Agent's capture, webgl2, shot `hook`. Counts only. 16,398 objects, 0% crowded, 233 tiles made again and 100% match; a tile 1.0 ms; 5 draw calls, 1,256,951 triangles                                                      |
| Headless Chromium, software renderer | 0.06 m closest pair  | n/a    | n/a    | Shot `clumps`: the threshold. 16,003 objects, 76% with a neighbor inside the radius                                                                                                                                       |
| Headless Chromium, software renderer | 2.00 m closest pair  | n/a    | n/a    | Shot `darts`. 18,998 objects, 33% of 233 returning tiles match their first visit; a tile 2.8 ms                                                                                                                           |
| iPhone                               | 2.00 closest pair, m | 1.0    | 3.1    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 601. Pixel ratio 2.00. objects 16,398, crowded 0, seenAgain 233, matches 100, tileMs 0.32, drawCalls 5, triangles 1,256,951 |
| iPhone                               | 2.00 closest pair, m | 1.0    | 3.0    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 18.0 ms; 0 long of 601. Pixel ratio 2.00. objects 16,398, crowded 0, seenAgain 233, matches 100, tileMs 0.32, drawCalls 5, triangles 1,256,951 |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found
