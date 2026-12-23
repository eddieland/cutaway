# Exhibits

The catalog of demos, and the rules that make each one both a lesson and a show. Build order is in
[ROADMAP.md](./ROADMAP.md).

Object counts and timings below are targets to aim for, not measurements. Calibrate them on the reference phone.

## What makes an exhibit

Every exhibit has the same five beats. If one is missing, it is a tech demo, not an exhibit.

1. **Hook.** The first ten seconds, with no text. Something that looks too heavy for a phone, running smoothly.
2. **Reveal.** One move that reframes what you just saw: freeze and fly out, wipe the Lens across, explode the frame.
   This is the moment people remember.
3. **Break it.** One switch that turns the technique off. The frame-time strip and a counter show the cost. Nothing
   explains a technique faster than its absence.
4. **Play.** One or two sliders that change the technique's behavior, with numbers that follow the finger.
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
| Chunk queued                     | Gray outline                                                       |
| Chunk fetching                   | Blue, pulsing                                                      |
| Chunk generating                 | Lime, with a bar sweeping across it                                |
| Chunk decoding                   | Cyan                                                               |
| Chunk uploading                  | Yellow                                                             |
| Chunk live                       | No overlay                                                         |
| Chunk evicted                    | Brief magenta flash                                                |
| Chunk failed                     | Red cross                                                          |
| Voxel face hidden by a neighbor  | Blue wireframe ghost                                               |
| Generator field (noise, density) | Contour lines on darkened geometry                                 |
| Room or region, reachable        | Green outline                                                      |
| Room or region, unreachable      | Red hatched outline                                                |
| Simulation cell awake            | Green hatched; solid green where something moved this tick         |
| Simulation cell asleep           | No overlay                                                         |
| Cluster facing away (E2.7)       | Blue hatched ghost: a voxel face's color, hatched as it is dense   |
| Lights in a cell (E5.2)          | The heat ramp run the other way: deep red is one light, white many |
| Light probe, up to date (E5.4)   | A ball painted with the light it holds                             |
| Light probe, stale (E5.4)        | The same ball with a yellow rim                                    |
| Light probe inside geometry      | A smaller ball, red and hatched                                    |
| One draw call (E5.5)             | A color of its own for each draw, tinting what it drew             |
| A hole where a surface tore      | Red, hatched, showing through from under the surface (E2.8)        |

Color is never the only signal. Pair it with line style or pattern (solid, wire, hatched) so the views work for
color-blind viewers and on a phone in sunlight.

## Art direction

- One CC0 low-poly kit for everything.
- The Worlds wing may also draw voxel terrain. Blocks are flat-shaded and colored from the kit's palette, with no
  per-block textures, so they sit beside the kit and look like nobody else's game (D17).
