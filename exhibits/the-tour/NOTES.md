# E7.1 The Tour

Teaches: one continuous world with streaming, GPU culling, level of detail and crowds all running at once, and how they
fit together in one frame. Needs: full

## Beats

- Hook: a city to the horizon at dusk, seen from a slow flight above its streets, and thousands of skeletons pouring
  along those streets toward a square at its center. No loading screen; the flight starts within seconds of the link
  opening. The headline reads "walkers drawn N of 8,000".
- Reveal: pause anywhere and pull out an instrument: the Lens (the tile tree's levels on the city as E3.5's heat ramp,
  and the walkers the city hides as orange ghosts behind the buildings), the observer view (the culling camera's wedge,
  the streaming rings, the tile tree and the depth-tested crowd seen from above), or E5.1's exploded frame (this frame's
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
instrument that shows it, and links to the exhibit that taught it: streaming (E3.3), the tile tree (E3.5), the crowd and
its flow field (E4.2, E4.3), culling on the GPU (E2.4), occlusion (E2.5), level of detail (E2.6), and the frame's passes
(E5.1). Pause anywhere: the flight stops, the instruments stay, and dragging looks around.

## Technique

`src/technique.ts`: the frame's order (stream, refine, step, city, pyramid, cull, crowd) and one walker's trip through
the cull on the CPU, in the order the GPU kernel runs it: frustum, then size and level, then occlusion.
`src/streets.ts`: the walkable map, computed from the world generator's street numbers.

Wired, not rebuilt: E3.3's scheduler and E3.5's tile tree (moved into `kit` and `core` for a second user), E2.4's
`GpuCuller` (extended with a routed mode), E2.5's occlusion test (moved into `gfx`), E2.6's error-to-pixels rule (in the
cull kernel), E4.2's flow field and agent step (`sim`), E4.3's crowd material (`gfx`, now readable through a culled
list). What did not compose cleanly, and what changed, is under "Composition" below.

three's own frustum culling, LOD and skinning are off, as everywhere.

## Composition

What was wired as it stood, what did not compose cleanly, and what changed to make it. See also D59.

| System                 | Taught by | How it is used here                                                                               | Changed to fit                                                                                                                                                                                       |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request scheduler      | E3.3      | One `ChunkStreamer` per level of the tile tree, sharing one simulated network and one worker pool | Nothing. It came in through E3.5's wiring, which already ran one streamer per level                                                                                                                  |
| Tile tree              | E3.5      | The whole city to the horizon, refined every frame from the tour's camera                         | Moved down a layer for its second user: the walk to `core/tile-select.ts`, the wiring and the per-frame refine to `kit/horizon-world.ts`. The caller now picks the parent scene and the two switches |
| GPU frustum culling    | E2.4      | `GpuCuller` culls the crowd, one thread per walker                                                | A routed mode: every instance is one object, and the cull picks which draw it joins instead of `i mod K`. E2.4's own path is untouched                                                               |
| Occlusion              | E2.5      | The same depth-pyramid test, against the city's depth                                             | The test moved from E2.5 into `gfx` for its second user. One phase, not two: the city is drawn whatever happens, so it is the first phase and nothing is a frame late                                |
| Level of detail        | E2.6      | E2.6's error-to-pixels rule picks skeleton, box or nothing per walker, inside the cull kernel     | E2.6 selects on the CPU and writes slot lists; that cannot feed an indirect draw. The rule moved into the kernel, stateless, so there is no hysteresis and no cross-fade                             |
| Flow field, agent step | E4.2      | One field over the city's streets, solved once; `sim`'s step moves up to 10,000 walkers in script | The street map is new (`src/streets.ts`), computed from the generator's numbers. E4.2's GPU step is private to E4.2 and was not moved: the script step is the one used                               |
| Baked poses            | E4.3      | The crowd material, reading each walker through the culler's survivor list                        | `createCrowdMaterial` gained an index node (which character this instance is) and an animation switch. `CrowdInstances` exposes its textures                                                         |
| Pass timings           | E5.1      | Every pass labeled; the exploded frame drawn from the ledger in front of the camera               | E5.1's stack layout moved to `core/frame-stack.ts`                                                                                                                                                   |

Did not compose, and left out:

- **E2.5's two-phase test** and its "a frame late" counter. With the occluders drawn first there is no previous frame to
  be late from.
- **E4.3's break-it** (ordinary skinned meshes, a few hundred of which use up the budget). The capstone's switch for the
  crowd holds every walker on its first frame instead: it shows what the table gives, not what it saves.
- **E4.2's ripple.** The streets never change, so the field is solved once at the start (a few milliseconds).
- **E3.3's and E3.5's own X-rays** (lifecycle colors, rings, the tree's boxes). The tile tree's levels show under the
  Lens through E3.5's material; the observer shows the culling camera's wedge and the crowd's map.

Costs found on the way:

- The observer view draws the city twice: once from the culling camera, for the depth the cull needs, and once from
  outside. On the desktop capture that is 262 draws against the budget of 150; it is an X-ray mode, and the budget is
  for the tour.
- The streamed city is in the kit's units, where a lot is two wide: a walker is 0.65 high, and the tour flies at three
  to five units over the streets.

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

| Device                                                | Headline number              | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------- | ---------------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software WebGPU off screen (agent) | walkers drawn 5,300 of 8,000 | n/a    | 342.2  | Capture `hook`, 960 x 540: 2,061 outside the view, 639 behind the city, 4,640 drawn as boxes; 824,222 city triangles, 73 draws in the frame. Per pass, software ms: crowd 173.8, city 92.7, present 68.3, pyramid 6.4, cull 1.0. In `pass-check`'s off-screen measurement the city did not settle within its 60 s (21 frames on the software adapter)                                               |
| iPhone 18 Pro Max                                     | 2,660 of 8,000 walkers drawn | 4.0    | 3.7    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 602. Pixel ratio 2.00. outside 5,200, occluded 140, tooSmall 0, boxes 1,977, cityTriangles 1,070,996, chunks 57, blocked 25, frameDraws 81, drawCalls 2, triangles 3. Passes, p50 / p95: city 2.07 / 2.19, crowd 0.75 / 0.89, present 0.67 / 0.84, pyramid 0.21 / 0.24, cull 0.03 / 0.04. CPU p95 5.0 |
| iPhone                                                | 2,645 of 8,000 walkers drawn | 4.0    | 3.3    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 21.0 ms; 0 long of 603. Pixel ratio 2.00. outside 5,212, occluded 143, tooSmall 0, boxes 1,951, cityTriangles 1,070,996, chunks 57, blocked 22, frameDraws 81, drawCalls 2, triangles 3                                                                                                                                  |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found
