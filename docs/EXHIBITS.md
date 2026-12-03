# Exhibits

The catalogue of demos, and the rules that make each one both a lesson and a show. Build order is in
[ROADMAP.md](./ROADMAP.md).

Object counts and timings below are targets to aim for, not measurements. Calibrate them on the reference phone.

## What makes an exhibit

Every exhibit has the same five beats. If one is missing, it is a tech demo, not an exhibit.

1. **Hook.** The first ten seconds, with no text. Something that looks too heavy for a phone, running smoothly.
2. **Reveal.** One move that reframes what you just saw: freeze and fly out, wipe the Lens across, explode the frame.
   This is the moment people remember.
3. **Break it.** One switch that turns the technique off. The frame-time strip and a counter show the cost. Nothing
   explains a technique faster than its absence.
4. **Play.** One or two sliders that change the technique's behaviour, with numbers that follow the finger.
5. **Explain.** At most five captions, twelve words or fewer each, stepped through by the lesson engine.

Rules that keep them good:

- **One idea per exhibit.** If a second idea is needed to make the first one work, it gets its own exhibit earlier in
  the order.
- **Show the failure modes.** Pop-in, latency, false positives. A technique's weaknesses are part of the lesson, and
  showing them is what earns trust.
- **A number that would be absurd without the technique.** On screen, always.
- **Phones are first-class, not the only target.** On a phone: one thumb, portrait, nothing that needs hover, readable
  in daylight. On desktop: mouse and keyboard work, and the extra screen space is used, for example by showing the
  observer view side by side instead of picture-in-picture. Nothing important is desktop-only.
- **Same world, new lens.** Exhibits share one art kit and one visual language, so the only thing that changes between
  them is the technique. The Worlds wing adds one more look, voxel terrain, under the rules in Art direction.

## Shared visual language

The Lens, the observer view and debug draw all use these, so a viewer learns them once.

| Meaning                          | Look                                                               |
| -------------------------------- | ------------------------------------------------------------------ |
| Drawn                            | Normal shading; solid green tint under the Lens                    |
| Rejected by the frustum          | Red wireframe ghost                                                |
| Rejected by occlusion            | Orange wireframe ghost                                             |
| Rejected by distance or size     | Violet wireframe ghost                                             |
| Hierarchy node, accepted whole   | Green box                                                          |
| Hierarchy node, rejected whole   | Red box                                                            |
| Hierarchy node, split further    | Yellow box                                                         |
| LOD level or mip level           | Heat ramp: white is finest, through yellow and orange, to deep red |
| Chunk queued                     | Grey outline                                                       |
| Chunk fetching                   | Blue, pulsing                                                      |
| Chunk generating                 | Lime, with a bar sweeping across it                                |
| Chunk decoding                   | Cyan                                                               |
| Chunk uploading                  | Yellow                                                             |
| Chunk live                       | No overlay                                                         |
| Chunk evicted                    | Brief magenta flash                                                |
| Chunk failed                     | Red cross                                                          |
| Voxel face hidden by a neighbour | Blue wireframe ghost                                               |
| Generator field (noise, density) | Contour lines on darkened geometry                                 |
| Room or region, reachable        | Green outline                                                      |
| Room or region, unreachable      | Red hatched outline                                                |
| Simulation cell awake            | Green hatched; solid green where something moved this tick         |
| Simulation cell asleep           | No overlay                                                         |
| Cluster facing away (E07)        | Blue hatched ghost: a voxel face's colour, hatched as it is dense  |
| Lights in a cell (E31)           | The heat ramp run the other way: deep red is one light, white many |
| Light probe, up to date (E33)    | A ball painted with the light it holds                             |
| Light probe, stale (E33)         | The same ball with a yellow rim                                    |
| Light probe inside geometry      | A smaller ball, red and hatched                                    |
| One draw call (E60)              | A colour of its own for each draw, tinting what it drew            |

Colour is never the only signal. Pair it with line style or pattern (solid, wire, hatched) so the views work for
colour-blind viewers and on a phone in sunlight.

## Art direction

- One CC0 low-poly kit for everything.
- The Worlds wing may also draw voxel terrain. Blocks are flat-shaded and coloured from the kit's palette, with no
  per-block textures, so they sit beside the kit and look like nobody else's game (D17).
- Dioramas on a dark stage: a lit island of world, falling off into fog. It looks deliberate, hides the edges, and is
  cheap to draw.
