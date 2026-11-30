# E55 Doorways

Teaches: portal culling. Indoors, you can only see another room through a chain of doors, so start in your room and
follow the doors. Needs: basic

## Beats

- Hook: walk E54's dungeon at eye height, sixty-odd rooms of it. The HUD reads "rooms drawn 3 of 64".
- Reveal: Freeze. The view lifts out above the walls, as in E02. Only the rooms your camera can see are there; from each
  doorway the frustum narrows to the door's outline and carries on into the next room. The chain of shrinking pyramids
  is the whole algorithm. Rooms that were in the wedge but behind walls are orange ghosts; rooms outside it are red.
- Break it: Portals off. Frustum culling only, E02's test on each room's box: every room in the wedge is drawn through
  solid walls, and the headline jumps.
- Play: tap a doorway to close it. A closed door ends the chain, and the rooms behind it go.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

Rooms and corridors are cells. A portal is the rectangle of a doorway, between a corridor and the room at one end.

`technique.ts`:

1. `windowPlanes`: E02's plane extraction with one change. E02 asked for the planes of the whole screen, x and y from -1
   to 1. A doorway covers a smaller window of the screen, and the same arithmetic gives the frustum through it.
2. `portalWindow`: clip a doorway's rectangle against the current frustum, project what is left, and take its bounding
   rectangle on screen, cut down to the window we are already looking through.
3. `traverse`: start in the cell the camera is in with the whole screen as the window. For each open doorway of the cell
   that still shows in the window, step through it with the smaller window and repeat. Every cell stepped into is drawn.
   Nothing else is even looked at, which is why the cost follows what is visible and not the dungeon's size.

E02's plane tests move to `core` first (the roadmap's Phase 2 note) and E02 imports them from there; the break-it switch
here is exactly E02's box test. The dungeon generator and its mesh move to `core` too, now that a second exhibit needs
them, and the dungeon material and index-list drawing move to `gfx`.

three's own culling is off. The dungeon is one mesh; culling rewrites the list of indices it draws, the same move as
E02's slot list (D12).

Headless tests, on counts: the full-screen window gives E02's planes; a door straight ahead is seen and one behind is
not; a chain of doors narrows the window at each step; a closed door ends the chain; and the promise that matters,
checked against brute force from hundreds of camera poses in generated dungeons: no cell with a visible point is ever
dropped, and the portal set is never larger than the frustum set.

## Targets

- Headline: "rooms drawn 3 of 64", against 15 to 30 with portals off.
- Budgets at risk: none expected. The traversal touches a handful of doorways a frame. The index list is rewritten only
  when the set of visible cells changes.

## Spikes

None.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found
