# E14 Horizon

Teaches: hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as you
approach. The idea behind planet-scale map and city viewers. Needs: basic

## Beats

- Hook: a view from 90 m up over a city that reaches three kilometres in every direction. The headline reads "triangles
  to the horizon N of 445,000,000": N is about a million, all the way round, and the second number is what the same view
  would take in full chunks. The camera flies itself in a slow weave until you take the stick (or W, A, S, D).
- Reveal: Observer. The view lifts to look down on you and on the tree: every tile that is drawn is outlined in the
  heat-ramp colour of its level and labelled with its error in pixels; every tile that was split is a dashed yellow
  outline hovering over the four that replaced it. Fly, and squares split ahead of you and merge behind. Tiles on their
  way wear E12's lifecycle colours. The Lens does the same job from where you stand: each tile in its level's colour.
- Break it: Stand-ins off. Only real chunks are drawn, out to the view distance or until the memory budget is spent,
  whichever comes first. At the default three kilometres the budget is gone a couple of hundred metres out, the rest of
  the disc is bare ground, and "chunks missing" reads tens of thousands. Pull the view distance in and the frame is fine
  and the world is small. That is the choice.
- Play: view distance (250 m to 4 km), height (3 to 200 m: come down to the street and real chunks appear underfoot),
  travel speed, allowed error (1 to 8 px), latency and the memory budget.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`src/technique.ts` is the page: the walk down the tree (`TileSelector`), the distance to a tile, and how far each level
has to be loaded so the walk finds what it asks for. Project a tile's baked error to pixels exactly as E06 projects a
level's; draw the tile if that is allowed, else its four children, and only once all four have arrived.

The tree is baked (`tools/bake/src/hlod.ts`, described in `packages/core/src/hlod.ts`): six levels over E12's world,
from chunks of 24 m to one tile of 768 m, the error doubling with the tile. Levels 1 and 2 are recipes of the tile's
objects at coarser levels of their LOD chains; levels 3 to 5 are meshes made by drawing the world into a height grid.

Loading goes through E12's scheduler unchanged: each level is a grid of tiles, so each level has a `ChunkStreamer` of
its own with its own tile size and load radius, and they share one simulated network and one worker pool. three's `LOD`
object is not used and every mesh has `frustumCulled = false`; which tiles are in front of the camera is the same crude
cone test E12 uses.

## Targets

- Headline: the whole view to three kilometres in about a million triangles all round, against 445 million in chunks.
- Budgets at risk: GPU memory (the memory budget covers levels 0 to 2 and defaults to 96 MB; levels 3 to 5 add 12 MB at
  most), draw calls (one or two per tile in view; every tile, twice over, in the observer's two views), and main-thread
  script (six streamers tick every frame).

## Spikes

None listed. One question came up and was settled by the bake: how large the stand-ins are. See "Measurements".

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found
