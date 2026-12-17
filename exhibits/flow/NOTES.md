# E4.2 Flow

Teaches: flow-field pathfinding: solve the path problem once for the map, not once per agent. Needs: basic

## Beats

- Hook: 20,000 agents pour from one edge of the map to a gate on the other, parting round blocks of crates. Tap the
  ground to drop a block in their way; tap a block to clear it. Until you do, the exhibit drops its own.
- Reveal: the Lens shows the map every agent is reading. Each cell is colored by its distance from the gate, with a
  contour every eight steps, and carries an arrow: the step an agent standing there will take. When a wall lands the
  re-solve spreads from the gate as a bright wavefront, with new answers behind it and stale ones ahead.
- Break it: Flow field off. Every agent that can be afforded runs its own path search, every tick; 200 walk and the
  other 19,800 wait. "Path cells / tick" goes from 0 to tens of thousands and the frame-time strip follows.
- Play: agent count (to 50,000), re-solve budget in cells per tick (the speed of the ripple, and how long agents walk on
  a stale map), wall size, and how many agents may search.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

The algorithm is in `packages/sim`, written to be read: `flow-field.ts` (the flood from the gate, then one direction per
cell), `agents.ts` (the step: two array reads and arithmetic per agent) and `path-search.ts` (A\*, the comparison).
`technique.ts` here is the loop that runs one or the other each tick, with what a tap builds and what the HUD counts.

- The flood is breadth-first over four neighbors; a cell's direction is whichever of its eight neighbors is nearest the
  gate, with no diagonal through a corner.
- A solve is sliced over ticks. Agents read the finished field until the new one is whole, so the field is stale for a
  moment and never half-written. A wall stops an agent whatever the field says.
- Agents are points that do not see each other. A count of agents per cell leans each one away from fuller cells, so the
  crowd spreads like water instead of walking in single file. Avoiding individual neighbors is E4.4.
- Everything is typed arrays and deterministic: where an agent appears is a hash of (seed, agent, how often it has
  appeared).

What three feature is switched off: none does this job. Culling is off as everywhere; the crowd is one draw whose
instances read their position from a float texture, and the Lens's map is the ground's own material reading a texture
with one texel per cell.

Headless tests, on counts (`packages/sim/src/*.test.ts`, `src/technique.test.ts`): every reachable cell has a path no
longer than its distance; the field and a search per cell agree on what is reachable; no agent is ever in a wall or off
the map over thousands of ticks of walls being built and cleared; a sliced solve ends on the same field as a whole one;
the same seed gives the same positions to the bit; an idle map costs zero path cells; a wall costs one visit per open
cell; searching costs more than a hundred cells per agent per tick.

## Targets

- Headline: "20,000 of 20,000 agents finding their way", against "200 of 20,000" with the field off.
- Budget at risk: main-thread script, 5 ms. The agent step is the whole cost. In Node on the agent's machine it is 1.1
  ms for 20,000 agents and 2.3 ms for 50,000, before the density count; a phone has not been asked, which is why the
  default is 20,000 and not the catalog's 50,000 (D42).
- Also at risk: 20,000 instances of six triangles each reading a float texture in the vertex stage, and a 320 kB texture
  upload every frame.

## Spikes

None. The compute version was built in Phase 4 before S4 had run on a phone (D56); the device pass runs S4's probes and
measures this exhibit's `gpu` state as a row of its own. S4 passed on the iPhone 18 Pro Max on 2026-12-02, and the `gpu`
state held 60 fps there with 200,000 agents.

## Build notes

- **CPU-first, and `basic`.** The catalog has agents advance in a compute pass. This build steps them in script, so it
  runs on WebGL 2 as well; the compute pass follows in Phase 4 and becomes the comparison (D42).
- **No worker pool.** The step fits the budget on the machine it was measured on, and the pool cannot share memory
  (D11), so each tick would copy five arrays out and back. See D42 for when to revisit.
- **The streams have rails.** Distances are counted in straight steps, so an agent off to one side walks diagonally
  until it is level with the gate and then straight: the crowd arrives as a broad band with a denser line along each
  edge of the gate, and a block inside the band casts a long empty wake. A true (Euclidean) distance field would fan the
  crowd in smoothly. It is the price of the solve that is easy to read and easy to watch.
- **The picture with the field off is the same, slower.** A search's first step and the field's direction are both a
  shortest path's first step, though a search aims for the middle of the gate and the field for the nearest part of it.
