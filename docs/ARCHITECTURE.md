# Architecture

The stable shapes of the project: how the workspace is divided, which way dependencies point, what happens in a frame, and what an exhibit is. Details that will change with each exhibit live in [EXHIBITS.md](./EXHIBITS.md); the reasons behind the choices live in [DECISIONS.md](./DECISIONS.md).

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
├─ package.json  tsconfig.json  .oxlintrc.json  .oxfmtrc.json  .npmrc
├─ docs/
├─ apps/
│  └─ lab/                 Vite app: index.html, entry, registry, public/
├─ packages/
│  ├─ core/                headless foundation
│  ├─ gfx/                 everything that touches three
│  ├─ shell/               everything that touches the DOM
│  ├─ kit/                 exhibit-facing API
│  ├─ stream/              streaming logic                 (arrives in Phase 3)
│  └─ sim/                 simulations                     (arrives in Phase 6)
├─ exhibits/
│  ├─ 00-hello-xray/
│  └─ 02-frozen-frustum/   one folder per exhibit
├─ tools/
│  ├─ capture/             Playwright harness              (arrives in Phase 1)
│  └─ bake/                asset pipeline CLI              (arrives in Phase 3)
├─ assets/                 CC0 source assets, committed
└─ assets-src/             anything not redistributable, git-ignored
```

Create a package when its first real code arrives, not before.

## Packages

| Package      | Runs in          | May import           | Owns                                                                                                                                             |
| ------------ | ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core`       | Node and browser | nothing              | Plane and bounds maths, Morton codes, heap, LRU, ring buffer, pools, fixed-step clock, seeded RNG, signals, URL-state codec, frame-budget meter  |
| `sim`        | Node and browser | `core`               | Deterministic simulations: flow fields, agents, later any game rules                                                                             |
| `stream`     | Node and browser | `core`               | Request scheduler, priorities, budgets, chunk lifecycle, caches, transports (real and simulated), worker protocol                                |
| `gfx`        | Browser          | headless pkgs, three | Renderer bootstrap, capability tier, resolution governor, cameras, instance buffers, culling passes, LOD selection, debug draw, the Lens, timers |
| `shell`      | Browser          | `core`               | Input (touch, mouse, keyboard), HUD, control panel, captions, lesson engine, gallery, device bridge                                              |
| `kit`        | Browser          | all packages, three  | `defineExhibit`, the exhibit context, lifecycle and leak checks, the wiring between `gfx` and `shell`                                            |
| `exhibits/*` | Browser          | `kit`, any package   | One scene, one technique, one lesson                                                                                                             |
| `apps/lab`   | Browser          | everything           | Boot, the registry of lazy imports, static assets                                                                                                |

Why these lines:

- **Headless below, browser above.** Anything that can be expressed without a GPU or a DOM goes in `core`, `sim` or `stream`, where it runs under `node --test` in milliseconds. This is the single most useful property for agent-driven work: an agent can prove a scheduler or a culling test correct without opening a browser.
- **`gfx` and `shell` do not know each other.** The GPU layer never touches the DOM beyond its canvas, and the DOM layer never reaches into the scene. They exchange plain data (a pointer intent, a set of counters, a screen position for a label) through interfaces defined in `core`. `kit` does the wiring.
- **Exhibits depend on `kit`, not on the app.** An exhibit can be mounted by the gallery, by a capture test, or alone on a page.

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

**Two cameras.** The _culling camera_ decides what gets submitted. The _view camera_ decides where you look from. In normal play they are the same. "Freeze" detaches them: the culling camera stays put while the view flies away, and you can see exactly which wedge of the world is being drawn. Most of the X-ray views fall out of this one split, so it is a first-class part of `gfx`, not a per-exhibit trick.

**Fixed-step time.** Simulation advances in fixed 60 Hz steps from an accumulator; rendering happens once per display frame. The clock can pause, run at quarter speed, or advance one step. Random numbers come from a seeded generator. Together these make every run repeatable.

## What an exhibit is

A sketch of the contract. Phase 1 finalizes it; this has not been compiled.