- One light rig: a warm key light, a cool sky fill, distance fog.
- X-ray views look like blueprints: thin bright lines on darkened geometry.
- Motion is part of the pitch. Nothing is static in a hook: things sway, drift, march.

## The checklist

An exhibit is done when all of these are true.

- [ ] `NOTES.md` has a prediction that was written before the build.
- [ ] `technique.ts` is about 300 lines or fewer, commented for a reader, with headless tests wherever the logic allows.
- [ ] The hook lands in ten seconds with no text.
- [ ] There is one reveal, one break-it switch, and a HUD number that follows the finger.
- [ ] At most five captions of twelve words or fewer.
- [ ] It works one-thumbed in portrait and in landscape on a phone, and with mouse and keyboard on desktop.
- [ ] It stays inside every budget on the reference phone for five minutes, after a two-minute warm-up.
- [ ] Every control is in the URL, and reopening the link reproduces the view.
- [ ] `needs` is declared, and an unsupported device gets the explanation card.
- [ ] Dispose leaves no GPU resources behind.
- [ ] A capture test exists and passes.
- [ ] `NOTES.md` has measurements beside the prediction, and an explanation in the human's own words.

---

## Catalogue

Each entry names the capability tier it needs: `basic` runs almost anywhere, `full` needs WebGPU with compute.

### Foundations

#### E00 Hello, X-ray · `basic`

- **Teaches.** How to read every other exhibit: the Lens, the observer, the HUD, the break-it switch.
- **Hook.** A small island turns slowly. Drag a finger across it and a circle of wireframe, bounding boxes and labels
  follows.
- **Reveal.** Tap the observer button. The view pulls back and your own camera is now an object in the scene.
- **Break it.** Draw the island as separate objects instead of one batch; the draw-call counter jumps. A preview of E01.
- **Done when.** Every kit tool works on the phone and state survives a round trip through the URL.

### Culling

#### E01 The Draw Call Tax · `basic`

- **Teaches.** Every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call.
- **Hook.** A forest of 20,000 swaying trees, smooth. The HUD reads "draw calls: 3".
- **Reveal.** A slider labelled "trees per draw call". Slide it from 20,000 toward 1 and a live plot of CPU time against
  draw calls draws itself as a straight line.
- **Break it.** The far end of that slider. The exhibit caps the worst case so the phone stays responsive.
- **Build.** Instance buffers in `gfx`; a many-meshes path purely for comparison.
- **Done when.** The plot shows the linear cost on the phone.

#### E02 The Frozen Frustum · `basic` · signature exhibit

- **Teaches.** Frustum culling: six plane tests against a bounding volume decide whether an object is submitted at all.
- **Hook.** Walk through a dense town of 50,000 objects at 60 fps. The HUD reads "drawn 3,912 of 50,000".
- **Reveal.** Tap Freeze. Your view lifts away and looks back. A glowing pyramid marks where you were looking; inside it
  the town is solid, outside it everything is a red ghost. Turn the frozen camera with a second finger and the solid
  wedge sweeps like a lighthouse beam.
- **Break it.** Culling off. "Drawn 50,000 of 50,000", and the frame-time strip climbs.
- **Play.** Field of view and far-plane sliders. A sphere-or-box toggle flags objects that pass the test but are not
  really in view, which shows what "conservative" means.
- **Build.** `technique.ts`: plane extraction from the view-projection matrix, sphere and box tests, one tight loop over
  typed arrays with no allocation. three's own culling is switched off.
- **Done when.** 50,000 tests cost 2 ms or less on the reference phone, and the reveal makes sense with captions hidden.

#### E03 Divide the World · `basic`

- **Teaches.** A spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what
  exists.
- **Hook.** The same town with 500,000 objects. The HUD reads "tests this frame: 1,800 of 500,000".
- **Reveal.** The Lens shows the hierarchy as boxes: green accepted whole, red rejected whole, yellow split further.
  Turn the camera and the boxes ripple.
- **Break it.** Brute force. Tests equal 500,000 and the CPU strip spikes.
- **Play.** Uniform grid or bounding-volume hierarchy; leaf size.
- **Build.** Grid and hierarchy in `core`, built in a worker at load; traversal with whole-in and whole-out shortcuts.
- **Done when.** Half a million static objects cull in 1 ms or less.

#### E04 The Sieve · `full`

