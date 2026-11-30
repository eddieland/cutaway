# Exhibits

The catalogue of demos, and the rules that make each one both a lesson and a show. Build order is in [ROADMAP.md](./ROADMAP.md).

Object counts and timings below are targets to aim for, not measurements. Calibrate them on the reference phones.

## What makes an exhibit

Every exhibit has the same five beats. If one is missing, it is a tech demo, not an exhibit.

1. **Hook.** The first ten seconds, with no text. Something that looks too heavy for a phone, running smoothly.
2. **Reveal.** One move that reframes what you just saw: freeze and fly out, wipe the Lens across, explode the frame. This is the moment people remember.
3. **Break it.** One switch that turns the technique off. The frame-time strip and a counter show the cost. Nothing explains a technique faster than its absence.
4. **Play.** One or two sliders that change the technique's behaviour, with numbers that follow the finger.
5. **Explain.** At most five captions, twelve words or fewer each, stepped through by the lesson engine.

Rules that keep them good:

- **One idea per exhibit.** If a second idea is needed to make the first one work, it gets its own exhibit earlier in the order.
- **Show the failure modes.** Pop-in, latency, false positives. A technique's weaknesses are part of the lesson, and showing them is what earns trust.
- **A number that would be absurd without the technique.** On screen, always.
- **Phones are first-class, not the only target.** On a phone: one thumb, portrait, nothing that needs hover, readable in daylight. On desktop: mouse and keyboard work, and the extra screen space is used, for example by showing the observer view side by side instead of picture-in-picture. Nothing important is desktop-only.
- **Same world, new lens.** Exhibits share one art kit and one visual language, so the only thing that changes between them is the technique.

## Shared visual language

The Lens, the observer view and debug draw all use these, so a viewer learns them once.

| Meaning                        | Look                                                               |
| ------------------------------ | ------------------------------------------------------------------ |
| Drawn                          | Normal shading; solid green tint under the Lens                    |
| Rejected by the frustum        | Red wireframe ghost                                                |
| Rejected by occlusion          | Orange wireframe ghost                                             |
| Rejected by distance or size   | Violet wireframe ghost                                             |
| Hierarchy node, accepted whole | Green box                                                          |
| Hierarchy node, rejected whole | Red box                                                            |
| Hierarchy node, split further  | Yellow box                                                         |
| LOD level or mip level         | Heat ramp: white is finest, through yellow and orange, to deep red |
| Chunk queued                   | Grey outline                                                       |
| Chunk fetching                 | Blue, pulsing                                                      |
| Chunk decoding                 | Cyan                                                               |
| Chunk uploading                | Yellow                                                             |
| Chunk live                     | No overlay                                                         |
| Chunk evicted                  | Brief magenta flash                                                |
| Chunk failed                   | Red cross                                                          |

Colour is never the only signal. Pair it with line style or pattern (solid, wire, hatched) so the views work for colour-blind viewers and on a phone in sunlight.

## Art direction

- One CC0 low-poly kit for everything.
- Dioramas on a dark stage: a lit island of world, falling off into fog. It looks deliberate, hides the edges, and is cheap to draw.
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
- [ ] It stays inside every budget on both reference phones for five minutes, after a two-minute warm-up.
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
- **Hook.** A small island turns slowly. Drag a finger across it and a circle of wireframe, bounding boxes and labels follows.
- **Reveal.** Tap the observer button. The view pulls back and your own camera is now an object in the scene.
- **Break it.** Draw the island as separate objects instead of one batch; the draw-call counter jumps. A preview of E01.
- **Done when.** Every kit tool works on both phones and state survives a round trip through the URL.

### Culling

#### E01 The Draw Call Tax · `basic`

- **Teaches.** Every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call.
- **Hook.** A forest of 20,000 swaying trees, smooth. The HUD reads "draw calls: 3".
- **Reveal.** A slider labelled "trees per draw call". Slide it from 20,000 toward 1 and a live plot of CPU time against draw calls draws itself as a straight line.
- **Break it.** The far end of that slider. The exhibit caps the worst case so the phone stays responsive.
- **Build.** Instance buffers in `gfx`; a many-meshes path purely for comparison.
- **Done when.** The plot shows the linear cost on both phones.

