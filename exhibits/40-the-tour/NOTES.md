# E40 The Tour

Teaches: one continuous world with streaming, GPU culling, level of detail and crowds all running at once, and how they
fit together in one frame. Needs: full

## Beats

- Hook: a city to the horizon at dusk, seen from a slow flight above its streets, and thousands of skeletons pouring
  along those streets toward a square at its centre. No loading screen; the flight starts within seconds of the link
  opening. The headline reads "walkers drawn N of 8,000".
- Reveal: pause anywhere and pull out an instrument: the Lens (the tile tree's levels on the city as E14's heat ramp,
  and the walkers the city hides as orange ghosts behind the buildings), the observer view (the culling camera's wedge,
  the streaming rings, the tile tree and the depth-tested crowd seen from above), or E30's exploded frame (this frame's
  passes as a stack, each as wide as its GPU time).
- Break it: every system has its own switch, so any one of them can be broken while the rest run: Streaming (the
  scheduler stops; fly on and the city runs out), Stand-ins (only full-detail chunks; the horizon goes), Frustum (every
  walker drawn), Occlusion (the walkers behind buildings drawn too), Detail (every walker at full detail however far),
  Flow field (walkers head straight for the square and pile up against buildings), Pose table (every walker frozen on
  its first frame).
- Play: the tour itself (chapter by chapter, or free flight), the walkers' count, and the allowed error in pixels.
- Captions (max five): the tour's chapters carry the commentary; the lesson's captions are first drafts in
  `src/lesson.ts`, written by the agent, and are yours to rewrite.

## The tour

A scripted flight through the world in chapters. Each chapter stops on one system, says a line about it, flips the
instrument that shows it, and links to the exhibit that taught it: streaming (E12), the tile tree (E14), the crowd and
its flow field (E21, E22), culling on the GPU (E04), occlusion (E05), level of detail (E06), and the frame's passes
(E30). Pause anywhere: the flight stops, the instruments stay, and dragging looks around.

## Technique

`src/technique.ts`: the frame's order (stream, refine, step, city, pyramid, cull, crowd) and one walker's trip through
the cull on the CPU, in the order the GPU kernel runs it: frustum, then size and level, then occlusion.
`src/streets.ts`: the walkable map, computed from the world generator's street numbers.

Wired, not rebuilt: E12's scheduler and E14's tile tree (moved into `kit` and `core` for a second user), E04's
`GpuCuller` (extended with a routed mode), E05's occlusion test (moved into `gfx`), E06's error-to-pixels rule (in the
cull kernel), E21's flow field and agent step (`sim`), E22's crowd material (`gfx`, now readable through a culled list).
What did not compose cleanly, and what changed, is under "Composition" below.

three's own frustum culling, LOD and skinning are off, as everywhere.

## Composition

Written as the parts were joined; see also D59.

## Targets

- Headline: walkers drawn of 8,000, typically a few hundred: the rest are outside the view, behind the city or too
  small. Second number: city triangles to the horizon.
- Budgets at risk: draw calls (the tile tree's levels plus the crowd's draws, against 150), main-thread script (the tile
  selection plus 8,000 walkers stepped in script, against 5 ms), the frame (the city drawn once, a pyramid, a cull, the
  crowd).

## Spikes

None new: S4 and S5 passed on the reference iPhone, and the composition runs on the paths they proved.

## Prediction (before building)

_For the human._

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found