- **Teaches.** GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes the
  draw's instance count itself. CPU cost stops depending on how many objects exist.
- **Hook.** A counter: 1,000,000 objects. A phone. 60 fps.
- **Reveal.** A strip along the screen edge shows the instance buffer as pixels, lit where an instance survived. Pan and
  the pattern flows. Freeze and the observer work here too.
- **Break it.** Switch to the CPU path from E02. A live plot of CPU time against object count shows two lines, one
  climbing and one flat. Drag the count and watch them part.
- **Build.** The layout in [ARCHITECTURE.md](./ARCHITECTURE.md): storage buffers, cull pass, atomic-counter compaction,
  indirect arguments. Depends on spike S4.
- **Done when.** CPU time per frame stays flat from 10,000 objects to the maximum.

#### E05 Hide and Seek · `full`

- **Teaches.** Occlusion culling: objects inside the frustum but behind something else need not be drawn. A pyramid of
  depth images makes the test cheap. It is also one frame out of date, and that has consequences.
- **Hook.** A city of tall blocks. "In view 180,000. Drawn 9,400."
- **Reveal.** The Lens sees through walls: hidden objects appear as orange ghosts. A floating panel shows the levels of
  the depth pyramid.
- **Break it.** Occlusion off, and "drawn" equals "in view". A second switch: whip the camera sideways with the simple
  one-phase test and objects pop in a frame late; enable the two-phase test and the pops stop.
- **Build.** Depth pyramid by compute; project a bounding sphere to a screen rectangle, pick a level, compare. For
  contrast, three's built-in per-object occlusion queries on a few large objects, and why that approach does not scale.
  Depends on spike S5.
- **Done when.** The drawn count tracks what is really visible, and the latency artefact can be shown and fixed on
  demand.

#### E06 Far Enough · `basic`

- **Teaches.** Level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and
  cross-fading hide the switch.
- **Hook.** Fly from a statue's face to a kilometre back. The triangle counter falls from millions to thousands and the
  picture does not change.
- **Reveal.** A wipe Lens: normal on one side, a heat ramp of LOD levels on the other.
- **Break it.** Three switches. LOD off: the triangle count explodes. Hysteresis off: flicker at each boundary.
  Cross-fade off: visible pops.
- **Play.** Allowed error in pixels.
- **Build.** A simplified LOD chain baked offline; selection by projected error; dithered cross-fade. Stretch: a flat
  impostor for the furthest level.
- **Done when.** At the default error the switch cannot be seen without the Lens.
- _Build note._ The kit has no statue, so the hook is a town of 50,000 objects and the flight starts at a building's
  front. "Millions to thousands" is 5.3 million to 28 thousand, and it gets there because each chain ends in nothing at
  all: an object smaller than the allowed error is not drawn. See D36 in [DECISIONS.md](./DECISIONS.md).

#### E07 Meshlets · `full` · stretch

- **Teaches.** Cut one huge mesh into small clusters and cull each on its own, by frustum and by which way it faces. The
  idea underneath modern virtual-geometry systems.
- **Hook.** One enormous, detailed model with every cluster a different colour. Clusters facing away vanish as it turns.
- **Build.** Clusters made at bake time with the meshopt clusterizer that ships in three's addons; bounds and a normal
  cone per cluster; compute cull; indirect draws.
- _Build note._ The model is a seeded moon of 327,680 triangles made at bake time, cut into clusters of 32, 64 or 124
  triangles. One compute pass sorts every cluster into drawn, outside the frustum or facing away, each list counted
  straight into its own indirect draw; the vertex stage pulls each triangle from the cluster's tables. Culled clusters
  are drawn as hatched ghosts under the Lens and for the observer. See D62 in [DECISIONS.md](./DECISIONS.md).

### Streaming

#### E10 First Frame · `basic`

- **Teaches.** Startup is the first streaming problem. What has to arrive before the first pixel, and in what order?
- **Hook.** A "replay at 3G" button. The scene assembles in stages: grey blocks, then shapes, then colour, then light.
- **Reveal.** The loading dock. Each arriving file is a crate on a conveyor, sized by its bytes and stamped with its
  arrival time. A waterfall chart you can walk around.
- **Break it.** "One big bundle": a blank screen until everything has arrived. Two time-to-first-frame numbers, side by
  side.
- **Build.** A manifest with priorities; placeholders that swap for final content; the simulated transport; the
  exhibit's own code split into stages.