#### E02 The Frozen Frustum · `basic` · signature exhibit

- **Teaches.** Frustum culling: six plane tests against a bounding volume decide whether an object is submitted at all.
- **Hook.** Walk through a dense town of 50,000 objects at 60 fps. The HUD reads "drawn 3,912 of 50,000".
- **Reveal.** Tap Freeze. Your view lifts away and looks back. A glowing pyramid marks where you were looking; inside it the town is solid, outside it everything is a red ghost. Turn the frozen camera with a second finger and the solid wedge sweeps like a lighthouse beam.
- **Break it.** Culling off. "Drawn 50,000 of 50,000", and the frame-time strip climbs.
- **Play.** Field of view and far-plane sliders. A sphere-or-box toggle flags objects that pass the test but are not really in view, which shows what "conservative" means.
- **Build.** `technique.ts`: plane extraction from the view-projection matrix, sphere and box tests, one tight loop over typed arrays with no allocation. three's own culling is switched off.
- **Done when.** 50,000 tests cost 2 ms or less on the reference phones, and the reveal makes sense with captions hidden.

#### E03 Divide the World · `basic`

- **Teaches.** A spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what exists.
- **Hook.** The same town with 500,000 objects. The HUD reads "tests this frame: 1,800 of 500,000".
- **Reveal.** The Lens shows the hierarchy as boxes: green accepted whole, red rejected whole, yellow split further. Turn the camera and the boxes ripple.
- **Break it.** Brute force. Tests equal 500,000 and the CPU strip spikes.
- **Play.** Uniform grid or bounding-volume hierarchy; leaf size.
- **Build.** Grid and hierarchy in `core`, built in a worker at load; traversal with whole-in and whole-out shortcuts.
- **Done when.** Half a million static objects cull in 1 ms or less.

#### E04 The Sieve · `full`

- **Teaches.** GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes the draw's instance count itself. CPU cost stops depending on how many objects exist.
- **Hook.** A counter: 1,000,000 objects. A phone. 60 fps.
- **Reveal.** A strip along the screen edge shows the instance buffer as pixels, lit where an instance survived. Pan and the pattern flows. Freeze and the observer work here too.
- **Break it.** Switch to the CPU path from E02. A live plot of CPU time against object count shows two lines, one climbing and one flat. Drag the count and watch them part.
- **Build.** The layout in [ARCHITECTURE.md](./ARCHITECTURE.md): storage buffers, cull pass, atomic-counter compaction, indirect arguments. Depends on spike S4.
- **Done when.** CPU time per frame stays flat from 10,000 objects to the maximum.

#### E05 Hide and Seek · `full`

- **Teaches.** Occlusion culling: objects inside the frustum but behind something else need not be drawn. A pyramid of depth images makes the test cheap. It is also one frame out of date, and that has consequences.
- **Hook.** A city of tall blocks. "In view 180,000. Drawn 9,400."
- **Reveal.** The Lens sees through walls: hidden objects appear as orange ghosts. A floating panel shows the levels of the depth pyramid.
- **Break it.** Occlusion off, and "drawn" equals "in view". A second switch: whip the camera sideways with the simple one-phase test and objects pop in a frame late; enable the two-phase test and the pops stop.
- **Build.** Depth pyramid by compute; project a bounding sphere to a screen rectangle, pick a level, compare. For contrast, three's built-in per-object occlusion queries on a few large objects, and why that approach does not scale. Depends on spike S5.
- **Done when.** The drawn count tracks what is really visible, and the latency artefact can be shown and fixed on demand.

#### E06 Far Enough · `basic`

- **Teaches.** Level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and cross-fading hide the switch.
- **Hook.** Fly from a statue's face to a kilometre back. The triangle counter falls from millions to thousands and the picture does not change.
- **Reveal.** A wipe Lens: normal on one side, a heat ramp of LOD levels on the other.
- **Break it.** Three switches. LOD off: the triangle count explodes. Hysteresis off: flicker at each boundary. Cross-fade off: visible pops.
- **Play.** Allowed error in pixels.
- **Build.** A simplified LOD chain baked offline; selection by projected error; dithered cross-fade. Stretch: a flat impostor for the furthest level.
- **Done when.** At the default error the switch cannot be seen without the Lens.

