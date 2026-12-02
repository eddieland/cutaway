# E14 Horizon

Teaches: hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as you
approach. The idea behind planet-scale map and city viewers. Needs: basic

## Beats

- Hook: a view from 40 m up over a city that reaches three kilometres in every direction. The headline reads "triangles
  to the horizon N of 445,000,000": N is under a million, all the way round, and the second number is what the same view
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
  travel speed, allowed error (1 to 8 px, opening at 4), latency and the memory budget.
- Captions (max five): first drafts are in `src/lesson.ts`, written by the agent. They are yours to rewrite.

## Technique

`packages/core/src/tile-select.ts` is the page, and `src/technique.ts` points at it: the walk down the tree
(`TileSelector`), the distance to a tile, and how far each level has to be loaded so the walk finds what it asks for. It
moved to `core`, and the wiring (`buildHorizonWorld` and its per-frame `refine`) to `kit/horizon-world.ts`, when E40
needed the same world. Project a tile's baked error to pixels exactly as E06 projects a level's; draw the tile if that
is allowed, else its four children, and only once all four have arrived.

The tree is baked (`tools/bake/src/hlod.ts`, described in `packages/core/src/hlod.ts`): six levels over E12's world,
from chunks of 24 m to one tile of 768 m, the error doubling with the tile. Levels 1 and 2 are recipes of the tile's
objects at coarser levels of their LOD chains; levels 3 to 5 are meshes made by drawing the world into a height grid.

Loading goes through E12's scheduler unchanged: each level is a grid of tiles, so each level has a `ChunkStreamer` of
its own with its own tile size and load radius, and they share one simulated network and one worker pool. three's `LOD`
object is not used and every mesh has `frustumCulled = false`; which tiles are in front of the camera is the same crude
cone test E12 uses.

## Targets

- Headline: the whole view to three kilometres in under a million triangles all round, against 445 million in chunks.
- Budgets at risk: GPU memory (the memory budget covers levels 0 to 2 and defaults to 64 MB; levels 3 to 5 add 12 MB at
  most), draw calls (one or two per tile in view; every tile, twice over, in the observer's two views), and main-thread
  script (six streamers tick every frame).

## Spikes

None listed. One question came up and was settled by the bake: how large the stand-ins are. See "Measurements".

## Prediction (before building)

_For the human._

## Measurements

| Device                                          | Headline number                                 | CPU ms | GPU ms | Notes                                                                                                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, SwiftShader, WebGL 2 (agent) | triangles to the horizon 860,978 of 444,860,477 | n/a    | n/a    | Software rendering on a cloud VM. Frame time here means nothing                                                                                                                                                     |
| iPhone 18 Pro Max                               | 984,456 of 444,860,477 triangles to the horizon | 2.0    | 2.6    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 602. Pixel ratio 2.00. tiles 123, worstPx 3.79, waiting 0, missing 0, memoryMb 74.70, drawCalls 74, triangles 427,496 |
| Reference phone 2                               |                                                 |        |        |                                                                                                                                                                                                                     |

Counts from the capture shots (960 x 540 unless it says otherwise, seed 1, four pixels allowed, a 64 MB budget, view
distance 3 km, on an instant network so the world is settled). "Triangles to the horizon" is every tile the walk chose,
all the way round; "in front" is what is left after the view cone, which is what the renderer draws.

| Shot                           | Tiles | Triangles to the horizon | In front  | Draw calls | Worst error | Memory |
| ------------------------------ | ----- | ------------------------ | --------- | ---------- | ----------- | ------ |
| hook, 40 m up                  | 108   | 860,978                  | 393,158   | 67         | 3.8 px      | 66 MB  |
| hook, phone (390 x 844)        | 126   | 1,042,676                | 485,716   | 82         | 3.9 px      | 75 MB  |
| street, 3 m up                 | 114   | 928,418                  | 451,208   | 75         | 3.9 px      | 75 MB  |
| observer, view distance 1.5 km | 65    | 519,214                  | 1,038,435 | 198        | 3.8 px      | 66 MB  |
| no stand-ins, 500 m            | 152   | 1,227,957                | 643,730   | 95         | n/a         | 64 MB  |
| no stand-ins, 1 km, observer   | 152   | 1,227,957                | 2,455,921 | 392        | n/a         | 64 MB  |

The two rows without stand-ins are the choice the catalogue names. In both the memory budget is spent on the chunks
nearest the camera and the rest of the disc is bare: "missing from view" reads 1,212 chunks at 500 m and 5,302 at a
kilometre. The observer's rows draw every tile twice, once for each view, which is why their draw calls are over the
budget of 150.

The tree itself, from `npm run bake`:

| Level | Tile  | Tiles | Kind   | Target error | Triangles a tile | On the wire | Decoded  |
| ----- | ----- | ----- | ------ | ------------ | ---------------- | ----------- | -------- |
| 0     | 24 m  | 1,024 | chunk  | 0            | 9,063            | 443 kB      | 500.8 MB |
| 1     | 48 m  | 256   | recipe | 0.2 m        | 5,481            | 434 kB      | 103.0 MB |
| 2     | 96 m  | 64    | recipe | 0.4 m        | 10,334           | 384 kB      | 45.3 MB  |
| 3     | 192 m | 16    | mesh   | 0.8 m        | 8,659            | 544 kB      | 9.2 MB   |
| 4     | 384 m | 4     | mesh   | 1.6 m        | 7,387            | 116 kB      | 2.0 MB   |
| 5     | 768 m | 1     | mesh   | 3.2 m        | 7,948            | 31 kB       | 0.5 MB   |

Every level above the chunks is 1.5 MB on the wire together. A level costs about the same number of triangles a tile
whatever its size, which is the point of the tree: four times the ground for the same price.

## What surprised me

## Explanation, in my own words

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone 18 Pro Max,
2026-12-02); the device checklist is still open.

## For the device pass

Only a phone (or at least a real GPU) can answer these:

- Does the hook hold 60 fps for five minutes of flying at the defaults? Watch the frame strip, then "Send perf report".
- Memory. The counter is GPU bytes of vertex and index data; three keeps a CPU copy as well (D24), so real use is about
  twice it. Does a phone survive the default 64 MB? If the tab reloads, the first thing to try is the budget slider.
- "Worst error" should stay at or under the allowed error while flying. On a tall screen the budget may not be enough
  for that: note what it reads, and whether "waiting for children" is ever above 0 for long.
- Tiles swap for their children in one frame (D38). How visible is that while flying at 16 m/s, at 4 px and at 2? The
  boundary to watch is where buildings turn into blocks, about 190 m out.
- From 40 m up the world repeats every 768 m (D37). Is that the first thing you see?
- The observer draws everything twice and reaches about 190 draw calls. Does the phone hold frame rate there? If not,
  the first thing to try is switching the second view off (`gfx.view.showInset`).
- Stand-ins off at the default view distance: the budget fills with chunks and "missing from view" reads tens of
  thousands. Does the frame rate die, as the catalogue says, or does the budget save it? Raise the budget and see.
- Do the tile workers start on iOS Safari (module workers from a hashed URL)?
- One thumb, portrait and landscape: stick to fly, drag to look, sliders for height and view distance.
- Everything on the WebGPU backend: every check so far ran on WebGL 2 (D13).