- **Done when.** First frame is inside budget at simulated 4G and the staged load is identical for a given seed.

#### E11 Sharpen on Approach · `basic`

- **Teaches.** Texture streaming: load small mip levels first, fetch sharper ones only for surfaces that are large on
  screen, and stay inside a memory budget.
- **Hook.** A long wall of huge images. Everything starts soft and sharpens as you approach. A memory bar never crosses
  its line.
- **Reveal.** The Lens tints by mip level. Drag the memory budget down and distant textures soften to make room.
- **Break it.** Load everything at full resolution. The bar goes through the budget; the exhibit shows a simulated
  out-of-memory instead of letting the tab die.
- **Build.** Read a KTX2 file's level index, fetch levels by HTTP range, transcode with Basis; wanted level from screen
  coverage; an LRU over levels. Depends on spike S6. Needs large CC0 textures, because a low-poly palette texture cannot
  show any of this.
- **Done when.** Texture memory holds under the budget during a full walk of the wall.
- _Build note._ The textures are RGBA8 compressed with Zstandard, not Basis (D40), so the memory counted is
  uncompressed: four times what a phone's ETC2 or ASTC would hold. The memory bar is a gauge under each photograph, with
  the total against the budget as the headline, and the simulated device limit is 96 MB (D47).

#### E12 The Conveyor · `basic` · signature exhibit

- **Teaches.** World streaming: load what you are about to need, keep what you might return to, drop the rest. And the
  scheduling rules that make it feel seamless.
- **Hook.** Travel in any direction for as long as you like. No loading screen, ever.
- **Reveal.** The observer view from above. Chunks are coloured by lifecycle state, two rings mark the load and keep
  radii, and the priority queue scrolls in the HUD. Then the fog toggle: switch fog off and see the pop-in it had been
  hiding at the edge.
- **Break it.** Three switches. No hysteresis: chunks at the boundary load and unload over and over. No heading
  priority: holes open ahead of you at speed. No concurrency cap: everything arrives late.
- **Play.** Travel speed, bandwidth, latency, memory budget.
- **Build.** All of `stream`, plus the chunker in `tools/bake`.
- **Done when.** Five minutes of travel at simulated 4G with no frame over budget and no visible hole at default
  settings.
- _Build note._ The third break-it switch behaves as described only on a link thin enough to be bandwidth-bound. See D21
  in [DECISIONS.md](./DECISIONS.md), which proposes a rewording.

#### E13 Hitch Hunter · `basic`

- **Teaches.** The enemy of streaming is the single slow frame. Where hitches come from (decoding on the main thread,
  uploading too much at once, compiling a pipeline on first use) and the budget discipline that removes them.
- **Hook.** The Conveyor world with a seismograph strip. Every hitch plants a red flag in the world where it happened.
- **Reveal.** Tap a flag. That frame replays as a stacked bar: decode, upload, compile, everything else.
- **Break it.** Three switches for the three causes: decode on the main thread, upload whole chunks at once, skip
  warm-up.
- **Build.** The frame-budget meter, sliced uploads, pipeline warm-up with `compileAsync`, worker decode.
- **Done when.** With all three protections on there are no flags in five minutes, and each switch reliably brings them
  back.
- _Build note._ A flag stands at the chunk whose arrival cost the frame, not where the camera was: that is where you
  will see it. Decode is heavy enough to demonstrate only because the worker also bakes ambient occlusion (D23).

#### E14 Horizon · `basic`

- **Teaches.** Hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as
  you approach. The idea behind planet-scale map and city viewers.
- **Hook.** Stand on a peak and see the whole world to the horizon.
- **Reveal.** The observer shows the tree of tiles, each labelled with its screen-space error, splitting and merging as
  you move.
- **Break it.** No stand-ins. Choose between a short view distance and a dead frame rate.
- **Build.** The bake merges and simplifies per tree node; the runtime refines by error; loading goes through E12's
  scheduler.
- _Build note._ The world is E12's, which is flat and wraps: the "peak" is a height slider, and the horizon is made of
  copies of the coarsest tile. A stand-in is a thinned-out recipe near the camera and a mesh of blocks further out, not
  the output of a mesh simplifier. See D37 and D38 in [DECISIONS.md](./DECISIONS.md).

#### E15 Infinite · `basic` · finale of the Worlds wing

- **Teaches.** Streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker instead
  of downloaded, through the same scheduler.
