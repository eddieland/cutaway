# E06 Far Enough

Teaches: level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and cross-fading hide
the switch. Needs: basic

## Beats

- Hook: the camera starts a few metres from a building's front in a town of 50,000 objects and flies back to a kilometre
  away, then in again, by itself until you take over. The headline reads "triangles N of 5,270,000": N falls from about
  a million and a half to a few tens of thousands on the way out, and the picture does not change. The stick (or W and
  S) flies in and out; a drag orbits; a pinch or the wheel also flies.
- Reveal: the Lens as a wipe. Left of the line every object wears the colour of the level it is drawn at: white is the
  full model, through yellow and orange, to deep red for its ten-triangle box. A few buildings carry a label with their
  level and its error in pixels, and rings on the ground mark where a building of the nearest kind changes level.
- Break it: three switches. LOD off (in the action bar): every object at level 0, and the headline reads the full count
  whatever the distance. Hysteresis off (Controls): the camera's slow sway is enough to flip objects on a boundary to
  and fro, and "switches a second" stops being 0. Cross-fade off (Controls): a switch replaces an object in one frame;
  "fading now" stays at 0 and the pops show while flying.
- Play: allowed error, from a quarter of a pixel to 16. The rings move with it and the count follows the finger.
  Distance has a slider of its own, for one thumb.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

The rule is reusable (E14 projects error the same way), so it lives in a package: `packages/core/src/lod.ts` is the page
to read. Project a level's baked error to pixels (`error / distance * pixels per radian`), draw the simplest level whose
error is allowed, step up in detail at once but down only with room to spare, and fade a switch across a dither pattern.
`src/technique.ts` is the exhibit's half: the numbers it picks, what each break-it switch does to them, and the flight.

The chains are baked by `tools/bake/src/lod.ts` with the meshopt simplifier from three's addons: halves of the model
down to about a dozen triangles, then its bounding box. Each chain here also ends in nothing at all, with the object's
whole size as that level's error: a thing smaller than the allowed error is not drawn.

three's `LOD` object is not used, and every mesh has `frustumCulled = false`. A level is one instanced draw per kind,
and choosing a level is writing an object's number into a different stretch of the slot list (D12).

## Targets

- Headline: at a kilometre, under 1% of the triangles of level 0, with at most a handful of pixels different from
  drawing everything in full.
- Budgets at risk: draw calls (one per level of each kind in use: up to 84, usually 40 to 60), main-thread script (the
  selection visits all 50,000 objects every frame), and triangles with LOD off (5.27 million).

## Spikes

None. The simplifier was checked in the installed three first: `examples/jsm/libs/meshopt_simplifier.module.js` is
meshoptimizer 1.1 in r187.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found
