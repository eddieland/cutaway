# Architecture

The stable shapes of the project: how the workspace is divided, which way dependencies point, what happens in a frame,
and what an exhibit is. Details that will change with each exhibit live in [EXHIBITS.md](./EXHIBITS.md); the reasons
behind the choices live in [DECISIONS.md](./DECISIONS.md).

## One picture

```text
              apps/lab               boot, exhibit registry, static files
                 │
             exhibits/*              one technique each, loaded on demand
                 │
            packages/kit             the API an exhibit is written against
            ┌────┴─────┐
    packages/gfx   packages/shell
    three, GPU     DOM, input, HUD
            └────┬─────┘
    packages/sim   packages/stream   headless logic
            └────┬─────┘
            packages/core            headless foundation
```

Dependencies point downward only. The linter enforces it (see the `overrides` in `.oxlintrc.json`).

## Workspace layout

```text
cutaway/
├─ README.md
├─ AGENTS.md
├─ package.json  tsconfig.json  .oxlintrc.json  .oxfmtrc.json  .editorconfig  .npmrc
├─ docs/
├─ apps/
│  └─ lab/                 Vite app: index.html, entry, registry, public/
├─ packages/
│  ├─ core/                headless foundation
│  ├─ gfx/                 everything that touches three
│  ├─ shell/               everything that touches the DOM
│  ├─ kit/                 exhibit-facing API
│  ├─ stream/              streaming logic
│  └─ sim/                 simulations: flow fields, agents, game rules
├─ exhibits/
│  ├─ hello-xray/                                 one folder per exhibit, named by its id; the number is in the catalog
│  ├─ draw-call-tax/, frozen-frustum/, ...        culling and detail; the-sieve culls on the GPU
│  ├─ first-frame/, the-conveyor/, ...            streaming; sharpen-on-approach streams textures
│  ├─ swarm/, flow/, crowd/, ...                  scale; swarm is the first compute exhibit
│  ├─ where-the-milliseconds-go/, one-ray/, ...   the frame
│  ├─ seed/, rooms/, small-planet/, ...           the Worlds wing
│  └─ the-tour/, siege/                           the capstone and the playable slice
├─ tools/
│  ├─ capture/             Playwright harness: shots, counters, leak check; the device pass, checked headless
│  ├─ bake/                asset pipeline CLI: the kit and its LOD chains, the crowd, the chunked world, its tile tree
│  ├─ journeys/            simulated journeys through the streamer, as tables
│  └─ spike-s3/            the payload-format benchmark (decision D20)
├─ assets/                 CC0 source assets, committed
└─ assets-src/             anything not redistributable, git-ignored
```

Create a package when its first real code arrives, not before.

## Packages