- **Hook.** The voxel world from E52 and E53, with no edge. Travel as far as you like; "bytes downloaded" stays at 0.
- **Reveal.** E12's observer view from above, with one new lifecycle colour: generating instead of fetching.
- **Break it.** Generate on the main thread. E13's red flags come back.
- **Build.** A generator transport for `stream` that runs E51's terrain and E53's mesher in the worker pool. Needs
  Phase 3.

#### E16 Second Visit · `basic` · side quest

- **Teaches.** Caching. With cache storage and a service worker the second load is instant and works offline. Cache hits
  arrive as a green flash.

### Scale

#### E20 Swarm · `full`

- **Teaches.** Compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and the
  draw reads it without the CPU touching it.
- **Hook.** Half a million particles follow your finger.
- **Reveal.** The Lens colours by velocity. A panel shows the raw buffer as an image. Single-step time to watch one
  update.
- **Break it.** Update the same particles in script and upload them each frame. The count the phone can sustain
  collapses.
- **Build.** `instancedArray` buffers, a `Fn(...).compute()` pass, touch position as a uniform.

#### E21 Flow · `basic`

- **Teaches.** Flow-field pathfinding: solve the path problem once for the map, not once per agent.
- **Hook.** 50,000 agents pour toward a goal. Tap to drop a wall and the crowd parts around it.
- **Reveal.** The Lens shows the distance field as a heat map with arrows. When a wall lands the re-solve spreads as a
  ripple.
- **Break it.** A path search per agent, for only a few hundred agents. The frame dies.
- **Build.** Grid, field solve and agent step in `sim`, tested headless over thousands of ticks; agents advance in a
  compute pass. _Built CPU-first, on the `basic` tier: agents step in script, 20,000 by default and 50,000 on the
  slider. Phase 4 added the compute pass as a choice where the device has compute, with the count raised to 200,000 and
  the script kept as the comparison (D42, D56)._

#### E22 Crowd · `basic`

- **Teaches.** Animating thousands of characters: bake the skeleton's poses into a texture and let each instance read
  its own frame.
- **Hook.** 10,000 characters, each on its own animation and timing.
- **Reveal.** A panel shows the animation texture. Tap a character to highlight its row and current column.
- **Break it.** Ordinary skinned meshes. A few hundred use up the budget.
- **Build.** Bake the pack's clips to a texture; the vertex stage samples it; clip and time per instance. _Built on the
  `basic` tier: the vertex stage reads the table with `textureLoad`, which WebGL 2 has. 3,000 characters by default
  (D44). The panel that shows the texture is a wall in the world (D34)._

#### E23 Neighbours · `full` · stretch

- **Teaches.** A spatial hash built on the GPU, so each agent can find and avoid the ones near it.

#### E24 Let It Settle · `basic`

- **Teaches.** Sleeping: simulate only what can still move. A cell of sand is checked only when its height, or a
  neighbour's, changed in the last tick; the rest of the table costs nothing.
- **Hook.** A kinetic sand table: a steel ball draws a star through a bed of over 110,000 cells of sand, cutting a
  groove and heaping ridges that slide to their angle of repose. The HUD reads "cells checked: 500 of 113,000".
- **Reveal.** The Lens turns the bed into a blueprint of contour lines. The only green is a thin band that follows the
  ball: the awake cells. Lower the angle of repose and every cell wakes at once, the ridges slump, and the green drains
  away as the table settles.
- **Break it.** Sleeping off: every cell is checked every tick. The picture does not change by a grain; the counter goes
  to the whole table and the simulation's time goes up about a hundredfold.
- **Play.** Angle of repose and ball speed sliders; three tracks for the ball (star, rose, a spiral that rakes the table
  smooth).
- **Build.** Grains as whole numbers per cell, so none is ever made or lost. Moves are decided from the heights at the
  start of a tick and applied together, so the order cells are visited in cannot change the answer, and sleeping can be
  proved to change nothing: a test runs both and compares every cell.
- **Done when.** The phone holds 60 fps with sleeping on, and the break-it switch shows on the frame-time strip.

### The frame

#### E30 Where the Milliseconds Go · `full` preferred

