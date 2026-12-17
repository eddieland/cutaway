# E5.2 Many Lights

Teaches: clustered lighting. Sort the lights into a 3D grid of cells over the view, and each pixel considers only the
few lights in its own cell instead of every light in the scene. Needs: full

**This exhibit explains an existing implementation; it does not replace it.** Everywhere else in Cutaway three is the
canvas and the technique is ours (AGENTS.md, rule 4). Here, as the catalog allows, the technique is three's own
clustered lighting addon (`ClusteredLighting` and `ClusteredLightsNode` in r187's `examples/jsm`), studied and
instrumented: the exhibit reads the addon's cell lists back to count them, draws its grid, and shows the count per cell
as a heat map. `technique.ts` re-derives the addon's cell assignment headless, so the rule can be read and tested, and
the exhibit checks its counts against the addon's.

## Beats

- Hook: a town at night with hundreds of small colored lights drifting through its streets, every one of them lighting
  the ground and walls around it. The headline: lights each pixel considered, a handful, against the hundreds in the
  scene.
- Reveal: the Lens. Under it every pixel is colored by how many lights its cell holds, the heat ramp from cold to white,
  so the grid of screen tiles shows, and so do the depth slices where a light's sphere ends. Freeze, and the observer
  sees the frozen camera's frustum cut into its exponential depth slices with each light's reach drawn as a sphere.
- Break it: "Clustering" off. The grid becomes one cell: every pixel loops over every light in view. Same picture, and
  the heat map turns uniformly hot; on a phone the GPU time is the lesson.
- Play: tile size (16, 32 or 64 pixels) and depth slices (4 to 32). Fewer, bigger cells hold more lights each; the
  addon's cap of 64 lights a cell starts to drop lights, which shows as dark patches and a counter.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

What three does, read from `node_modules/three/examples/jsm/tsl/lighting/ClusteredLightsNode.js`: the view frustum is
cut into tiles of `tileSize` pixels across and `zSlices` slices in depth, spaced exponentially between near and far. A
compute pass, every render, tests each light's bounding sphere (its cut-off distance) against each cell and writes the
cell's list of light numbers, up to `maxLightsPerCluster`. A fragment finds its cell from its screen tile and its
view-space depth, and loops over that cell's list only.

`technique.ts` is that rule on the CPU: which slice a depth falls in, the cells a sphere touches, and the count per
cell. Tested on counts. The exhibit reads the addon's own lists back a few times a second and reports what they hold.

What three feature is switched off: nothing; that is the point of this one. The break-it switch swaps in the same addon
configured as a single cell.

## Targets

- Headline: about 3 to 10 lights considered per pixel, of 256 in the scene.
- Budgets at risk: GPU time on a phone (the per-fragment light loop is the cost, and the break-it state is meant to be
  slow), and the cluster compute pass every frame. Draw calls stay low: a few instanced draws.

## Spikes

None: the addon runs on WebGPU and on WebGL 2 in r187. Whether its compute pass is cheap on a phone is a measurement for
the device pass.

## Prediction (before building)

## Measurements

| Device                                                    | Headline number                           | CPU ms | GPU ms                 | Notes                                                                                                                                                                                                                        |
| --------------------------------------------------------- | ----------------------------------------- | ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headless Chromium, software WebGPU, off screen, 960 x 540 | 6 lights in a lit cell, of 256            |        | scene 311 (software)   | 12,240 cells, 1,401 lit, fullest 20; addon and technique.ts agree                                                                                                                                                            |
| The same, one cell (break it)                             | 256 lights in the cell                    |        | scene 4,924 (software) | Sixteen times the clustered frame, on a software renderer                                                                                                                                                                    |
| iPhone                                                    | 6 of 256 lights in a lit cell, on average | 2.0    | 6.5                    | Device pass 2026-12-04, webgpu, shot `hook`. Frame p50 17.0, p95 20.0, max 31.0 ms; 1 long of 601. Pixel ratio 2.00. most 18, cells 32,256, occupied 2,587, atCap 0, lightsOn 256, disagree 0, drawCalls 4, triangles 44,035 |
| iPhone                                                    | 6 of 256 lights in a lit cell, on average | 3.0    | 5.7                    | Device pass 2026-12-17, webgpu, shot `hook`. Frame p50 17.0, p95 20.0, max 28.0 ms; 2 long of 602. Pixel ratio 2.00. most 18, cells 32,928, occupied 2,602, atCap 0, lightsOn 256, disagree 0, drawCalls 4, triangles 44,035 |

## What surprised me

## Explanation, in my own words

## Build notes

- **The addon is used as it ships**, with its private fields read in one place (`src/addon.ts`) through type guards. The
  lists are read back every sixth frame and counted; in a capture the count is checked against `technique.ts` for the
  culling camera, a few times, and agrees to the light in every shot that checks it.
- **Lambert, not standard.** Three's physical lighting model makes a shared 16 by 16 lookup texture the first time a
  standard material is built, and never frees it; the leak check counted it. A town at night needs no highlights, and
  Lambert is cheaper per light on a phone.
- **Every lights node the addon makes is freed.** It makes one for each scene drawn while it is the renderer's lighting,
  including kit's present pass off screen; each holds two textures.
- **The cap shows.** Tiles of 64 pixels, four slices and 512 lights: 70 cells reach the addon's cap of 64, and the
  lights past it are dropped there.
- **Break it is slow even here.** One cell made the software renderer's frame sixteen times longer. On a phone the GPU
  time is the measurement that matters.

## For the device pass

Only a phone can confirm: the GPU time of the scene with clustering and with one cell (the lesson's number); the addon's
compute pass's own cost; 60 fps with 256 lights after a two-minute warm-up; the heat map readable in daylight; Freeze
and the sliders with one thumb.

## Device quirks found

None recorded yet. Measured once on a phone, untouched, by the device pass on the WebGPU backend (iPhone, 2026-12-04);
the device checklist is still open.