```ts
export interface ExhibitModule {
  readonly meta: ExhibitMeta;
  mount(ctx: ExhibitContext): ExhibitInstance | Promise<ExhibitInstance>;
}

export interface ExhibitMeta {
  readonly id: string; // "02-frozen-frustum"
  readonly title: string;
  readonly wing: "culling" | "streaming" | "scale" | "frame" | "capstone";
  readonly needs: "basic" | "full"; // capability tier
}

export interface ExhibitContext {
  readonly gfx: Gfx; // renderer, scene, view and culling cameras, lens, debug draw
  readonly hud: Hud; // counters and graphs
  readonly panel: Panel; // sliders and toggles, each bound to a URL parameter
  readonly lesson: Lesson; // ordered steps: caption, camera cue, gate
  readonly clock: Clock; // fixed step, pause, slow motion
  readonly rng: Rng; // seeded
  readonly signal: AbortSignal; // aborted on unmount
}

export interface ExhibitInstance {
  update(dt: number): void;
  dispose(): void;
}
```

An exhibit folder:

```text
exhibits/02-frozen-frustum/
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

`technique.ts` is the page you would print. It holds the idea the exhibit teaches, in as few lines as honesty allows, with comments that explain why. If the technique is reusable it later moves into a package and the exhibit imports it.

Lifecycle rule: after `dispose()`, the renderer's resource counters must return to what they were before `mount()`. `kit` checks this in development and logs a warning that names the exhibit.

## The X-ray kit

Shared tools that turn a demo into a lesson. Every exhibit gets them from the context.

| Tool             | What it does                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lens             | A region of the screen where materials show their diagnostic output: a circle under a finger, a draggable wipe line, or the whole screen. One shared uniform and a `mix` at the end of each material; no second render of the scene |
| Observer camera  | A second viewpoint that watches the player's camera from outside, as picture-in-picture or full screen                                                                                                                              |
| Freeze           | Detaches the culling camera from the view camera                                                                                                                                                                                    |
| Debug draw       | Immediate-mode lines, boxes, spheres, frusta and labels, batched into one draw                                                                                                                                                      |
| HUD              | Frame-time strip (CPU always, GPU where timestamp queries exist) and named counters                                                                                                                                                 |
| Time controls    | Pause, quarter speed, single step                                                                                                                                                                                                   |
| Network controls | Simulated bandwidth, latency and failure for streaming exhibits                                                                                                                                                                     |
| Break-it switch  | Turns the taught technique off so its cost becomes visible                                                                                                                                                                          |

The colour language is shared so that a learner carries it from one exhibit to the next. It is defined in [EXHIBITS.md](./EXHIBITS.md).

## Determinism and URL state

Every panel control, the seed, the lesson step and the camera pose serialize into the URL. Opening a link reproduces the exact state. This one mechanism does three jobs:

- A viewer shares precisely what they are looking at.
- A capture test is a URL plus a frame count.
- A bug report from a phone is a link an agent can open.

## Capability tiers

| Tier    | Means                                                  | Unlocks                                          |
| ------- | ------------------------------------------------------ | ------------------------------------------------ |
| `full`  | WebGPU with core features                              | Compute shaders, storage buffers, indirect draws |
| `basic` | WebGPU compatibility mode, or three's WebGL 2 fallback | Everything CPU-driven; no compute                |

The tier is detected once, after `await renderer.init()`. An exhibit declares what it `needs`. On a `basic` device a `full` exhibit shows a card that says what is missing instead of failing.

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

Everything this needs is present in three r187 and was confirmed in the installed package: `instancedArray` storage buffers, `Fn(...).compute()`, `atomicAdd`, `IndirectStorageBufferAttribute` with `geometry.setIndirect()`. All of it works on the WebGPU backend only. For anything the renderer will not do, `renderer.backend.device` is the raw `GPUDevice`.

## Streaming

The lifecycle of a chunk:

```text
absent ─► queued ─► fetching ─► decoding ─► uploading ─► live ─► evicted ─► absent
                        └──────── failed, retry with backoff ────────┘