- **Teaches.** A frame is a sequence of passes, each with a cost, and the GPU can time them.
- **Hook.** Tap "explode". The frame separates into floating layers, one per pass, each labelled with its milliseconds.
- **Reveal.** Toggle shadows or post-processing and watch a layer vanish and the total fall.
- **Build.** Timestamp queries per pass where the device supports them; CPU timings elsewhere, labelled as such.
- _Build note._ The passes are the exhibit's own (a shadow map, the scene, a bloom, a composite), since three's shadow
  maps and post-processing hide their passes inside one render. Exploded, each layer stands where its pass ended and the
  gap behind it is its GPU time. The break-it switch times the frame as a whole. See D57 and D58 in
  [DECISIONS.md](./DECISIONS.md).

#### E31 Many Lights · `full` · stretch

- **Teaches.** Clustered lighting: sort lights into a 3D grid so each pixel considers only the few near it. The Lens
  shows the grid as a heat map of lights per cell.
- **Note.** three ships a clustered-lighting addon. This is the one exhibit where studying and instrumenting the
  existing implementation is acceptable instead of rewriting it. Say so in the notes.
- _Build note._ A town at night with 256 drifting point lights, lit by r187's `ClusteredLighting` addon. The exhibit
  reads the addon's cell lists back and counts them, checks the count against `technique.ts`'s own version of the rule,
  and puts the addon's per-cell count under the Lens as a heat map. Break it is the same addon as one cell. See D63 in
  [DECISIONS.md](./DECISIONS.md).

#### E32 Fewer Pixels · `basic`

- **Teaches.** Dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more
  than desktops: heat.
- **Hook.** A heavy scene, and a graph of resolution breathing in and out to hold 60 fps.
- **Reveal.** A wipe Lens with native resolution on one side and scaled on the other.
- **Break it.** Lock the resolution at native and raise the load slider.
- _Build note._ The load is fog: sheets of blended pixels, so that the frame's cost is its pixel count. The Lens's
  comparison draws the scene twice. See D39 in [DECISIONS.md](./DECISIONS.md).

#### E33 Bounce · `basic`

- **Teaches.** Global illumination the cheap way: light gathered ahead of time at a grid of points, stored as spherical
  harmonics, and blended between the eight probes round each pixel.
- **Hook.** A town at dusk, lit only by a low sun and the sky. A red wall stands in a square, and the paving and the
  house fronts facing it glow red.
- **Reveal.** The Lens shows the probes: a grid of small balls in the air, each painted with the light it holds, over a
  town lit by the probes alone.
- **Break it.** Bounce off: every shadow is flat black.
- **Play.** Probe spacing, and the wall's position. Two failure modes, each with its switch: light leaking through the
  thin wall until a probe is only believed about what it can see, and probes gone stale behind a wall that moved until
  they are gathered again, a few a frame.
- **Build.** Spherical harmonics, the probe grid and its blend, the rays and the gather are in `core`, tested headless
  and shared by the bake (Node) and the exhibit. three's `LightProbeGrid` addon is a reference only (rule 4). See D69
  and D70 in [DECISIONS.md](./DECISIONS.md).
- **Done when.** The red reads as bounced light with captions hidden, and both failure modes can be made and fixed on
  the phone.

#### E60 No Engine · `full`

- **Teaches.** What a renderer is underneath: pipelines, bind groups, buffers, a command encoder and a submit, written
  out by hand beside the engine that normally hides them.
- **Hook.** E02's town with a line down the screen: three draws the left of it, a few hundred lines of raw WebGPU on
  three's own device draw the right, in the same frame, without a seam.
- **Reveal.** Under the Lens every draw call on the raw side has its own colour, and the HUD lists every pipeline, bind
  group and buffer the raw side made, by its label, with the commands that used each this frame, beside three's command
  count for the same town.
- **Break it.** Reuse off: pipelines and bind groups are built again every frame.
- **Play.** Objects per draw (the same picture from 17 draws or from thousands), where the line is, and Bundle: the
  draws recorded once into a render bundle and replayed.
- **Build.** The raw-WebGPU renderer stays inside the exhibit (rule 10). It draws into a texture three made, and the
  capture reads that texture back (D72, D73). `full` only: there is no WebGL 2 version of this.
- **Done when.** The two halves agree to the pixel in a capture, and on the phone the line can be dragged across a town
  that does not change.

### Worlds

How games build places out of rules instead of files. Some of these teach a rendering technique and some teach a content
or design technique; D17 says why both belong. Every generator is a pure function of a seed and a position, runs
headless, and is tested on counts.

#### E50 Seed · `basic`

- **Teaches.** A world can be a function of seed and position. Nothing is stored, and any place can be made again,
  identically.