#### E07 Meshlets · `full` · stretch

- **Teaches.** Cut one huge mesh into small clusters and cull each on its own, by frustum and by which way it faces. The idea underneath modern virtual-geometry systems.
- **Hook.** One enormous, detailed model with every cluster a different colour. Clusters facing away vanish as it turns.
- **Build.** Clusters made at bake time with the meshopt clusterizer that ships in three's addons; bounds and a normal cone per cluster; compute cull; indirect draws.

### Streaming

#### E10 First Frame · `basic`

- **Teaches.** Startup is the first streaming problem. What has to arrive before the first pixel, and in what order?
- **Hook.** A "replay at 3G" button. The scene assembles in stages: grey blocks, then shapes, then colour, then light.
- **Reveal.** The loading dock. Each arriving file is a crate on a conveyor, sized by its bytes and stamped with its arrival time. A waterfall chart you can walk around.
- **Break it.** "One big bundle": a blank screen until everything has arrived. Two time-to-first-frame numbers, side by side.
- **Build.** A manifest with priorities; placeholders that swap for final content; the simulated transport; the exhibit's own code split into stages.
- **Done when.** First frame is inside budget at simulated 4G and the staged load is identical for a given seed.

#### E11 Sharpen on Approach · `basic`

- **Teaches.** Texture streaming: load small mip levels first, fetch sharper ones only for surfaces that are large on screen, and stay inside a memory budget.
- **Hook.** A long wall of huge images. Everything starts soft and sharpens as you approach. A memory bar never crosses its line.
- **Reveal.** The Lens tints by mip level. Drag the memory budget down and distant textures soften to make room.
- **Break it.** Load everything at full resolution. The bar goes through the budget; the exhibit shows a simulated out-of-memory instead of letting the tab die.
- **Build.** Read a KTX2 file's level index, fetch levels by HTTP range, transcode with Basis; wanted level from screen coverage; an LRU over levels. Depends on spike S6. Needs large CC0 textures, because a low-poly palette texture cannot show any of this.
- **Done when.** Texture memory holds under the budget during a full walk of the wall.

#### E12 The Conveyor · `basic` · signature exhibit

- **Teaches.** World streaming: load what you are about to need, keep what you might return to, drop the rest. And the scheduling rules that make it feel seamless.
- **Hook.** Travel in any direction for as long as you like. No loading screen, ever.
- **Reveal.** The observer view from above. Chunks are coloured by lifecycle state, two rings mark the load and keep radii, and the priority queue scrolls in the HUD. Then the fog toggle: switch fog off and see the pop-in it had been hiding at the edge.
- **Break it.** Three switches. No hysteresis: chunks at the boundary load and unload over and over. No heading priority: holes open ahead of you at speed. No concurrency cap: everything arrives late.
- **Play.** Travel speed, bandwidth, latency, memory budget.
- **Build.** All of `stream`, plus the chunker in `tools/bake`.
- **Done when.** Five minutes of travel at simulated 4G with no frame over budget and no visible hole at default settings.
- _Build note._ The third break-it switch behaves as described only on a link thin enough to be bandwidth-bound. See D18 in [DECISIONS.md](./DECISIONS.md), which proposes a rewording.

#### E13 Hitch Hunter · `basic`

- **Teaches.** The enemy of streaming is the single slow frame. Where hitches come from (decoding on the main thread, uploading too much at once, compiling a pipeline on first use) and the budget discipline that removes them.
- **Hook.** The Conveyor world with a seismograph strip. Every hitch plants a red flag in the world where it happened.
- **Reveal.** Tap a flag. That frame replays as a stacked bar: decode, upload, compile, everything else.
- **Break it.** Three switches for the three causes: decode on the main thread, upload whole chunks at once, skip warm-up.
- **Build.** The frame-budget meter, sliced uploads, pipeline warm-up with `compileAsync`, worker decode.
- **Done when.** With all three protections on there are no flags in five minutes, and each switch reliably brings them back.
- _Build note._ A flag stands at the chunk whose arrival cost the frame, not where the camera was: that is where you will see it. Decode is heavy enough to demonstrate only because the worker also bakes ambient occlusion (D20).

