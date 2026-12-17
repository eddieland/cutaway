# E2.3 Divide the World

Teaches: a spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what exists.
Needs: basic

## Beats

- Hook: E2.2's town with 500,000 objects, flown over low. The headline reads "tests this frame 3,569 of 500,000".
- Reveal: the Lens shows the boxes the cull looked at: green taken whole, red skipped whole, yellow cut by the frustum's
  edge and looked inside. From where you fly only boxes in view can be seen; the Observer lifts the view above the
  frustum, and turning the camera makes the three colors ripple round it.
- Break it: Hierarchy off. Every object is tested, as in E2.2: tests equal 500,000, for the same picture.
- Play: a tree of boxes or a uniform grid; leaf size, from 8 objects to 512; the far plane.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The structures are in `packages/core/src/hierarchy.ts`, as the roadmap asks, beside the plane tests E2.2 already moved
to `core/frustum.ts`:

1. `classifyBox` (in `frustum.ts`): E2.2's box test with a third answer. Outside, inside, or cut by the surface.
2. `buildGrid`, `cullGrid`: square cells on the ground, filled by a counting sort. The frustum's corners give a
   rectangle of cells; only those are tested.
3. `buildBvh`, `cullBvh`: a binary tree of boxes, built top down by cutting each group in half by count across its
   longest side. A node that is outside or inside settles everything under it.

Both keep objects in an `order` list where every group is one contiguous stretch, so "take the whole group" is a copy.

`technique.ts` is the exhibit's half: `cullEvery`, the brute-force loop the break-it switch returns to, and
`groupByKind`, which turns the visible objects into one draw per model.

The town is scattered, measured and divided in a worker at load (`build-worker.ts`), on the pool from Phase 3. three's
culling is off: `frustumCulled = false` on every mesh, and no `BatchedMesh` or `LOD`.

Headless tests, on counts. In `core`: the three-way test agrees with the two-way one and "inside" means every corner is;
the frustum's corners lie on their planes; a grid puts each object in one cell; a tree's children split their parent and
its leaves are small; both structures find exactly what brute force finds; four times the town costs about the same
tests; a camera that sees nothing costs one test, or none. In the exhibit: brute force always tests everything; grouping
by kind keeps every visible object once.

## Targets

- Headline: tests per frame against objects that exist. The catalog says 1,800 of 500,000.
- Done when half a million objects cull in 1 ms or less.
- Budgets at risk: the main thread. GPU memory: the instance data for 500,000 objects is a 16 MB float texture, with the
  same again on the CPU, and the bounds are another 16 MB of typed arrays.

## Spikes

None.

## Build notes

**The numbers,** 500,000 objects, in Node on the agent's machine, with a low camera and the far plane at 60 to 90 m:

| Leaf size | Tree: tests | Tree: cull | Grid: tests | Grid: cull | Tree build | Grid build |
| --------- | ----------- | ---------- | ----------- | ---------- | ---------- | ---------- |
| 8         | 3,284       | 0.25 ms    | 3,778       | 0.18 ms    | 593 ms     | 60 ms      |
| 32        | 4,102       | 0.09 ms    | 4,099       | 0.10 ms    | 457 ms     | 29 ms      |
| 128       | 6,488       | 0.16 ms    | 6,447       | 0.16 ms    | 376 ms     | 24 ms      |
| 512       | 12,342      | 0.43 ms    | 11,907      | 0.49 ms    | 301 ms     | 26 ms      |

Brute force over the same half million is 6.4 ms. In the exhibit at the default (a tree, leaves of 32) the HUD reads
3,569 tests for 7,349 objects drawn, 5,801 of which were never tested themselves.

- **Tests are not the catalog's 1,800.** Most of them are single objects in the leaves the frustum's edge cuts, so the
  count follows the size of that edge, and this camera's is long. Leaves of 8 give the fewest tests, and are slower than
  leaves of 32: a test of a small box is no cheaper than a test of an object.

- **On this town a grid is as good as a tree.** The objects are spread evenly, which is the case a grid is made for, and
  it builds ten times faster. A tree earns its keep when the world is uneven. The exhibit lets you switch and see that
  the numbers barely move.

- **It is a flight, not a walk.** E2.2's street walker lives in E2.2, and at street level the view is blocked by the
  first building. The camera is `kit`'s traveler at six meters, over the roofs, weaving until steered.

- **The slot list is short.** `InstanceSet` gained `slotCapacity`: the list of what to draw, which is uploaded every
  frame, holds 65,536 entries, not 500,000. If more than that were ever visible the rest would be dropped, and the far
  plane's slider stops well short of it.

- **Red boxes need the Observer.** A box that is wholly outside the frustum is, by definition, not on screen from where
  the camera is. From the flight the Lens shows green and yellow; from above it shows all three.

- **The Lens draws at most 560 boxes.** In a tree, a box that was looked inside is drawn only in the top five levels or
  at a leaf; every final answer is drawn.

- **Changing the leaf size rebuilds both structures in the worker;** the old ones serve until the new ones arrive, about
  half a second.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                   | CPU ms                                        | GPU ms | Notes                                                                                                                                                                                                                                                            |
| ------------------------------------ | --------------------------------- | --------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 4,102 tests of 500,000            | 0.09 to cull; 6.4 brute force                 | n/a    | Cull only, no grouping or upload                                                                                                                                                                                                                                 |
| Headless Chromium, WebGL 2, software | 3,569 of 500,000; drawn 7,349     | 0.8 for cull, grouping and marking the upload | n/a    | 20 draw calls, 808 k triangles; built in 530 to 760 ms                                                                                                                                                                                                           |
| iPhone 18 Pro Max                    | 2,138 of 500,000 tests this frame | 2.0                                           | 2.1    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 29.0 ms; 1 long of 601. Pixel ratio 2.00. drawn 2,479, untested 1,586, groupsIn 22, groupsOut 72, groupsSplit 213, cullMs 0.59, buildMs 201, boxes 0, drawCalls 20, triangles 271,084 |
| iPhone                               | 2,138 of 500,000 tests this frame | 2.0                                           | 1.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 600. Pixel ratio 2.00. drawn 2,466, untested 1,586, groupsIn 23, groupsOut 71, groupsSplit 213, cullMs 0.65, buildMs 203, boxes 0, drawCalls 20, triangles 268,708 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The numbers to bring back: "cull" from the HUD with the hierarchy on
and off, and how long the town takes to appear.