- **Hook.** An island of kit pieces grows out of an empty stage. The HUD reads "objects 20,000 · bytes stored 0".
- **Reveal.** The Lens shows each object's hash as a number over its cell. Change the seed by one and every number, and
  the whole island, changes.
- **Break it.** Swap the position hash for one shared random stream. Walk away and come back: the place you left is
  different. A "matches first visit" counter falls from 100%.
- **Play.** Seed; density.
- **Build.** `technique.ts`: an integer hash of (seed, x, z), a float from a hash, and placement by threshold. No noise
  yet; that is E51.
- **Done when.** Any cell regenerates bit-identically in any visiting order, and the break-it switch visibly fails that.

#### E51 Octaves · `basic`

- **Teaches.** Noise is smoothed randomness, and terrain is several layers of it added at different scales.
- **Hook.** Rolling hills and coastline under the town, re-forming as the seed slides.
- **Reveal.** The layers lift apart into a stack of floating sheets, one per octave, each labelled with its scale and
  strength. Push them together and they sum to the terrain.
- **Break it.** One octave: smooth, lifeless blobs. A second switch replaces smoothing with raw hash per vertex: static.
- **Play.** Octave count, roughness, sea level.
- **Build.** Value noise on E50's hash, octave summing, a height-field mesh. The scatter reads the same field for slope
  and height rules.
- **Done when.** The exploded view makes sense with captions hidden.

#### E52 Blocks · `basic`

- **Teaches.** A world of cubes is drawn as its surface. A face between two solid blocks is never seen, so it is never
  built.
- **Hook.** A voxel landscape of 16 million blocks, smooth. The HUD reads "faces drawn 410,000 of 96,000,000".
- **Reveal.** A wipe Lens cuts the terrain open: the inside is hollow, and the hidden faces appear as blue ghosts.
- **Break it.** One whole cube per block, on a small region only, so the phone survives. The triangle counter shows the
  ratio.
- **Play.** Dig and place with a tap; the affected chunk's face count follows the finger.
- **Build.** Chunks of 32 cubed in typed arrays, filled from E51's field; a mesher that emits a face only where solid
  meets air, including across chunk borders; re-mesh one chunk on edit.
- **Done when.** Editing a block re-meshes inside the script budget on the reference phone.

#### E53 Bigger Quads · `basic`

- **Teaches.** Greedy meshing: neighbouring faces that look the same merge into one large rectangle.
- **Hook.** The same landscape. Its triangle count drops by most of itself and the picture does not change.
- **Reveal.** The Lens outlines every quad. Flat ground that was a grid of squares becomes a handful of big rectangles.
- **Break it.** Greedy off: E52's mesh. Side-by-side triangle counts.
- **Play.** Merge across colours or not, which shows what "looks the same" has to mean; noise roughness, since rough
  ground merges badly.
- **Build.** A greedy pass per slice and direction over a face mask. The failure mode on show: tiny cracks at
  T-junctions, and why flat shading hides them.
- **Done when.** The two meshes are pixel-identical in a capture and the counts differ by the expected factor.

#### E54 Rooms · `basic`

- **Teaches.** A level is a graph first and geometry second. Split space, put a room in each leaf, then join the rooms
  so every one can be reached.
- **Hook.** A dungeon assembles itself: the floor splits, rooms rise, corridors snake between them. Tap for another.
- **Reveal.** The observer view from above with the split tree drawn as nested boxes and the room graph as lines, the
  spanning tree solid and the extra loops dashed.
- **Break it.** Skip the connection pass. Sealed rooms hatch red, and "reachable 9 of 14".
- **Play.** Split depth, room size range, loop chance. This is the first exhibit whose sliders are game-design choices:
  more loops means fewer dead ends.
- **Build.** Binary space partition, room placement, a spanning tree plus optional loops, corridor carving, a flood fill
  to prove reachability. Walls and floors are kit pieces.
- **Done when.** A thousand seeds in a test all produce fully reachable layouts.

#### E55 Doorways · `basic`

- **Teaches.** Portal culling: indoors, you can only see another room through a chain of doors, so start in your room
  and follow the doors.
- **Hook.** Walk E54's dungeon. "Rooms drawn 3 of 60".
- **Reveal.** Freeze and fly out, as in E02. From each door the frustum narrows to the door's outline and carries on
  into the next room; the chain of shrinking pyramids is the whole algorithm.