#### E14 Horizon · `basic`

- **Teaches.** Hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as you approach. The idea behind planet-scale map and city viewers.
- **Hook.** Stand on a peak and see the whole world to the horizon.
- **Reveal.** The observer shows the tree of tiles, each labelled with its screen-space error, splitting and merging as you move.
- **Break it.** No stand-ins. Choose between a short view distance and a dead frame rate.
- **Build.** The bake merges and simplifies per tree node; the runtime refines by error; loading goes through E12's scheduler.

#### E15 Infinite · `basic` · side quest

- **Teaches.** Streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker instead of downloaded, through the same scheduler.

#### E16 Second Visit · `basic` · side quest

- **Teaches.** Caching. With cache storage and a service worker the second load is instant and works offline. Cache hits arrive as a green flash.

### Scale

#### E20 Swarm · `full`

- **Teaches.** Compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and the draw reads it without the CPU touching it.
- **Hook.** Half a million particles follow your finger.
- **Reveal.** The Lens colours by velocity. A panel shows the raw buffer as an image. Single-step time to watch one update.
- **Break it.** Update the same particles in script and upload them each frame. The count the phone can sustain collapses.
- **Build.** `instancedArray` buffers, a `Fn(...).compute()` pass, touch position as a uniform.

#### E21 Flow · `full`

- **Teaches.** Flow-field pathfinding: solve the path problem once for the map, not once per agent.
- **Hook.** 50,000 agents pour toward a goal. Tap to drop a wall and the crowd parts around it.
- **Reveal.** The Lens shows the distance field as a heat map with arrows. When a wall lands the re-solve spreads as a ripple.
- **Break it.** A path search per agent, for only a few hundred agents. The frame dies.
- **Build.** Grid, field solve and agent step in `sim`, tested headless over thousands of ticks; agents advance in a compute pass.

#### E22 Crowd · `full`

- **Teaches.** Animating thousands of characters: bake the skeleton's poses into a texture and let each instance read its own frame.
- **Hook.** 10,000 characters, each on its own animation and timing.
- **Reveal.** A panel shows the animation texture. Tap a character to highlight its row and current column.
- **Break it.** Ordinary skinned meshes. A few hundred use up the budget.
- **Build.** Bake the pack's clips to a texture; the vertex stage samples it; clip and time per instance.

#### E23 Neighbours · `full` · stretch

- **Teaches.** A spatial hash built on the GPU, so each agent can find and avoid the ones near it.

### The frame

#### E30 Where the Milliseconds Go · `full` preferred

- **Teaches.** A frame is a sequence of passes, each with a cost, and the GPU can time them.
- **Hook.** Tap "explode". The frame separates into floating layers, one per pass, each labelled with its milliseconds.
- **Reveal.** Toggle shadows or post-processing and watch a layer vanish and the total fall.
- **Build.** Timestamp queries per pass where the device supports them; CPU timings elsewhere, labelled as such.

#### E31 Many Lights · `full` · stretch

- **Teaches.** Clustered lighting: sort lights into a 3D grid so each pixel considers only the few near it. The Lens shows the grid as a heat map of lights per cell.
- **Note.** three ships a clustered-lighting addon. This is the one exhibit where studying and instrumenting the existing implementation is acceptable instead of rewriting it. Say so in the notes.

#### E32 Fewer Pixels · `basic`

- **Teaches.** Dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more than desktops: heat.
- **Hook.** A heavy scene, and a graph of resolution breathing in and out to hold 60 fps.
- **Reveal.** A wipe Lens with native resolution on one side and scaled on the other.
- **Break it.** Lock the resolution at native and raise the load slider.

### Capstone

#### E40 The Tour · `full`

One continuous world with streaming, GPU culling, LOD and crowds all running, and a guided flight through it with commentary. Pause anywhere and pull out the Lens.

#### E41 Siege · `full` · optional

A small playable tower-defence slice built from Flow, Crowd and the Conveyor. Its rules live in `sim` and run headless.

---

## Templates

### Exhibit brief

Written before the build, at the top of the exhibit's `NOTES.md`.

```markdown
# E?? Title

Teaches: one sentence.
Needs: basic | full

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