```

- **Scheduler.** Each tick it derives the wanted set from camera position and heading. Two radii give hysteresis: load inside the inner one, keep inside the outer one. Priority is distance weighted by direction of travel. Concurrency is capped, and requests that leave the wanted set are aborted.
- **Transport.** One small interface, `fetch(url, range, signal)`, with two implementations: the real network, and a simulated one with seeded latency, bandwidth and failures. Tests and the in-world throttle slider use the same simulated transport.
- **Decode.** Off the main thread, in workers. Results return as transferable buffers. `SharedArrayBuffer` is not used (see D11).
- **Upload.** Time-sliced against a per-frame millisecond budget.
- **Memory.** A byte-accounted LRU with a budget the viewer can drag.

All of that is headless and unit-tested in `stream`. `gfx` implements only the last step, turning typed arrays into GPU resources.

## Assets

- **Sources.** CC0 packs are committed under `assets/`. Anything whose licence restricts redistribution stays in `assets-src/`, which git ignores (see D8).
- **Baking.** `tools/bake` reads sources and writes runtime files plus a manifest into `apps/lab/public/baked/`. Baked output is a build product and is not committed.
- **Manifest.** Content-hashed file names, byte sizes, bounds, LOD chains, chunk grid. The scheduler plans from the manifest alone, before any geometry arrives.
- **Runtime decoders** ship with three: the meshopt decoder and the Basis texture transcoder.
- **Bake-time tools.** Mesh simplification and clustering use the meshopt builds bundled in three's addons. Compressing textures to KTX2 needs the Khronos `ktx` command-line tool installed locally, and only from Phase 5.

Low-poly packs usually colour everything from one tiny palette texture. That is good for the frame budget and useless for a texture-streaming lesson, so that exhibit brings its own large CC0 textures.

## Performance budgets

Starting values. They are guesses until Phase 0 calibrates them on the reference phones.

| Budget                             | Start                                 | Note                                                             |
| ---------------------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| Frame                              | 16.7 ms hard, 12 ms average           | The gap is headroom for heat                                     |
| Main-thread script per frame       | 5 ms                                  |                                                                  |
| Draw calls                         | 150                                   |                                                                  |
| Device pixel ratio                 | Capped at 2; the governor may go to 1 |                                                                  |
| Script before first frame          | 300 kB gzip                           | A minimal three WebGPU app measured about 221 kB gzip on its own |
| Code per exhibit                   | 60 kB gzip                            | Each exhibit is its own lazy chunk                               |
| GPU memory                         | 256 MB `full`, 128 MB `basic`         |                                                                  |
| Allocations inside per-frame loops | Zero                                  |                                                                  |
| Soak                               | 5 minutes                             | No frame-time drift, no memory growth                            |

## Risks

| Risk                                         | Why it matters                                                                                                                                                                                                                                                                                                     | Response                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| WebGPU defects on iOS Safari                 | WebKit's tracker has reports of GPU-process memory growth on iOS 26 (bug 303203), a crash tied to instanced vertex buffers drawn in varying order (302711), trouble with many compute submissions in flight (311598), and one against three's indirect-draw example (286977). Their current status was not checked | Run device spikes before building on a feature. Prefer storage buffers to instanced vertex buffers. Soak-test. Keep a device-notes file |
| three's WebGPU API keeps moving              | Names change between releases                                                                                                                                                                                                                                                                                      | Pin exactly. Upgrade deliberately (see TOOLING)                                                                                         |
| Agents write TSL that looks right and is not | Training data lags a fast-moving API                                                                                                                                                                                                                                                                               | Rule in AGENTS.md: check `node_modules/three` before using an API. The type-aware linter catches a good share of the rest               |
| Heat makes numbers lie                       | A phone throttles after a few minutes                                                                                                                                                                                                                                                                              | Measure after a two-minute warm-up. Soak for five                                                                                       |
| No GPU in CI                                 | Compute exhibits may not render headless                                                                                                                                                                                                                                                                           | Assert counts, not pixels, where possible. Run GPU captures locally if CI cannot                                                        |
| Scope                                        | Twenty exhibits is a lot                                                                                                                                                                                                                                                                                           | One wing at a time. An exhibit ships when its checklist passes, not when it is perfect                                                  |