- **Break it.** Frustum culling only: every room in the wedge is drawn through solid walls.
- **Play.** Open and close doors with a tap; a closed door ends the chain.
- **Build.** Rooms and portals from E54's graph; recursive traversal that clips the frustum to each portal's screen
  rectangle. Reuses E02's plane tests.
- **Done when.** The drawn count matches the rooms actually visible, and never drops a visible one.

#### E56 Tiles That Fit · `basic` · stretch

- **Teaches.** Wave function collapse: give each tile rules about its neighbours, then place the most constrained cell
  first and spread the consequences.
- **Hook.** A town assembles itself, cell by cell: streets, houses facing them, parks, a river and its bridges.
- **Reveal.** A heat map of how many choices each cell has left, cooling as the solve spreads.
- **Break it.** No backtracking: contradictions stay as red crosses, holes in the town. With it on, each one flashes and
  is undone.
- **Play.** Next cell: fewest options, or at random. Decisions a second.
- _Build note._ The break-it switch was "no propagation"; the brief for the build asked for backtracking instead, since
  without propagation there is no wave function collapse left to watch. The solver is in `core` (D48).

#### E57 Caves · `basic` · stretch

- **Teaches.** Three-dimensional noise as density: solid where it is above a threshold. Overhangs and caves that a
  height field cannot make.
- **Hook.** A hill of blocks with ledges, an arch and caves. "Blocks over air" on the HUD.
- **Reveal.** The Lens cuts the hill open: the density field as contours on the cut, the threshold drawn bold.
- **Break it.** 2D noise: one height per column, and "blocks over air" falls to 0.
- **Play.** Threshold; noise scale.

#### E58 Biomes · `basic` · stretch

- **Teaches.** Two slow noise fields, temperature and moisture, choose a region's rules; blending at the borders is the
  hard part.
- **Hook.** Desert, grassland, forest, swamp and snow on one square of land, with no seam between them.
- **Reveal.** The Lens: each biome flat, the two fields as contours, the blended border bands hatched.
- **Break it.** No blending: every border becomes a cliff. "Worst seam" goes from about 1 m to about 9 m.
- **Play.** Blend width.

### Capstone

#### E40 The Tour · `full`

One continuous world with streaming, GPU culling, LOD and crowds all running, and a guided flight through it with
commentary. Pause anywhere and pull out the Lens.

- _Build note._ The world is E14's tile tree over E12's streamer; its people are 10,000 of E22's walkers on E21's flow
  field over the city's streets, culled on the GPU against the frustum (E04), by size and level (E06's rule) and against
  the city's own depth (E05's test). Every system has its own switch. Eight chapters, each linking to the exhibit that
  taught it; E30's exploded frame is one of the instruments. It is the gallery's hero on a `full` device. See D59 in
  [DECISIONS.md](./DECISIONS.md) and "Composition" in its notes.

#### E41 Siege · `basic` · optional

A small playable tower-defence slice built from Flow, Crowd and the Conveyor. Its rules live in `sim` and run headless.

- **Teaches.** The path is the weapon: a tower is a wall, a wall re-solves the flow field, and a longer walk past the
  same towers is more time under fire.
- **Hook.** Ten thousand skeletons come through a square of the Conveyor's city in five waves, weaving between the
  towers you tap into place.
- **Reveal.** The Lens shows E21's map under the battle, the path from entrance to gate as one line, and each tower's
  reach.
- **Break it.** Towers stop being walls. The crowd walks straight through, the path snaps back to 23 steps, and the game
  that was being won is lost.
- **Build.** Rules in `sim`, tested by playing whole games headless; ground from E21, crowd from E22, city from E12.
  _Built on the `basic` tier (D45)._

---

## Templates

### Exhibit brief

Written before the build, at the top of the exhibit's `NOTES.md`.

```markdown
# E?? Title

Teaches: one sentence. Needs: basic | full

## Beats

- Hook:
- Reveal:
- Break it:
- Play:
- Captions (max five):

## Technique

What goes in technique.ts, in a few lines. What three feature is switched off.

## Targets

Headline number, and the budget lines from ARCHITECTURE that are at risk.

## Spikes

Unknowns to settle first, or "none".
```

### Notes

Filled in as the exhibit goes through the learning loop.

```markdown
## Prediction (before building)

What it does. The number I expect. What breaks when it is off.

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

## Device quirks found
```