- **The ripple is the real solve,** not an animation of it: the wavefront is where the flood has got to this tick, at
  the budget on the slider. At 6,000 cells per tick the whole map solves in one tick and there is nothing to see.
- **Sealing is allowed.** A ring of wall leaves a pocket no flood can reach; its cells are hatched red in every view,
  the agents inside stand still, and "cells sealed off" counts them. E7.2 Siege is where building such a wall is
  refused.
- **The compute step (Phase 4, D56).** On a device with the full tier, "Agents stepped by" offers GPU. The field is the
  same and is still solved here, a slice a tick; it is packed into one `u32` a cell (distance, step, wall) and uploaded
  when it changes. Each tick is three dispatches: clear the per-cell counts, count agents into cells with atomic adds,
  and `stepAgents` as a kernel (`flow-gpu.tsl.ts`). The crowd is drawn straight from the step's buffers. The slider goes
  to 200,000 on such a device; the script still steps at most 50,000, and the headline then reads "50,000 of 200,000",
  as it reads "200 of 20,000" with the field off.
- **What the GPU step does not do the same way.** An agent that reaches the gate, or finds a wall built where it stands,
  appears again in the spawn columns at a place hashed on the GPU, not by the script's hash; and walking into a wall is
  not counted. So the two paths agree on the rule, not to the bit. Switching back to script reads the GPU's agents back
  once.
- **Checked by eye, not by test.** 120 ticks of 20,000 agents on the software adapter form the same streams and wakes as
  the script path. The kernel has no headless test; `packField` and the hand-over in both directions do.

## Prediction (before building)

## Measurements

| Device                       | Headline number                             | CPU ms | GPU ms | Notes                                                                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless Chromium (software) | 20,000 of 20,000                            | 1.2    | n/a    | `hook` shot, WebGL 2 on SwiftShader, 960 x 540. Simulation 1.2 ms a tick, 0 path cells, 5 draw calls, 84,643 triangles. Not a frame time                                                                                                         |
| Headless Chromium (software) | 200 of 20,000                               | 9.5    | n/a    | `broken` shot. 55,760 path cells a tick for 200 searching agents: 279 cells each                                                                                                                                                                 |
| Headless Chromium (software) | 200,000 of 200,000                          | 0.57   | n/a    | `gpu` shot, WebGPU off screen: the step on the GPU, the field solved in script. Main thread per tick: the field's slice and three dispatches                                                                                                     |
| Node 26, agent's machine     | 50,000 agents                               | 2.3    | n/a    | `stepAgents` alone, 160 x 100 map; 20,000 agents 1.1 ms; one whole solve of 16,000 cells 1.5 ms; one A\* search 0.15 ms and 663 cells visited                                                                                                    |
| iPhone 18 Pro Max            | 20,000 of 20,000 agents finding their way   | 3.0    | 1.7    | Device pass 2026-12-02, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 22.0 ms; 0 long of 601. Pixel ratio 2.00. pathCells 0, solveCells 5,615, simMs 1.61, gpuAgents 0, blocked 28, sealed 0, walls 145, drawCalls 5, triangles 84,643      |
| iPhone 18 Pro Max            | 200,000 of 200,000 agents finding their way | 1.0    | 5.5    | Device pass 2026-12-02, webgpu, shot `gpu`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. pathCells 0, solveCells 5,615, simMs 0.06, gpuAgents 200,000, blocked 0, sealed 0, walls 145, drawCalls 5, triangles 804,643 |
| iPhone                       | 20,000 of 20,000 agents finding their way   | 3.0    | 1.9    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 17.0, max 20.0 ms; 0 long of 602. Pixel ratio 2.00. pathCells 0, solveCells 5,615, simMs 1.66, gpuAgents 0, blocked 29, sealed 0, walls 145, drawCalls 5, triangles 84,643      |
| iPhone                       | 200,000 of 200,000 agents finding their way | 1.0    | 6.2    | Device pass 2026-12-17, webgpu, shot `gpu`. Frame p50 17.0, p95 17.0, max 19.0 ms; 0 long of 603. Pixel ratio 2.00. pathCells 0, solveCells 5,615, simMs 0.40, gpuAgents 200,000, blocked 0, sealed 0, walls 145, drawCalls 5, triangles 804,643 |

## What surprised me

## Explanation, in my own words

## Device quirks found