| Package      | Runs in          | May import           | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------ | ---------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core`       | Node and browser | nothing              | Plane and bounds math, a uniform grid and a bounding-volume hierarchy, LOD selection by projected error, the tile tree's shape and the walk down it, the resolution governor, the voxel world and its greedy mesher, ring buffer, fixed-step clock, seeded RNG, position hash and value noise in two and three dimensions, signals, URL-state codec, frame-budget meter, lesson engine, town scatter, the streamed world's generator, the dungeon generator and its mesh, a wave function collapse solver, the baked binary formats (the crowd's among them), the palette and the kit's swatch table, frame-time statistics and the device pass's report, the pass ledger and the exploded frame's layout, spherical harmonics, the light-probe grid and its blend, a ray tracer over boxes and the probe gather the bake and E5.4 share |
| `sim`        | Node and browser | `core`               | Deterministic simulations: a grid, a flow-field solver that can be sliced over ticks, an agent step, an A\* search for comparison, the rules of E7.2 Siege, and the Learning wing's network, road, car and breeding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `stream`     | Node and browser | `core`               | Request scheduler, priorities, budgets, chunk lifecycle, caches, transports (real, simulated and generated), worker pool, hitch log, the texture streamer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `gfx`        | Browser          | headless pkgs, three | Renderer bootstrap, capability tier, cameras, instance buffers, LOD instances, the dungeon view, chunk meshes, the scaled frame for comparing resolutions, crowd instances that read a baked pose table, the flow field drawn as ground, streamed textures and their decode workers, debug draw, the Lens, timers, the device's facts and the GPU probes, the GPU culler (with a routed mode: frustum, size and level, occlusion), the per-pass timer, the light-probe grid as textures and its per-pixel blend, the Learning wing's land, cars, network panel and driving kernel, and the off-screen output for captures                                                                                                                                                                                                                |
| `shell`      | Browser          | `core`               | Input (touch, mouse, keyboard), HUD, control panel, captions, lesson engine, gallery, device bridge, the device pass's screens, the per-pass breakdown and the tour's chapter card                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `kit`        | Browser          | all packages, three  | `defineExhibit`, the exhibit context, the frame loop, lifecycle and leak checks, shot mode, the catalog, the wiring between `gfx` and `shell`, the streamed world's wiring (`createWorldStream`, `Traveler`, the tile tree's `buildHorizonWorld`) and its observer overlay                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `exhibits/*` | Browser          | `kit`, any package   | One scene, one technique, one lesson                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `apps/lab`   | Browser          | everything           | Boot, the registry of lazy imports, static assets, the device pass (`/?pass`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Why these lines:

- **Headless below, browser above.** Anything that can be expressed without a GPU or a DOM goes in `core`, `sim` or
  `stream`, where it runs under `node --test` in milliseconds. This is the single most useful property for agent-driven
  work: an agent can prove a scheduler or a culling test correct without opening a browser.
- **`gfx` and `shell` do not know each other.** The GPU layer never touches the DOM beyond its canvas, and the DOM layer
  never reaches into the scene. They exchange plain data (a pointer intent, a set of counters, a screen position for a
  label) through interfaces defined in `core`. `kit` does the wiring.
- **Exhibits depend on `kit`, not on the app.** An exhibit can be mounted by the gallery, by a capture test, or alone on
  a page.

## The frame

```text
input events ──► intents                      shell turns touch, mouse and keys into plain data
                    │
fixed step × N ──► exhibit.update(dt)         simulation and camera rigs, dt = 1/60 s
                    │
                 stream.tick(budget)          start and cancel requests, accept decoded
                    │                         chunks, upload a time-sliced share
                 cull                         CPU list or compute pass, seen from the
                    │                         culling camera
                 render                       seen from the view camera
                    │
                 hud.sample()                 counters and frame times
```

Two ideas in this loop are deliberate.

**Two cameras.** The _culling camera_ decides what gets submitted. The _view camera_ decides where you look from. In
normal play they are the same. "Freeze" detaches them: the culling camera stays put while the view flies away, and you
can see exactly which wedge of the world is being drawn. Most of the X-ray views fall out of this one split, so it is a
first-class part of `gfx`, not a per-exhibit trick.

**Fixed-step time.** Simulation advances in fixed 60 Hz steps from an accumulator; rendering happens once per display
frame. The clock can pause, run at quarter speed, or advance one step. Random numbers come from a seeded generator.
Together these make every run repeatable.

## What an exhibit is

The contract, as Phase 1 settled it. The source of truth is `packages/kit/src/types.ts`.

```ts
export interface ExhibitModule {
  readonly meta: ExhibitMeta; // from the catalog, which mirrors EXHIBITS.md
  readonly shots?: Record<string, { query: string; frames: number }>; // capture presets
  readonly lensDefault?: "off" | "circle" | "wipe" | "full";
  mount(ctx: ExhibitContext): ExhibitInstance | Promise<ExhibitInstance>;
}

export interface ExhibitContext {
  readonly gfx: ExhibitGfx; // renderer, scene, cameras (view, cull, freeze), stage uniforms,
  //                           three debug draws (all views, Lens only, observer only), art kit
  readonly hud: Hud; // headline number, named counters, frame strip
  readonly panel: Panel; // sliders, toggles, choices; each bound to a URL parameter
  readonly lesson: Lesson; // ordered steps: caption, camera cue, gate
  readonly clock: FixedClock; // fixed step, pause, slow motion
  readonly rng: Rng; // seeded
  readonly signal: AbortSignal; // aborted on unmount
  readonly intents: Intents; // this frame's input as plain data
  readonly lens: LensState; // mode, radius, position
  readonly params: ParamStore; // URL state
  readonly assetsUrl: string; // where baked files are served from
  readonly widgets: { seismograph(...), barCard(...) }; // extra instruments above the captions
  readonly mode: "exhibit" | "hero" | "shot";
  useStick(): void;
  bindPose(id, length, get, set): void; // keep a camera pose in the URL
}

export interface ExhibitInstance {
  update(dtS: number): void; // one fixed simulation step
  frame?(dtS: number): void; // once per display frame: cameras, cull, X-ray
  shotReady?(): boolean; // a capture waits for this: content that arrives asynchronously
  dispose(): void;
}
```

`gfx.lastFrame` reports what the previous frame cost (frame, main thread, render call): measurements for X-ray views,
never something to schedule from. `gfx.heightPx` is the canvas's height in CSS pixels, which is what an error "in
pixels" is measured against (D36). `gfx.resolution` holds the resolution governor that runs under every exhibit; E5.3
reads it, moves its floor, and asks for the Lens to compare resolutions (D39).

Three things changed from the first sketch. `frame()` was added because cameras and culling have to keep running while
the simulation is paused or single-stepped. `mode` exists because the gallery's hero is an exhibit mounted without
chrome and asked to play itself, and because a capture needs a perfect clock. And an exhibit's `meta` comes from the
catalog in `kit`, which a test compares against EXHIBITS.md.

An exhibit folder:

```text
exhibits/frozen-frustum/
├─ package.json
├─ NOTES.md              prediction, measurements, explanation (see ROADMAP)
└─ src/
   ├─ index.ts           meta + mount
   ├─ technique.ts       the algorithm being taught, written to be read
   ├─ scene.ts           world setup
   ├─ xray.ts            what the Lens and observer show
   ├─ lesson.ts          the guided steps
   └─ *.tsl.ts           shader graphs, if any
```

`technique.ts` is the page you would print. It holds the idea the exhibit teaches, in as few lines as honesty allows,
with comments that explain why. If the technique is reusable it later moves into a package and the exhibit imports it.

Lifecycle rule: after `dispose()`, the renderer's resource counters must return to what they were before `mount()`.
`kit` checks this in development and logs a warning that names the exhibit.

## The X-ray kit

Shared tools that turn a demo into a lesson. Every exhibit gets them from the context.

| Tool             | What it does                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lens             | A region of the screen where materials show their diagnostic output: a circle under a finger, a draggable wipe line, or the whole screen. One shared uniform and a `mix` at the end of each material; no second render of the scene |
| Observer camera  | A second viewpoint that watches the player's camera from outside. While frozen the observer is the main view and the culling camera's own view is an inset: small on a phone, about 40% of the width on a wide screen               |
| Freeze           | Detaches the culling camera from the view camera                                                                                                                                                                                    |
| Debug draw       | Immediate-mode lines, boxes, spheres, frusta and labels. Three batches, one draw each: seen everywhere, seen only inside the Lens, seen only by the observer. Labels are drawn by the DOM layer (D14)                               |
| HUD              | Frame-time strip (CPU always, GPU where timestamp queries exist), named counters, and a tap on the strip for the frame by pass                                                                                                      |
| Time controls    | Pause, quarter speed, single step                                                                                                                                                                                                   |
| Network controls | Simulated bandwidth, latency and failure for streaming exhibits                                                                                                                                                                     |
| Break-it switch  | Turns the taught technique off so its cost becomes visible                                                                                                                                                                          |

The color language is shared so that a learner carries it from one exhibit to the next. It is defined in
[EXHIBITS.md](./EXHIBITS.md).

## Determinism and URL state

Every panel control, the seed, the lesson step and the camera pose serialize into the URL. Opening a link reproduces the
exact state. This one mechanism does three jobs:

- A viewer shares precisely what they are looking at.
- A capture test is a URL plus a frame count.
- A bug report from a phone is a link an agent can open.

## Drawing many objects

From E1.1 onward, objects are drawn through a _slot list_ (D12):

```text
instance texture         position, scale and yaw per instance, uploaded once
slot texture             a list of instance indices, rewritten when visibility changes
one draw per model       instance N of the draw looks up slot N, then that instance's data
```

Culling on the CPU means writing a shorter list. The GPU-driven path below replaces the writer with a compute pass and
keeps the rest. The Lens wire overlay and the red reject ghosts are further draws over the same two textures.

Level of detail is the same list again (D36). Each level of each model is a draw of its own, and choosing a level for an
object is writing its number into that draw's stretch of the list. While an object fades from one level to another it is
in both stretches, and the top byte of each entry says which share of a dither pattern that entry may shade.

## Detail

Two ways to spend fewer triangles on what is far away, and they meet in the middle.

```text
per object      LOD chain       level 0 .. level n, then its box, then nothing     E2.6
per region      tile tree       chunk -> recipe stand-ins -> mesh stand-ins        E3.5
```

Both use one rule: project an error in meters to pixels (`error / distance * pixels per radian`) and draw the coarsest
thing whose error is allowed. `core/lod.ts` is the rule for objects; `core/tile-select.ts` is the walk down the tree.

- **Chains** are baked per kit model with the meshopt simplifier (D35). Their errors are in `kit.json`.
- **The tree** is a quadtree over the streamed world: six levels, tiles of 24 m to 768 m, error doubling with size
  (`core/hlod.ts`, D38). Near levels are recipes that reuse the chains; far levels are meshes of blocks.
- **Loading** is one `ChunkStreamer` per level, each a grid with its own tile size and load radius, sharing a network
  and a worker pool. A tile is split only when all four children are live, so the parent covers for late arrivals.
- **Wiring** is `kit/horizon-world.ts`: `buildHorizonWorld` builds the streamers, the tile workers and the meshes, and
  its `refine` runs the frame (load radii, budget shares, ticks, the walk, what is shown). E3.5 teaches it; E7.1 reuses
  it.

## Crowds

Many things that move, and many that are animated, are the slot list's idea once more: one draw, and a texture the
vertex stage reads by instance number.

```text
agents (E4.2)       float texture, a texel per agent: position, velocity        written by script each frame
characters (E4.3)   float texture, two texels each: place, and (clip, phase,    written when a character changes
                   rate); a pose table, half floats: a row per frame of        baked, never written
                   animation, three texels per bone
```

- **Where to go** is a flow field (`sim/flow-field.ts`): a flood outwards from the goal gives every cell a distance and
  a direction, and an agent reads the cell it stands in. A solve can be sliced over ticks; agents use the finished field
  until the new one is whole. The agent step is in script for now (D42).
- **How to look** is a baked pose table (`core/crowd.ts`, D44). The bake walks the skeleton for every frame of every
  clip; at run time the vertex stage turns the clock into a row and reads two bones' matrices from it. No skeleton
  exists at run time.
- **A game** is rules over the same grid (`sim/siege.ts`, D45), stepped with no clock but the fixed one, so a whole game
  plays headless in under a second.

## Passes and the capstone

**The frame by pass** (D57). three writes a timestamp pair around every render and compute pass it encodes. Kit labels
its own renders and an exhibit labels its own (`ctx.gfx.passes.begin(label)` / `end()`); `gfx/pass-timer.ts` notes which
of three's pass ids fall under each label and reads their milliseconds once three resolves them; the ledger in `core`
settles a frame once all its passes have answered. Where there are no timestamp queries, the same labels are timed on
the CPU and say so.

```text
exhibit.frame        begin('shadow') ... end()   begin('cull') ... end()      labels its own passes
kit render           begin(view.passLabel) ... end()                          "scene" unless the exhibit says
kit, after render    passes.endFrame()                                        resolve three's pools, settle the ledger
HUD, capture, pass   ledger.rows(), ledger.summary()                          a breakdown, a log line, p50 and p95
```

**The capstone** (E7.1, D59) composes the earlier systems in one frame, in this order: stream and refine the city (E3.3,
E3.5), step the walkers (E4.2) and hand them to the GPU, draw the city into the capstone's own target, build a depth
pyramid from it (E2.5), cull the walkers on the GPU against the frustum, by size and level, and against the pyramid
(E2.4, E2.6, E2.5), then draw the survivors in three indirect draws over the city (E4.3). Kit's render shows the target.

## Capability tiers

| Tier    | Means                                                  | Unlocks                                          |
| ------- | ------------------------------------------------------ | ------------------------------------------------ |
| `full`  | WebGPU with core features                              | Compute shaders, storage buffers, indirect draws |
| `basic` | WebGPU compatibility mode, or three's WebGL 2 fallback | Everything CPU-driven; no compute                |

The tier is detected once, after `await renderer.init()`. An exhibit declares what it `needs`. On a `basic` device a
`full` exhibit shows a card that says what is missing instead of failing. A device with neither WebGPU nor WebGL 2 is a
third outcome, `none`: the gallery still loads, with a static hero and every card marked.

## The GPU-driven path

The data layout used from "The Sieve" onward:

```text
instance buffer          transform and bounding sphere per instance
      │  compute pass: test against the culling camera's planes (later: Hi-Z)
visible-index buffer     survivors, appended through an atomic counter
      │
indirect-args buffer     instance count, written by the same compute pass
      │
one indirect draw        the vertex stage looks up its transform through the index
```

As built (`gfx/gpu-cull.ts`, D53): spheres and transforms are two storage buffers; the atomic counter _is_ each kind's
instance count in the arguments buffer, zeroed by a one-thread pass before the cull; instance i is of kind `i mod K`;
one indirect draw per kind. three r187 leaves indirect draws out of `renderer.info`, so exhibits count them.

Everything this needs is present in three r187 and was confirmed in the installed package: `instancedArray` storage
buffers, `Fn(...).compute()`, `atomicAdd`, `IndirectStorageBufferAttribute` with `geometry.setIndirect()`. All of it
works on the WebGPU backend only. For anything the renderer will not do, `renderer.backend.device` is the raw
`GPUDevice`.

## Streaming

The lifecycle of a chunk:

```text
absent ─► queued ─► fetching ─► decoding ─► uploading ─► live ─► evicted ─► absent
                        └──────── failed, retry with backoff ────────┘
```

- **Policy.** One number per chunk, its _effective distance_: plain distance, shortened ahead of the direction of travel
  and lengthened behind. A chunk whose effective distance is inside the load radius is requested, nearest first. A chunk
  within the keep radius (a plain circle, on purpose) may stay. Anything else is dropped and its request aborted.
  `packages/stream/src/policy.ts` is the page to read.
- **Streamer.** One `tick` per display frame, six steps in a fixed order: accept what finished, score, drop, fit the
  memory budget, start requests up to the concurrency cap, upload. Promises deliver results but decide nothing: a
  finished fetch or decode leaves a note that the next tick reads, so a run is repeatable.
- **Transport.** One small interface, `fetch(url, range, signal)`, with two implementations: the real network, and a
  simulated one with seeded latency, shared bandwidth and failures. In the browser the simulated one wraps the real one.
  It advances on the fixed simulation clock, so pausing the exhibit pauses the network. Tests and the in-world sliders
  use the same simulated transport.
- **Payload.** A chunk file is a recipe: which kit models stand where, 8 bytes each (D20). The manifest lists every
  chunk's size on the wire and once decoded, so the streamer plans memory before anything arrives.
- **Decode.** Off the main thread, in a small pool of workers with a typed message protocol. The pool itself
  (`WorkerPool`) does not know what a job is; E6.3 uses the same one to mesh voxel chunks (D27). A worker expands the
  recipe against the kit's mesh table and bakes ambient occlusion (D23). Results return as transferable buffers.
  `SharedArrayBuffer` is not used (see D11).
- **Upload.** A decoded chunk is one or more parts. Each is uploaded by a forced, timed draw (D24), nearest chunk first,
  until the frame's millisecond budget is spent. At least one part always goes through.
- **Generated worlds.** A transport may be a generator (`generator.ts`): its `fetch` makes the chunk instead of
  downloading it, and the streamer counts its bytes apart. Nothing else changes, which is E3.6's lesson. The concurrency
  cap is then the number of generator workers, and every chunk is charged the same estimate against the memory budget,
  since its size is not known before it is made (D29).
- **Memory.** A byte-accounted LRU with a budget the viewer can drag. The budget counts chunks that are on their way as
  well as those that have arrived, and a chunk may only push out one that is further away than itself.
- **Textures.** `textures.ts` streams mip levels of KTX2 files the same way, by HTTP range (D46, D47): the index, then
  the tail of small levels, then one level at a time while a surface wants sharper, under a byte budget with an LRU over
  levels. `gfx/texture-levels.ts` decompresses each level in a worker and rebuilds the texture from what is held.

```text
real fetch ─► simulated network ─► decode workers ─► sliced upload ─► meshes
   stream          stream              stream          stream + gfx      gfx
```

All of that is headless and unit-tested in `stream`, including simulated journeys of thousands of ticks (`journey.ts`).
`gfx` implements only the last step, turning typed arrays into GPU resources. `kit` wires the pieces together for the
exhibits that share the streamed world.

## Assets

- **Sources.** CC0 packs are committed under `assets/`: the city kit (D15), one rigged character (D43), and eight large
  photographs for texture streaming (D40). Anything whose license restricts redistribution stays in `assets-src/`, which
  git ignores (see D8).
- **Baking.** `tools/bake` reads sources and writes runtime files plus a manifest into `apps/lab/public/baked/`. Baked
  output is a build product and is not committed.
- **Manifest.** Byte sizes on the wire and decoded, triangle counts, districts and the chunk grid, with the chunk files
  in a directory named after a hash of their content. The scheduler plans from the manifest alone, before any geometry
  arrives. `kit.json` lists each model's LOD chain with every level's error; `hlod.json` lists every tile of the tile
  tree with its size and error.
- **Formats.** Three small binary layouts, defined in `packages/core/src/baked.ts`: a mesh table (the kit, and again for
  its LOD levels), a chunk recipe (D20), and a tile mesh, which is a list of rectangles (D38).
- **Runtime decoders** ship with three: the meshopt decoder, the Basis texture transcoder, and `zstddec`, which E3.2
  uses to decompress one KTX2 level at a time.
- **Bake-time tools.** Mesh simplification uses the meshopt build bundled in three's addons (D35); clustering uses the
  one beside it (E2.7's moon, D62), and E2.8's hierarchy of clusters uses both, with its own grouping and its own
  measure of error (D89). KTX2 textures are written with three's `ktx-parse` and Node's Zstandard: RGBA8 levels, each
  compressed alone, from JPEG sources read by a small decoder in the bake (D40). There is no Basis encoder.

Low-poly packs usually color everything from one tiny palette texture. That is good for the frame budget and useless for
a texture-streaming lesson, so that exhibit brings its own large CC0 textures.

## Performance budgets

Starting values. They were guesses until the reference phone ran the device pass; its numbers are below.

| Budget                             | Start                                 | Note                                                                                          |
| ---------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------- |
| Frame                              | 16.7 ms hard, 12 ms average           | The gap is headroom for heat                                                                  |
| Main-thread script per frame       | 5 ms                                  |                                                                                               |
| Draw calls                         | 150                                   |                                                                                               |
| Device pixel ratio                 | Capped at 2; the governor may go to 1 |                                                                                               |
| Script before first frame          | 300 kB gzip                           | Measured 246 kB gzip after Track W, of which three is 222 kB; E3.1 replays it                 |
| Code per exhibit                   | 60 kB gzip                            | Each exhibit is its own lazy chunk of 3 to 7 kB; the streaming exhibits share a further 10 kB |
| GPU memory                         | 256 MB `full`, 128 MB `basic`         |                                                                                               |
| Allocations inside per-frame loops | Zero                                  |                                                                                               |
| Soak                               | 5 minutes                             | No frame-time drift, no memory growth                                                         |

### Measured: iPhone 18 Pro Max

The first device pass, 2026-12-02, on WebGPU: each exhibit's first shot, 3 s of warm-up and 10 s measured, untouched.
E2.7, E5.2, E5.4, E5.5, E6.18 and E6.19 are from a pass on 2026-12-04, on the same phone and browser. Times are in ms; a
long frame is over 25 ms. It is the one reference phone (D68) and a fast one, so the budgets above stand as written:
what a slower phone does inside them is not measured.

| Exhibit    | Frame p50 | Frame p95 | Max  | Long frames | CPU p50 | CPU p95 | Draw calls | Pixel ratio |
| ---------- | --------- | --------- | ---- | ----------- | ------- | ------- | ---------- | ----------- |
| E1.1       | 17.0      | 17.0      | 18.0 | 0 of 601    | 1.0     | 2.0     | 29         | 2.00        |
| E2.1       | 17.0      | 17.0      | 18.0 | 0 of 602    | 1.0     | 2.0     | 6          | 2.00        |
| E2.2       | 17.0      | 17.0      | 25.0 | 0 of 602    | 3.0     | 3.0     | 20         | 2.00        |
| E2.3       | 17.0      | 17.0      | 29.0 | 1 of 601    | 2.0     | 3.0     | 20         | 2.00        |
| E2.4       | 17.0      | 17.0      | 19.0 | 0 of 601    | 1.0     | 2.0     | 4          | 2.00        |
| E2.5       | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 2.0     | 3          | 2.00        |
| E2.6       | 17.0      | 17.0      | 20.0 | 0 of 601    | 5.0     | 6.0     | 59         | 2.00        |
| E2.7       | 17.0      | 17.0      | 19.0 | 0 of 602    | 1.0     | 2.0     | 1          | 2.00        |
| E3.1       | 17.0      | 17.0      | 19.0 | 0 of 601    | 1.0     | 2.0     | 9          | 2.00        |
| E3.2       | 17.0      | 17.0      | 24.0 | 0 of 602    | 1.0     | 1.0     | 12         | 2.00        |
| E3.3       | 17.0      | 17.0      | 20.0 | 0 of 602    | 1.0     | 2.0     | 33         | 2.00        |
| E3.4       | 17.0      | 17.0      | 20.0 | 0 of 603    | 1.0     | 2.0     | 56         | 2.00        |
| E3.5       | 17.0      | 17.0      | 19.0 | 0 of 602    | 2.0     | 3.0     | 74         | 2.00        |
| E3.6       | 17.0      | 17.0      | 18.0 | 0 of 602    | 1.0     | 1.0     | 23         | 2.00        |
| E4.1       | 17.0      | 17.0      | 20.0 | 0 of 602    | 1.0     | 1.0     | 5          | 2.00        |
| E4.2       | 17.0      | 17.0      | 22.0 | 0 of 601    | 3.0     | 3.0     | 5          | 2.00        |
| E4.2 `gpu` | 17.0      | 17.0      | 20.0 | 0 of 602    | 1.0     | 2.0     | 5          | 2.00        |
| E4.3       | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 5          | 2.00        |
| E4.5       | 17.0      | 17.0      | 32.0 | 1 of 601    | 2.0     | 3.0     | 4          | 2.00        |
| E5.1       | 17.0      | 17.0      | 21.0 | 0 of 601    | 2.0     | 3.0     | 2          | 2.00        |
| E5.2       | 17.0      | 20.0      | 31.0 | 1 of 601    | 2.0     | 4.0     | 4          | 2.00        |
| E5.3       | 17.0      | 17.0      | 30.0 | 1 of 601    | 2.0     | 2.0     | 23         | 1.00        |
| E5.4       | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 21         | 2.00        |
| E7.1       | 17.0      | 17.0      | 21.0 | 0 of 602    | 4.0     | 5.0     | 81         | 2.00        |
| E7.2       | 17.0      | 17.0      | 19.0 | 0 of 602    | 2.0     | 3.0     | 61         | 2.00        |
| E6.1       | 17.0      | 17.0      | 19.0 | 0 of 600    | 1.0     | 2.0     | 12         | 2.00        |
| E6.2       | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 3.0     | 8          | 2.00        |
| E6.3       | 17.0      | 17.0      | 18.0 | 0 of 602    | 3.0     | 3.0     | 114        | 2.00        |
| E6.4       | 17.0      | 17.0      | 20.0 | 0 of 603    | 2.0     | 3.0     | 114        | 2.00        |
| E6.5       | 17.0      | 17.0      | 35.0 | 1 of 600    | 1.0     | 1.0     | 9          | 2.00        |
| E6.6       | 17.0      | 17.0      | 21.0 | 0 of 600    | 1.0     | 1.0     | 7          | 2.00        |
| E6.7       | 17.0      | 17.0      | 27.0 | 1 of 601    | 1.0     | 2.0     | 15         | 2.00        |
| E6.8       | 17.0      | 17.0      | 20.0 | 0 of 602    | 1.0     | 1.0     | 10         | 2.00        |
| E6.9       | 17.0      | 17.0      | 35.0 | 1 of 601    | 1.0     | 1.0     | 3          | 2.00        |
| E5.5       | 17.0      | 17.0      | 19.0 | 0 of 602    | 2.0     | 3.0     | 2          | 2.00        |
| E6.18      | 17.0      | 17.0      | 20.0 | 0 of 602    | 1.0     | 2.0     | 46         | 2.00        |
| E6.19      | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 1.0     | 7          | 2.00        |

What it says, so far:

- Every exhibit holds 60 fps on this phone: frame p95 is 17.0 everywhere, and no exhibit has more than one long frame in
  ten seconds. The five-minute soak of E3.3 did not drift (S0, in the roadmap).
- Script per frame is the budget closest to its line. E2.6 sits at it (p50 5.0, p95 6.0 against 5 ms), choosing a level
  for 50,000 objects; E2.2, E4.2 and E6.3 are at 3. On a slower phone E2.6 is the first to check.
- Draw calls peak at 114 (E6.3, E6.4), under the 150.
- E5.3's ratio of 1.00 is its shot, which sets the ratio from the URL, not the governor stepping down.
- A second pass the same day measured E5.1 and E7.1 (rows above; E7.1's draw calls are its own count, `frameDraws`,
  since kit's counter sees only the quad that shows its target). Both hold 60 fps. E7.1's script is at the budget's line
  (p50 4.0, p95 5.0): the tile tree's refine plus 8,000 walkers stepped in script. Its GPU frame is about 3.7 ms: city
  2.07, crowd 0.75, present 0.67, pyramid 0.21, cull 0.03, by timestamp queries (D57).
- The same pass's Passes table is the first per-pass data from a phone: the largest single pass anywhere is E5.3's scene
  (6.4 ms, the fog), then E4.2's and E4.1's scenes at about 5.4. E5.1's bloom (1.9 ms) costs three times its scene.
- The pass of 2026-12-04 measured the six exhibits built since (rows above): all hold 60 fps. E5.2 Many Lights is the
  first exhibit whose frame p95 is over 17 (20.0, with a 31 ms frame): its scene is 5.87 ms of GPU at p50 and 7.64 at
  p95, the per-fragment loop over each cell's lights, and its script p95 is 4.0. The rest of its Passes table: E2.7's
  scene 3.25 and cull 0.04, E5.4's scene 3.25 with its 32 probe reads a pixel, E5.5's three side 2.78, its raw side 1.59
  (timed by its own queries) and kit's pass that shows the two side by side 2.01, E6.18's scene 1.42 and E6.19's 1.73.
  E6.10 to E6.16, measured the same day, have their rows in their notes only.
- Frame and script times arrive in whole milliseconds on this phone (Chrome on iOS is WebKit, whose clock is coarse), so
  the 16.7 ms frame reads as 17.0 and a script time of 1.0 means "under about 1.5". GPU times, from timestamp queries,
  are finer.

### Measured again: 2026-12-17

A whole pass on the same phone, on Chrome 159: every exhibit, fifty of them, where the passes above measured each once
as it was built. E1.2, E2.8, E5.6 to E5.9 and E6.17 are here for the first time. The last five rows are second shots:
E4.2's step on the GPU, and each traced exhibit while it traces (its `moving` shot, D80). GPU is the frame's GPU time by
timestamp queries (D57). E7.1's draw calls are its own count, as above.

| Exhibit       | Frame p50 | Frame p95 | Max  | Long frames | CPU p50 | CPU p95 | GPU  | Draw calls | Pixel ratio |
| ------------- | --------- | --------- | ---- | ----------- | ------- | ------- | ---- | ---------- | ----------- |
| E1.1          | 17.0      | 17.0      | 24.0 | 0 of 601    | 2.0     | 2.0     | 0.7  | 29         | 2.00        |
| E1.2          | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 4.0     | 1.1  | 14         | 2.00        |
| E2.1          | 17.0      | 17.0      | 21.0 | 0 of 600    | 2.0     | 2.0     | 4.3  | 6          | 2.00        |
| E2.2          | 17.0      | 17.0      | 19.0 | 0 of 601    | 3.0     | 3.0     | 1.4  | 20         | 2.00        |
| E2.3          | 17.0      | 17.0      | 19.0 | 0 of 600    | 2.0     | 3.0     | 1.9  | 20         | 2.00        |
| E2.4          | 17.0      | 17.0      | 21.0 | 0 of 601    | 2.0     | 2.0     | 2.9  | 4          | 2.00        |
| E2.5          | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 3.0     | 3.3  | 3          | 2.00        |
| E2.6          | 17.0      | 17.0      | 21.0 | 0 of 601    | 5.0     | 6.0     | 4.5  | 59         | 2.00        |
| E2.7          | 17.0      | 17.0      | 19.0 | 0 of 602    | 1.0     | 2.0     | 3.3  | 1          | 2.00        |
| E2.8          | 17.0      | 17.0      | 19.0 | 0 of 601    | 2.0     | 2.0     | 1.2  | 1          | 2.00        |
| E3.1          | 17.0      | 17.0      | 19.0 | 0 of 601    | 2.0     | 2.0     | 0.9  | 9          | 2.00        |
| E3.2          | 17.0      | 17.0      | 21.0 | 0 of 603    | 1.0     | 2.0     | 1.0  | 12         | 2.00        |
| E3.3          | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 2.0     | 2.5  | 33         | 2.00        |
| E3.4          | 17.0      | 17.0      | 20.0 | 0 of 602    | 2.0     | 3.0     | 1.8  | 56         | 2.00        |
| E3.5          | 17.0      | 17.0      | 36.0 | 1 of 602    | 3.0     | 3.0     | 2.5  | 74         | 2.00        |
| E3.6          | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 0.8  | 23         | 2.00        |
| E4.1          | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 6.0  | 5          | 2.00        |
| E4.2          | 17.0      | 17.0      | 20.0 | 0 of 602    | 3.0     | 5.0     | 1.9  | 5          | 2.00        |
| E4.3          | 17.0      | 17.0      | 21.0 | 0 of 601    | 1.0     | 2.0     | 3.4  | 5          | 2.00        |
| E4.5          | 17.0      | 17.0      | 26.0 | 1 of 601    | 2.0     | 3.0     | 2.0  | 4          | 2.00        |
| E5.1          | 17.0      | 17.0      | 24.0 | 0 of 601    | 2.0     | 3.0     | 3.9  | 2          | 2.00        |
| E5.2          | 17.0      | 20.0      | 28.0 | 2 of 602    | 3.0     | 4.0     | 5.7  | 4          | 2.00        |
| E5.3          | 17.0      | 17.0      | 21.0 | 0 of 601    | 1.0     | 2.0     | 6.3  | 23         | 1.00        |
| E5.4          | 17.0      | 17.0      | 27.0 | 1 of 601    | 2.0     | 2.0     | 3.7  | 21         | 2.00        |
| E5.5          | 17.0      | 17.0      | 19.0 | 0 of 601    | 2.0     | 3.0     | 4.5  | 2          | 2.00        |
| E5.6          | 17.0      | 17.0      | 27.0 | 1 of 601    | 1.0     | 1.0     | 0.5  | 2          | 2.00        |
| E5.7          | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 0.6  | 2          | 2.00        |
| E5.8          | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 0.5  | 2          | 2.00        |
| E5.9          | 17.0      | 17.0      | 24.0 | 0 of 603    | 1.0     | 2.0     | 0.7  | 2          | 2.00        |
| E6.1          | 17.0      | 17.0      | 26.0 | 1 of 602    | 1.0     | 2.0     | 4.5  | 12         | 2.00        |
| E6.2          | 17.0      | 17.0      | 30.0 | 1 of 601    | 3.0     | 3.0     | 1.4  | 8          | 2.00        |
| E6.3          | 17.0      | 17.0      | 40.0 | 1 of 603    | 3.0     | 4.0     | 2.9  | 114        | 2.00        |
| E6.4          | 17.0      | 17.0      | 20.0 | 0 of 602    | 3.0     | 3.0     | 1.5  | 114        | 2.00        |
| E6.5          | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 0.7  | 9          | 2.00        |
| E6.6          | 17.0      | 17.0      | 27.0 | 1 of 601    | 1.0     | 2.0     | 0.7  | 7          | 2.00        |
| E6.7          | 17.0      | 17.0      | 24.0 | 0 of 602    | 2.0     | 2.0     | 1.5  | 15         | 2.00        |
| E6.8          | 17.0      | 17.0      | 19.0 | 0 of 601    | 1.0     | 2.0     | 0.9  | 10         | 2.00        |
| E6.9          | 17.0      | 17.0      | 22.0 | 0 of 601    | 1.0     | 2.0     | 1.4  | 3          | 2.00        |
| E6.10         | 17.0      | 17.0      | 18.0 | 0 of 601    | 1.0     | 2.0     | 3.0  | 5          | 2.00        |
| E6.11         | 17.0      | 17.0      | 20.0 | 0 of 601    | 3.0     | 4.0     | 1.3  | 6          | 2.00        |
| E6.12         | 17.0      | 17.0      | 27.0 | 1 of 602    | 3.0     | 4.0     | 1.6  | 8          | 2.00        |
| E6.13         | 17.0      | 17.0      | 20.0 | 0 of 601    | 2.0     | 2.0     | 0.6  | 14         | 2.00        |
| E6.14         | 17.0      | 17.0      | 40.0 | 1 of 601    | 1.0     | 2.0     | 1.0  | 2          | 2.00        |
| E6.15         | 17.0      | 17.0      | 21.0 | 0 of 601    | 1.0     | 2.0     | 1.0  | 12         | 2.00        |
| E6.16         | 17.0      | 17.0      | 31.0 | 1 of 601    | 2.0     | 2.0     | 0.8  | 32         | 2.00        |
| E6.17         | 17.0      | 17.0      | 20.0 | 0 of 601    | 1.0     | 2.0     | 0.8  | 23         | 2.00        |
| E6.18         | 17.0      | 17.0      | 21.0 | 0 of 601    | 2.0     | 2.0     | 1.5  | 46         | 2.00        |
| E6.19         | 17.0      | 17.0      | 20.0 | 0 of 600    | 1.0     | 2.0     | 1.7  | 7          | 2.00        |
| E7.1          | 17.0      | 17.0      | 21.0 | 0 of 603    | 4.0     | 5.0     | 3.3  | 81         | 2.00        |
| E7.2          | 17.0      | 17.0      | 26.0 | 1 of 601    | 3.0     | 3.0     | 2.6  | 61         | 2.00        |
| E4.2 `gpu`    | 17.0      | 17.0      | 19.0 | 0 of 603    | 1.0     | 2.0     | 6.2  | 5          | 2.00        |
| E5.6 `moving` | 17.0      | 17.0      | 45.0 | 1 of 603    | 1.0     | 2.0     | 3.5  | 2          | 2.00        |
| E5.7 `moving` | 17.0      | 17.0      | 18.0 | 0 of 602    | 2.0     | 3.0     | 9.6  | 2          | 2.00        |
| E5.8 `moving` | 17.0      | 17.0      | 31.0 | 1 of 601    | 3.0     | 4.0     | 4.5  | 2          | 2.00        |
| E5.9 `moving` | 17.0      | 17.0      | 22.0 | 0 of 602    | 1.0     | 2.0     | 11.8 | 2          | 2.00        |

What it says:

- Every exhibit still holds 60 fps: frame p95 is 17.0 everywhere but E5.2 (20.0, as before), and no exhibit has more
  than two long frames in ten seconds. Single long frames come and go between passes: E6.3 and E6.14 had one of 40 ms
  here and none before, and E6.13's 41 ms did not come back.
- Script is where it was. E2.6 is still at the line (p50 5.0, p95 6.0); E4.2 and E7.1 reach 5.0 at p95.
- The traced exhibits are the new information. Each traces about 739,000 rays a frame in its `moving` shot and holds 60
  fps, but two spend more GPU on rays than the 4 ms the ray budget gives them (D80): E5.7 5.44 ms at p50 and E5.9 7.42,
  against E5.6's 1.56 and E5.8's 2.69. E5.9's whole GPU frame, 11.8 ms, is the largest measured on this phone; E5.7's is
  9.6. The budget's rate was SR2's first rays; E5.9's scattered rays run at about half of it. Track R in the roadmap has
  the arithmetic.
- E3.2 ended its ten seconds at 43.85 of its 40 MB of texture memory, over its own budget, where the first pass read
  35.35. Not looked into (its notes).
- The soak ran its five minutes without drift in the median (17.0 every minute), with more long frames than before: 12
  of 1,800 in the first half minute and 13 of 1,790 in the last, against 3 to 10 on the earlier passes, and one frame of
  67 ms.
- GPU times that moved by more than a millisecond since an exhibit's earlier pass, same shot, with no change looked for:
  E2.4 1.3 to 2.9, E4.3 5.1 to 3.4, E6.7 3.0 to 1.5, E6.11 2.7 to 1.3, E6.18 2.6 to 1.5.

## Risks

| Risk                                              | Why it matters                                                                                                                                                                                                                                                                                                     | Response                                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WebGPU defects on iOS Safari                      | WebKit's tracker has reports of GPU-process memory growth on iOS 26 (bug 303203), a crash tied to instanced vertex buffers drawn in varying order (302711), trouble with many compute submissions in flight (311598), and one against three's indirect-draw example (286977). Their current status was not checked | Run device spikes before building on a feature. Prefer storage buffers to instanced vertex buffers. Soak-test. Keep a device-notes file                        |
| three's WebGPU API keeps moving                   | Names change between releases                                                                                                                                                                                                                                                                                      | Pin exactly. Upgrade deliberately (see TOOLING)                                                                                                                |
| Agents write TSL that looks right and is not      | Training data lags a fast-moving API                                                                                                                                                                                                                                                                               | Rule in AGENTS.md: check `node_modules/three` before using an API. The type-aware linter catches a good share of the rest                                      |
| Heat makes numbers lie                            | A phone throttles after a few minutes                                                                                                                                                                                                                                                                              | Measure after a two-minute warm-up. Soak for five                                                                                                              |
| No GPU in CI                                      | Compute exhibits may not render headless                                                                                                                                                                                                                                                                           | Assert counts, not pixels, where possible. Run GPU captures locally if CI cannot. Compute and an indirect draw into an off-screen target do run headless (D41) |
| Uploads are forced through a tiny off-screen draw | It is how upload can be timed and sliced (D24), and it has only run on WebGL 2 on a software renderer                                                                                                                                                                                                              | Check E3.3 and E3.4 on a real GPU and on the WebGPU backend before building more on it                                                                         |
| Scope                                             | Twenty exhibits is a lot                                                                                                                                                                                                                                                                                           | One wing at a time. An exhibit ships when its checklist passes, not when it is perfect                                                                         |