- The Worlds wing has a second look beside the blocks: faceted rock. A surface that is not made of blocks (E6.18's
  surface nets, E6.19's planet) is drawn as flat-shaded facets, one normal and one palette color a triangle, with no
  smoothing across edges and no textures, so it reads as cut from the same material as the blocks (D79). Blocks are for
  an exhibit whose world is a grid of blocks, which is every other voxel exhibit in the wing, E3.6 included; facets are
  for an exhibit whose lesson is the surface between the samples or a shape no block grid fits. No exhibit mixes the two
  except to compare them, as E6.18's break-it does.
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

## Catalog

Each entry names the capability tier it needs: `basic` runs almost anywhere, `full` needs WebGPU with compute.

An exhibit's number is its section's, then its place in the section, both counted from 1: E2.2 is the second exhibit of
the second section. A new exhibit takes the next number at the end of its section, so a section's numbers never have a
gap and no other section's move. The number is a label and nothing else: folders, packages and links use the exhibit's
short name (`frozen-frustum`), so they stay put if an exhibit is ever renumbered (D85).

### Foundations

#### E1.1 Hello, X-ray · `basic`

- **Teaches.** How to read every other exhibit: the Lens, the observer, the HUD, the break-it switch.
- **Hook.** A small island turns slowly. Drag a finger across it and a circle of wireframe, bounding boxes and labels
  follows.
- **Reveal.** Tap the observer button. The view pulls back and your own camera is now an object in the scene.
- **Break it.** Draw the island as separate objects instead of one batch; the draw-call counter jumps. A preview of
  E2.1.
- **Done when.** Every kit tool works on the phone and state survives a round trip through the URL.

#### E1.2 From Scratch · `basic`

- **Teaches.** What a game engine does every frame before the graphics card colors a pixel, and why the answer is
  different for every kind of game: what is on screen, in what order it is handed over, and what has to cross to the
  card. For someone who writes software and has never drawn a triangle.
- **Hook.** A gallery at night with five bays, each running a game on its wall: a 2D platformer, an isometric town, a
  2.5D side-on street, a block world and a 3D shooter. In front of each screen, on a plinth, is the world the game is
  drawn from, as the engine holds it; a conveyor between them carries every request the engine sends the card.
- **Reveal.** Walk into a bay: what the engine skipped this frame loses its color on the plinth, hatched in the color of
  the reason (off screen, hidden behind a wall, too far). Slow motion takes one frame apart: the screen fills in the
  order the engine hands things over, and the thing being drawn lights up on the plinth.
- **Break it.** None: the five games are each other's contrast (D90).
- **Play.** Which game, and slow motion.
- **Build.** Each game is a page of plain script with its world, a step of play, the engine's decisions and its drawing,
  all on `technique.ts`, a small renderer in script that copies sprites and fills triangles. Every screen is drawn by
  it; the hall is drawn by the graphics card.
- **Done when.** A visitor with no graphics background can say why a platformer draws back to front, why an isometric
  game is built on a grid, and why a shooter draws less than its world holds; and the five screens play on the phone.

### Culling

#### E2.1 The Draw Call Tax · `basic`

- **Teaches.** Every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call.
- **Hook.** A forest of 20,000 swaying trees, smooth. The HUD reads "draw calls: 3".
- **Reveal.** A slider labeled "trees per draw call". Slide it from 20,000 toward 1 and a live plot of CPU time against
  draw calls draws itself as a straight line.
- **Break it.** The far end of that slider. The exhibit caps the worst case so the phone stays responsive.
- **Build.** Instance buffers in `gfx`; a many-meshes path purely for comparison.
- **Done when.** The plot shows the linear cost on the phone.

#### E2.2 The Frozen Frustum · `basic` · signature exhibit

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

#### E2.3 Divide the World · `basic`

- **Teaches.** A spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what
  exists.
- **Hook.** The same town with 500,000 objects. The HUD reads "tests this frame: 1,800 of 500,000".
- **Reveal.** The Lens shows the hierarchy as boxes: green accepted whole, red rejected whole, yellow split further.
  Turn the camera and the boxes ripple.
- **Break it.** Brute force. Tests equal 500,000 and the CPU strip spikes.
- **Play.** Uniform grid or bounding-volume hierarchy; leaf size.
- **Build.** Grid and hierarchy in `core`, built in a worker at load; traversal with whole-in and whole-out shortcuts.
- **Done when.** Half a million static objects cull in 1 ms or less.

#### E2.4 The Sieve · `full`

- **Teaches.** GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes the
  draw's instance count itself. CPU cost stops depending on how many objects exist.
- **Hook.** A counter: 1,000,000 objects. A phone. 60 fps.
- **Reveal.** A strip along the screen edge shows the instance buffer as pixels, lit where an instance survived. Pan and
  the pattern flows. Freeze and the observer work here too.
- **Break it.** Switch to the CPU path from E2.2. A live plot of CPU time against object count shows two lines, one
  climbing and one flat. Drag the count and watch them part.
- **Build.** The layout in [ARCHITECTURE.md](./ARCHITECTURE.md): storage buffers, cull pass, atomic-counter compaction,
  indirect arguments. Depends on spike S4.
- **Done when.** CPU time per frame stays flat from 10,000 objects to the maximum.

#### E2.5 Hide and Seek · `full`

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
- **Done when.** The drawn count tracks what is really visible, and the latency artifact can be shown and fixed on
  demand.

#### E2.6 Far Enough · `basic`

- **Teaches.** Level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and
  cross-fading hide the switch.
- **Hook.** Fly from a statue's face to a kilometer back. The triangle counter falls from millions to thousands and the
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

#### E2.7 Meshlets · `full` · stretch

- **Teaches.** Cut one huge mesh into small clusters and cull each on its own, by frustum and by which way it faces. The
  idea underneath modern virtual-geometry systems.
- **Hook.** One enormous, detailed model with every cluster a different color. Clusters facing away vanish as it turns.
- **Build.** Clusters made at bake time with the meshopt clusterizer that ships in three's addons; bounds and a normal
  cone per cluster; compute cull; indirect draws.
- _Build note._ The model is a seeded moon of 327,680 triangles made at bake time, cut into clusters of 32, 64 or 124
  triangles. One compute pass sorts every cluster into drawn, outside the frustum or facing away, each list counted
  straight into its own indirect draw; the vertex stage pulls each triangle from the cluster's tables. Culled clusters
  are drawn as hatched ghosts under the Lens and for the observer. See D62 in [DECISIONS.md](./DECISIONS.md).

#### E2.8 Near and Far · `full`

- **Teaches.** Virtual geometry: one mesh drawn at many levels of detail at once, each part as fine as its distance
  needs, with no seam where two levels meet. It pays when one view holds near and far; seen whole from far off, a plain
  LOD chain does as well.
- **Hook.** From a low hill you look across an island that is one mesh of 524,288 triangles, the ground below you and
  the far shore in the same frame. Under the Lens the triangles really drawn are tinted by level, and the bands of color
  hold still on the screen while hills slide through them. About one triangle in forty is drawn on a phone.
- **Reveal.** Freeze. The observer rises behind the camera that chooses: a wedge of the island runs from the palest at
  the camera to red at the far shore, several levels of one mesh with no seam, and the rest is hatched.
- **Break it.** "Level per part" off draws the whole island at the one level its nearest ground needs, as E2.6 draws one
  object: the count is several times higher. "Groups switch together" off judges each cluster alone: neighbors disagree
  and the surface tears.
- **Play.** The camera's distance and the allowed error in pixels. Back away until the whole island is in view and a
  plain LOD chain draws as few triangles as the hierarchy does.
- **Build.** A hierarchy of clusters made at bake time: group neighboring clusters, simplify each group with its border
  locked, cut it into clusters again, level after level, measuring every group's error against the ground. A compute
  pass that draws a cluster when its own error fits the allowed pixels and its parent's does not, with E2.7's culling
  and E2.7's drawing.
- _Build note._ The island is baked into 17,617 clusters in 14 levels. One compute pass, a thread per cluster, asks the
  rule in `technique.ts` and then E2.7's frustum and cone tests, and counts what survives straight into E2.7's indirect
  draws; the same pass counts what one level for the whole island would draw. A capture reads the GPU's lists back and
  counts their open edges: none, until "Groups switch together" is off. See D89 in [DECISIONS.md](./DECISIONS.md).

### Streaming

#### E3.1 First Frame · `basic`

- **Teaches.** Startup is the first streaming problem. What has to arrive before the first pixel, and in what order?
- **Hook.** A "replay at 3G" button. The scene assembles in stages: gray blocks, then shapes, then color, then light.
- **Reveal.** The loading dock. Each arriving file is a crate on a conveyor, sized by its bytes and stamped with its
  arrival time. A waterfall chart you can walk around.
- **Break it.** "One big bundle": a blank screen until everything has arrived. Two time-to-first-frame numbers, side by
  side.
- **Build.** A manifest with priorities; placeholders that swap for final content; the simulated transport; the
  exhibit's own code split into stages.
- **Done when.** First frame is inside budget at simulated 4G and the staged load is identical for a given seed.

#### E3.2 Sharpen on Approach · `basic`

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

#### E3.3 The Conveyor · `basic` · signature exhibit

- **Teaches.** World streaming: load what you are about to need, keep what you might return to, drop the rest. And the
  scheduling rules that make it feel seamless.
- **Hook.** Travel in any direction for as long as you like. No loading screen, ever.
- **Reveal.** The observer view from above. Chunks are colored by lifecycle state, two rings mark the load and keep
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

#### E3.4 Hitch Hunter · `basic`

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

#### E3.5 Horizon · `basic`

- **Teaches.** Hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as
  you approach. The idea behind planet-scale map and city viewers.
- **Hook.** Stand on a peak and see the whole world to the horizon.
- **Reveal.** The observer shows the tree of tiles, each labeled with its screen-space error, splitting and merging as
  you move.
- **Break it.** No stand-ins. Choose between a short view distance and a dead frame rate.
- **Build.** The bake merges and simplifies per tree node; the runtime refines by error; loading goes through E3.3's
  scheduler.
- _Build note._ The world is E3.3's, which is flat and wraps: the "peak" is a height slider, and the horizon is made of
  copies of the coarsest tile. A stand-in is a thinned-out recipe near the camera and a mesh of blocks further out, not
  the output of a mesh simplifier. See D37 and D38 in [DECISIONS.md](./DECISIONS.md).

#### E3.6 Infinite · `basic` · finale of the Worlds wing

- **Teaches.** Streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker instead
  of downloaded, through the same scheduler.
- **Hook.** The voxel world from E6.3 and E6.4, with no edge. Travel as far as you like; "bytes downloaded" stays at 0.
- **Reveal.** E3.3's observer view from above, with one new lifecycle color: generating instead of fetching.
- **Break it.** Generate on the main thread. E3.4's red flags come back.
- **Build.** A generator transport for `stream` that runs E6.2's terrain and E6.4's mesher in the worker pool. Needs
  Phase 3.

#### E3.7 Second Visit · `basic` · side quest

- **Teaches.** Caching. With cache storage and a service worker the second load is instant and works offline. Cache hits
  arrive as a green flash.

### Scale

#### E4.1 Swarm · `full`

- **Teaches.** Compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and the
  draw reads it without the CPU touching it.
- **Hook.** Half a million particles follow your finger.
- **Reveal.** The Lens colors by velocity. A panel shows the raw buffer as an image. Single-step time to watch one
  update.
- **Break it.** Update the same particles in script and upload them each frame. The count the phone can sustain
  collapses.
- **Build.** `instancedArray` buffers, a `Fn(...).compute()` pass, touch position as a uniform.

#### E4.2 Flow · `basic`

- **Teaches.** Flow-field pathfinding: solve the path problem once for the map, not once per agent.
- **Hook.** 50,000 agents pour toward a goal. Tap to drop a wall and the crowd parts around it.
- **Reveal.** The Lens shows the distance field as a heat map with arrows. When a wall lands the re-solve spreads as a
  ripple.
- **Break it.** A path search per agent, for only a few hundred agents. The frame dies.
- **Build.** Grid, field solve and agent step in `sim`, tested headless over thousands of ticks; agents advance in a
  compute pass. _Built CPU-first, on the `basic` tier: agents step in script, 20,000 by default and 50,000 on the
  slider. Phase 4 added the compute pass as a choice where the device has compute, with the count raised to 200,000 and
  the script kept as the comparison (D42, D56)._

#### E4.3 Crowd · `basic`

- **Teaches.** Animating thousands of characters: bake the skeleton's poses into a texture and let each instance read
  its own frame.
- **Hook.** 10,000 characters, each on its own animation and timing.
- **Reveal.** A panel shows the animation texture. Tap a character to highlight its row and current column.
- **Break it.** Ordinary skinned meshes. A few hundred use up the budget.
- **Build.** Bake the pack's clips to a texture; the vertex stage samples it; clip and time per instance. _Built on the
  `basic` tier: the vertex stage reads the table with `textureLoad`, which WebGL 2 has. 3,000 characters by default
  (D44). The panel that shows the texture is a wall in the world (D34)._

#### E4.4 Neighbors · `full` · stretch

- **Teaches.** A spatial hash built on the GPU, so each agent can find and avoid the ones near it.

#### E4.5 Let It Settle · `basic`

- **Teaches.** Sleeping: simulate only what can still move. A cell of sand is checked only when its height, or a
  neighbor's, changed in the last tick; the rest of the table costs nothing.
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

#### E5.1 Where the Milliseconds Go · `full` preferred

- **Teaches.** A frame is a sequence of passes, each with a cost, and the GPU can time them.
- **Hook.** Tap "explode". The frame separates into floating layers, one per pass, each labeled with its milliseconds.
- **Reveal.** Toggle shadows or post-processing and watch a layer vanish and the total fall.
- **Build.** Timestamp queries per pass where the device supports them; CPU timings elsewhere, labeled as such.
- _Build note._ The passes are the exhibit's own (a shadow map, the scene, a bloom, a composite), since three's shadow
  maps and post-processing hide their passes inside one render. Exploded, each layer stands where its pass ended and the
  gap behind it is its GPU time. The break-it switch times the frame as a whole. See D57 and D58 in
  [DECISIONS.md](./DECISIONS.md).

#### E5.2 Many Lights · `full` · stretch

- **Teaches.** Clustered lighting: sort lights into a 3D grid so each pixel considers only the few near it. The Lens
  shows the grid as a heat map of lights per cell.
- **Note.** three ships a clustered-lighting addon. This is the one exhibit where studying and instrumenting the
  existing implementation is acceptable instead of rewriting it. Say so in the notes.
- _Build note._ A town at night with 256 drifting point lights, lit by r187's `ClusteredLighting` addon. The exhibit
  reads the addon's cell lists back and counts them, checks the count against `technique.ts`'s own version of the rule,
  and puts the addon's per-cell count under the Lens as a heat map. Break it is the same addon as one cell. See D63 in
  [DECISIONS.md](./DECISIONS.md).

#### E5.3 Fewer Pixels · `basic`

- **Teaches.** Dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more
  than desktops: heat.
- **Hook.** A heavy scene, and a graph of resolution breathing in and out to hold 60 fps.
- **Reveal.** A wipe Lens with native resolution on one side and scaled on the other.
- **Break it.** Lock the resolution at native and raise the load slider.
- _Build note._ The load is fog: sheets of blended pixels, so that the frame's cost is its pixel count. The Lens's
  comparison draws the scene twice. See D39 in [DECISIONS.md](./DECISIONS.md).

#### E5.4 Bounce · `basic`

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

#### E5.5 No Engine · `full`

- **Teaches.** What a renderer is underneath: pipelines, bind groups, buffers, a command encoder and a submit, written
  out by hand beside the engine that normally hides them.
- **Hook.** E2.2's town with a line down the screen: three draws the left of it, a few hundred lines of raw WebGPU on
  three's own device draw the right, in the same frame, without a seam.
- **Reveal.** Under the Lens every draw call on the raw side has its own color, and the HUD lists every pipeline, bind
  group and buffer the raw side made, by its label, with the commands that used each this frame, beside three's command
  count for the same town.
- **Break it.** Reuse off: pipelines and bind groups are built again every frame.
- **Play.** Objects per draw (the same picture from 17 draws or from thousands), where the line is, and Bundle: the
  draws recorded once into a render bundle and replayed.
- **Build.** The raw-WebGPU renderer stays inside the exhibit (rule 10). It draws into a texture three made, and the
  capture reads that texture back (D72, D73). `full` only: there is no WebGL 2 version of this.
- **Done when.** The two halves agree to the pixel in a capture, and on the phone the line can be dragged across a town
  that does not change.

#### E5.6 One Ray · `basic`

- **Teaches.** A picture can be made by asking one question for every pixel: what is the nearest thing along this line?
- **Hook.** The square of E5.4's town, as the boxes its light bake sees, draws itself in squares the size of a thumb
  that halve until they are pixels. "Rays this frame 921,600."
- **Reveal.** Freeze and fly out, as in E2.2. The camera stays behind with a small screen held in front of it. A ray
  leaves the eye through each square of that screen and stops where it lands, in the color it found. Drag on the inset
  and one ray lights up, with every box it was tested against.
- **Break it.** "Nearest wins" off: the last box tested wins, and the square draws inside out. It is the depth test,
  seen from the other side.
- **Play.** Pixel size. Rays this frame follows the finger from under a hundred to a million.
- **Build.** `technique.ts`: a ray from a pixel, a ray against a box, keep the nearest. The same loop in the fragment
  stage over a data texture of the square's few dozen boxes. Tests a ray is every box, which is the number E5.7 is for.
  This and the four after it are Track R, Rays, in [ROADMAP.md](./ROADMAP.md): its five rules, and the ray budget that
  sizes each trace (D80).
- **Done when.** The reveal makes sense with captions hidden, and the phone holds 60 fps with a ray for every pixel.

#### E5.7 Twenty Questions · `basic`

- **Teaches.** A ray does not ask every box. It asks a tree of boxes, and a box it misses rules out everything inside:
  E2.3's hierarchy, asked by a ray instead of by a frustum.
- **Hook.** E2.2's town of 50,000 objects, as boxes, drawn by rays. The HUD reads "tests a ray ?? of 50,000", and the ??
  is the human's to predict.
- **Reveal.** The Lens is a heat map of tests a pixel: cool sky, hot along the roof lines where a ray grazes box after
  box. For the observer one ray's walk is drawn in E2.3's colors: a box it entered yellow, a box it missed red, the box
  it hit green.
- **Break it.** Every box for every ray, on one strip of the screen so the phone survives.
- **Play.** The town's size, from a thousand objects to a hundred thousand, beside a number that hardly moves; and leaf
  size.
- **Build.** One more number a node, where to go on a miss, turns E2.3's tree into a list with shortcuts that script and
  shader walk the same way, with no stack.
- **Done when.** Tests a ray stays in the tens from a thousand objects to a hundred thousand, on the phone, and the walk
  drawn in the world can be followed box by box.

#### E5.8 Line of Sight · `basic`

- **Teaches.** A shadow is a second question, asked from where the first ray landed: can the light be seen from here?
- **Hook.** The town at dusk with shadows that are sharp where a wall meets the ground and soft far from it.
- **Reveal.** From every hit a second line runs towards the sun: solid where it arrives, orange and dashed where
  something is in the way. Orange is already "rejected by occlusion".
- **Break it.** No second ray: a town lit like a diagram. A second switch starts the ray exactly on the surface, and the
  surface shadows itself in speckles.
- **Play.** The sun's size: a wider sun, softer shadows, more grain from the same rays. Shadow rays a pixel.
- **Build.** The walk, stopping at the first thing hit, since any hit answers the question; a point on the sun's disk
  from the hash. For contrast, E5.4's shadow map (D71) across a wipe.
- **Done when.** The soft edge reads at four shadow rays a pixel on the phone, and both switches show their failure.

#### E5.9 A Thousand Guesses · `basic`

- **Teaches.** Light reaches a point from every direction, which is too many to ask. A path tracer asks one at random at
  each bounce and averages the answers: the picture starts as noise, and the noise halves each time the samples
  quadruple.
- **Hook.** E5.4's square at dusk comes out of grain, the wall's red spreading on the paving as "samples a pixel" climbs
  through 1, 4, 16, 64, 256.
- **Reveal.** Tap a pixel in the observer's view and its last 64 paths stand in the world, each a bent line in the color
  of the light it brought back. Most end in the sky. A few touch the sunlit wall and come back red.
- **Break it.** Keep only the last guess: the picture never settles. A second switch, no bounces, is E5.4's own: every
  shadow flat black.
- **Play.** Bounces, none to four. Hold still and the noise number falls; move and it starts again, which is the failure
  E5.10 answers.
- **Build.** `technique.ts`: one path. Hit, ask the sun as E5.8 does, choose a direction from the hash, go again. The
  average is two half-float targets, new into old. "Noise" is the difference between the odd samples' picture and the
  even samples', which needs no finished picture to compare with and which a headless test can hold to its halving.
- **Done when.** At the size the ray budget allows (D80), the red reads within a second of standing still on the phone,
  and the noise number halves between 64 samples and 256.

#### E5.10 Yesterday's Samples · `basic`

- **Teaches.** A moving picture cannot wait for 256 samples. Find where each pixel was a frame ago and keep its average,
  if it is still the same surface.
- **Hook.** Walk the path traced square at one sample a pixel a frame, and it holds together.
- **Reveal.** The Lens shows the age of every pixel's history on the heat ramp. Young pixels trail behind each edge the
  camera passes.
- **Break it.** Reuse off: one raw sample a pixel. A second switch keeps history without asking whether it is the same
  surface, and E5.4's sliding wall leaves a ghost.
- **Play.** How much of the old average to keep: smooth and late, or quick and grainy.
- **Build.** Last frame's view and projection, and a history target that keeps each pixel's distance and normal to
  compare. three's `TemporalReprojectNode` and `TRAANode` are read, not used.
- **Done when.** A walk across the square shows no grain at walking pace at 60 fps on the phone, and both failures can
  be made and mended with a thumb.

### Worlds

How games build places out of rules instead of files. Some of these teach a rendering technique and some teach a content
or design technique; D17 says why both belong. Every generator is a pure function of a seed and a position, runs
headless, and is tested on counts.

E6.1 to E6.9, with E3.6 as their finale, are the first set, and they are built. E6.10 to E6.19 are a second set, planned
in D74. All are built (D77, D79, D81). Each starts from a place the first set already makes (E6.1's scatter, E6.2's
island, E6.5's dungeon, E6.8's hill, E3.6's world with no edge) and asks what a game needs from it next: room between
the trees, water that reaches the sea, a level that can be finished, light, things larger than a chunk, a save. A line
that begins _Checked first_ gives numbers from a throwaway script run against the generators already in the repository,
in Node; every other number in the second set is a target.

#### E6.1 Seed · `basic`

- **Teaches.** A world can be a function of seed and position. Nothing is stored, and any place can be made again,
  identically.
- **Hook.** An island of kit pieces grows out of an empty stage. The HUD reads "objects 20,000 · bytes stored 0".
- **Reveal.** The Lens shows each object's hash as a number over its cell. Change the seed by one and every number, and
  the whole island, changes.
- **Break it.** Swap the position hash for one shared random stream. Walk away and come back: the place you left is
  different. A "matches first visit" counter falls from 100%.
- **Play.** Seed; density.
- **Build.** `technique.ts`: an integer hash of (seed, x, z), a float from a hash, and placement by threshold. No noise
  yet; that is E6.2.
- **Done when.** Any cell regenerates bit-identically in any visiting order, and the break-it switch visibly fails that.

#### E6.2 Octaves · `basic`

- **Teaches.** Noise is smoothed randomness, and terrain is several layers of it added at different scales.
- **Hook.** Rolling hills and coastline under the town, re-forming as the seed slides.
- **Reveal.** The layers lift apart into a stack of floating sheets, one per octave, each labeled with its scale and
  strength. Push them together and they sum to the terrain.
- **Break it.** One octave: smooth, lifeless blobs. A second switch replaces smoothing with raw hash per vertex: static.
- **Play.** Octave count, roughness, sea level.
- **Build.** Value noise on E6.1's hash, octave summing, a height-field mesh. The scatter reads the same field for slope
  and height rules.
- **Done when.** The exploded view makes sense with captions hidden.

#### E6.3 Blocks · `basic`

- **Teaches.** A world of cubes is drawn as its surface. A face between two solid blocks is never seen, so it is never
  built.
- **Hook.** A voxel landscape of 16 million blocks, smooth. The HUD reads "faces drawn 410,000 of 96,000,000".
- **Reveal.** A wipe Lens cuts the terrain open: the inside is hollow, and the hidden faces appear as blue ghosts.
- **Break it.** One whole cube per block, on a small region only, so the phone survives. The triangle counter shows the
  ratio.
- **Play.** Dig and place with a tap; the affected chunk's face count follows the finger.
- **Build.** Chunks of 32 cubed in typed arrays, filled from E6.2's field; a mesher that emits a face only where solid
  meets air, including across chunk borders; re-mesh one chunk on edit.
- **Done when.** Editing a block re-meshes inside the script budget on the reference phone.

#### E6.4 Bigger Quads · `basic`

- **Teaches.** Greedy meshing: neighboring faces that look the same merge into one large rectangle.
- **Hook.** The same landscape. Its triangle count drops by most of itself and the picture does not change.
- **Reveal.** The Lens outlines every quad. Flat ground that was a grid of squares becomes a handful of big rectangles.
- **Break it.** Greedy off: E6.3's mesh. Side-by-side triangle counts.
- **Play.** Merge across colors or not, which shows what "looks the same" has to mean; noise roughness, since rough
  ground merges badly.
- **Build.** A greedy pass per slice and direction over a face mask. The failure mode on show: tiny cracks at
  T-junctions, and why flat shading hides them.
- **Done when.** The two meshes are pixel-identical in a capture and the counts differ by the expected factor.

#### E6.5 Rooms · `basic`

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

#### E6.6 Doorways · `basic`

- **Teaches.** Portal culling: indoors, you can only see another room through a chain of doors, so start in your room
  and follow the doors.
- **Hook.** Walk E6.5's dungeon. "Rooms drawn 3 of 60".
- **Reveal.** Freeze and fly out, as in E2.2. From each door the frustum narrows to the door's outline and carries on
  into the next room; the chain of shrinking pyramids is the whole algorithm.
- **Break it.** Frustum culling only: every room in the wedge is drawn through solid walls.
- **Play.** Open and close doors with a tap; a closed door ends the chain.
- **Build.** Rooms and portals from E6.5's graph; recursive traversal that clips the frustum to each portal's screen
  rectangle. Reuses E2.2's plane tests.
- **Done when.** The drawn count matches the rooms actually visible, and never drops a visible one.

#### E6.7 Tiles That Fit · `basic` · stretch

- **Teaches.** Wave function collapse: give each tile rules about its neighbors, then place the most constrained cell
  first and spread the consequences.
- **Hook.** A town assembles itself, cell by cell: streets, houses facing them, parks, a river and its bridges.
- **Reveal.** A heat map of how many choices each cell has left, cooling as the solve spreads.
- **Break it.** No backtracking: contradictions stay as red crosses, holes in the town. With it on, each one flashes and
  is undone.
- **Play.** Next cell: fewest options, or at random. Decisions a second.
- _Build note._ The break-it switch was "no propagation"; the brief for the build asked for backtracking instead, since
  without propagation there is no wave function collapse left to watch. The solver is in `core` (D48).

#### E6.8 Caves · `basic` · stretch

- **Teaches.** Three-dimensional noise as density: solid where it is above a threshold. Overhangs and caves that a
  height field cannot make.
- **Hook.** A hill of blocks with ledges, an arch and caves. "Blocks over air" on the HUD.
- **Reveal.** The Lens cuts the hill open: the density field as contours on the cut, the threshold drawn bold.
- **Break it.** 2D noise: one height per column, and "blocks over air" falls to 0.
- **Play.** Threshold; noise scale.

#### E6.9 Biomes · `basic` · stretch

- **Teaches.** Two slow noise fields, temperature and moisture, choose a region's rules; blending at the borders is the
  hard part.
- **Hook.** Desert, grassland, forest, swamp and snow on one square of land, with no seam between them.
- **Reveal.** The Lens: each biome flat, the two fields as contours, the blended border bands hatched.
- **Break it.** No blending: every border becomes a cliff. "Worst seam" goes from about 1 m to about 9 m.
- **Play.** Blend width.

#### E6.10 Elbow Room · `basic`

- **Teaches.** Natural scatter keeps its distance: no two things stand closer than a radius. It can still be a function
  of seed and position, if every cell proposes one point and a point stays only where it outranks every rival within
  reach.
- **Hook.** A park the size of a town: 16,000 bushes, benches and lamps, evenly crowded like a planted wood, no two
  touching. Walk through it and it arrives around you, as E6.1's island did. The HUD reads "closest pair 2.0 m · matches
  first visit 100%".
- **Reveal.** The Lens draws every candidate's disk. The kept ones are solid and no two overlap. The ones that lost are
  violet ghosts, each with a line to the rival that outranked it.
- **Break it.** Spacing off: E6.1's plain threshold on the same hashes. Clumps and bare patches; three in four have a
  neighbor inside the radius, and the closest pair falls from 2 m to a few centimeters. A second switch swaps in the
  textbook cure, darts thrown one at a time in the order you arrive: the spacing holds, but walk away and come back and
  the park has moved, which is E6.1's failure again.
- **Play.** The radius. Passes, 1 to 3: each pass lets the candidates that lost to a loser try again, which fills the
  gaps, and each makes a cell depend on cells further away.
- **Build.** `technique.ts`: a jittered candidate and a rank per cell from E6.1's hash; `survives` looks only at the
  cells within the radius; a later pass repeats it among the candidates no kept point excludes. Headless tests on
  counts: no kept pair under the radius in a thousand seeds; any cell is the same in any visiting order; the count kept
  after each pass; the dart method fails the order test.
- **Done when.** The park is the same from every direction of approach, and the closest pair on the HUD never drops
  under the radius.
- _Checked first._ With one candidate a cell, one pass keeps about 11,000 of 65,536, two about 15,800 and three about
  16,700, and no pair is closer than the radius. The plain threshold at the same count leaves 77% with a neighbor inside
  it and a closest pair of 3 to 8 cm (D74). The dart method was not run.

#### E6.11 Downhill · `basic`

- **Teaches.** A river is counted, not drawn. Every cell hands its rain to its lowest neighbor, and where enough has
  gathered there is a river. Hollows have to be filled to the brim first, or the water never arrives.
- **Hook.** E6.2's island with rivers on it: threads start under the peaks, join like veins and reach the coast, and
  lakes sit in the dips. Slide the seed and the rivers find new beds. The HUD reads "land draining to the sea 7,692 of
  7,692".
- **Reveal.** The Lens turns the land into a blueprint of arrows, one a cell, each pointing at the neighbor its water
  goes to, with lines that thicken with the count they carry. Tap anywhere: the drop's path to the sea is drawn, and
  everything upstream of your finger lights up, which is its catchment.
- **Break it.** Fill hollows off. Rivers stop dead in every dip, the basins that never reach the sea are hatched red,
  and the headline falls to somewhere between a quarter and three quarters of the land.
- **Play.** How much rain makes a river (the count a cell must carry); E6.2's sea level.
- **Build.** `technique.ts`, over E6.2's heights: a priority flood from the coast inward that raises each hollow to the
  level it spills at; one downhill neighbor per cell; then the cells visited once from high to low, each adding its
  count to its receiver. The failure mode on show: water has eight directions on a grid, so long reaches run dead
  straight or at 45 degrees. Tests on counts: after the flood every land cell's path ends at the sea; the counts
  arriving at the coast add up to the land; no path loops; with the flood skipped some cells are stranded.
- **Done when.** Every seed on the slider drains completely, and the tap's path can be followed by eye from the finger
  to the coast.
- _Checked first._ Six seeds of E6.2's default island: without the flood 25% to 75% of the land reaches the sea, and
  with it all of it does. The flood takes 5 to 17 ms and raises 99 to 1,540 cells into lakes. River cells, those with a
  hundred or more cells upstream, number 45 to 108 an island before the flood and 170 to 555 after (D74).

#### E6.12 Switchbacks · `basic`

- **Teaches.** A road is the cheapest path, not the shortest. Put a price on slope and roads wind up valleys and zigzag
  up hillsides; make road that exists cheap to travel and separate roads merge into a network.
- **Hook.** Villages on E6.11's island, joined one road at a time. Each road feels its way along a valley, crosses the
  river once and climbs in zigzags. Tap level ground to found another village and watch its road find the network. The
  HUD reads "steepest stretch 9% · road built 3.1 km".
- **Reveal.** The Lens shows the search: the cost so far spreads from the new village as a ripple of contours, E4.2's
  ripple with hills in it, and the cheapest path is drawn bold when the ripple meets a road.
- **Break it.** Slope is free. Every road is a straight line over whatever is in the way, and "steepest stretch" goes
  from under 10% to a cliff. A second switch, no discount for road already built, gives every pair of villages a road of
  its own and several times the length.
- **Play.** The price of slope; the discount on road already built.
- **Build.** `technique.ts`: a cheapest-path search over the terrain grid, with a heap as `sim`'s A\* has and step costs
  that vary: distance times a price that grows with the grade, a toll on E6.11's river cells, a discount on road cells.
  Sliced over ticks so the ripple can be seen. A road is a ribbon laid on the ground (D25). Tests on counts: the path's
  cost equals a brute-force search's on small grids; with slope priced high no step is over the limit where a way under
  it exists; the same seed and villages give the same roads.
- **Done when.** The steepest stretch of any road at the default price is one a cart could climb, and a new village
  joins the network within a second.

#### E6.13 Keys Before Locks · `basic`

- **Teaches.** A level's order is designed on its graph. A lock goes on a corridor with no way round it, and its key
  goes somewhere the player can already reach, so the level can always be finished.
- **Hook.** E6.5's dungeon with three locked doors and three keys, each pair marked with its own shape. An explorer
  walks in, fetches each key in turn, opens each door and reaches the far room. Tap for another dungeon. The HUD reads
  "can be finished: 1,000 of 1,000 dungeons".
- **Reveal.** The Lens flattens the dungeon to its graph: rooms as points, banded by how many keys it takes to stand in
  them, each lock on its corridor, a dashed line from each key to its lock. The bands nest, and that nesting is the
  order of play.
- **Break it.** Keys anywhere: each key goes to a room by plain hash. Sooner or later one lies behind its own door. The
  explorer stops at a door with nothing left to fetch, the rooms beyond are hatched red, and the headline falls to about
  a third. A second switch puts locks on any corridor of the route: where the dungeon has loops most can be walked
  round, and the explorer does.
- **Play.** Locks, 1 to 3. E6.5's loop chance, which is a design choice here too: more loops, fewer corridors that can
  hold a lock.
- **Build.** `technique.ts`, over `core`'s dungeon: find the corridors whose closing cuts the far room off (bridges),
  lock some of them in order, and put key k among the rooms that key k−1 opened. A solver walks every (room, keys held)
  to prove it. The explorer follows `sim`'s flow field. Tests on counts: a thousand seeds can all be finished at every
  loop chance; each key can be reached before its lock; with keys anywhere a known share cannot.
- **Done when.** The explorer finishes every dungeon the sliders can make, and the break-it switch strands it within a
  few taps of New.
- _Checked first._ A thousand of E6.5's dungeons at its defaults: none stuck with the rule, and 660 stuck with keys
  anywhere (824 with no loops). With locks on any corridors of the route, at least one can be walked round in 806.
  Bridges run short as loops rise: 2.4 of 3 locks find a place on average at the default loop chance, and 1.35 at 0.5
  (D74).

#### E6.14 A Thousand Dungeons · `basic`

- **Teaches.** A generator is tuned by looking at everything it makes, not at one result. Measure every level, look at
  the spread, and test each one: what fails is made again.
- **Hook.** A floor of 1,024 dungeon plans, seeds 1 to 1,024, all drawn at once. Drag E6.5's loop slider and every one
  of them changes together.
- **Reveal.** Sort. The plans slide into a chart that stands in the world: dead ends across, the walk to the farthest
  room up, each plan a tile in its bin. The odd ones are at the edges; tap one and it opens full size, with its seed.
- **Break it.** Test off. The plans that fail the test (the far room too near) stay on the floor, hatched red: "unfit 70
  of 1,024". With the test on, each is made again from the next seed until it passes, and "made again" counts what that
  cost.
- **Play.** E6.5's sliders, which move the whole cloud; how far the far room must be, which moves the line the cloud is
  cut by.
- **Build.** `core`'s generator run 1,024 times, sliced over frames; each plan a square of texels in one data texture,
  drawn as 1,024 instanced quads in one call; the measures read off each plan's graph, with E6.13's solver as one of
  them. Tests on counts: the measures on hand-made layouts; every unfit plan is replaced within a bounded number of
  tries at the default settings; the same settings give the same floor.
- **Done when.** A slider's effect on a thousand levels can be read at a glance, and the floor redraws within a few
  frames of the slider moving.
- _Checked first._ 1,024 of E6.5's dungeons, with their graphs, take 34 ms. At the defaults a dungeon has 0 to 8 dead
  ends (most often 3) and its farthest room is 4 to 12 corridors away (most often 6); 70 have it under 6 away and 20
  have no dead end (D74).

#### E6.15 Torchlight · `basic`

- **Teaches.** Block light is a flood fill: a torch's cell holds 15, and each cell passes one less to its neighbors
  through the air. Placing or removing a light redoes only the cells it can reach.
- **Hook.** E6.8's hill at night. Tap a cave wall to place a torch: light pours along the tunnel, round the corner, and
  fades over fifteen blocks. A lantern rides a loop through the caves with its pool of light moving round it. The HUD
  reads "cells relit 859 of 196,608".
- **Reveal.** The Lens writes each lit floor block's level on it and tints the air by level. Single-step the clock and a
  new torch's light spreads one ring a tick: the flood, seen from inside.
- **Break it.** Relight everything: every change floods the whole hill again. The picture is the same, the counter goes
  to 196,608 and the script strip climbs. A second switch is the bug everyone writes first: take a torch away by
  clearing its own cell, and its glow stays, every lit cell kept alight by its neighbors. "Cells lit by nothing" counts
  them.
- **Play.** Torch brightness, 8 to 15; tap a torch to take it away; the lantern on or off.
- **Build.** A level per cell beside the blocks, and two queues made once. Adding a light floods outward while a
  neighbor is darker than one less. Removing one floods the dark outward through every cell that light had lit, and
  collects the brighter cells at its edge to flood back in from. How the levels reach the pixel is spike SW2. three's
  lights are not the lesson and are not used: the stage's key light is turned down to moonlight and the rest is ours.
  Tests on counts: every lit cell is a source or has a neighbor exactly one brighter; after any sequence of placing and
  removing, the levels equal a flood from nothing, cell for cell; the cleared-cell removal fails that.
- **Done when.** A torch placed or taken costs under a millisecond of script on the reference phone, and the lantern's
  loop never shows on the frame-time strip.
- _Checked first._ In E6.8's default hill a torch at 15 lights a median of 859 cells and at most 2,542 of 196,608; in
  open air it would be 4,089. Taking one of twelve torches away changes 757 cells, and clearing only its own cell leaves
  756 of them lit (D74).

#### E6.16 Bigger Than a Chunk · `basic`

- **Teaches.** Chunks are made alone and in any order, so anything larger than one (a tower, a wall, a viaduct) is
  decided on a coarser grid that every chunk it touches can ask.
- **Hook.** E3.6's world with things built in it: towers, walled keeps, and viaducts that stride across five chunks and
  are whole from whichever side you arrive. The HUD reads "structures cut at a chunk edge 0 of 212".
- **Reveal.** The Observer, E3.3's view from above: the coarse grid of regions, each structure's anchor and the box it
  fills. As a chunk generates, lime, lines flash to the nine regions it asks, and the structures that answer "I reach
  you" light up.
- **Break it.** Build on arrival: a structure is built by the chunk that holds its anchor and by no other. Everything
  stops at a chunk edge, sliced flat: half a tower, a viaduct one chunk long. "Cut 139 of 212."
- **Play.** The largest structure: a longer viaduct needs a wider ring of regions asked, 9 and then 25, and the
  generator slows to match. Travel speed.
- **Build.** `technique.ts`: `anchorOf(seed, region)` hashes a region to a structure, its place, heading, size and a
  seed of its own; `reaching(cx, cz)` lists the structures whose boxes overlap a chunk; each structure is itself a
  function of position, written into whichever chunk asks, and stands on `surfaceHeight` at its anchor, so every chunk
  agrees how high it is. It runs inside E3.6's generator in the worker pool. Tests on counts: for every structure, the
  blocks its chunks wrote add up to the structure made whole, none missing and none twice; no box is larger than the
  ring asked; a chunk is the same bytes whatever was generated before it; build on arrival fails the first.
- **Done when.** No structure is cut at any travel speed, and a chunk costs no more than a tenth over E3.6's to
  generate.

#### E6.17 Only What Changed · `basic`

- **Teaches.** A generated world needs no save file, only the list of what the player changed; the function supplies the
  rest. The price is that the function can never change again.
- **Hook.** E3.6's world with E6.3's dig and place. Tunnel into a hill, build a tower, walk a kilometer and do it again.
  The HUD reads "save 362 bytes". Copy the link and open it somewhere else: all of it is there.
- **Reveal.** The Lens darkens everything the function made and leaves only your blocks lit: placed ones solid, dug ones
  as wire ghosts. A strip along the screen's edge shows the save byte by byte, a few more with every tap.
- **Break it.** Save whole chunks: every chunk you touched is stored entire, 65,536 bytes each. The counter jumps by
  four orders of magnitude and "fits in a link" turns to no. A second switch ships a terrain update, a small change to
  one constant of the generator: your tower hangs in the air and your tunnel is buried. "Edits still where they were
  made" falls from 100%.
- **Play.** Dig and place. Put a block back as it was and the save shrinks, since an edit that equals the function's
  answer is not an edit.
- **Build.** Edits sorted by position and stored as differences in variable-length integers, the block's kind in the low
  bits, carried in the URL beside the seed. E6.3's `applyEdits` lays them over the generator's chunk in the worker.
  Tests on counts: decoding what was encoded gives the same world, block for block; an edit equal to the generated block
  stores nothing; the size follows the number of edits and not how far apart they are.
- **Done when.** A link reproduces, on another device, a world someone built in, and a hundred edits fit in a link short
  enough to send.
- _Checked first._ 120 edits cost 362 bytes as a tunnel and 570 scattered over 400 m, and the same 300 km from the
  start: 3 to 5 bytes an edit, 480 to 760 characters of link (D74).

#### E6.18 Round the Corners · `basic` · stretch

- **Teaches.** A density field holds a surface between its samples. Surface nets put one vertex in every cell the
  surface crosses and slide it to the middle of the crossings, and blocks become slopes.
- **Hook.** E6.8's hill once more, as faceted rock instead of cubes: the same ledges, arch and caves. Drag a thumb
  across it and a tunnel follows. The HUD reads "vertices 41,000, one per crossed cell".
- **Reveal.** A wipe Lens. On its side are the grid's cells that straddle the surface, each with its eight corners
  marked solid or empty (filled and hollow dots) and its one vertex inside.
- **Break it.** Vertices at cell centers: the surface snaps back to stairs, and "worst gap to the true surface" goes
  from about a tenth of a block to half a block.
- **Play.** Dig and fill with a brush that takes or adds density; the threshold.
- **Build.** For each cell with corners on both sides, find the crossing on every edge that has one, by interpolating
  between its two corners, and average them; then a quad for each grid edge that crosses, joining the four cells round
  it. Flat-shaded and colored from the palette. There is no table of 256 cases, which is why this and not marching
  cubes: `technique.ts` fits on its page. The failure mode on show is that sharp corners are rounded off, so a test cube
  comes out a pebble. Tests on counts: a sphere's vertices lie within a tolerance of its radius; every edge of the mesh
  is shared by two triangles; one vertex per crossed cell; centered vertices fail the tolerance.
- **Done when.** A stroke of the thumb is meshed again inside the script budget on the reference phone.

#### E6.19 Small Planet · `basic` · stretch

- **Teaches.** A flat map will not wrap a ball. Build the ball from the six faces of a cube and ask three-dimensional
  noise at each point of its surface: no seam, no pinched pole.
- **Hook.** A small planet turning on the dark stage: continents, seas, ice at the poles, a few towns standing upright
  all the way round. Slide the seed for another.
- **Reveal.** Unfold. The planet opens into a cube and the cube into a cross of six squares; fold it back and the grid
  lines show how each square bulges to fit. The Lens colors each cell by its area.
- **Break it.** Wrap a flat map: one sheet of E6.2's noise rolled up by latitude and longitude. A seam runs from pole to
  pole where the sheet's edges do not match, the poles pinch into stars, and "largest cell to smallest" goes from about
  1.4 to 1 to hundreds to 1.
- **Play.** Seed. Even cells on or off (the cube's grid lines spaced by angle instead of by distance), which shows what
  the first fix leaves behind: about 5 to 1.
- **Build.** A point on a cube face, normalized onto the sphere; `core`'s `fractalNoise3` asked there; six face meshes
  that share their edge vertices; E6.2's colors by height. Tests on counts: vertices along a shared edge are the same
  from both faces, so there are no cracks; each mapping's area ratio is inside its bound; no height differs across the
  seam.
- **Done when.** No seam can be found by eye or with the Lens at any seed.

### Capstone

#### E7.1 The Tour · `full`

One continuous world with streaming, GPU culling, LOD and crowds all running, and a guided flight through it with
commentary. Pause anywhere and pull out the Lens.

- _Build note._ The world is E3.5's tile tree over E3.3's streamer; its people are 10,000 of E4.3's walkers on E4.2's
  flow field over the city's streets, culled on the GPU against the frustum (E2.4), by size and level (E2.6's rule) and
  against the city's own depth (E2.5's test). Every system has its own switch. Eight chapters, each linking to the
  exhibit that taught it; E5.1's exploded frame is one of the instruments. It is the gallery's hero on a `full` device.
  See D59 in [DECISIONS.md](./DECISIONS.md) and "Composition" in its notes.

#### E7.2 Siege · `basic` · optional

A small playable tower-defense slice built from Flow, Crowd and the Conveyor. Its rules live in `sim` and run headless.

- **Teaches.** The path is the weapon: a tower is a wall, a wall re-solves the flow field, and a longer walk past the
  same towers is more time under fire.
- **Hook.** Ten thousand skeletons come through a square of the Conveyor's city in five waves, weaving between the
  towers you tap into place.
- **Reveal.** The Lens shows E4.2's map under the battle, the path from entrance to gate as one line, and each tower's
  reach.
- **Break it.** Towers stop being walls. The crowd walks straight through, the path snaps back to 23 steps, and the game
  that was being won is lost.
- **Build.** Rules in `sim`, tested by playing whole games headless; ground from E4.2, crowd from E4.3, city from E3.3.
  _Built on the `basic` tier (D45)._

### Learning

An experiment, not a decision: three exhibits on one small world, built to find out whether a wing on machine learning
belongs here. The questions, the lessons weighed and their costs are in [LEARNING.md](./LEARNING.md).

#### E8.1 Survival of the Furthest · `basic` · experiment

- **Teaches.** Evolution: copy the drivers who got furthest, change each copy a little, and driving appears.
- **Hook.** Four thousand cars spill off a start line knowing nothing and crash at the first bend. Seconds later their
  descendants are through it.
- **Reveal.** Every color is a family. The crowd starts as confetti and ends as the descendants of a few; the last
  champion's seven rays and its network light up as it drives.
- **Break it.** Best have children: off. Parents are picked blindly. Every child still changes, and nobody learns.
- **Play.** Draw a road with a finger: the drivers stay, fail at bends they never met, and adapt. How much each child
  changes; how many drivers; how fast time runs.
- **Build.** The network, the track and the car in `sim`. Sensing, thinking, driving, judging and breeding are compute
  shaders, a thread a driver; without WebGPU the same rule runs in script for 192 drivers.
- **Done when.** A visitor who has let the first minute play can say why switching off the choosing stops the learning.

#### E8.2 Do As I Do · `basic` · experiment

- **Teaches.** Imitation: a network copies how you drive, and fails where you never showed it what to do.
- **Hook.** You drive a lap. Then you let go, and a hundred copies of you take over.
- **Reveal.** They stay on your line only until something puts them off it. The mistake it makes in practice is tiny,
  and it still crashes.
- **Break it.** Show it slips: off. It only ever saw driving that was going well.
- **Play.** Drive again, badly or well; the copies change as you do.
- **Build.** Backpropagation and Adam in script, checked number for number against PyTorch by `tools/referee`.
- **Done when.** A visitor can say why the copy that made fewer mistakes in practice was the worse driver.

#### E8.3 The Oval Champion · `basic` · experiment

- **Teaches.** Overfitting: full marks on the road it practiced on, and off the road on every new one.
- **Hook.** A crowd masters an oval. Its champion then wrecks on twelve small roads it never saw.
- **Reveal.** Tap a road and watch: it takes every bend one way and drives straight off at the first bend the other way.
- **Break it.** Many roads: off. The score in practice is perfect with it and without it; only the exam can tell.
- **Play.** Draw the one road it practices on. Can it teach everything?
- **Build.** E8.1's drivers and breeding, from `sim`. Every driver drives four roads and is marked on all of them; the
  exam's results are never used.
- **Done when.** A visitor can say why the practice score could not have warned them.

---

## Templates

### Exhibit brief

Written before the build, at the top of the exhibit's `NOTES.md`.

```markdown
# E?.? Title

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
