# E6.6 Doorways

Teaches: portal culling. Indoors, you can only see another room through a chain of doors, so start in your room and
follow the doors. Needs: basic

## Beats

- Hook: walk E6.5's dungeon at eye height, sixty-odd rooms of it. The HUD reads "rooms drawn 3 of 64".
- Reveal: Freeze. The view lifts out above the walls, as in E2.2. Only the rooms your camera can see are there; from
  each doorway the frustum narrows to the door's outline and carries on into the next room. The chain of shrinking
  pyramids is the whole algorithm. Rooms that were in the wedge but behind walls are orange ghosts; rooms outside it are
  red.
- Break it: Portals off. Frustum culling only, E2.2's test on each room's box: every room in the wedge is drawn through
  solid walls, and the headline jumps.
- Play: tap a doorway to close it. A closed door ends the chain, and the rooms behind it go.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

Rooms and corridors are cells. A portal is the rectangle of a doorway, between a corridor and the room at one end.

`technique.ts`:

1. `windowPlanes`: E2.2's plane extraction with one change. E2.2 asked for the planes of the whole screen, x and y from
   -1 to 1. A doorway covers a smaller window of the screen, and the same arithmetic gives the frustum through it.
2. `portalWindow`: clip a doorway's rectangle against the current frustum, project what is left, and take its bounding
   rectangle on screen, cut down to the window we are already looking through.
3. `traverse`: start in the cell the camera is in with the whole screen as the window. For each open doorway of the cell
   that still shows in the window, step through it with the smaller window and repeat. Every cell stepped into is drawn.
   Nothing else is even looked at, which is why the cost follows what is visible and not the dungeon's size.

E2.2's plane tests move to `core` first (the roadmap's Phase 2 note) and E2.2 imports them from there; the break-it
switch here is exactly E2.2's box test. The dungeon generator and its mesh move to `core` too, now that a second exhibit
needs them, and the dungeon material and index-list drawing move to `gfx`.

three's own culling is off. The dungeon is one mesh; culling rewrites the list of indices it draws, the same move as
E2.2's slot list (D12).

Headless tests, on counts: the full-screen window gives E2.2's planes; a door straight ahead is seen and one behind is
not; a chain of doors narrows the window at each step; a closed door ends the chain; and the promise that matters,
checked against brute force from hundreds of camera poses in generated dungeons: no cell with a visible point is ever
dropped, and the portal set is never larger than the frustum set.

## Targets

- Headline: "rooms drawn 3 of 64", against 15 to 30 with portals off. _As built: 5 of 64 against 29 in the capture's
  pose._
- Budgets at risk: none expected. The traversal touches a handful of doorways a frame. The index list is rewritten only
  when the set of visible cells changes.

## Spikes

None.

## Build notes

- **The promise is tested against brute force.** `technique.test.ts` casts 600 rays across the screen from 480 poses in
  twelve generated dungeons, a third of them with doors shut, on both depth conventions, and marches each through the
  tiles. Every cell a ray passes through must be in the portal set. None was dropped. Over the same poses the portal set
  is under 40% of the frustum set and under 1.6 times what the rays actually found.
- **Windows are rectangles.** A doorway seen at an angle is a quadrilateral on screen; the walk keeps its bounding
  rectangle. That is what lets one function, `windowPlanes`, make every frustum in the chain, and it errs on the side of
  drawing a room too many.
- **Standing in a doorway.** Within 0.3 m of a doorway the camera counts as being in both cells. Otherwise the near
  plane, 0.1 m ahead of the eye, can clip the doorway to nothing while the room beyond fills the screen.
- **Two rules keep the walk short.** It does not step back into a cell already on its own path (cells are boxes; a line
  of sight cannot leave one and return), and it does not step into a cell through a window that an earlier step into the
  same cell already contained. If it ever ran out of room for steps it would fall back to the frustum set for that
  frame; over the test's poses it never does.
- **One mesh, one draw.** The dungeon is a single mesh whose triangles are grouped by cell. Culling copies the visible
  cells' runs into the index buffer, when the set changes. So the draw-call counter does not move when portals are
  switched off; "dungeon triangles" does (598 against 4,466 in the capture's pose).
- **Corridors are cells too.** "Rooms drawn" counts rooms, as the catalog words it; the corridors between them are
  walked through and drawn like any other cell.
- **Doors in the link.** Up to eight closed doors travel in the URL, as door numbers. A ninth stays closed on screen and
  is not in the link.
- **No ceilings.** The eye is at 0.42 m and the walls are 1 m, so nothing is seen over a wall, and the observer can look
  in from above.
- The hook's first pose in a capture (`cam=10.5_-37.5_1.82_0`) was found by search: five rooms down a chain of eight
  doorways, with 29 rooms in the frustum. A random pose in this dungeon draws 1.3 rooms on average, with 18 in the
  frustum: most of the time you are looking at a wall.

## Prediction (before building)

_For the human._

## Measurements

| Device                               | Headline number                                      | CPU ms                                   | GPU ms | Notes                                                                                                                                                                                                           |
| ------------------------------------ | ---------------------------------------------------- | ---------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent's cloud machine, Node 26       | 5 of 64, chain of 8 doorways                         | 0.005 per traversal (15 doorways tested) | n/a    | 20,000 traversals plus frustum tests of 159 cells in 131 ms                                                                                                                                                     |
| Headless Chromium, WebGL 2, software | 5 of 64; 29 with Portals off; 2 with one door closed | not meaningful                           | n/a    | 7 draw calls either way; dungeon triangles 598, 4,466 and 258                                                                                                                                                   |
| iPhone 18 Pro Max                    | 5 of 64 rooms drawn                                  | 1.0                                      | 0.7    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 600. Pixel ratio 2.00. wedge 16, doorways 15, chain 8, closed 0, dungeonTriangles 598, drawCalls 7, triangles 821 |
| iPhone                               | 5 of 64 rooms drawn                                  | 1.0                                      | 0.7    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 27.0 ms; 1 long of 601. Pixel ratio 2.00. wedge 16, doorways 15, chain 8, closed 0, dungeonTriangles 598, drawCalls 7, triangles 821 |

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open. The index buffer is rewritten with update ranges on a dynamic
attribute, which has only run on WebGL 2 on a software renderer.
