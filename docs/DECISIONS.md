# Decisions

A short log of choices that shape the project, with the alternatives that were weighed and the conditions under which
each should be reopened. Add an entry whenever a decision would surprise someone reading the code later. Never edit an
old entry to change its meaning; add a new one that supersedes it.

Facts about tools were checked on 2026-11-30.

---

## D1. three.js is the single runtime dependency

**Decision.** Build on three r187 with its WebGPU renderer and TSL. Ship nothing else to the browser.

**Why.** The lessons here are about scene management: what to draw, what to load, when. Those sit above the graphics
API. three supplies the parts that are necessary but are not the lesson: glTF loading, skinned animation, materials, a
WebGL 2 fallback, and bundled decoders for meshopt and Basis. TSL shaders are ordinary TypeScript, so the linter and
type checker see them, which matters when agents write them.

**The rule that keeps this honest.** three is the canvas, not the lesson. Whatever an exhibit teaches, we implement
ourselves and switch three's version off: `frustumCulled = false`, no `LOD` object, no `BatchedMesh` culling. three's
own Inspector addon is a fine desktop development aid, but it is not the teaching HUD.

**Alternatives.**

- _Raw WebGPU._ The most to learn, and no dependency at all. But months of loader, animation and material work would
  come before the first lesson on culling, and there would be no fallback. Kept as an escape hatch:
  `renderer.backend.device` is the raw device.
- _Babylon.js._ More built in, including the very culling and LOD systems the exhibits exist to build by hand, and
  typically a larger download.
- _PlayCanvas._ A capable engine that can be used code-only and has indirect drawing built in. Passed over because
  three's shaders-as-TypeScript and its far larger body of examples suit agent-written code better.
- _Godot or Unity web export._ Heavy WebAssembly payloads and slow starts on phones. Godot's web export is limited to
  WebGL 2.

**Reopen when.** Two or more exhibits end up fighting the renderer rather than using it, for example if the depth
pyramid in "Hide and Seek" cannot be built inside three's pipeline. Then build that exhibit on the raw device and
reconsider for the rest.

---

## D2. npm workspaces, with no task runner

**Decision.** Use npm's built-in workspaces. Run tasks with plain npm scripts.

**Why.** The project has one runtime dependency and a handful of dev tools, and its entire static check takes about half
a second. npm is already installed everywhere, every agent knows it, and since 11.10 it has the release-age cooldown
that used to be a reason to switch.

**Alternatives.**

- _pnpm._ The usual recommendation for monorepos: faster installs and strict isolation, so a package cannot import
  something it did not declare. npm hoists everything into one `node_modules`, which allows such "phantom" imports. With
  one runtime dependency the lint layer rules cover that gap. pnpm is the natural upgrade if the dependency list ever
  grows.
- _Turborepo or Nx._ They add a task graph and caching. There is nothing here slow enough to cache.
- _Vite+._ A single `vp` command that bundles Vite, Vitest, oxlint, oxfmt and a caching task runner; open source, and at
  1.0 since October 2026. It wraps the same tools chosen here, so moving later is cheap. Not chosen now because it only
  reached 1.0 in October 2026, it manages the runtime and package manager itself, and it hides tools this project wants
  agents and the human to understand individually.
- _Bun._ Fast, but a second runtime to reason about, and Node's test runner and type stripping already cover the need.

**Reopen when.** `npm run check` takes longer than about ten seconds, a phantom import slips past the linter, or the
dev-dependency count passes roughly fifteen.

---

## D3. Source-only packages

**Decision.** Workspace packages export TypeScript source directly. There is no per-package build, no `dist`, no project
references.

**Why.** Vite bundles the source for the browser. Node runs the same source for tests and tools by stripping types. So
nothing needs compiling ahead of time, no watcher has to keep outputs fresh, and "is the build stale?" is never the
answer to a bug.

**Cost.** Code must stick to erasable TypeScript: no enums, no namespaces, no parameter properties. Imports must spell
out the `.ts` extension. The packages could not be published as they are, which is fine because they never will be.

**Reopen when.** A package needs to be consumed outside this repository.

---

## D4. oxlint is the static gate; oxfmt formats

**Decision.** `oxlint --type-aware --type-check` is the single command for lint rules, type-aware rules and TypeScript
compiler errors. oxfmt formats code, JSON and Markdown.

**Why.** Type-aware linting in oxlint went stable in July 2026 on top of the native TypeScript 7 compiler, and it shares
one type-checking pass between linting and error reporting. Strict type-aware rules are worth more here than in a
hand-written codebase: floating promises, unsafe assertions and non-exhaustive switches are exactly the mistakes
generated code makes quietly. The linter also enforces the package layering, which turns architecture from a document
into a failing check.

**Caveat.** oxfmt is still 0.x. It is pinned exactly; expect a formatting diff when upgrading.

**Alternatives.** ESLint with typescript-eslint (slower, many more packages). Biome (one tool for both jobs; a
reasonable choice, passed over to stay in the same toolchain as Vite's parser and bundler).

**Reopen when.** oxfmt churn becomes annoying, or a needed rule exists only as an ESLint plugin.

---

## D5. node:test for logic, Playwright for pixels, no test framework

**Decision.** Headless logic is tested with Node's built-in runner. From Phase 1, Playwright drives a real browser to
capture screenshots and counters. Nothing else.

**Why.** The architecture pushes logic into packages that need no browser, so most tests need no framework. What remains
is the question "does it look right and report the right numbers", which only a real browser can answer. Playwright is
the one extra dev dependency this project accepts, because without it an agent is working blind.

**Alternatives.** Vitest, including its browser mode. Good, but a second test runner and its dependency tree for
features not needed yet.

**Reopen when.** Tests need module mocking, DOM unit tests, or coverage reports.

---

## D6. No UI framework, no widget libraries

**Decision.** The HUD, control panel, captions and gallery are plain DOM and CSS. In-world labels are text drawn to a
canvas and used as a texture.

**Why.** The interface is a handful of sliders, toggles and counters. Writing them so they work under a thumb and a
mouse alike, bound to URL state, is a few hundred lines and produces something no generic panel library offers on a
phone. Common helpers such as lil-gui and stats.js are built for a desktop mouse.

**Reopen when.** The gallery grows into something with real navigation and state.

---

## D7. GitHub Pages, without cross-origin isolation

_Superseded by D11._

**Decision.** Deploy the static build to GitHub Pages on every push to `main`.

**Why.** Free, HTTPS, tied to the repository. HTTPS is not optional: WebGPU does not exist on insecure origins.

**Cost.** Pages cannot set custom response headers, so the site cannot be cross-origin isolated, so `SharedArrayBuffer`
and WebAssembly threads are unavailable. Workers therefore pass transferable buffers. This is a mild constraint and a
good teaching one.

**Reopen when.** Something needs shared memory, or files need cache headers Pages will not send. A static host that
reads a headers file is a small move.

---

## D8. Only CC0 assets are committed

**Decision.** The repository contains only assets under CC0 or an equally permissive license. Start with a CC0 low-poly
pack: Kenney, Quaternius and KayKit all publish them. Anything bought goes in `assets-src/`, which git ignores.

**Why.** A public repository is redistribution. Paid packs commonly forbid sharing their source files; Synty's license,
for one, says source files must not be shared outside your team, and asset authors on itch.io routinely say the same
about public repositories. CC0 keeps the repo fully reproducible by anyone who clones it.

**If a paid pack is bought later.** Keep its files out of git, bake locally, and read the license for whether baked
files may be served from a public site. This log is not legal advice.

**Reopen when.** A specific paid pack is chosen; record its terms here.

---

## D9. Deterministic by default, addressable by URL

**Decision.** Fixed-step simulation, seeded randomness, and every control serialized to the URL.

**Why.** Shareable demos, reproducible captures, and bug reports that are a link. For agent-driven work it is the
difference between "it looked wrong on my phone" and a state an agent can open and inspect.

**Cost.** Discipline: no `Math.random()`, no wall-clock time inside simulation, no hidden state.

---

## D10. Two capability tiers

**Decision.** `full` is WebGPU with core features. `basic` is everything else: WebGPU compatibility mode or the WebGL 2
fallback. Exhibits declare which they need.

**Why.** WebGPU now ships in Chrome, Edge, Firefox and Safari, including iOS 26 and Android 12+ on common GPUs, so
compute-based exhibits can target phones directly. A second tier costs little, lets the CPU-side exhibits run almost
anywhere, and gives unsupported devices an explanation instead of a blank canvas.

**Reopen when.** A third distinct class of device shows up in practice.

---

## D11. Vercel at cutaway.eddie.land

Supersedes D7.

**Decision.** Vercel hosts the static build. `main` deploys to production at `cutaway.eddie.land`; every pull request
gets a preview deployment. GitHub Actions still runs `npm run verify` on every pull request.

**Why.** All work lands through pull requests, and a preview URL per PR means each change can be opened on a real phone,
over HTTPS, before it merges. Vercel also serves the site on its own domain and reads response headers from
`vercel.json`, which GitHub Pages could not do.

**Cross-origin isolation stays off.** Isolation would make `SharedArrayBuffer` and WebAssembly threads available, but
its embedder policy also blocks every cross-origin file that is not served with permission headers. Nothing needs shared
memory yet, so workers keep passing transferable buffers. Turn isolation on with a new decision when an exhibit needs
it.

**Cost.** A hosting account to manage. The build is a plain static folder, so moving hosts again is cheap.

**Reopen when.** Preview deployments stop being useful, or the free tier's limits start to bite.

---

## D12. Instances are drawn through an index list held in data textures

**Decision.** Per-instance data (position, scale, yaw) lives in a float texture uploaded once. A second, integer texture
holds a _slot list_ of instance indices. Each model is one draw whose Nth instance looks up slot N. Culling writes a
shorter list and uploads 4 bytes per object; nothing else changes per frame.

**Why.** It is the same shape as the GPU-driven path in ARCHITECTURE (the vertex stage finds its transform through an
index), so E2.4 replaces "the CPU writes the list" with "a compute pass writes the list" and little else. It works on
both tiers: vertex-stage `textureLoad` exists in WebGL 2 and WebGPU. And it uses no instanced vertex buffers, which the
risks table says to avoid on iOS.

**Alternatives.**

- _`InstancedMesh` with a compacted `instanceMatrix`._ The obvious three way. Rewrites 64 bytes per visible object per
  frame and relies on instanced vertex buffers.
- _Storage buffers (`instancedArray`)._ The natural WebGPU form, and where E2.4 goes. On the WebGL 2 backend three
  emulates them, which is one more thing that could differ between tiers for a `basic` exhibit.

**Cost.** Two texture fetches per vertex for the transform. Not measured on a phone.

**Reopen when.** A phone shows vertex-stage texture reads to be slow, or S4 shows storage buffers are solid on both
reference phones.

---

## D13. Captures run on the WebGL 2 backend (spike S2)

**Question.** Does headless Chromium give a WebGPU adapter on the dev machine and in CI?

**Answer, measured 2026-11-30** on a cloud Linux container with no GPU, Playwright 1.63 (Chromium 1243), headless shell
and full Chromium:

- Without flags, `navigator.gpu.requestAdapter()` returns null.
- With `--enable-unsafe-webgpu` it returns a SwiftShader fallback adapter (21 features, including `timestamp-query`),
  and `requestDevice()` works: a buffer round trip succeeds.
- As soon as a canvas context is configured and presented, the device is lost ("Device was destroyed"). Eight flag
  combinations were tried (Vulkan, ANGLE back ends, sandbox and compositing switches); none changed it. three then
  renders nothing and reports no error.
- three's WebGL 2 backend renders and screenshots correctly in the same browser.

**Decision.** `npm run capture` uses `?gl=1`, the WebGL 2 backend, by default. That is the `basic` tier, which every
exhibit built so far targets. Assertions are on counts. `npm run capture -- --webgpu` exists for a machine with a real
GPU. Captures for `full` exhibits (Phase 4) will have to run locally on such a machine, or render to an offscreen target
and read it back.

**On CI.** The WebGL 2 captures also pass on a GitHub-hosted `ubuntu-latest` runner: all eight shots and both leak
checks, on the first run (pull request 2, 2026-11-30). The job stays non-blocking until it has passed a few more times.
Whether a hosted runner can present a WebGPU canvas was not tested.

**Reopen when.** Phase 4 starts, or a CI runner turns out to present a WebGPU canvas.

---

## D14. World labels are DOM elements

Supersedes the second sentence of D6.

**Decision.** Debug labels are collected by `gfx` as text plus a world position, projected to screen coordinates, and
drawn by `shell` as pooled, absolutely positioned elements.

**Why.** ARCHITECTURE already names "a screen position for a label" as the plain data `gfx` and `shell` exchange. DOM
text is sharp at any pixel ratio, costs no texture memory, and needs no glyph atlas. A canvas-to-texture label would
have put DOM-like work inside `gfx`, which the layer rule forbids.

**Cost.** Labels are not occluded by geometry and each one is a style write per frame. Fine for tens of labels; wrong
for thousands.

**Reopen when.** An exhibit needs hundreds of labels, or labels that sit behind objects.

---

## D15. The art kit is KayKit City Builder Bits

**Decision.** The one CC0 kit (D8) is KayKit City Builder Bits 1.0 by Kay Lousberg. A subset of its glTF files (21
models, about 780 kB) is committed unmodified under `assets/`.

**Why.** CC0, fetchable from a public repository, one shared palette texture, and its props are small enough for a
50,000-object town: a bench is 44 triangles, a bush 72, buildings 435 to 1,333.

**Cost.** One vegetation model, and no characters. The Scale wing will need a second CC0 source for animated figures.

---

## D16. A first bake step exists from Phase 1, and the build runs it

**Decision.** `tools/bake` packs the kit's glTF files into one binary (`kit.bin`: float32 vertices, uint16 indices), a
manifest and the palette texture, under `apps/lab/public/baked/`. `npm run build` and `npm run dev` run it first. The
runtime reads that format directly; three's glTF loader is not shipped.

**Why.** ARCHITECTURE says baked output is a build product and is not committed, so a deployed build has to bake. About
forty small requests become three, and the loader stays out of the first-frame budget (its size was not measured). The
reader is about 150 lines and only accepts what the kit uses.

**Alternatives.** Commit the baked files (contradicts ARCHITECTURE). Load the glTF files at run time with three's loader
(more requests, more code, and per-file URLs fight Vite's hashing).

**Reopen when.** Spike S3 chooses the chunk payload format; the kit should use the same one.

---

## D17. Scope widens to how games build worlds

**Decision.** Cutaway teaches real-time graphics and game techniques, not only rendering. A Worlds wing (E6.1 to E6.9,
with E3.6 as its finale) covers procedural generation: seeded placement, noise terrain, voxel worlds, generated
dungeons. Exhibits there may teach a content or design technique, as long as they keep the five beats.

**Why.** The human asked for it, on 2026-11-30, and said drifting toward game design is the intent. It was already half
true: E4.2 Flow is pathfinding and E7.2 Siege is a playable slice. The wing also pays rendering back: voxel meshing
(E6.3, E6.4) and portal culling (E6.6) are rendering techniques that need a generated world to stand on.

**What stays fixed.** One idea per exhibit, a break-it switch, a number on screen, determinism (D9), headless logic with
tests on counts. A generator that cannot be switched off or shown is a tech demo, not an exhibit.

**Voxels are a second look.** EXHIBITS says one art kit. Voxel terrain is allowed in this wing only: flat-shaded blocks
colored from the kit's palette, no per-block textures. That keeps it visually next to the kit and keeps it our own look
instead of a copy of an existing game's.

**Alternatives.**

- Keep generation as the single side quest E3.6. Too small for what the human wants to learn.
- A separate project. Would throw away the shell, the X-ray kit and the learning loop, which are the expensive parts.

**Reopen when.** The wing's exhibits stop fitting the five beats, or the track starves the numbered phases.

---

## D18. Lint and format follow canopy's

**Decision.** Cutaway's lint and format configuration is taken from canopy (github.com/eddieland/canopy), the human's
other agent-written project, and adapted: 120 columns for every file type, set once in `.editorconfig`; canopy's oxfmt
style (single quotes, no semicolons, trailing commas, sorted imports) with Markdown wrapped at the print width; oxlint
with every rule of the correctness, suspicious, pedantic and perf categories as an error, and style and restriction
rules named one by one; a rule turned off only with a commented reason; warnings fail the lint; the compiler refuses
unused locals and parameters and implicit returns.

**Why.** The human asked for it, on 2026-11-30. One taste across both projects means an agent, or the human, moving
between them reads the same code. The principle behind the configuration is canopy's too: a convention a tool can check
or apply is a rule in the tool, not a point for review.

**What differs, and why.** Cutaway keeps `typescript/no-unsafe-type-assertion` on, which canopy turns off (D4: an
assertion is where generated code hides a wrong guess). It allows a number in a condition, since `length || 1` is the
math's guard and canopy's reason for refusing it is JSX. `technique.ts` keeps its `!` and the notes beside its lines,
because it is written for a learner. Canopy's React, Tailwind and Vitest rules have nothing to check here.

**The checks beyond oxlint are canopy's too.** rumdl lints Markdown with every default rule. editorconfig-checker holds
every other file to `.editorconfig`, so a line over 120 that the formatter cannot break fails. actionlint and zizmor
check the workflow, whose actions are pinned to a commit. The human waived the dependency policy for these on
2026-11-30. rumdl is a dev dependency; the other three have no proper npm package, so `npm run lint` runs them through
`uvx` at a pinned version, which needs uv on the machine.

**Not taken yet.** eslint-plugin-jsdoc, which makes canopy require a doc comment on every export and on each field of an
exported interface. Cutaway has 355 of those without one; writing them is its own change.

**Alternatives.** One configuration package both projects extend. It would be a dependency here, and most of canopy's
file is about React and Tailwind; copying the shared part and noting the differences is less machinery.

**Reopen when.** The two configurations drift far enough to be worth a shared package, or the doc comments get written.

---

## D19. Agents check their work with the capture harness, not a scene-inspection server

**Question.** An agent cannot see the canvas. What does it use to find out whether a scene rendered, on a desktop and on
a phone-shaped screen?

**Decision.** Extend `npm run capture` (D5, D13): a phone viewport for each exhibit's first shot, a blank-canvas check,
and draw calls and triangles printed per shot. No new dependency. The agent then opens the saved PNGs.

**The alternative weighed.** `threejs-devtools-mcp` 0.5.0 (DmitriyGolub, MIT), added through `.mcp.json` and run with
`npx`. It gives an agent a live scene tree, material and texture inspection, screenshots and a performance audit over a
WebSocket bridge injected into the page.

|                    | Capture harness                                                            | threejs-devtools-mcp                                                                                                            |
| ------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| New dependencies   | None. Playwright is already here                                           | Four direct (`@modelcontextprotocol/sdk`, `puppeteer-core`, `ws`, `zod`) and their trees, fetched by `npx` outside the lockfile |
| Supply-chain rules | Covered by the lockfile, `ignore-scripts` and the release cooldown         | A bare `npx` runs whatever version is newest; pinning it in `.mcp.json` fixes the top package only                              |
| Context cost       | A dozen lines of output per run, plus the images the agent chooses to open | 69 tool definitions loaded into every session, used or not                                                                      |
| Runs in CI         | Yes, and already does                                                      | No. It is an interactive tool                                                                                                   |
| Repeatable         | Yes: fixed seed, fixed frame count, a URL per shot                         | No: it looks at whatever the open tab is doing                                                                                  |
| What it adds       | Nothing new to learn                                                       | Ad-hoc questions: "why is this mesh invisible", a live scene tree, live material tweaks                                         |
| Fit with this repo | Reads our own HUD counters, which are the lesson                           | Reads three's scene graph, where our slot-list instancing shows 50,000 objects as about twenty meshes. Not tried here           |

**Why.** The questions an agent has to answer before reporting done are "did it draw", "are the counters in range",
"does the portrait layout hold", and "did anything log an error". The harness answers all four, deterministically, in
CI, for nothing. The MCP server's strength is interactive debugging, which is a different job, and it would be the first
tool here installed from outside the lockfile.

**What it does not do.** It cannot answer "why is this object missing" without a code change and another run. Scene
objects are to be given a `.name` (AGENTS.md rule 9) so that a scene dump, or an inspection tool added later, is
readable.

**Reopen when.** An agent session is lost to a bug the screenshots could not explain. Then try the server from a
developer's own user-level MCP configuration first, which costs the repository nothing.

---

## D20. Chunks are recipes; the kit is a mesh table (spike S3)

Answers the "reopen when" of D16.

**Question.** A small in-house binary layout decoded in a worker, or glTF per chunk?

**What was compared.** Three payloads for the same chunk, each decoded 50 times; the table gives medians for the
lightest, a typical and the heaviest chunk of the baked world.

- _Recipe._ Which kit models stand where: 8 bytes per instance. The decoder expands it against the kit's mesh table into
  vertices.
- _Geometry binary._ The chunk's own merged vertices in an in-house layout: float32 x 8 per vertex, uint16 indices.
  Decoding is reading two counts and making two views.
- _GLB._ The same merged vertices as binary glTF, read with three's `GLTFLoader`.

| Chunk    | Vertices | Recipe bytes (gzip) | Geometry bytes (gzip) | GLB bytes (gzip)    | Recipe decode | Geometry decode | GLB decode |
| -------- | -------- | ------------------- | --------------------- | ------------------- | ------------- | --------------- | ---------- |
| Lightest | 4,766    | 380 (394)           | 176,600 (70,131)      | 177,424 (70,634)    | 0.12 ms       | 0.004 ms        | 0.33 ms    |
| Typical  | 13,523   | 628 (644)           | 480,964 (143,591)     | 482,420 (144,212)   | 0.27 ms       | 0.005 ms        | 0.45 ms    |
| Heaviest | 39,023   | 348 (311)           | 1,384,512 (379,990)   | 1,388,516 (381,439) | 0.77 ms       | 0.008 ms        | 0.88 ms    |

Those times are Node 26 on the agent's cloud machine, measured 2026-11-30 with `node tools/spike-s3/src/node.ts`. In a
worker in headless Chromium 158 on the same machine (`node tools/spike-s3/src/browser.ts`, timer resolution 0.1 ms):

| Chunk    | Recipe | Geometry | GLB    | Recipe plus occlusion bake (D23) |
| -------- | ------ | -------- | ------ | -------------------------------- |
| Lightest | 0.2 ms | 0.0 ms   | 0.4 ms | 2.3 ms                           |
| Typical  | 0.3 ms | 0.0 ms   | 0.7 ms | 6.4 ms                           |
| Heaviest | 1.0 ms | 0.0 ms   | 2.1 ms | 11.6 ms                          |

**On a phone.** Not measured. Open `/spike-s3.html` on the deployed site (or the dev server) on each reference phone; it
runs the same benchmark in a worker and shows the table.

| Chunk    | Phone 1: recipe / geometry / GLB / recipe plus bake | Phone 2: recipe / geometry / GLB / recipe plus bake |
| -------- | --------------------------------------------------- | --------------------------------------------------- |
| Lightest |                                                     |                                                     |
| Typical  |                                                     |                                                     |
| Heaviest |                                                     |                                                     |

**Decision.** Chunks ship as recipes. The kit ships as one mesh table, `kit.bin`, with its model table inside the file.
Both layouts are in `packages/core/src/baked.ts`, and the vertex layout a recipe expands into is the mesh table's own,
so one format describes both ends: that is how the kit bake "uses the same format".

**Why.** Size settles it. The whole 1,024-chunk world is 443 kB as recipes; as geometry it would be about 500 MB raw,
perhaps 150 MB gzipped. Decode time does not separate the candidates: all three are under a millisecond per typical
chunk, off the main thread. GLB adds nothing a recipe lacks, costs a 249 kB worker bundle for the loader, and is no
smaller than the plain geometry binary.

**What it changes downstream.** With files this small the network is bound by latency, not bandwidth, on any realistic
link. That is why E3.3's concurrency switch behaves as it does (D21), and why decode would be too cheap to demonstrate
in E3.4 without the occlusion bake (D23).

**Cost.** A chunk can only contain kit models. Terrain, or anything unique to one place, needs a geometry section added
to the chunk layout.

**Reopen when.** A world needs unique geometry per chunk, or the phone column shows expansion to be slow.

---

## D21. The simulated network, and what the concurrency cap is for

**Decision.** The simulated transport gives every request a latency, then bytes at a rate shared equally by all
transferring requests, and a seeded chance of failing part-way. Presets: 4G is 165 ms and 1,125 kB/s; 3G is 560 ms and
200 kB/s; slow 3G is 2,000 ms and 50 kB/s. E3.3 keeps the cap at six, the per-host limit of HTTP/1.1.

**Where the presets come from.** They are modeled on Chrome DevTools' throttling presets as the agent remembers them.
They were not checked against DevTools, and they are nominal: use them to compare settings, not as claims about a
network.

**Finding.** The catalog says of E3.3's third break-it switch: "No concurrency cap: everything arrives late." The
journey simulations say that is true only when bandwidth is the limit. With chunk recipes (D20) it never is on the
presets: each request is one round trip, so six at a time is the bottleneck, and removing the cap makes every preset
_better_ (slow 3G at 8 m/s: 2,743 hole-ticks with the cap, 0 without). On a link thin enough to be bandwidth-bound (6
kB/s) the catalog's sentence holds: 2,172 hole-ticks with the cap, 23,822 without. Both are asserted in
`packages/stream/src/journey.test.ts`.

**What was done.** The switch does what its label says, the bandwidth slider goes down to 4 kB/s so the regime where the
cap matters can be reached, and the result is written up in the exhibit's notes.

**Proposal, for the human to decide.** Either reword the catalog line to "No concurrency cap: on a thin link, everything
arrives late", or raise the default cap (twelve would roughly halve the wait on 3G). The first is the honest lesson: a
cap trades round trips against dilution, and which one hurts depends on what is scarce. Nothing in EXHIBITS.md was
reworded.

**Not modeled.** Per-request overhead (headers are a real fraction of a 600-byte file), connection setup, HTTP/2
prioritization, and the browser's own six-connection limit over HTTP/1.1, which would cap the real requests behind the
simulated ones.

**Reopen when.** Chunks get heavy enough to be bandwidth-bound on a real preset, or a phone on a real mobile network
disagrees with the model.

---

## D22. The streamed world is 32 by 32 chunks and wraps

**Decision.** The world E3.3 and E3.4 share is 32 x 32 chunks of 24 m (768 m across), generated per chunk from a seed,
and it wraps at its edges. Chunk coordinates are unbounded integers; the catalog maps them onto the baked world
modulo 32.

**Why wrap.** "Five minutes without reaching an edge" at the top speed of 40 m/s is 12 km. A world that size is 250,000
chunks. Wrapping gives travel without end from 1,024 chunk files (443 kB) and a 19 kB manifest, and it needs nothing
special at the seam: every chunk has half a street along each edge, so any chunk fits beside any other, and the district
noise is built to tile.

**Cost.** The world repeats every 768 m: after 96 seconds in a straight line at the default 8 m/s, and after 19 seconds
at 40 m/s. A viewer flying straight will recognize a block. The districts make the repeat less obvious, not invisible.

**Alternatives.** A bigger finite world (4,096 chunks would be 1.8 MB and repeat half as often). Hashing coordinates
onto a library of chunk files, which never repeats as a whole but loses the districts and stops being "a world that was
baked".

**Reopen when.** The repeat is noticed in practice, or E3.6 Infinite arrives and generates chunks at run time from the
same generator.

---

## D23. The decode worker bakes ambient occlusion

**Decision.** After expanding a recipe, the worker bakes per-vertex ambient occlusion: for each vertex, twelve fixed
directions are tested against the ground and against the bounding boxes of up to ten neighboring objects within 2.2 m.
The result is stored as the length of the vertex normal, so the vertex layout does not change.

**Why.** Two reasons, and the second is the honest one.

1. The stage has no shadow maps, and merged low-poly geometry with no contact shading floats. Baked occlusion grounds
   buildings and darkens the gaps between them, at no cost per frame.
2. Without it, decoding a chunk takes 0.3 ms (D20) and E3.4's first lesson, "decode belongs in a worker", could not be
   shown: moving 0.3 ms onto the main thread hitches nothing. With the bake a typical chunk is 6.4 ms in a worker in
   desktop Chromium, which is a real stage of work with a real reason to be off the main thread.

**Cost.** Chunks arrive later by the decode time (a typical chunk, 6 ms here; unknown on a phone, probably several times
that). Self-occlusion is ignored: an object is shaded by the ground and its neighbors, not by its own overhangs.

**Alternative.** Leave decode cheap and accept that E3.4 has two demonstrable causes, not three. That is the choice if
the phones show the bake making chunks arrive late.

**Reopen when.** The phone column of D20 shows the bake costing more than about 30 ms a chunk, or a real shadow
technique arrives.

---

## D24. Uploads are forced, timed, and sliced by mesh

**Decision.** A decoded chunk is cut by the worker into parts of at most 8,192 vertices (16,384 in E3.3). Each part
becomes its own geometry and mesh, and is uploaded by `GeometryUploader`: it draws the geometry's first triangle into a
1 x 1 off-screen target with a trivial material, which makes three create the vertex and index buffers there and then.
The streamer uploads parts nearest first until the frame's upload budget is spent, and always at least one.

**Why.** three creates GPU buffers lazily, inside the first render that needs them. For streaming that is the wrong
moment three times over: the cost lands mid-frame, it cannot be measured apart from the render, and it cannot be spread.
Forcing the upload gives a call that can be timed and counted, and that is all "time-sliced upload against a per-frame
budget" needs. The vertices are interleaved in one buffer, so one draw uploads positions, normals and UVs together.

**Alternatives.**

- _Update ranges on one pre-sized buffer._ three supports them, but creating the buffer copies its full size regardless,
  so slicing saves nothing.
- _A pool of fixed-size buffers written in ranges._ Slices of any size and no extra draw calls, at the price of memory
  sized for the largest chunk times the pool.
- _`BatchedMesh`._ It manages an arena like this, but its uploads cannot be seen or scheduled, and rule 4 keeps its
  culling off anyway.
- _The raw device._ Not needed.

**Cost.** One mesh, and so one draw call, per part: a chunk is one to three draws. E3.3's observer view shows every live
chunk in two views and reaches 140 to 190 draw calls, around the budget of 150. An extra, empty render pass per slice.
Meshes are pooled and reused, because three keeps a render object per mesh for as long as the mesh exists. And three
keeps the CPU copy of each buffer, so memory in use is about twice what the budget counts.

**Not verified.** Everything above was run on the WebGL 2 backend on a software renderer (D13), where one slice costs 5
to 13 ms: more than E3.4's whole 4 ms allowance. On a real GPU it should be a small fraction of that. It has not been
measured on one, and it has not run on the WebGPU backend at all.

**Related.** A pipeline's compile time cannot be forced or timed the same way: three compiles inside its render call.
E3.4 infers it as the render call's excess on a frame that draws a material for the first time. Warm-up is three's own
`compileAsync`.

**Reopen when.** A phone shows one slice over budget (make parts smaller, or move to pooled buffers), or the draw-call
count in the observer view hurts.

---

## D25. Geometry we generate is colored from the kit's palette, not built from kit pieces

**Decision.** Noise terrain (E6.2), voxel blocks (E6.3) and dungeon walls and floors (E6.5, E6.6) are meshes we build,
with their UVs pointed at swatches of the kit's one palette texture. `KIT_SWATCH` in `core` names the swatches. Kit
pieces furnish them: a town on the terrain, boxes and benches in the rooms.

**Why.** The catalog says of E6.5 "walls and floors are kit pieces". The kit is a city kit (D15): it has no wall, floor
or terrain piece. D17 already allows voxel terrain "colored from the kit's palette"; this applies the same rule to
everything else the Worlds wing has to generate, so it sits beside the kit's own models under the same light.

**Alternatives.**

- _A second CC0 kit with dungeon pieces._ It would look better indoors. It is a second art style, more bytes before
  first frame, and a bake step for it; and a portal-culled dungeon wants its geometry grouped by room, which a kit of
  tiles does not give for free.
- _Scaled kit boxes as walls._ Instances take one uniform scale, so a wall would be thousands of small boxes.

**Cost.** Dungeons look plain. Colors are picked by eye from a picture of the texture; if the kit's texture is replaced,
the table has to be redone.

**Reopen when.** A dungeon exhibit needs to look like a place, not a diagram.

---

## D26. A dungeon is one mesh drawn by index list, and its corridors are straight by construction

**Decision.** Two choices that E6.6 forced on E6.5.

1. The dungeon is a single mesh. Its triangles are grouped by cell (room or corridor), and culling copies the visible
   cells' runs of indices into a dynamic index buffer when the visible set changes (`DungeonView` in `gfx`).
2. The generator fixes where each corridor crosses its cut before it places any room, and makes the two rooms cover that
   row or column. Corridors are therefore straight, one tile wide, and touch nothing but their two rooms.

**Why.** (1) is D12's idea again: culling is writing a shorter list. A mesh per cell would be up to 160 draw calls with
portals off, over the budget of 150, and twice that in the observer's two views. (2) is what makes portal culling
correct without special cases: every opening between two cells is one doorway rectangle, so a line of sight can only
pass from cell to cell through a portal. An L-shaped corridor that crossed another would be an opening no portal
describes.

**Alternatives.**

- _A mesh per room._ Simpler, and the draw-call counter would then show the technique. It is what most engines do.
- _L-shaped corridors, with junctions as cells._ More varied dungeons; a harder generator and a harder proof.

**Cost.** With portals off the draw-call counter does not move; the exhibit shows "dungeon triangles" instead. Rooms are
sometimes stretched to reach a doorway. Dungeons are tidier than a designer would want.

**Not verified.** The index buffer is rewritten through update ranges on a dynamic attribute. That has run on WebGL 2 on
a software renderer only.

**Reopen when.** A phone shows the index upload to cost more than the draws it saves, or a dungeon needs bends.

---

## D27. Voxel chunks are meshed in the worker pool, with no main-thread path (spike SW1 reworded)

**Question.** The roadmap had spike SW1 ask how long one 32-cubed chunk takes to mesh on the main thread of a phone, "to
decide whether E6.3 can ship before the worker pool exists". The pool was built in Phase 3, before E6.3.

**Decision.** E6.3 meshes every chunk in workers and has no code that meshes on the main thread. `stream`'s decode pool
became a general `WorkerPool` (a queue, one job per worker, cancellation, transferable results); decoding is one job
type on it and E6.3's meshing is another, with its own worker file inside the exhibit. SW1 now asks whether a
main-thread fallback is ever needed, and its phone measurement is still open.

**Why.** A chunk takes 2 to 6 ms to fill and mesh on the agent's machine, and phones are several times slower: on the
main thread that is a missed frame per chunk, 128 times over at load and once per edit. A worker makes the question of
how long it takes one of latency, not of hitches. And a chunk needs nothing from its neighbors (its border is computed
from the terrain function), so the job is a few numbers in and four buffers out.

**Alternatives.**

- _Mesh on the main thread, sliced across frames._ No workers to start; the slicing is its own scheduler.
- _A separate pool class for meshing._ Less change to `stream`, and two copies of the queue and cancellation logic.

**Cost.** An edit shows a frame or two late, when the worker replies. A browser where module workers do not start shows
nothing. The mesher runs from an exhibit's own worker file, so E3.6 will have to move it to a package to reuse it.

**On the phone.** SW1 came back from the iPhone on 2026-12-04: four cores, 128 chunks meshed in workers, the last in
about a millisecond, and each of 54 edits seen within a frame or two. No fallback is needed, and the decision stands.

**Reopen when.** A phone's workers fail to start or fall behind, or E6.4 and E3.6 need the mesher outside this exhibit.

---

## D28. The voxel world and the greedy mesher live in `core`

Answers the "reopen when" of D27.

**Decision.** `packages/core/src/voxel.ts` holds the block world: the terrain function, the block kinds and their
colors, and `fillChunk`. It moved out of E6.3's `technique.ts` when E6.4 needed the same chunks. The greedy mesher,
`packages/core/src/greedy.ts`, was written there from the start, not in E6.4's `technique.ts`, because E3.6 was built in
the same change and meshes every chunk with it. Each exhibit still has its own worker file: E6.3's builds faces, E6.4's
builds quads with the data its Lens outline needs, E3.6's builds whole columns in upload slices.

**Why.** Exhibits do not import each other, so anything two of them share goes down a layer (AGENTS.md). It is the same
move E2.2's plane tests made when E6.6 arrived, and the exhibit's `technique.ts` keeps what is its own and points at the
rest.

**Alternatives.**

- _One shared voxel worker in `stream`._ One worker file for three exhibits. The three want different outputs (faces
  with edits, quads with outline data, columns in slices), so it would be one worker with three modes.
- _Write the mesher in E6.4 and move it when E3.6 lands._ The letter of "move it when a second exhibit needs it", and a
  file written to be moved a commit later.

**Cost.** E6.3's and E6.4's `technique.ts` are no longer the whole page: each opens by sending the reader to `core`. And
`core` code may not use `!` on typed-array reads, so the shared half reads a little heavier than the exhibit half.

**Also decided here.** The terrain gained patches of moss, so that flat ground is not one block kind and E6.4's "merge
across colors" has something to show. E6.3's face counts did not change.

**Reopen when.** A voxel exhibit needs something the shared chunk cannot hold: caves (E6.8) want a density field, not a
height.

---

## D29. A generated world streams through a generator transport, in a frame around a movable origin

**Decision.** Three choices that E3.6 Infinite forced.

1. The generator is a `Transport` (`packages/stream/src/generator.ts`). Its `fetch` reads a chunk's coordinates out of
   the URL and returns the generated bytes. A transport may declare `generates`, and the streamer then counts its bytes
   as generated, not downloaded. Nothing else in the streamer changed.
2. The concurrency cap is the number of workers.
3. The scene lives in a small frame around an origin measured in chunks. Only the generator adds the origin to a chunk's
   coordinates. The origin is in the link (`at`), and a link far from it is re-centered when it opens.

**Why.** (1) is the lesson: the same scheduler, another source. Putting the generator at the transport stage, and not at
the decode stage behind a transport that returns nothing, means the cap, the priority order and cancellation all act on
generation, which is the expensive step. (2) follows: a job beyond the workers would wait in the pool's first-come
queue, where the streamer can no longer put a nearer chunk ahead of it. (3) was found by a capture 300 km from the
origin, which tore: three r187 multiplies the view and model matrices on the GPU in 32-bit floats.

**Alternatives.**

- _A new "source" interface for the streamer, with fetch-and-decode as one implementation and generate as another._
  Cleaner types, and a rewrite of the class E3.3 and E3.4 are tested against.
- _`renderer.highPrecision = true`._ three's own answer: it multiplies the two matrices on the CPU. It is a setting of
  the shared renderer, it changes every exhibit's shaders, and world positions in the fragment stage (fog, the island
  fade) would still be 32-bit.
- _Rebase the origin while traveling._ Truly unbounded in one sitting. Every record in the streamer would need new
  coordinates at once, or the world dropped and remade.

**Cost.** The memory budget charges every generated chunk the same estimate, because a chunk's size is not known before
it is made. In one sitting without a reload, about 50 km of travel is where shimmer would begin. `chunkKey` holds
coordinates to 32,767 chunks from the scene's origin, which is further than that.

**Not verified.** Phones: how long a chunk takes in a worker there decides whether the journeys' "no holes" holds, and
the journeys show the edge (one worker at 200 ms a chunk fails at 40 m/s).

**Reopen when.** A phone cannot keep up, or someone walks 50 km.

---

## D30. The capture harness can compare two shots pixel by pixel

**Decision.** A check in `tools/capture/src/shots.ts` may say `samePixelsAs`: the shot's scene must match an earlier
shot's, with at most so many pixels differing by more than a tolerance. The harness logs both the count of pixels that
are not exactly equal and the count over the tolerance, and writes a picture of where they are.

**Why.** E6.4's catalog entry is done "when the two meshes are pixel-identical in a capture". The comparison showed they
are not: 2,057 of 518,400 pixels differ visibly between the merged mesh and one quad per face, single pixels along
edges, while the same mesh drawn twice differs by none. That is greedy meshing's T-junction cracks, counted. The check
asserts the picture stays the same but for that many pixels.

**Alternative.** Hold E6.4 to zero differing pixels, by adding vertices at T-junctions. It would give back a good part
of what merging saves, to hide an artifact the exhibit is meant to show.

**Cost.** The catalog's sentence is not met as written. Nothing in EXHIBITS.md was reworded; the proposal is "the two
meshes differ only by T-junction cracks, counted in a capture".

**Reopen when.** A real GPU gives a different count, which it will: rasterizers differ in how they round.

---

## D31. E3.1's staged load is a recorded replay of the real files' sizes

**Decision.** Four choices in E3.1 First Frame.

1. The load the viewer watches is a replay. A loader (`StagedLoad`) runs to the end on the simulated transport when a
   setting changes; the exhibit plays the record back on the simulation clock.
2. The manifest's sizes are the real files' sizes where a page can know them (layout, models, palette), and constants
   measured from the production build where it cannot (the page's own script, the decode worker).
3. "First frame" is the first pixels: the stage and its streets, which need the page's code and nothing else.
4. The catalog's fifth stage, light, is the decode worker's script.

**Why.** (1) The site has already loaded by the time anyone opens an exhibit, so a staged load can only be shown again,
not shown. A record makes it repeatable for a seed, lets pause and single step work, and keeps the loader itself honest:
it is ordinary code against a `Transport`, tested headless. (2) The lesson is about this site's own startup, so the
numbers should be its own. (3) is the catalog's question read literally: "what has to arrive before the first pixel?".
(4) Nothing the site downloads is light; the worker that bakes occlusion (D23) is the nearest true thing, and it makes
"the exhibit's own code split into stages" real.

**Alternatives.**

- _Throttle the real fetches._ What E3.3 does, with the simulated transport in front of the real one. The page's script
  cannot be fetched again by itself, and the cache would answer the rest.
- _Read sizes from the browser's resource timing._ True for one visit; different in development, in production and with
  a warm cache, so no capture could assert on it.
- _Invent a lightmap file._ A fifth crate of a satisfying size, for a file that does not exist.

**Cost.** The two code sizes are typed in and will drift: they were 246 kB and 2.2 kB gzip on 2026-11-30. Data sizes are
on disk, not as served. The time-to-first-frame budget this exhibit checks, half a second at simulated 4G, is its own
proposal; ARCHITECTURE has none.

**Reopen when.** The build can write its own sizes into a manifest (then the constants go), or a real first frame is
measured on a phone and disagrees with the model.

---

## D32. E2.3 culls through a list of visible objects, and the slot list is only as long as what can be seen

**Decision.** Three choices in E2.3 Divide the World.

1. `cullGrid` and `cullBvh` write the numbers of the visible objects to a list, in the order they are found. A counting
   sort by kind then packs them into the slot list, one stretch per model.
2. `InstanceSet` takes a `slotCapacity`. E2.3's is 65,536 for 500,000 objects.
3. Both structures are in one file, `core/hierarchy.ts`, built on the same three-way test and the same "order" list
   where a group is a contiguous stretch.

**Why.** (1) E2.2 keeps each model's objects in one run and culls run by run, which works because it visits every
object. A hierarchy visits regions, and a region holds every kind. Sorting what survives costs time in proportion to
what is visible, which is the point of the exhibit. (2) The slot list is a texture uploaded whole every frame. Sized for
everything that exists it would be 2 MB a frame to say which 7,000 objects to draw. (3) The two are the same idea with
different groups, and reading them side by side is the lesson of the "grid or tree" switch.

**Alternatives.**

- _One structure per kind of object._ No sort afterwards; eighteen trees to build and walk, most of them nearly empty
  under any one frustum.
- _Upload only the part of the slot texture that changed._ three r187 uploads a data texture whole.
- _Sort the objects along a space-filling curve and cull runs of that._ A grid by another name, and one more idea than
  the exhibit has room for.

**Cost.** If more than `slotCapacity` objects are ever visible, the rest are not drawn; the far plane's slider stops
before that. The instance data for half a million objects is 16 MB on the GPU and as much again on the CPU.

**Finding.** On this town a uniform grid tests as few objects as the tree and builds ten times faster. The town is
evenly dense, which is a grid's best case. The exhibit shows both and does not pretend the tree wins.

**Not verified.** A phone. Brute force over 500,000 objects is 6.4 ms in Node, which should be an obvious spike on a
phone, and the 16 MB float texture has only been made on WebGL 2 on a software renderer.

**Reopen when.** A phone cannot hold the instance texture, or an uneven world arrives where the two structures differ.

---

## D33. Vercel Web Analytics, from a script tag and no package

**Decision.** The lab's page loads Vercel Web Analytics with one `<script defer src="/_vercel/insights/script.js">`. A
small plugin in `apps/lab/vite.config.ts` adds the tag, and only when the build runs on Vercel (`VERCEL=1`). The spike
page is not counted.

**Why.** The site is public and nothing said whether anyone opens it, on what kind of device, or which exhibit they land
on. Vercel already hosts the site and serves the script from the deployment's own origin, so there is no third party, no
cookie and no consent banner. The script reads `location`, so the `?x=…` of an exhibit is part of the page it reports.

**Alternatives.**

- _The `@vercel/analytics` package._ Vercel's documented route for a bundled app. It is a dependency whose main job is
  to insert this same tag, and the dependency policy says no to that.
- _The tag written into `index.html`._ Simpler, but every build asks for the script: the dev server, `npm run capture`
  and a local preview would each log a 404, and the capture fails on a console error.

**Cost.** About 2 KB more on the first load, deferred, from the same origin. Custom events (`window.va`) are not set up;
add the queue stub when something is worth counting.

**Not verified.** That page views arrive. Web Analytics has to be turned on for the project in the Vercel dashboard
first; until then the script is a 404 on the deployed site.

**Reopen when.** A custom event is wanted, or the host changes (D11), which takes the script with it.

---

## D34. E2.1 draws the same instances in pieces, and plots the tax in the world

**Decision.** Two choices in E2.1 The Draw Call Tax.

1. The comparison path is `InstanceSet.setPerDraw`: the run of one model is drawn by several meshes, each given its own
   stretch of the slot list, up to a cap of 1,700 pieces a model. Nothing else about the draw changes.
2. The plot of renderer time against draw calls is drawn in the scene with debug lines, facing the camera.

**Why.** (1) To show that a draw call has a price, everything but the number of calls has to stay the same: the same
shader, the same textures, the same triangles. Cutting one instanced draw into pieces changes only the count. (2) Rule
11: the lesson is in the world. A chart in the HUD would be text beside the canvas.

**Alternatives.**

- _One ordinary mesh per object, each with its own matrix._ What "no instancing" usually means, and what E1.1's break-it
  switch does for 56 objects. For 20,000 it also changes the shader and how transforms reach the GPU, so the line would
  measure more than calls.
- _A plot widget in `shell`,_ beside the seismograph. Easier to read on a small screen; not in the world.

**Cost.** The price measured is three's own per-call work plus the driver's, on whatever backend is running. On the
software renderer it is about 0.3 ms a call, which no phone will reproduce. A piece is a mesh, and three keeps a render
object per mesh, so 2,000 of them stay allocated once the slider has been to the far end.

**Reopen when.** The phones show the plot is not a line (then something other than calls is being measured), or the
chart cannot be read in portrait.

---

## D35. LOD chains: weld, simplify, split again, and end in a box

**Decision.** Five choices in the bake's second version (`tools/bake/src/lod.ts`, `simplify.ts`).

1. Every kit model gets a chain of levels made with the meshopt simplifier that ships in three's addons
   (`examples/jsm/libs/meshopt_simplifier.module.js`, meshoptimizer 1.1 in r187): a half, a quarter, an eighth of its
   triangles and so on, each made from the original, each with the error the simplifier reports as a distance.
2. Before simplifying, vertices are welded by position and UV and their normals set aside. Afterwards each corner is
   given back the original vertex at its position that faces most nearly the way its new triangle does, normal and color
   together; a triangle whose corners still sit in different palette swatches takes one UV for all three.
3. The last level of every chain is the model's bounding box, ten triangles, each face in the palette color nearest the
   average color of the side it replaces. Its error is measured by sampling, since no simplifier made it.
4. A level that has lost a whole side of the model is thrown out, whatever error it reports.
5. Level 0 is the model in `kit.bin`. Everything below goes in a second mesh table, `kit-lods.bin`, in the same layout;
   `kit.json` says which entries are whose, with each level's triangles, bytes and error.

**Why.** (2) is forced by the kit. It is flat-shaded, so every corner of every face has a vertex of its own, and a
simplifier sees a mesh made of nothing but seams: given the kit as it is, it removes almost nothing. And the kit's color
is a UV into one small palette texture, so a triangle that straddles two swatches interpolates through every color
between them. (3) is the catalog's "flat impostor" in the one form a bake without a GPU can make: the simplifier leaves
a boxy building at 70 to 160 triangles, and a box says the same thing in ten.

**Found on the way.**

- Without the `Prune` flag a building stops at about a third of its triangles however low the target (366 of 1,333): its
  windows and awnings are separate parts, and edge collapse cannot remove a part. Without `Permissive` it cannot
  collapse across a color boundary, and the kit is mostly color boundaries.
- (4) came from a capture. Pushed to 80 triangles, the tallest building lost its roof: the simplifier reported an error
  of 0.49, which is true as a distance (every point of the missing roof is within half a meter of a wall) and a hole as
  a picture. The first version of (2) had the same blind spot in color: a roof triangle left with two wall corners was
  painted as wall. Comparing a shot with LOD against the same shot without showed both, as a town of colored roofs. An
  error in meters does not see a missing face. The rule now is that a side the original closes off (surface facing it of
  at least half the box's face) must stay at least a quarter closed, and a test holds every level of two buildings to
  the original's roof and wall colors.
- The same comparison showed far buildings, drawn as boxes, more colorful than the buildings they stood for. A box face
  had taken the _commonest_ color of its side, and a wall of solid brick is redder than a wall of brick and windows. A
  face now takes the average, in linear light, and the palette is searched for the nearest point to it. That needs the
  palette's pixels, so the bake has a PNG reader of its own (`png.ts`: Node inflates, sixty lines undo the scanline
  filters).

**The result.** 63 levels below the 21 originals, 8,894 triangles against the kit's 10,338, 597 kB against 606 kB. The
tallest chain is six levels (a taxi: 1,256, 628, 314, 156, 68, 39, 10). The per-model table is printed by `npm run bake`
and kept in E2.6's notes.

**Alternatives.**

- _`simplifyWithAttributes`, with UV as a weighted attribute._ Tried: the counts and errors came out the same as without
  it, and it still makes cross-swatch triangles.
- _`simplifySloppy`._ Vertex clustering: it ignores topology, so it reaches any count, and it smears a model into a
  blob. Kept in mind for D38 and rejected there for a different reason.
- _Each level made from the one before._ Errors would add up along the chain, and the figure recorded would no longer be
  a distance from the original.
- _A rendered impostor: a camera-facing quad with a picture of the model._ The catalog's stretch goal as written. It
  needs a renderer at bake time, and the bake runs in Node on the build machine.

**Cost.** The errors of the simplified levels are the simplifier's own estimates. A test measures three chains against
them by sampling and allows a quarter over; the bake does not measure every level. A distance is also all they are: (4)
catches a missing side, and nothing catches a subtler change of shape. The kit is small, so its chains are short: the
richest model has 1,333 triangles.

**Reopen when.** A model arrives that is not boxy (a statue, a tree with real foliage), or the phones show a level
switching visibly at one pixel of error.

---

## D36. LOD selection: one pixel of error, in CSS pixels, stepped up at once and down with room to spare

**Decision.** Six choices in `core/lod.ts`, `gfx/lod.ts` and E2.6 Far Enough.

1. A level is chosen by its error projected to pixels, and a pixel means a CSS pixel: the canvas's height as the page
   sees it, not its drawing buffer.
2. Hysteresis is one-sided. The moment the level drawn exceeds the allowed error, the finer one replaces it. A coarser
   level is adopted only when its error is under 80% of the allowance.
3. A switch is a dither, not a blend. For 0.3 s both levels are drawn, each keeping its own share of a screen-space
   noise pattern, with the threshold carried in the top byte of the object's entry in the slot list.
4. A level is one instanced draw per kind (D12 again): choosing a level is writing an object's number into a different
   stretch of the slot list, which is twice as long as the object count so that a fading object can be listed twice.
5. A chain may end in nothing at all, with the object's size as that level's error. E2.6's chains do.
6. E2.6's world is the town of E2.2, 50,000 objects, and its flight starts at a building's front.

**Why.** (1) The governor changes the drawing buffer under every exhibit. If the error were in device pixels, every step
of the governor would re-choose every level. It also keeps the counts the same on every screen of one shape, which the
capture tests need. (2) The promise is "never more than the allowed error", so the direction that would break it cannot
wait; only the direction that merely wastes triangles can. (3) Blending two levels needs them sorted and both
transparent; a dither needs neither, and each pixel is shaded once. (5) is what makes the catalog's "millions to
thousands" true: a town a kilometer away is 50,000 things that are each already a box, and a box cannot be simpler, only
absent. (6) The kit has no statue, and the bake has no way to make one worth looking at.

**What the captures show (960 x 540, seed 1, one pixel allowed).** At 4 m, 1.37 million of 5.27 million triangles in 62
draw calls. At a kilometer, 27,880 triangles in 11 draw calls, with 47,212 objects too small to draw. Choosing levels
for 50,000 objects takes 2 to 4 ms in headless Chromium on the agent's machine.

**Cost.**

- The selection visits every object every frame. 2 to 4 ms here is most of the script budget (5 ms) before a phone has
  been asked. E2.3's hierarchy is the fix if it is needed: objects in a far cell share a level.
- Leaving small objects out is the one place the picture is knowingly changed by more than a level's error: a thing half
  a pixel across still tints its pixel. At a kilometer the town with and without the technique is the same speckle to
  the eye and not the same pixels: see E2.6's notes for the count.
- On a phone, one CSS pixel is two or three device pixels, so "one pixel" is a looser promise there than on a desktop.
- While an object fades it is drawn twice. A fast flight has a few hundred objects fading at once.

**Alternatives.**

- _Distance bands per model._ What three's `LOD` object does, and what the exhibit is there to replace: it has to be
  tuned per model, per field of view and per screen.
- _Symmetric hysteresis, a band centered on the boundary._ Fewer triangles in the band, and the allowance is exceeded
  for half of it.
- _Alpha cross-fade._ Smoother on a still image. Sorting 50,000 instances per frame, or order-independent blending.
- _A generated statue of a few hundred thousand triangles._ It would make the hook literal and give the simplifier
  something to do. It is a second art style and megabytes of geometry for one exhibit.

**Reopen when.** A phone cannot afford the selection loop, or the dither can be seen crawling at 0.3 s.

---

## D37. E3.5 reuses E3.3's world

**Question.** Does Horizon need a larger world than the Conveyor's 32 by 32 chunks?

**Decision.** No. E3.5 draws the same 1,024 chunks, and reaches the horizon the same way E3.3 travels for ever: the
world wraps (D22). Past its own edge the walk down the tree starts again from another copy of the top tile, and at the
default view distance of three kilometers about sixty copies of the whole world are in view at once, each one mesh.

**Why.**

- _Bytes._ A stand-in costs bytes in proportion to its area divided by the square of its error, so every level of the
  tree costs about as much as every other, and all of them scale with the world's area. The tree over this world is 1.4
  MB beside 443 kB of chunks. A world four times the side would be 16,384 chunk files and about 30 MB before anything is
  drawn, to show the same six levels.
- _The lesson does not need it._ What the exhibit teaches is that a tile and its stand-in are interchangeable beyond a
  distance. Whether the far tile is a different place or the same place again changes nothing in the technique, and the
  walk, the errors and the loading are exercised to a depth of six either way.
- _Sharing._ The chunk files, the decode worker's expander and the ground are E3.3's, so the two exhibits show the same
  place with and without stand-ins, which is the comparison the break-it switch makes.

**Cost.** From 90 m up the repeat is there to be seen: the same pattern of districts every 768 m. A world that was
really three kilometers across would look like a place; this looks like a wallpaper of one. And "stand on a peak" is not
met: the world is flat (D38).

**Alternatives.**

- _A 64 by 64 or 128 by 128 world baked for E3.5 alone._ The honest horizon. 4 or 16 times the bytes and the bake time,
  and a second world for the capture and the cache to carry.
- _An island with an edge, falling off into the dark stage as the dioramas do._ No repeat, and a horizon 400 m away.

**Reopen when.** The repeat is what people remember, or Phase 8 builds the one continuous world, which should be this
exhibit's too.

---

## D38. The tile tree: a streamer per level, recipes near, blocks far

**Decision.** Eight choices in the tile tree (`core/hlod.ts`, `tools/bake/src/hlod.ts`) and E3.5 Horizon.

1. The tree is a quadtree whose leaves are E3.3's chunks: six levels, tiles of 24 m to 768 m, each level's target error
   twice the one below (0.2 m at level 1, 3.2 m at the top).
2. Each level is loaded by a `ChunkStreamer` of its own. A level is a grid of square tiles, which is what the streamer
   schedules; it is given that level's tile size and a load radius worked out from the error rule. `stream` did not
   change. The six share one simulated network and one worker pool.
3. Levels 1 and 2 are recipes: the tile's objects, each at the simplest level of its LOD chain (D35) that the target
   allows, with anything smaller than the target left out. The decode worker expands them as it expands a chunk.
4. Levels 3 to 5 are meshes, and no simplifier makes them. The whole world is drawn into a height grid with one cell per
   target error, each coarser grid is made from the finer by joining four cells, and a tile's mesh is the tops and walls
   of its part of the grid, greedily merged. On the wire it is a list of rectangles, eight bytes each.
5. A tile is split only when all four of its children have arrived, and merges back only with room to spare.
6. Geometry is shared between copies of the same tile, so the sixty copies of the world at the horizon are one mesh on
   the GPU. The memory budget rations levels 0 to 2, shared out each frame by what each has to hold, and leaves the 21
   coarse tiles alone.
7. The "peak" is a height slider, opening at 40 m.
8. The allowed error opens at four pixels, where E2.6 allows one.

**Why.**

- (2) is the catalog's "loading goes through E3.3's scheduler", taken literally. The alternative was to teach the
  streamer about trees.
- (3) and (4) follow from what was measured. At an error of 0.2 to 0.4 m a building is still itself, simplified: D35's
  chains do that, and a recipe costs 8 bytes an object where a mesh costs kilobytes. From about 0.8 m a building is a
  box and cannot be simplified further, so the bake has to merge, and the two simplifiers on offer cannot: edge collapse
  never joins separate objects, and vertex clustering deletes any object smaller than its cell, which at 3.2 m is every
  building. A height grid keeps a block wherever half of one was, at every level, and the levels agree with each other
  because each is made from the one below.
- (4), the rectangles: the same mesh as vertices was 12 MB for the three levels. As rectangles it is 0.7 MB.
- (5) is what lets streaming be late without a hole: the parent is always there.
- (6) Without sharing, the first capture held 180 MB. And fixed shares starved one level while another sat idle: from 40
  m up no chunk is near enough to be wanted, so the chunks' share was memory nobody used.
- (7) The streamed world has no height, and its chunk format has no y (D20). A hill would be a second kind of content.
- (8) is memory. Halving the allowed error doubles every level's load radius and so quadruples what each level holds. At
  two pixels the phone-shaped capture (390 x 844) filled a 96 MB budget and drew tiles up to 2.9 px wrong for want of
  room; a desktop screen is taller still. At four the budget is not the limit on either.

**The result.** Level by level, from `npm run bake`: tile size, tiles, kind, triangles a tile, bytes on the wire for the
level, bytes decoded for the level.

| Level | Tile  | Tiles | Kind   | Target error | Triangles a tile | On the wire | Decoded  |
| ----- | ----- | ----- | ------ | ------------ | ---------------- | ----------- | -------- |
| 0     | 24 m  | 1,024 | chunk  | 0            | 9,063            | 443 kB      | 500.8 MB |
| 1     | 48 m  | 256   | recipe | 0.2 m        | 5,481            | 434 kB      | 103.0 MB |
| 2     | 96 m  | 64    | recipe | 0.4 m        | 10,334           | 384 kB      | 45.3 MB  |
| 3     | 192 m | 16    | mesh   | 0.8 m        | 8,659            | 544 kB      | 9.2 MB   |
| 4     | 384 m | 4     | mesh   | 1.6 m        | 7,387            | 116 kB      | 2.0 MB   |
| 5     | 768 m | 1     | mesh   | 3.2 m        | 7,948            | 31 kB       | 0.5 MB   |

The whole bake, kit and world and tree, takes under two seconds and writes 7.6 MB.

**Cost.**

- A tile swaps for its children in one frame. E2.6's cross-fade is not applied to tiles: both would have to be drawn and
  dithered, and the tiles of two levels do not share a material instance. The swap is within the allowed error and is
  still a pop, most of all where recipes give way to blocks at about 190 m.
- The mesh levels are flat-topped blocks in two colors a building. From above, a far district is a field of colored
  squares. Their recorded error is the cell size, which is a bound on where an edge can be, not a measurement.
- Stand-ins have no baked occlusion; they are shaded as if 86% open, to match the chunks on average.
- Six streamers tick every frame, and each has its own concurrency cap of four.
- A load radius is a circle about the camera, and what the walk needs is "the children of any tile that is too coarse".
  The circle has to cover a whole parent's diagonal beyond the split distance, so more is loaded than is drawn. The
  memory budget trims it, nearest first.

**Not verified.** Memory on a phone. The error is in CSS pixels of the canvas's height, so a tall portrait screen asks
for more detail than the capture's 540 pixels: about 2.4 times the ground at each level. The budget holds whatever the
screen, and what gives way is detail, which shows as "worst error" rising above the allowance. three also keeps a CPU
copy of every vertex buffer (D24), so real use is about twice the "memory" counter.

**Alternatives.**

- _Meshes at every level, made with meshopt from the merged chunks._ One kind of stand-in. About 20 MB for level 1
  alone, and at the coarse end the problem above.
- _One streamer that understands the tree._ Loads exactly the children of split tiles. A rewrite of the class E3.3, E3.4
  and E3.6 are tested against.
- _Load the top three levels whole at start and stream only the rest._ 21 files, 0.7 MB: simpler, and it would be honest
  to say so. Kept in the streamers so that every level shows its lifecycle in the observer's view.

**Reopen when.** The pops are what a viewer sees first (then dither tiles), or a phone cannot hold the budget.

---

## D39. The governor lives in `core`, and E5.3's Lens draws the scene twice

**Decision.** Four choices in E5.3 Fewer Pixels.

1. `ResolutionGovernor` moved from `gfx` to `core`. It is the same class; `kit` still owns the one instance per mounted
   exhibit, and now hands it to the exhibit as `gfx.resolution.governor`.
2. E5.3 lowers the governor's floor to half the CSS resolution. Everywhere else it stays at 1.
3. E5.3's Lens compares resolutions, and that takes two renders: the scene at the governor's resolution into an
   off-screen target, the scene again on the canvas at the device's resolution, and the first stretched over the second
   wherever the Lens is not (`ScaledFrame` in `gfx`). While it compares, the scene's materials are told the Lens is
   away.
4. The load is fog: up to 96 horizontal sheets of blended, noise-shaded pixels in one draw call. An autopilot thickens
   and thins it in a 36-second cycle and doubles the peak after any cycle in which the governor did nothing.

**Why.** (1) The governor never touched three; it is arithmetic on frame times. In `core` its tests run with the
exhibit's, and the exhibit's own test can put it on a modeled phone. (2) On a screen whose pixel ratio is 1 the governor
has nowhere to go between its cap and its floor, and the exhibit would show a flat line. (3) A canvas has one
resolution. The rule that the Lens is "a mix at the end of each material, never a second render" cannot hold when what
is being compared is the render itself. (4) Dynamic resolution only helps a frame whose cost is its pixels, so the load
has to be pixels and nothing else: the fog adds no draw calls and almost no triangles. And a fixed load would leave a
fast GPU idle and a slow one pinned, so the load looks for the edge of whatever it is running on.

**Cost.** With the Lens out the frame costs more than either resolution alone, the draw-call and triangle counters
double, and the governor, which only sees frame times, will lower the resolution further because of it. Dynamic
resolution by resizing the canvas reallocates the drawing buffer at every step; E5.3 shows the steps and does not
measure what one costs.

**Not verified.** Anything that depends on a real frame time. A capture runs at seconds a frame on a software renderer
with the governor switched off, so no capture shows the resolution move: the shots name a pixel ratio and photograph it.
What is tested is the logic, headless: the governor and the fog's autopilot on a modeled fill-bound phone hold 90% of
frames on budget where the same phone locked at native does not. Whether a real phone behaves like the model, how long a
resize takes there, and whether the fog is in fact the frame's cost on a tile-based GPU are for the device pass.

**Alternatives.**

- _A render-target scale instead of a canvas resize, always._ What most engines do: the interface stays sharp and no
  buffer is reallocated. It is a change to every exhibit's frame, and E5.3 is there to explain the governor as it is.
- _The plot as a widget beside the canvas,_ like E3.4's seismograph. Easier to read on a phone; not in the world (D34).
- _A "simulated slow device" switch_ feeding the governor a modeled frame time, so that every screen breathes. The plot
  would then show a number that is not the frame's.

**Reopen when.** A phone shows resizes hitching (then scale a render target), or the fog is not what slows the frame.

---

## D40. KTX2 textures from what three and Node already ship

Decided on 2026-12-01: the human accepted the proposal below for E3.2, with the memory bar labeled "uncompressed". It
was first written as a proposal because the bake's KTX2 half was left out of Phase 5: encoding "needs the Khronos `ktx`
command-line tool" (ARCHITECTURE), and nothing may be installed without asking. The proposal is kept as it was written;
"As built" at the end says what changed on the way.

**Question.** Can the bake write KTX2 files with what is already installed, well enough for E3.2 Sharpen on Approach?

**What is installed.** Checked in `node_modules/three` (r187) and Node 26 on 2026-12-01.

- `examples/jsm/libs/ktx-parse.module.js` exports `read`, `write` and `createDefaultContainer`: the KTX2 container can
  be written, with a level index, from Node.
- `examples/jsm/loaders/KTX2Loader.js` has a path for uncompressed formats (`createRawTexture`), which accepts
  `VK_FORMAT_R8G8B8A8_SRGB` and `_UNORM` with no supercompression or with Zstandard, and decodes the latter with the
  bundled `zstddec.module.js`.
- `node:zlib` has `zstdCompressSync`, and `inflateSync`, which is all a PNG reader needs.
- `examples/jsm/libs/basis/` is the transcoder only. There is no Basis or UASTC encoder anywhere in three.

**Proposal.** The bake reads CC0 PNG sources with the small reader it already has for the palette
(`tools/bake/src/png.ts`: inflate, then undo the five scanline filters), builds the mip chain by box filter, compresses
each level with Zstandard, and writes one KTX2 file per texture with `ktx-parse`. At run time E3.2 reads the file's
header and level index with one Range request, then fetches levels by Range, smallest first, and decompresses each in a
worker with `zstddec`.

**What that keeps of E3.2.** The whole streaming lesson: a level index, levels fetched by HTTP range, wanted level from
screen coverage, an LRU over levels, a memory bar and its budget. Spike S6 is unchanged.

**What it gives up.** The textures are RGBA8 on the GPU: four bytes a texel where a Basis file transcodes to one (ETC2,
ASTC or BC7). So the memory bar counts four times what a shipped game's would, and downloads are about PNG-sized. The
catalog's "transcode with Basis" becomes "decompress with Zstandard". As a lesson in _streaming_ texture levels this
loses nothing; as a lesson in _compressed_ textures it is not one.

**Alternatives.**

- _Install the Khronos `ktx` tool (or `basisu`) on the bake machine and in CI._ The real thing. A native binary in the
  build, which Vercel's build image does not have, so the outputs would have to be committed or the bake skipped there;
  and committing baked output is against rule 7.
- _A Basis encoder compiled to WebAssembly, as a dev dependency._ Runs anywhere Node does. A new dependency (rule 1).
- _Skip KTX2: one PNG per mip level,_ fetched whole. Nothing to write. No level index and no range requests, which are
  two of E3.2's four ideas.

**Not checked.** That `ktx-parse`'s `write` and `KTX2Loader`'s raw path agree on a file with Zstandard levels: no file
was written. That the host honors Range (S6). How long `zstddec` takes on a phone for a 2,048-pixel level.

**To decide.** Accept this for E3.2, with the memory bar labeled "uncompressed"; or approve one of the encoders.
_Accepted._

**As built** (`tools/bake/src/ktx2.ts`, `packages/core/src/ktx2.ts`).

- _The sources are JPEG, not PNG._ The CC0 photographs that exist at 2,048 pixels are published as JPEG (or EXR and PNG
  at many times the size). Committing JPEGs keeps eight textures at 15 MB in the repository, byte for byte what Poly
  Haven publishes, where PNGs of the same pixels would be about 70 MB. So the bake gained a small baseline JPEG decoder
  (`tools/bake/src/jpeg.ts`, about 300 lines): Huffman tables, the inverse DCT and YCbCr to RGB. It refuses progressive
  and arithmetic-coded files. Against Pillow 13 it agrees to within one level on average; 1.3% of samples differ by more
  than three, at most by 18, nearly all in blue. Nobody can see that in a texture, and a test holds it to three levels
  at a dozen pixels.
- _Where they came from._ polyhaven.com is not reachable from the agent's machine. The files came from a CC0 mirror on
  GitHub that lists each file's SHA-256 and Poly Haven URL; each matched. `assets/polyhaven-textures/README.md` has the
  table, so anyone can check a file against Poly Haven.
- _Mips are averaged as light,_ not as sRGB numbers, or each level comes out darker than the one before.
- _Each level is compressed on its own,_ at Zstandard level 9 (19 saves a few percent and takes ten times as long).
  three's writer puts the smallest level first, so the tail of tiny levels is one contiguous range.
- _What was checked._ A test writes a file, finds every level through our own index reader, and decompresses each with
  Node's Zstandard and with the `zstddec` three ships for the browser: both give the pixels that went in, and three's
  `read` agrees on every level's place. `KTX2Loader`'s raw path itself was not run, because E3.2 does not use it: E3.2
  reads the index and fetches levels itself, which is the lesson.
- _Size._ Eight 2,048-pixel textures: 15 MB of JPEG become 80 MB of KTX2 (5.7 to 14.2 MB each); each is 21.3 MB in
  memory with every level. Made in 13 seconds; the bake keeps them under a directory named after a hash of the sources
  and remakes them only when that changes.

---

## D41. The device pass: one tap, every exhibit in its capture state, probes through three

**Decision.** Eight choices in `/?pass` (`apps/lab/src/pass.ts`, `packages/core/src/device-pass.ts`,
`packages/gfx/src/probes.ts`).

1. Measuring a phone is a page the phone runs by itself: device facts, two GPU probes, every exhibit in the registry one
   after another, a soak, and a summary with one button that copies Markdown laid out by where it is pasted.
2. An exhibit is measured in the state of its first capture shot, after a three-second warm-up, for ten seconds. The
   exhibit is told it is in `shot` mode, so it is in the state the captures photograph; but time is real, the governor
   runs and no frame is held (`measure` in `mountExhibit`).
3. What is recorded per exhibit: frame time at the median, the 95th percentile and the maximum, the count of frames over
   25 ms, main-thread time the same way, the last GPU time where the device has timestamp queries, the pixel ratio the
   governor ended on, and every HUD counter.
4. A long frame is one over 25 ms: a refresh of a 60 Hz screen missed outright. The 16.7 ms budget is not used as the
   line, because on a 60 Hz screen half of all healthy frames land a hair over it.
5. Spikes S1 and S4 are probes written against three's own API, in `gfx`: `instancedArray`-style storage buffers, a
   compute pass with an atomic counter, `IndirectStorageBufferAttribute`, one indirect draw into an off-screen target,
   and both the buffer and the pixels read back and compared with what the CPU knows the answer to be. Each reports
   pass, fail (ran, wrong answer) or error (threw), and skipped on a backend with no compute.
6. The probes run at boot, before anything is drawn.
7. The soak (spike S0) is E3.3 opened as a visitor finds it, traveling by itself, for five minutes; the first and last
   half minute are compared, with a median per minute between.
8. The run so far is kept in `localStorage` after every exhibit. If the tab dies in the soak, the next visit to `/?pass`
   offers the interrupted run, and "did not finish" is the soak's answer.

**Why.** (1) Phase 4 is blocked on phone spikes and no exhibit has a phone's number: the cost of measuring was the
obstacle, so it was made one tap. (2) The capture state is the one state of each exhibit that is already named, checked
and reproducible; and the governor is left on because that is what a visitor gets, with its result recorded beside the
times it bought. (5) The roadmap's S1 was "open three's examples": the examples are not in the installed package and
prove three's demos, not our use of its API. (6) A machine with no screen loses its WebGPU device at the first presented
frame (D13), and the probes are the part it can still answer; on a phone the order costs nothing.

**What was run headless.** `npm run pass-check` drives the page in Chromium twice. On the WebGPU backend
(`/?pass=probes`, nothing ever drawn to the canvas) both probes pass on the software adapter: 682 of 1,024 objects
counted, and an indirect draw of 10 instances whose columns are the ten that should be lit. That is more than D13 found:
not only a buffer round trip but a render into an off-screen target and its read-back work there. On WebGL 2 the whole
pass runs with its seconds cut to fractions: twenty exhibits mount in their shot's state, report frames and counters and
unmount; the soak runs; the summary and the Markdown are produced.

**What only a phone can prove.** Every number. Whether the probes pass on iOS and Android (the question S1 and S4 exist
to answer). Whether the screen stays on for nine minutes (it is asked to, with a wake lock, after the tap). Whether the
tab survives the soak. Whether ten seconds is long enough for a phone to show its heat: the pass as a whole is about
nine minutes of continuous load, and the exhibits measured last are measured hot.

**Cost.** A shot's state is a still for some exhibits: a capture wants no surprises, so an autopilot that would be
flying in normal use may be standing. The soak is the one part that plays as a visitor sees it. The first exhibit is
measured cold and the last hot, so rows are not comparable across the list without that in mind; `&only=` measures one.

**Alternatives.**

- _The "send report" button on every exhibit,_ which exists. Twenty exhibits, twenty taps, twenty pastes, and no agreed
  state.
- _Raw WebGPU for the probes._ It would prove the device and say nothing about three's path to it, which is the path
  every `full` exhibit will take.
- _Mounting each exhibit as a visitor finds it._ The real experience, and a different state on every run.

**Reopen when.** A phone's results show ten seconds is too short, or the probes pass where a real `full` exhibit fails.

---

## D42. E4.2 Flow is CPU-first: script steps the agents, and the compute pass follows

**Decision.** Six choices in the `sim` package and E4.2 Flow.

1. Agents are stepped in script, on the main thread, and E4.2 is a `basic` exhibit. The compute pass the catalog
   describes is built in Phase 4, after S4 has run on phones, and becomes this exhibit's GPU comparison: the same field,
   the same crowd, the step moved to the GPU and the count raised.
2. The default is 20,000 agents; the slider goes to the catalog's 50,000.
3. No worker pool.
4. The distance field is a breadth-first flood over four neighbors, and a cell points at the nearest of its eight.
5. A solve is sliced over ticks at a budget on a slider; agents read the last finished field meanwhile.
6. Agents do not see each other. A count of agents per cell leans each one away from fuller cells.

**Why.** (1) Phase 4 is blocked on phones and Phase 6 was not: the field solve, the agent step and their tests are the
same whichever side of the bus the step runs on, and every GPU exhibit's break-it switch is meant to be the CPU exhibit
before it (ROADMAP). (2) and (3) are one measurement. In Node on the agent's machine `stepAgents` takes 1.1 ms for
20,000 agents and 2.3 ms for 50,000, and 1.2 to 1.7 ms a tick for 20,000 in headless Chromium with the density count.
The script budget is 5 ms on a phone that is perhaps three times slower: 20,000 should fit and 50,000 should not. A pool
could not share the arrays (no `SharedArrayBuffer`, D11), so every tick would post five arrays out and back and draw a
frame late, to save time that is inside the budget at the default. (4) is the solve that can be read in a minute and
watched as a ripple. (5) is what makes the ripple the real solve and not a drawing of one, and shows the technique's
latency: agents walk into a new wall for a moment. (6) Without it a crowd of points following one field collapses into
single file; with it, it pours.

**Cost.**

- Counting distance in straight steps makes agents walk diagonally until level with the gate, then straight: the crowd
  arrives with a denser rail along each edge of the gate, and a block inside the band casts a long wake. A Euclidean
  field (fast marching, or a few sweeps) would fan in smoothly and would not be a flood a learner can follow.
- The density lean is not avoidance. Agents overlap. Finding real neighbors is E4.4.
- 20,000 is a guess about phones until the device pass says otherwise.

**Alternatives.**

- _Wait for Phase 4 and build it on compute, as the catalog says._ No exhibit until two phones have run a spike.
- _Step in the worker pool._ Above.
- _Dijkstra with diagonal costs._ Truer distances, a priority queue in the page a learner reads, and the same rails,
  since the nearest of eight neighbors is still one of eight directions.

**Reopen when.** S4 passes on both phones (build the compute step), or a phone cannot hold 20,000 (lower the default, or
move the step to a worker and accept the late frame).

---

## D43. The animated character is KayKit's Skeleton Minion

**Decision.** The Scale wing's character is `Skeleton_Minion.glb` from KayKit Character Pack: Skeletons 1.0 by Kay
Lousberg, committed unmodified under `assets/kaykit-skeletons/` with the pack's license file.

**License, checked 2026-12-01.** The pack's `LICENSE.txt`, fetched from its public repository
(`KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0`), reads "License: (Creative Commons Zero, CC0)" and "free to
use in personal, educational and commercial projects"; crediting the author is asked for and not required. D8 holds.

**Why this one.** D15 noted the city kit has no characters. This is the same author's work, so it sits beside the kit:
flat colors from one small palette texture, the same proportions. One file holds a rigged mesh of 5,288 triangles, 41
joints and 95 clips, including a walk, a run, a hit, a death and a spawn, which is what E7.2 needs. Every part of it is
skinned, which the same author's Adventurers pack is not: a knight's helmet, cape and sword there are rigid meshes
parented to bones, and a bake would have to treat them as a second case. And a skeleton is what a siege wants.

**Cost.** 4.8 MB in the repository, most of it clips that are not baked. It is one character: everyone in a crowd is the
same skeleton. Its texture is inside the file; the bake copies the PNG's bytes out.

**Alternatives.**

- _KayKit Adventurers (CC0),_ five characters. Rigid attachments, above, and 3.6 MB each.
- _Quaternius's packs (CC0)._ A different hand; they would not look like the kit.
- _A stripped copy with only the baked clips._ A few hundred kilobytes, and a modified file whose provenance has to be
  explained.

**Reopen when.** An exhibit needs a second character, or the repository's size starts to matter.

---

## D44. The crowd: a half-float table of bone matrices, two bones a vertex, and `basic`

**Decision.** Seven choices in the crowd's bake (`tools/bake/src/crowd.ts`), its format (`core/crowd.ts`), its draw
(`gfx/crowd.ts`) and E4.3 Crowd.

1. What is baked is bone matrices, not vertices: a table with a row per frame of animation and, per bone, the top three
   rows of the matrix that carries a vertex from the bind pose to the posed one.
2. The table is half floats, and goes to the GPU as an RGBA16F texture exactly as it is on the wire.
3. A vertex keeps its two strongest bones, with weights that sum to one.
4. The mesh is simplified from 5,288 triangles to 416 with the meshopt simplifier (D35), after welding by position; each
   triangle takes one color.
5. Twelve clips are baked, at the 30 keys a second they were authored with, and a character is on exactly one frame of
   one clip: no blending in time or between clips.
6. E4.3 is `basic`, and so is the crowd draw. 3,000 characters by default, 10,000 on the slider.
7. The break-it switch draws three's `SkinnedMesh`, with bone matrices copied from the same bake.

**Why.** (1) is the catalog's "bake the skeleton's poses into a texture": 20 bones are 60 texels a frame whatever the
mesh, where vertex positions would be 834 texels a frame and tied to one mesh. (2) A pose is rotations and a few meters
of offset, which half floats hold to a millimeter (tested); the table is 186 kB, half what floats would be, on the wire
and on the GPU. (3) halves the texel reads of four bones, and the file has at most three. (6) Nothing in the technique
needs compute. The vertex stage reads three textures with `textureLoad`, which WebGL 2 has and which every exhibit since
D12 already depends on; the captures run it on WebGL 2, at 3,000 and at 10,000. So the catalog's `full` was changed to
`basic`, as the brief for this work asked if it held up. (7) is rule 4 turned round: the exhibit does not use three's
skinning, and its switch shows what three's skinning costs.

**Cost.**

- A pose must be one that was baked. No blend from walk to run, no head that looks at you, no ragdoll.
- Motion steps a frame at a time; visible at quarter speed.
- Seven texel reads per vertex (one for the instance, six for two bones), for 2.5 million vertex runs at the default.
  Not measured on a phone, which is why the default is 3,000.
- One mesh for near and far. Most of 10,000 characters are a few pixels tall and still 416 triangles.
- The break-it comparison flatters the ordinary way: no animation mixer runs and no bone hierarchy is walked.

**Alternatives.**

- _A vertex animation texture: a position per vertex per frame._ No skinning in the shader at all, one texel read. About
  fourteen times the texels, and a new texture for every mesh or level of detail.
- _Float32, or four bones._ More bytes or more reads for nothing visible at this size.
- _Interpolate between two frames._ Twice the reads, to hide stepping that cannot be seen at speed.

**Reopen when.** A phone cannot hold 3,000 (give the crowd E2.6's levels of detail first), or an exhibit needs a
character to change clip smoothly.

---

## D45. E7.2 Siege: the path is the weapon, the rules are in `sim`, and the board is two chunks

**Decision.** Six choices in `sim/siege.ts` and E7.2 Siege.

1. Siege was built with Phase 6, ahead of the capstone phase it is listed under, and on the `basic` tier.
2. Its lesson is that a tower is a wall: building re-solves the flow field, and a longer path past the same towers is
   more time under fire. The number that moves is the steps from entrance to gate; the break-it switch stops towers
   being walls.
3. The rules are in `sim`, with no picture: waves, a purse, lives, one kind of tower, a refusal of any tower that would
   seal the gate, and one fixed step. A whole game is a function of its seed and the cells tapped.
4. A tower aims by cell. Agents are listed per cell each tick by a counting sort; a tower picks the fullest cell in
   range and hits it and the eight round it.
5. The board is 24 by 12 cells of 2 m: two chunks of E3.3's world by one, standing where those chunks would be, with the
   city streamed all round by E3.3's own streamer.
6. A hands-free player ships with the rules. It plays the front page, the captures and the device pass, and is the
   tests' "sensible strategy".

**Why.** (1) It needed E4.2 and E4.3 and nothing from Phase 4, and the brief for this work asked for it. (2) The brief
left the lesson open. The candidates were this, "aim by cell, not by crowd" and "a game is a headless simulation".
Aiming by cell changes a counter and not the frame time at this size; the headless simulation cannot be seen. A path
that doubles under your finger can, and its absence loses the game. D17 allows a design technique as a lesson. (3) is
the catalog's one sentence about it. (5) Cells a finger can hit: 32 CSS pixels on a portrait phone, where the first
board of 1 m cells gave 16. And a board that is exactly two chunks replaces them cleanly. (6) An exhibit must play
itself in a hook, and the balance needed a player that could be run a thousand times.

**The balance,** found by playing whole games headless and kept as tests: the hands-free player wins all five waves
(10,000 agents) with 52 of 100 lives in 138 seconds of play; with twelve towers it loses in wave 3; with towers that are
not walls it loses in wave 4.

**Moved on the way.** `FlowGround`, the field drawn as the ground, went from E4.2's folder to `gfx` when Siege became
its second user. `gfx` now depends on `sim`, which the layer rule allows (headless packages below, browser above).

**Cost.** One tower and no upgrades: it is a slice. The streamed city is scenery, with its network made instant, and the
two chunks under the board are fetched and never drawn. At most about 1,400 are on the board at once, not thousands.
Whether a thumb can place a tower where it means to on a real phone is untested.

**Alternatives.**

- _Play in the city's streets,_ with buildings as the maze. The most literal "Conveyor's world". Streets are two cells
  wide, buildings hide the crowd from any camera a phone can use, and the board's walls would depend on the kit's
  bounding boxes, which the headless rules cannot load.
- _An open stage, as E4.2 has._ Simpler, and nothing of E3.3 in it.

**Reopen when.** Phase 8 builds the one continuous world (the siege should then happen in it), or play on a phone shows
the cells are still too small.

---

## D46. Vercel honors HTTP Range, so a KTX2 file is fetched one level at a time (spike S6)

**Question.** Does the host honor HTTP Range for one mip level of a KTX2 file? If not, the roadmap's fallback was to
bake one file per resolution tier.

**Answer: yes.** Asked on 2026-12-01 with `curl` from the agent's machine, against `cutaway.eddie.land`, which is the
same Vercel deployment type and CDN that serves every preview.

| Request                                                        | Answer                                           |
| -------------------------------------------------------------- | ------------------------------------------------ |
| `kit.bin`, `kit-lods.bin`, `world.json`, bytes 100 to 299      | 206, `Content-Range: bytes 100-299/…`, 200 bytes |
| `crowd.bin`, bytes 1,000 to 1,999, never fetched before (MISS) | 206 and the right 1,000 bytes                    |
| `hlod.json`, bytes 0 to 99, with a browser's `Accept-Encoding` | 206, 100 bytes, and no `Content-Encoding`        |
| `kit.bin`, the last 64 bytes (`bytes=-64`), and `620000-`      | 206 both                                         |

Every ranged answer was compared byte for byte with the same slice of the whole file. A full answer says
`Accept-Ranges: bytes`. Vercel does not compress a ranged answer even when the browser offers to accept one, which
matters: a compressed answer to a Range request would be a range of the compressed stream, not of the file.

**What was not asked.** The `.ktx2` files themselves. A preview deployment is behind Vercel Authentication (every
request is redirected to a sign-in), so the files this branch bakes could not be fetched from here before it is merged.
Nothing in the answers above depends on the file's type, and none of the files above is of a type Vercel compresses, but
the 14 MB files are larger than anything tested. The first visit to E3.2 on the live site answers it: the HUD counts
requests whose range was ignored.

**What E3.2 does with it.** One request for a file's first 1 KB (header and level index), then one request per level,
smallest first, except the tail of levels at 64 pixels and below, which three's writer stores together and is one
request. If a server answers a Range request with the whole file (a 200), the transport cuts out the slice it asked for,
so the exhibit still works, and counts it.

**Alternatives.** One file per level: twelve files a texture and no index to read; works on any static host. Kept as the
fallback, not needed.

**Reopen when.** The live site answers a `.ktx2` Range request with a 200, or the site moves host.

---

## D47. Texture streaming: a level at a time by range, a texture rebuilt per level, and a simulated device limit

**Decision.** Seven choices in `stream/textures.ts`, `gfx/texture-levels.ts` and E3.2 Sharpen on Approach.

1. A texture arrives in three kinds of request: its first kilobyte (header and level index), its tail (every level of 64
   texels and fewer, stored together, about 22 kB decoded) in one range, then one level per request, each twice the size
   of the one before, while its surface wants sharper.
2. The level a surface wants is `floor(log2(texels under one pixel))` at the nearest point of the panel, in device
   pixels. A panel off screen wants only its tail and matters not at all.
3. A texture holds a contiguous run of levels from its finest to one texel. A level finer than wanted is cached, not
   dropped. Held plus in-flight bytes never pass the budget; to make room, drop the cached level needed longest ago (the
   LRU over levels), then the finest level of the texture that matters least, if it matters less than the asker. A
   request that could not fit even after every allowed drop is not started, and nothing is dropped for it.
4. When a texture's levels change, `gfx` makes a new texture at the finest level's size with the rest as its mip chain
   and frees the old one, at most one rebuild a frame.
5. Levels are decompressed with three's `zstddec` in two workers, through the same `WorkerPool` as chunks.
6. Break it is a loader that does not stream: each file whole, every level held, no budget. A simulated device limit of
   96 MB stands in for the tab being killed: the request that would pass it is not made, and the exhibit says so.
7. The memory bar is a gauge under each photograph, as long as the share of its 21.3 MB it holds and colored by its
   finest level; the total against the budget is the headline.

**Why.** (1) The writer stores the smallest levels first and together, so the tail is one cheap request that puts
something on every panel at once; after that a level is the natural unit, since each costs four times the one before and
the decision to fetch it is made one step at a time. (2) It is what the GPU itself does per pixel, so the level fetched
is the level that would be sampled; the nearest point is conservative. (3) Caching unneeded levels makes turning back
free, and "only drop for something more important" stops two textures of equal weight taking memory from each other in
turns. The dry run before dropping is the same rule E3.3's memory budget follows: never free room that then goes unused.
(4) Neither WebGPU nor WebGL 2 has sparse or partially resident textures, and three cannot grow a texture's mip count in
place: a new texture is the only way to add a finer level. Re-uploading the coarse levels costs about a third more than
the new level alone. (6) Letting a phone really run out of memory kills the tab, which teaches nothing. 96 MB is under
`basic`'s 128 MB so the rest of the page keeps its share. (7) One long bar along the wall, the first design, put its
start behind the camera on most of the walk; a gauge under each photograph is always in view with the photograph it
measures.

**What the capture showed** (WebGL 2, software renderer, 960 by 540, network instant): the hook holds 7.6 MB of a 40 MB
budget in 30 requests; from the end of the wall, 2.3 MB; with a 4 MB budget, 3.6 MB held and one photograph softer than
it wants; with streaming off, four whole files (85 MB) and the out-of-memory on the fifth. No server ignored a range.
The dev server and Vercel both answer 206 (D46).

**Cost.** A level 0 is a 4 to 10 MB download and a 16 MB upload in one frame; on a phone that upload is a hitch, which
E3.4's tools could show. The memory counted is uncompressed RGBA8 (D40). The decoded levels are also held in script
memory, to rebuild from, so the page holds each byte twice.

**Alternatives.**

- _One GPU texture per level, chosen in the shader._ No rebuilds, but a sampler per level and no hardware filtering
  between levels.
- _Allocate every texture at full size and upload levels into it._ Simple, and it spends the full 21.3 MB per texture
  whatever is shown, which is the memory streaming exists to save.
- _Fetch each level by its own URL._ Needed only if the host ignored ranges, which it does not (D46).

**Reopen when.** The device pass shows the level-0 upload as a hitch on a phone (slice it by rows), or Basis encoding
becomes available (D40), which quarters the memory.

---

## D48. E6.7 Tiles That Fit: a solver in `core`, rules that reach round corners, and backtracking as the break-it

**Decision.** Six choices in `core/wfc.ts` and E6.7.

1. The solver is in `core`, beside the other generators (dungeon, voxels, town scatter). Options are a 32-bit mask a
   cell, so a tile set has at most 32 tiles; every change goes on a trail, and a backtrack undoes the trail to the last
   decision, forbids that decision's tile, and propagates; failing that, it goes back one more.
2. Ties between cells with the fewest options go to a cell at random (seeded), not the first in reading order.
3. After 500 undone decisions in one attempt the solver starts the town again, the generator carrying on.
4. Tile edges carry sockets, and a table says which sockets fit, not only equal ones: a house front fits a curb.
5. The break-it switch removes backtracking, not propagation, as the catalog first had it. A hole is left as a hole,
   constrains nothing, and the solve goes on around it.
6. The second choice offered is "next cell: at random", against "fewest options".

**Why.** (1) The human's brief for the build asked for the solver in `core` or `sim`, headless and tested on counts; it
is a generator, and generators are in `core`. A mask and a trail keep a step allocation-free and an undo cheap. (2)
Index order makes the solve sweep in rows, which hides "the most constrained goes first". (3) Chronological backtracking
can dig back through hundreds of decisions for a mistake made early: with the town's rules it happened in 1 of 200 towns
choosing by fewest options, and in most towns choosing at random. (4) The first rules tried (road, plot and water edges
that fit only themselves) never contradicted in 200 towns: arc consistency is enough for rules that loose, and with no
contradictions there is nothing to undo or to show. Rules a town planner would write, where a house must face a street
and a park may not, reach round corners, and they fail about twice a town. (5) The brief asked for it, and without
propagation there is no wave function collapse left to watch; contradictions and their undoing are the failure mode
worth showing. (6) Measured: at random leaves four times the holes, and with backtracking it thrashes. It is the
lesson's second half, "place the most constrained cell first", made visible.

**Measured** (Node, seeds 1 to 200, 20 by 20): see the table in `exhibits/tiles-that-fit/NOTES.md`. With backtracking
and fewest options first, no town has a hole and a solve takes about 1 ms.

**Cost.** Backtracking is chronological: it undoes the most recent decision, which is not always the one at fault. A
solver that jumps back to the culprit (conflict-directed backjumping) would thrash less, and would be a second idea.
Choosing at random with backtracking on can take seconds at full speed, in fresh starts.

**Alternatives.**

- _Restart on every contradiction, with no backtracking._ What many implementations do. Simple, and the town vanishes
  each time, which shows nothing about where it failed.
- _The solver in the exhibit._ The brief asked for a package, and a later exhibit (E6.9's regions, a dungeon's rooms)
  could use it.

**Reopen when.** A tile set needs more than 32 tiles (masks of two words), or a phone shows the solve at full speed over
the script budget.

---

## D49. E6.8 Caves: one diorama, rebuilt on the main thread, and a cut that shows the field

**Decision.** Four choices in E6.8.

1. The world is one diorama of 64 by 48 by 64 blocks, not a streamed world, cut open on every side.
2. Density, blocks, the two counts and eight chunk meshes are rebuilt on the main thread when a control changes. The
   density is kept, so moving the threshold skips the noise.
3. The reveal is a cut: under the Lens the half of the hill nearer the camera is not drawn, and a plane at the cut shows
   the density there as contours, the threshold's contour bold. Where the cut is air the plane is not drawn.
4. 3D value noise joined `core` (`valueNoise3`, `fractalNoise3`), beside the 2D noise it extends.

**Why.** (1) The lesson is a shape, not a distance: a diorama shows caves where its sides cut through them, and needs
none of E3.6's streaming. (2) A change is a deliberate act, a slider let go, not a frame-by-frame cost, and E6.3's
worker pool would add a protocol and a second copy of the world to an exhibit whose idea is one formula. It costs 70 to
120 ms a change in headless Chromium. (3) Contours on darkened geometry is the shared language's look for a generator
field; a cut shows the field where a caption could only describe it, and leaving air open lets the cave behind the cut
be seen. (4) The rule in AGENTS: shared math goes to `core` when it is the same kind of thing as what is there.

**Cost.** A phone may take several hundred milliseconds per change, a visible pause on a slider. The diorama's cut sides
are flat walls of rock, which read as a cake more than a hill.

**Alternatives.** _Mesh in E6.3's worker pool._ No pause, more code; the first thing to do if the device pass shows the
pause. _Marching cubes for a smooth surface._ The usual partner of density fields, and a second idea; blocks keep it
beside E6.3 and E6.4.

**Reopen when.** A phone's rebuild is over about 200 ms.

---

## D50. E6.9 Biomes: weights from distance in climate, one recipe mixed, and the seam as the number

**Decision.** Three choices in E6.9.

1. A biome is a point in (temperature, moisture). Every point of land weighs every biome by
   `exp(-(d² - d²nearest) / blend²)`, normalized: the nearest always weighs most, and `blend` is how far into the
   neighbors a biome reaches.
2. Everything a biome decides is mixed by the same weights: height, color, bushes a square meter. There is no separate
   border rule.
3. The headline is the worst seam: across neighboring points with different nearest biomes, the step less the smaller
   step either biome's own recipe would make there.

**Why.** (1) It needs no table of which biome borders which, it gives weights that sum to one at every point, and its
one setting has a meaning a slider can show. Measuring from the nearest keeps the weights from vanishing far from every
biome. (2) One mixing rule for everything is the whole idea; a border with its own rules is a second idea. (3) The
steepest step at a border, the first measure tried, mostly measured how steep the mountains are: blending only took it
from 8.7 m to 2.1 m for seed 1, because a mountain's own slope at its edge is steep. Taking away what the recipes
themselves ask for leaves the seam alone: 8.7 m to 1.0 m.

**Cost.** Each point evaluates every biome's noise with a real weight: up to five at a three-way border. Fine for one
small square; a streamed world would want the weights cut off below a share.

**Alternatives.** _Voronoi regions with a blend band of fixed width in meters._ The more common game answer, and two
ideas (cells, then bands). _Blending in the shader only._ Smooths color and nothing else: the cliffs would stay.

**Reopen when.** The biomes move into a streamed world (E3.6), where blending must be the same in every chunk.

---

## D51. E4.5 Let It Settle: grains counted per cell, moves decided together, and sleeping as the break-it

**Decision.** Four choices in E4.5, the kinetic sand table.

1. Sand is a grid of 2.5 mm cells, each holding a whole number of grains: a sandpile model. Grains move between cells;
   no grain is tracked as a body of its own.
2. A tick decides every move from the heights at its start, then applies them. A receiver takes one offer a tick, the
   largest.
3. The lesson is sleeping: only cells that changed, their neighbors, and cells the ball has just left are checked. The
   break-it checks every cell, and must give the same table to the grain.
4. The CPU, on the `basic` tier, with the bed's heights in an RG8 texture that the vertex stage reads.

**Why.** (1) A groove is 25 mm wide on a table a meter across. Loose particles that resolve it and stack into ridges
would be millions of bodies; whole numbers per cell give the same piles, the angle of repose as the one material
property, and a total that is exact, which the HUD shows. (2) Deciding before applying makes the result independent of
the order cells are visited in, which is what lets a test prove that sleeping changes nothing, and lets the capture
compare pictures. One move in and one out per cell makes the sum of height squared fall with every move, so every
avalanche ends. (3) A sand table is nearly all still, so the active set is a band a few hundred cells wide; the switch
moves the headline 230-fold and leaves the picture alone, which separates cost from result more cleanly than any other
break-it in the gallery. (4) Grids on the CPU are where E4.2 started too, and the active set is clearest as a list in
script; WebGL 2 reads textures in the vertex stage (E4.3).

**Cost.** Every frame copies all 147,456 cells into the texture and uploads 295 kB, whatever is awake. Sand moves one
cell per tick in an avalanche, so a slump takes most of a second to cross the table. Sliding is to one neighbor per
tick, which leaves faint eight-way facets on steep slopes.

**Alternatives.** _Particles with a spatial hash._ Looser and splashier, and twenty thousand grains at most on a phone:
too coarse to carve a groove, and its own exhibit (E4.4 is the GPU hash). _A compute pass over the bed._ Every cell
every tick is cheap on a GPU, so the sleeping lesson would be lost; it is the natural Phase 4 comparison. _Visit cells
in order and apply moves at once._ Simpler and settles faster, but the answer depends on the order, so sleeping and the
full check would disagree and the switch could not be shown to be free. _Copy only the changed cells to the texture._
Cheaper per frame, and the first thing to do if the device pass shows the copy.

**Reopen when.** The device pass shows the per-frame copy or upload over about 1 ms on a phone.

---

## D52. `full` exhibits are captured on WebGPU, drawn off screen and read back

Answers D13's "Reopen when Phase 4 starts".

**Decision.** Four choices in `gfx/renderer.ts`, `kit/mount.ts` and the capture harness.

1. `?offscreen=1` creates the renderer as usual and then points three's output at a render target of the drawing
   buffer's size (`renderer.setOutputRenderTarget`). three treats that target as the screen, color space conversion
   included, so the canvas's context is configured and never presented.
2. Viewports go through `gfx.setViewport(x, y, w, h, scissor)`, which sets the canvas's viewport normally and the
   target's (in its own pixels) off screen; the renderer's own `setViewport` is not read for an output target.
3. When a capture holds its frame, `mount` reads the target back (`readRenderTargetPixelsAsync`), paints it into a 2D
   canvas laid over the real one, and only then says the shot is ready. The harness screenshots the page as for any
   other shot and finds the scene in that canvas for the blank check, the pixel comparison and the thumbnail.
4. The harness picks the backend per exhibit from the catalog: `basic` exhibits stay on WebGL 2 (D13), `full` ones run
   off screen on WebGPU. `--offscreen` runs everything that way. The device pass check gains a third run that measures
   the `full` exhibits off screen.

**What was run.** On the agents' cloud machine (no GPU, SwiftShader), first E1.1, then every shot of every exhibit up to
E6.3 with `--offscreen`: 53 shots passed with the counters the WebGL 2 run gives, including E2.2's 5.3 million triangles
and E3.3's and E3.4's streamed world. (The run was stopped at E6.3 by an unrelated mistake: the registry was edited
while it ran.) E1.1's screenshots match the WebGL 2 ones by eye. E4.1, the first `full` exhibit, captures this way in
about a minute a shot at half a million particles.

**One difference found.** With an output target, three's manual `clear()` clears the whole intermediate target and
re-runs the output pass, which wiped the main view when the frozen inset was drawn: E1.1's observer shot came out black
but for the inset. Off screen, `mount` skips that clear; the scene's color background clears the inset's pass anyway.
Whether the same clear misbehaves on a presented WebGPU canvas could not be checked here.

**Why.** D41 had already found that the software adapter renders into a target and reads it back without losing the
device, so the only question was whether three would send a whole frame there. `setOutputRenderTarget` does that with no
change to any exhibit: the render-target swaps exhibits make (the uploader, E5.3's scaled frame) save and restore "no
target", which off screen means the output target.

**Cost.** A held frame is read back once, a few milliseconds. The capture proves what is drawn, through three's WebGPU
path, on a software adapter; it proves nothing about speed, and nothing about presenting, which is the part a phone
adds. Software compute is slow: E4.1's million-particle state took over three minutes and is not a shot.

**Alternatives.**

- _Captures for `full` exhibits on a machine with a GPU only (D13's fallback)._ An agent would build every Phase 4
  exhibit without seeing it.
- _An `OffscreenCanvas`._ Its WebGPU context still hands frames to the compositor, which is the step that loses the
  device here.
- _Wrapping every `renderer.render` in the exhibits with a target._ Every exhibit would carry capture code.

**On CI.** The same mode works on a GitHub-hosted `ubuntu-latest` runner: in the non-blocking `capture` job on this
branch's pull request, all of E4.1's off-screen shots passed, at about 75 s a shot.

**Reopen when.** A CI runner presents a WebGPU canvas, or an exhibit needs something only a presented canvas has.

---

## D53. GPU culling: the indirect count is the atomic counter, kinds interleave, and E2.4 checks itself

**Decision.** Five choices in `gfx/gpu-cull.ts`, `gfx/gpu-cull.tsl.ts` and E2.4.

1. Per instance, a bounding sphere (16 bytes, all the cull pass reads) and a transform (position and scale, 16 bytes) in
   two storage buffers; a `u32` survival flag; and a visible-index list as long as the capacity.
2. The cull pass appends a survivor with `atomicAdd` on its kind's instance count _inside the indirect arguments_, so
   compaction and the draw's arguments are one pass. A one-thread pass before it zeroes the counts and writes the
   arguments that never change.
3. Instance i is of kind `i mod K`, and kind k's survivors fill the k-th stretch of the list. One indirect draw per
   kind, each from its own offset into one arguments buffer, each a copy of the model's geometry (`setIndirect` belongs
   to the geometry, and disposing a geometry that shares the kit's attributes would free the kit's buffers).
4. The vertex stage reads the list and the transforms as read-only storage buffers, not as instanced attributes.
5. The CPU path writes the same list and arguments and uploads them (`writeFromCpu`), so E2.4's break-it switch changes
   only who writes the list. A device-pass probe and the exhibit itself compare the GPU's answer with core's
   `sphereInFrustum`.

**Why.** (2) is ARCHITECTURE's "indirect arguments written by the same compute pass" taken literally, and it removes the
probes' second pass and its read of the counter. (3) lets the object count change without sorting anything, at the cost
of a list stretch per kind sized for the worst case. (4) follows the risks table: storage buffers over instanced vertex
buffers on iOS. (5) is the comparison the phase exists for: the break-it switch of every GPU exhibit is the CPU exhibit
before it.

**What was run.** On the software adapter: the probe culls 200,000 seeded spheres in three kinds against a fixed camera
and reads the lists back; the GPU kept 34,325 and so did the CPU, as the same set, each object in its own kind's list.
E2.4's captures compare the read-back count with a CPU count for the same planes in every shot: zero difference at a
million.

**Found on the way.** three r187 does not count indirect draws in `renderer.info` at all, neither the call nor its
triangles. An exhibit that draws indirectly reports its own counts.

**Cost.** The list is sized for the capacity in every kind's stretch: 4 MB at a million, a third of it ever used. The
count read back for the HUD is a frame or two late. Spheres are loose round flat models, as in E2.2.

**Alternatives.**

- _A separate counter and a second pass that copies it into the arguments_ (the probes' layout). One more dispatch and
  one more buffer, for the same result.
- _Sorting instances by kind into contiguous runs_, as `InstanceSet` does. Tighter lists, and every change of count
  re-sorts a million objects.
- _One draw for all kinds_ through a merged mesh. One indirect draw, and every object pays for the biggest model's
  vertices.

**Reopen when.** S4 fails on a phone with this layout (try the probes' separate counter), or E2.5 needs the arguments
written after a second test.

---

## D54. The depth pyramid is built by compute inside three, into a storage buffer (spike S5)

**Question.** Can a compute pass read the scene's depth and build a mip chain inside three's pipeline? If not: the raw
device, or occlusion queries.

**Answer, on headless Chromium's software adapter, 2026-12-02: yes.** A scene is drawn into a `RenderTarget` with a
`DepthTexture` (32-bit float); compute passes read that texture with `textureLoad` and write every level of the pyramid;
the result is read back. The probe draws a quad at depth 0.25 over half of a 64 x 32 target and compares all 683 texels
of the six levels with a CPU build of the same picture: no difference. It runs in the device pass on every phone as
`depth-pyramid`.

**Decision.** Three choices in `core/hiz.ts` and `gfx/depth-pyramid.tsl.ts`.

1. The pyramid lives in one storage buffer, level after level, not in the mip levels of a texture. The occlusion test
   picks its level at run time from the size of an object's rectangle, and an offset into a buffer is a sum, where a
   texture's mip level would need a sampler three's compute path does not give a level-of-detail choice through.
2. Each level is its own dispatch, with the sizes baked in; a new size of target builds new passes.
3. A texel takes the farthest of a 3 x 3 block of the level below, not 2 x 2, so odd sizes are covered without special
   cases. It makes the test a little more cautious, never wrong.

**Why not the alternatives.** The raw device was not needed. Occlusion queries answer one object at a time, a frame or
more late, through the CPU: the opposite of the GPU-driven path, and three's API for them is per object. They are E2.5's
catalog "contrast" and are left out of the build (see E2.5's notes).

**Cost.** Level 0 is half the drawing buffer: on a phone at pixel ratio 2, 390 x 844 texels, 1.3 MB with the rest. One
dispatch per level, about eleven, every frame.

**Reopen when.** A phone fails the `depth-pyramid` probe, or the dispatches cost more than the occlusion they save.

---

## D55. E2.5 draws its own frame twice, and the off-screen capture waits for the GPU

**Decision.** Four choices in E2.5, `gfx` and `kit`.

1. E2.5 renders the city itself, inside `frame()`, into a target of its own with a depth texture: the first phase's
   list, the pyramid from that depth, the second phase's cull, the second phase's list over the first. kit's render then
   shows the target with one quad and draws the X-ray over it.
2. One-phase is the same machinery with the test moved before the first render and projected with last frame's camera
   into last frame's pyramid. A last pass, in every mode, counts what is visible this frame but was not drawn: the
   pop-in, as a number.
3. The catalog's contrast with three's per-object occlusion queries is left out.
4. Off screen, a frame does not start until the GPU has finished the last one (`gfx.gpuBusy`, from the queue's
   `onSubmittedWorkDone`): in a capture, in the leak check's visit, in the gallery. Only a measurement off screen
   (pass-check's third run) does not wait.

**Why.** (1) kit renders the scene once, with three's own ordering; two-phase needs two renders with a compute pass
between them, so the exhibit owns its frame. (2) A pop-in that lasts one frame cannot be seen in a still, and is hard to
see at all; a counter of objects drawn a frame late shows it in a capture and on a phone. (3) Occlusion queries are a
second technique, and S5 made them unnecessary as a fallback. (4) A presented canvas makes the page wait when the GPU
falls behind. A target that is never presented does not, so on the software adapter, at 1.6 s of GPU work a frame,
E2.5's page queued frames far faster than they were done, and a read-back waited behind all of them; its first capture
never finished. With the wait, each E2.5 shot takes about 20 s. A measurement must not wait: at several seconds of
software GPU work a frame, E4.1 and E4.2's GPU state then measured no frames in pass-check's short window, where running
on measures main-thread frames, which is all pass-check asks of it. A visit must wait too: on the hosted CI runner, the
leak check's unthrottled visit to E4.1 left so much queued GPU work that the next page did not load within 30 s.

**Cost.** Two renders a frame, each of three indirect draws plus the ground. The depth target is the drawing buffer's
size and the pyramid and kernels are rebuilt whenever it changes, which the resolution governor makes happen now and
then. The off-screen wait changes nothing on screen, but means an off-screen frame's timings are not a presented
frame's.

**Reopen when.** A phone shows the two renders cost more than they save, or kit grows a way for an exhibit to add a pass
between two renders of its scene.

---

## D56. E4.2's compute step: the field stays on the CPU, the step moves, and E4.2 stays `basic`

D42 promised this, "when S4 passes on both phones". It was built before the phones ran S4, at the human's request for
Phase 4; the device pass now runs S4's probes and measures this path, so the phones answer both at once.

**Decision.** Five choices in E4.2.

1. The flood-fill solve stays in script, sliced over ticks as before. Its finished field, and the walls, are packed into
   one `u32` a cell and uploaded when they change: a few kilobytes, now and then.
2. Each tick on the GPU is three dispatches: clear the per-cell counts, count agents into cells with `atomicAdd`, and
   `stepAgents` as a kernel, line for line, the density lean included. The crowd is drawn from the step's buffers.
3. Arrivals, and agents standing where a wall was just built, reappear in the spawn columns at a place hashed on the
   GPU. Walking into a wall is not counted on the GPU.
4. E4.2 stays a `basic` exhibit. "Agents stepped by" appears only on a `full` device; the slider's top is 200,000 there
   and 50,000 elsewhere, and the script never steps more than 50,000: the rest wait, as with the field off.
5. The capture runs this state as a shot of its own on WebGPU off screen (`webgpu: true` in `shots.ts`), and the device
   pass measures it as a second E4.2 row on a `full` device.

**Why.** (1) The solve is the lesson's other half and is cheap (a whole map is 1.5 ms in Node); moving it would make the
ripple a different thing. A breadth-first flood is also a poor fit for a GPU. (2) is the catalog's "agents advance in a
compute pass", with the crowd-spreading rule kept, since without it the crowd walks in single file. (3) The script's
respawn hashes (seed, agent, lives) on the CPU; doing the same on the GPU would need the CPU hash in WGSL, for agents
nobody follows by eye. (4) A phone without compute should still get the exhibit, and the comparison is only honest if
both paths face the same map.

**What was run.** On the software adapter: the `gpu` shot steps 200,000 agents with 0.57 ms of main-thread time a tick
(the slice of the solve and three dispatches); 120 ticks of 20,000 form the same streams and wakes as the script path,
by eye. `packField` and the hand-over in both directions are tested headless.

**Cost.** The two paths agree on the rule, not to the bit. Switching from GPU to script reads two buffers back, a frame
or two. "Walked into a wall" reads 0 on the GPU path.

**Reopen when.** The solve itself becomes the cost (a much larger map), or E4.4 needs neighbors on the GPU.

---

## D57. Per-pass GPU times: three's own timestamp pools, read by label

**Decision.** Four choices in `core/pass-ledger.ts`, `gfx/pass-timer.ts`, `kit` and `shell`.

1. No query of our own. three already writes a pair of timestamps around every render and compute pass it encodes, into
   one pool per kind, under an id of its own (`r:<call>:<context>:f<frame>`), and reads them back only as one total.
   `PassTimer` notes which ids the pools gained between `begin(label)` and `end()`, and once three has resolved a pool,
   reads each id's milliseconds from the pool's map. Anything drawn outside a label is "other".
2. The ledger (`core`) does the bookkeeping headless: a ring of eight frames of (id, label), settled oldest first once
   every pass in a frame has an answer, a frame dropped once a newer one settles without it; latest and smoothed
   milliseconds per label; percentiles per label while measuring. Tested on counts with a fake lookup.
3. Where the device has no timestamp queries (WebGL 2 here, or a WebGPU device without the feature), each label is timed
   on the main thread instead, and the ledger's `source` says `cpu`. Every place that shows a number says which: the
   HUD's breakdown title, the probe (`passSource`), the device pass's Markdown.
4. Kit labels its own renders (`view.passLabel`, "scene" by default, and "inset", "scaled", "present"); exhibits label
   theirs (`ctx.gfx.passes`). E2.4, E2.5, E4.1 and E4.2 label their compute and their own renders. Tapping the frame
   meter opens the breakdown (`ms=1` in the URL); the capture prints it for every shot; the device pass reports p50 and
   p95 per pass per exhibit.

**Found on the way.** three ends a pass's id with `info.frame`, which only its own animation loop advances. Kit runs its
own `requestAnimationFrame`, so every frame's ids were the same and later frames overwrote earlier ones in the pool's
map. The timer advances `info.frame` once per frame (the property is typed read-only; three assigns it itself). Passes
drawn before an exhibit is mounted, such as the art kit's warm-up, are skipped.

**Why.** Timestamp writes are attached to a pass descriptor, which three builds inside `render()` and `compute()`; there
is no hook to add our own without the raw device. Reading the pools three fills costs nothing on the GPU and needs no
change to three. The CPU fallback is the honest second best: it measures what the main thread spent, and is labeled so
nobody reads it as GPU time.

**What was run.** Headless Chromium's software WebGPU adapter offers `timestamp-query`, so every off-screen capture
exercises the GPU path end to end: E2.4 reports its cull apart from its draw, E5.1 its four passes. WebGL 2 captures
report CPU times. The ledger's tests cover settling, ordering, dropped frames, the label limit and percentiles.

**Cost.** It reads two private fields of three's pool (`queryOffsets`, `timestamps`) through type guards: a three
upgrade that renames them turns every number into "other" or nothing, which the capture's per-pass line would show at
once. Answers are a frame or two late. One label's passes are summed; nested labels are not supported.

**Alternatives.**

- _Our own query set on the raw device._ WebGPU writes timestamps only at a pass's start and end, through its
  descriptor, and three builds the descriptors inside `render()`; a second set would need three's encoders.
- _Matching passes by their order in the frame_ (the n-th render call is the shadow pass). Breaks as soon as an exhibit
  draws conditionally, which E5.1 exists to do.
- _Patching three's backend_ to label at allocation time. Equivalent, and it replaces a method rather than reading
  state.

**On the phone.** The iPhone 18 Pro Max's device pass (2026-12-02) filled the Passes table from timestamp queries for
every exhibit: per-pass medians from 0.03 ms (E7.1's cull) to 6.4 ms (E5.3's scene). The headless check had only ever
seen GPU answers in captures, where the page waits for the GPU; the phone answers in time without waiting.

**Reopen when.** three exposes per-pass timings itself, or a three upgrade changes the pool's fields.

---

## D58. E5.1 draws its own passes, and the exploded view spaces them by time

**Decision.** Three choices in E5.1.

1. Its own shadow map and post-processing, not three's. Both of three's run inside one `renderer.render`, where their
   passes cannot be labeled apart (D57). The shadow pass is a depth render from the sun into a 1,024-texel map (512 to
   4,096 on a choice), read back with four `textureLoad` comparisons; the bloom is a bright pass and a two-pass blur at
   half resolution; the composite tone maps and vignettes.
2. Kit's render is the frame's last pass, whatever that is: the composite on a full-screen quad, or, with Post off, the
   town itself, moved into kit's scene, so "the scene draws straight to the screen" is literally true. The shadow
   casters are second instanced meshes that share the town's matrices, so the shadow pass does not care which scene the
   town is in.
3. Exploded, each pass is a card standing where its pass ended, on a line from the frame's first instant to its last;
   the gap behind a card is its duration, and the stack is scaled to a fixed length with a ruler in milliseconds. The
   break-it switch labels every pass "frame": the total survives, the breakdown does not.

**Why.** (2) keeps the lesson honest: turning post-processing off removes passes rather than replacing them with a copy.
(3) makes the milliseconds a distance in the world rather than a number beside it; scaling to a fixed length keeps a
phone's 2 ms and a software renderer's 300 ms equally readable, and the ruler says which it was.

**Cost.** A half-float color target and two half-resolution bloom targets at the drawing buffer's size, and the map.
With the stack open, kit's render of the cards ("layers") is a pass of its own and counts in the frame. `full` as
cataloged; a WebGPU device without timestamps shows CPU numbers, labeled.

**On the phone, and reopened.** The iPhone 18 Pro Max (2026-12-02): bloom 1.91 ms, composite 1.17, scene 0.66, shadow
0.21, about 4 ms in all at pixel ratio 2. The blur costs three times the scene: the condition below is met. Three
full-screen passes at half resolution cost more than drawing a low-poly town. Left as it is for now, since it is what
the exhibit shows; whether to make the bloom cheaper (a smaller target, fewer taps), or to make its cost the lesson's
next step, is the human's call.

**Reopen when.** The phone's layer widths say the blur is a bigger cost than the scene, which would make the bloom a
lesson of its own.

---

## D59. The capstone: one city, a crowd culled on the GPU against it, and the tour as the gallery's hero

**Decision.** Six choices in E7.1 and the packages under it.

1. **The world is E3.5's tile tree over E3.3's streamer**, moved down a layer for its second user: the walk to
   `core/tile-select.ts`, the wiring and the per-frame refine to `kit/horizon-world.ts`. E3.5 calls the same code and
   its captures give the same counters as before the move.
2. **The population is E4.3's crowd on E4.2's flow field**, over the streets of an 8 x 8 chunk district: the walkable
   cells follow from the world generator's street numbers, so nothing new is baked. The field is solved once; the agents
   step in script.
3. **What is culled is the crowd.** The city arrives as merged chunk meshes, which per-object culling cannot act on; the
   crowd is 10,000 separate objects. `GpuCuller` gains a routed mode: each walker is tested against the frustum (E2.4),
   then measured in pixels (E2.6's rule, in the kernel), then against the city's depth pyramid (E2.5's test, moved into
   `gfx`), and joins one of three indirect draws: skeleton, box, or occlusion's ghosts. Each rejection is counted by
   reason.
4. **One phase of occlusion, occluders first.** The city is drawn whatever happens, so it is drawn first, its depth
   becomes the pyramid, and the crowd is tested against this frame's city. E2.5's two phases exist because its occluders
   are themselves culled; these are not.
5. **Every system has a switch**, and each switch removes only its own system: Streaming (streamers not ticked),
   Stand-ins (E3.5's break-it), Frustum, Occlusion and Detail (uniforms the kernel reads), Flow field (a field that
   points straight at the square), Pose table (every walker on its first frame).
6. **The tour is the gallery's hero where the device has the `full` tier**, and E2.2 where it does not. The hero's live
   sentence is chosen with it.

**Why.** (1) and (2) are the brief's "wire the existing systems together; don't rebuild them". (3) is where GPU culling
has work to do in this world, and the crowd is the one population large enough to need it. (4) is the cheaper honest
answer for static occluders: nothing pops in, and the "frame late" counter E2.5 teaches has nothing to count. (6): the
roadmap's done-when is a stranger impressed in ten seconds on one link; the tour plays itself.

**Costs.** E2.6's hysteresis and cross-fade do not survive the move to a stateless kernel: a walker can flicker between
skeleton and box at the switch distance. The observer view draws the city twice (262 draws on the desktop capture); the
tour itself stays near 80. 10,000 walkers are stepped in script; E4.2's GPU step was not moved down. The crowd is drawn
into the capstone's own target, so the X-ray's debug lines are drawn over it without depth, as in E2.5.

**Alternatives.**

- _Cull the city's objects on the GPU instead of the crowd._ The decode workers would have to return the small props of
  each chunk as instances, and the culler would need per-chunk blocks that stream in and out. A real engine does this;
  it is the next step if the capstone needs more to cull.
- _Import the exhibits it composes directly_ (exhibits importing exhibits is not forbidden by the lint). It would couple
  E7.1 to five exhibits' internals; AGENTS.md's rule is to move reusable code down a layer.
- _E2.5's two-phase test against last frame's pyramid._ More code and a frame of latency, for occluders that are never
  hidden.

**On the phone.** The iPhone 18 Pro Max (2026-12-02), paused in chapter 1: 60 fps, 0 long frames, script p50 4.0 and p95
5.0 ms (at the budget's line), GPU about 3.7 ms (city 2.07, crowd 0.75, present 0.67, pyramid 0.21, cull 0.03), 81
draws. 2,660 of 8,000 walkers drawn: 5,200 outside the view, 140 behind the city, 1,977 as boxes. The cull of 8,000
walkers is 0.03 ms of GPU: the GPU-driven path's lesson, once more.

**Reopen when.** A phone's device pass shows the crowd's step or the city's refine over the script budget, or the
crowd's flicker at the switch distance is visible on a phone.

---

## D60. Clips: filmed by the capture harness, encoded by the browser, boxed by us

_Its account of the encoder, under "Found on the way", is corrected by D75._

**Decision.** Four choices, for the gallery's short films (the polish item of Phase 8).

1. **A clip is declared by its exhibit**, beside its shots (`ExhibitClip` in kit): the query it opens in (the hook),
   beats that change parameters at set seconds (the reveal, sometimes the break-it switch after it), each with a few
   words drawn on the film, and its length, five to eight seconds.
2. **Kit films it in hero mode on the capture's perfect clock.** With `?clip=1` the exhibit mounts as the gallery's hero
   (no chrome, it plays itself), every frame is one fixed step of 1/24 s, and each frame is held until the harness has
   it (`globalThis.cutawayClip`, then `next()`). A software renderer that takes a second a frame makes the same film as
   a phone would at 24 fps.
3. **The browser encodes; we box.** `npm run clips` screenshots each held frame (with the Lens's ring and labels,
   without the chrome), and a second page encodes it to H.264 Constrained Baseline with WebCodecs, drawing the headline
   number in a corner and the beat's words in another. `tools/capture/src/mp4.ts` writes the samples into an MP4 with
   its index first, so playback starts before the download ends. About two hundred lines, tested on the boxes it writes.
   The films are committed under `apps/lab/public/clips/`, like the thumbnails.
4. **Cards play one film at a time.** A card's still is its existing thumbnail; the film is fetched only when it is
   about to play (`preload="none"`). With a mouse, a film plays while the pointer or focus is on its card. On a touch
   screen, the one card nearest the middle of the screen plays, once most of it is in view. Nothing plays by itself with
   reduced motion or Save-Data. (`packages/shell/src/clip-player.ts`.)

**Why.** The human asked for reproducible films from fixed seeds and fixed time, made with only what is installed or
ships with the browser. Chromium ships WebCodecs with an H.264 encoder; the MP4 box format is small enough to write.
H.264 Baseline is the one codec every phone decodes in hardware, including older iPhones.

**Found on the way.** The encoder in Playwright's Chromium holds its own quality: E2.2's film came out at 422 kB whether
asked for 320, 200 or 180 kbit/s, it refused the `quantizer` bit-rate mode for AVC, and with no bit rate at all it made
4.4 MB. So size comes from what is filmed, not from a setting: 24 frames a second instead of 30, one key frame, and
clips no longer than they need to be. Dense views cost most: E7.1's city is about 640 kB, E1.1's single building about
130 kB.

**As built.** 32 clips, one per live exhibit, 6 to 8 seconds at 640 by 360: 7.5 MB in all (7,540,390 bytes), from 110 kB
(E6.8) to 640 kB (E7.1), 236 kB on average. A visitor downloads only the films that play: on a phone, the one card in
the middle of the screen at a time.

**Cost.** The films are committed binaries, refilmed by hand when a hook changes (the harness took about forty minutes
for all of them). Reproducible in what the simulation does; where content arrives from workers (the streaming wing), the
frame it arrives on can differ from run to run, so two films of the same exhibit are not compared byte for byte.

**Alternatives.**

- _Playwright's video recording._ It ships an ffmpeg that writes VP8 WebM, but it records wall-clock time: a software
  renderer's two frames a second would be the film.
- _MediaRecorder on the canvas's stream._ The same problem (timestamps are real time), and WebM only in Chromium.
- _ffmpeg on the agent's machine._ Present there, but not a project dependency and not on CI or the human's machine.
- _VP9 or AV1._ Smaller files, but AV1 has no hardware decoder on older iPhones, and WebM in Safari has been uneven.
- _Animated WebP or GIF._ Several times larger for the same seconds.

**Reopen when.** The clips' total size matters (bandwidth costs, or a phone's data on a first visit), or the browser's
encoder honors a bit rate, or a clip needs sound.

---

## D61. The landing page and the written pieces: content in the app, Markdown drawn by the shell

**Decision.** The tour stays the hero. Under it, three additions in `createGallery`, with their words in
`apps/lab/src/landing.ts`:

1. What Cutaway is, in two sentences.
2. Each wing opens with its best exhibit's film, large, a line on what the wing is about, and a link to its written
   piece. The films chosen: E1.1, E2.2, E3.5, E4.2, E5.1, E3.6 for Worlds (its finale) and E7.2 for the Capstone (the
   tour is already the hero on a device that can run it). While a search is typed the wings' films step aside.
3. "How this was made": agents write the code under one rulebook, a human predicts and measures on phones, and the
   capture harness checks every change headless; with four figures from the iPhone's device pass and their source.

The written pieces, one per wing, are Markdown in `apps/lab/src/pieces/`, each its own small chunk, opened at
`?read=<wing>`. `packages/shell/src/markdown.ts` reads a small subset (headings, paragraphs, lists, quotes, bold,
italic, code, links), tested headless; a quote that begins "**For you" is drawn as a dashed yellow box: a gap the human
fills with a prediction, a surprise or an explanation the notes do not yet have. A link to `?x=<id>` opens the exhibit
in the app. They were drafted by agents from each wing's notes and decisions and are marked as drafts on the page.

**Why.** The human edits the pieces; Markdown is what they already write the notes in, and rumdl and the formatter check
it like every other document. A parser of about ninety lines for the subset the pieces use is cheaper than a dependency
(AGENTS.md rule 1), and it never has to parse what someone else wrote.

**Alternatives.**

- _A Markdown library_ such as marked: complete, but a runtime dependency for a few pages.
- _A static HTML page per piece_ (more Vite inputs): no shared chrome, styles copied, and editing HTML by hand.
- _The pieces as strings in TypeScript_: easy to render, unpleasant to edit.

**Reopen when.** A piece needs an image, a table or a figure drawn from data, or the pieces outgrow drafts and want a
page design of their own.

---

## D62. E2.7 Meshlets: a baked moon, three cluster sizes, one cull pass into three lists, and vertex pulling

**Decision.** Five choices in E2.7 and the bake.

1. **The model is made, not loaded.** The kit has nothing large or detailed; the catalog's "one enormous, detailed
   model" is a moon: an icosphere subdivided seven times (327,680 triangles, 163,842 vertices), lifted by `core`'s 3D
   noise and pocked with forty seeded craters, in `tools/bake/src/meshlets.ts`. Nothing new is committed, and the same
   seed always makes the same moon.
2. **Clusters at bake time, at three sizes.** The meshopt clusterizer in three's addons cuts the moon into clusters of
   at most 32, 64 or 124 triangles (64 vertices each at most), with a cone weight of 0.25, and computes a sphere and a
   normal cone for each. The default is 64. Each size is its own file, fetched when first chosen: the moon is 1.9 MB and
   a size about 2 MB.
3. **The cone test that needs only the sphere.** meshoptimizer documents two backface tests; the one used drops a
   cluster when `dot(center - eye, axis) >= cutoff * |center - eye| + radius`, so the apex is never stored. A bake test
   checks the cones against the triangles: from sixty cameras round a small moon, no culled cluster has a triangle that
   faces the camera.
4. **One cull pass, three lists, three indirect draws.** One thread per cluster sorts it into drawn, outside the
   frustum, or facing away, each list counted straight into its own indirect draw's instance count (D53's pattern). The
   two ghost lists are drawn through everything, under the Lens and for the observer, in the shared colors: red for the
   frustum, blue for facing away, E6.3's color for a face that cannot be seen. Hatched, not wire: the first capture drew
   wire along every triangle's edges, and at a pixel or two a triangle that is solid blue.
5. **Vertex pulling.** An instance per surviving cluster, `maxTriangles * 3` vertices each; the vertex stage reads its
   triangle's three corners from the cluster's tables (the triangle bytes as u32 words), so each vertex also knows its
   triangle's flat normal. Past the cluster's own triangles every corner lands on one point and the rasterizer drops it:
   the padding, counted on the HUD.

**Why.** (1) and (2): the catalog asks for the clusterizer at bake time, and a model from a seed costs no download of
source art. (4) is E2.4's pattern again, with nothing new to explain except what the test is. (5) keeps the moon's
vertices and the clusters' tables as they were baked, with no index buffer rebuilt per frame.

**Found on the way.** meshoptimizer's cutoff is the sine of the widest angle between a triangle's normal and the axis (0
for flat ground, 1 for a cluster that can never be culled), not a cosine past 90 degrees; the first draft of the test
had the sign backwards. meshoptimizer may pad each cluster's run of triangle bytes to four, so the bake keeps offsets in
bytes, not triangles. On a closed, evenly tessellated sphere almost every cluster of 64 fills up, so padding shows only
at 124, where the 64-vertex limit ends clusters at about 97 triangles.

**What was run.** Headless Chromium's software WebGPU adapter, off screen (D52). From outside at 84 m: 2,856 of 5,120
clusters face away, none are outside the view, 144,896 of 327,680 triangles are drawn, and the GPU's count agrees with
`technique.ts` for the same camera. Culling off draws all 327,680.

**Cost.** Three storage reads a vertex, and a vertex stage that runs for every padded corner. `full` only. three's
`renderer.info` does not count indirect draws (D53's note), so the HUD counts triangles itself.

**Alternatives.**

- _three's own `MeshletDrawingPipeline`_ (r187 addons), which draws exactly this. It is the thing being taught (rule 4).
- _An index buffer of surviving clusters_ written by compute and drawn with one indexed indirect draw: no padding, but a
  write of every surviving triangle every frame instead of one number per cluster.
- _A kit model scaled up._ Low-poly by design; a few hundred triangles make two or three clusters.

**Reopen when.** A phone's device pass shows the vertex stage as the cost (then the index-buffer path), or the next
roadmap gives the clusters a hierarchy (D64, direction C).

---

## D63. E5.2 Many Lights: three's clustered lighting addon, read back and checked, not rewritten

**Decision.** E5.2 is the one exhibit that explains three's implementation instead of replacing it, as the catalog
allows. Four choices.

1. **The lighting is r187's `ClusteredLighting` addon** (`examples/jsm/lighting/` and
   `tsl/lighting/ClusteredLightsNode`), set as `renderer.lighting` while the exhibit is mounted and put back on unmount.
   The town is lit by three's own point lights on standard materials: 256 of them by default, up to 512, each reaching 6
   m.
2. **Instruments read the addon's private fields through type guards**, in one file (`addon.ts`): the cell lists, the
   grid's size and the list length. A few times a second the lists are read back and counted: cells, cells with a light,
   lights per lit cell, the fullest cell, cells at the cap of 64.
3. **`technique.ts` writes the rule out on the CPU** (exponential slices, each cell's view-space box, a sphere against a
   box, the cap) and the exhibit checks the addon against it in a capture: the same total of listed lights, to the
   light.
4. **The Lens is the addon's own debug helper** (`getClusterLightCount`) on the lit materials' output, as a heat ramp
   with the tiles outlined. Break it is the same addon configured as one cell (a tile larger than any screen, one slice,
   a cap as large as the light count): the same picture, every light in view for every pixel.

**Why.** The catalog's note. Clustered shading is a renderer's job more than a scene manager's, and three's version is a
good one; what the gallery adds is making it visible and countable. Swapping the addon for itself as one cell keeps the
break-it switch honest: only the clustering changes.

**What was run.** Headless Chromium's software WebGPU adapter, off screen. At 960 by 540: a grid of 30 by 17 tiles and
24 slices, 12,240 cells, about 1,400 with a light, 6 lights in a lit cell on average and 20 in the fullest, of 256 in
the scene; the addon and `technique.ts` agree. The GPU time that is the point of the break-it switch is a phone's to
measure.

**Cost.** It depends on private fields of r187's addon (`_lightIndexes`, `_gridDimensions`, `_chunksPerCluster`): an
upgrade that renames them leaves the HUD at zero and the Lens dark, which the capture would catch. It changes a
renderer-wide setting while mounted. The exhibit uses three's standard materials and lights, so it does not share the
stage's light rig.

**Alternatives.**

- _Our own clustered lighting_, as every other exhibit's technique is ours. Weeks of work to arrive where three already
  is, for an exhibit whose lesson is the grid, not the shading code.
- _Three's default forward lighting as the break-it switch._ It writes every light into every material's shader, so the
  switch would rebuild every material and change how the shading is generated as well as which lights a pixel considers.
  Not measured here; the one-cell addon changes only the clustering.

**Reopen when.** three changes the addon's internals, or a phone shows its compute pass as the cost rather than the
per-pixel loop.

---

## D64. Decided: after the main line, light that bounces, with no engine beside it

**Status.** Decided by the human on 2026-12-03: the recommendation is accepted. Direction B is the next phase and
Direction A a short track beside it; both are Phase 10 in the roadmap, where E5.4 Bounce and E5.5 No Engine are built.
Direction C is not chosen and stays in the parking lot. The text below is the proposal as it was written, at the human's
request, at the end of Phase 8.

**Where things stand.** Every phase's main line is built, and the gallery has 32 live exhibits. The first device pass
(an iPhone 18 Pro Max, 2026-12-02) says three things that shape what comes next:

- **The GPU has room; the main thread does not.** Every exhibit holds 60 fps, and the GPU frames that were timed are a
  few milliseconds (E7.1's whole city about 3.7 ms). Script is the budget at its line: E2.6 at p95 6.0 ms, E7.1 at 5.0.
  Work that moves to the GPU is cheap on this phone; work added to script is not.
- **Full-screen passes are the expensive GPU work.** E5.1's bloom costs three times its scene (D58), and E5.3's fog
  scene is the largest single pass anywhere (6.4 ms). Fill rate, not triangles or draw calls, is what a phone pays for.
- **Compute, indirect draws and timestamp queries all work on iOS** (S1, S4, S5, D57). The GPU-driven path the plan
  feared for is open.

The second reference phone has not run the pass. It sets the floor, and any of these directions should wait for its
numbers before choosing budgets.

The parking lot holds raw WebGPU, Gaussian splats, virtual texturing and clipmaps, global illumination probes, audio,
physics beyond need, and WebXR. Three directions are drawn from it; the rest are said no to below, with a reason.

### Direction A: Without the engine

- **Headline exhibit.** _E5.5 No Engine_: E2.2's town drawn twice, once by three and once in about six hundred lines of
  raw WebGPU on `renderer.backend.device` (D1's escape hatch), side by side, the same frame. The Lens labels every
  pipeline, bind group and buffer the raw version creates, and a counter shows the commands encoded per frame by each.
- **What it would teach.** What a renderer is: pipelines and their state, bind groups, buffers, a command encoder, a
  submit. Why pipeline creation is the hitch E3.4 hunts, and why three caches what it caches. Two follow-ons fit: render
  bundles (record the town's commands once, replay them every frame: the CPU cost of a frame falls to nearly nothing)
  and a pipeline cache exhibit that shows E3.4's compile hitch at the API's level.
- **What it costs.** M. One exhibit and a small raw-WebGPU helper inside it (no new package until a second exhibit needs
  one, AGENTS.md rule 10). `full` only: there is no WebGL 2 version to fall back on.
- **What it depends on.** D1's escape hatch staying open in three (it is r187's `backend.device`); the iOS WebGPU risks
  in ARCHITECTURE's table, which the device pass has not yet hit; the capture harness's off-screen path (D52), which
  reads back three's target and would need a read-back of the raw one.

### Direction B: Light that bounces

- **Headline exhibit.** _E5.4 Bounce_: the town at dusk, lit only by the sky and the sun, with color bleeding from a red
  wall onto the street beside it. The Lens shows the probes: a grid of small spheres, each painted with the light it
  holds; break it and the bounce is gone, and every shadow is flat black.
- **What it would teach.** Global illumination the cheap way: light gathered at a grid of points ahead of time (or a few
  probes a frame on the GPU), stored as spherical harmonics, blended between the eight probes round a pixel. And its
  failure modes, in the gallery's habit of showing them: light leaking through thin walls, and probes that go stale when
  something moves. E5.2's clustered lights are the direct light that probes complement.
- **What it costs.** L. Spherical harmonics and the blend in `core`, tested headless; a bake step that gathers light, on
  the CPU in Node first (slow but simple) and on the GPU later; a lit material path beside the stage's own `lit()`.
  three r187 ships a `LightProbeGrid` addon; by rule 4 the probes are ours, and the addon is a reference, as E5.2 was.
- **What it depends on.** The art kit's palette as albedo (D15); the bake pipeline (D20); the phone's GPU headroom,
  which the pass says is there; nothing new from three.

### Direction C: Detail without limit

- **Headline exhibit.** _E3.8 Clipmap_: sixteen kilometers of terrain to the horizon on a phone, its heights in nested
  rings of texture around the viewer, each ring half the detail of the one inside it, and its color from a virtual
  texture whose page table the Lens shows: which pages are resident, which were asked for this frame, which are on the
  way.
- **What it would teach.** Streaming driven by what the screen asks for, not by distance: a feedback pass writes which
  pages each pixel needed, the CPU reads it back and requests them, and a page table points the shader at what has
  arrived. Clipmaps as the terrain's version of E3.5's tile tree. A follow-on: E2.7's clusters given a hierarchy, so the
  moon is drawn at the detail each part of the screen needs, which is the rest of what virtual geometry means.
- **What it costs.** L to XL. A feedback pass and its read-back; a page table and partial texture updates in three
  (`copyTextureToTexture`, which E3.2 has not needed); new bake output for the terrain's pages; a second streamer kind
  in `stream`. It is the direction with the most code in script, which is the budget the phone is tightest on.
- **What it depends on.** Range requests (D46, answered yes); E3.2's level-at-a-time streaming (D47); E3.5's tile tree
  (D38); E2.7's clusters (D62). It builds on the gallery's two strongest wings.

### Said no to, for now

- **Gaussian splats.** The most impressive thing in the parking lot, and the hardest to make ours: there is no CC0
  capture to hand that fits the art kit, a sort of a million splats every frame is the whole cost, and it would be the
  one exhibit that shares nothing with the rest. Reopen if a CC0 capture of a small scene turns up.
- **Audio.** A good side quest (spatial sound that streams with the chunks), not a direction. It teaches little about
  drawing, and the device pass cannot measure it.
- **Physics beyond need.** E4.5 already teaches the idea physics engines turn on (sleeping), and the rest is a library's
  job.
- **WebXR.** iOS has no WebXR in Safari, so the primary audience cannot run it, and no one here can measure a headset.

**Recommendation.** B, then A as a short track beside it. B is the most visible to a stranger and fits the phone the
pass measured: the cost is a bake and a few texture reads a pixel, not script. A is small, teaches the most per line of
code, and makes every other exhibit easier to explain. C is the most ambitious and the best fit for the gallery's
strongest wings, but it spends the budget the phone is shortest of; it should follow the second phone's pass.

**Reopen when.** Phase 10 is done and a next direction is wanted: C is the one left, and its costs are as written.

---

## D65. The written pieces are published as they stand: no draft flags, no gaps for the human

**Decision.** Supersedes two points of D61. The pieces at `?read=<wing>` are no longer marked as drafts: the line under
each title, the "Draft" beside the wing's name on the page and on the gallery's link to it are gone, and the wing's name
and the link's label are the ordinary ink color instead of the flag yellow. The "For you" boxes are gone too: twenty-one
were worked out from the notes before #27 merged, and of the last ten, three became a plain sentence a reader needs
(that E7.1's walker flicker is unchecked on a phone, and the open choices in D21 and D58) and seven, which only told the
owner what to try on a phone, were removed. The Markdown reader no longer has a gap kind of quote, and the page no
longer has its dashed yellow style. The human asked for both after D61 was merged.

**Cost.** What a phone still has to answer for the pieces is no longer listed in them; it is where it always was, in
each exhibit's `NOTES.md` and the device pass.

**Reopen when.** A piece is rewritten enough that its provenance (drafted by agents from the notes) should be stated on
the page.

---

## D66. The first load: the art kit is preloaded, and the hero's text holds its place

**Decision.** A first visit with an empty cache was janky in three ways, and each has its own fix.

1. **The hero's text does not move.** The button and the live line are in the layout from the first paint, unseen
   (`visibility: hidden`), with room for the live line at its longest. They used to be `hidden` until the renderer had a
   tier and the scene had a number, and the text is anchored to the bottom of the hero, so each arrival pushed the
   headline up.
2. **Downloads overlap.** `index.html` preloads `kit.json`, `kit.bin` and `kit.png`, so the art kit downloads beside the
   script instead of after three has arrived and run. `kit.bin` is marked low priority, so that it does not take
   bandwidth from the script that paints the page. `boot` starts the hero's (or the opened exhibit's) import before it
   waits for the kit, and the crowd's table and palette are fetched together.
3. **The hero's canvas fades in** when the scene reports its first numbers, instead of cutting from the stage color to a
   frame.

**Why.** With a warm cache all of this happens inside a few hundred milliseconds and nobody sees it. Cold, every step
was a round trip, so the headline jumped three times over three seconds.

**What was run.** The production build under `vite preview`, headless Chromium with the cache off, 9 Mbit/s and 60 ms of
latency, CPU slowed four times, a 390 by 844 viewport, the tour as the hero (`?offscreen=1`). Layout shift went from
0.064 (three shifts of the hero's text) to 0.001. `kit.bin` finished at 1.06 s instead of 1.34 s, the hero's code at
1.33 s instead of 1.91 s, and the tile workers started at 2.5 s instead of 3.2 s. Software rendering: the order of
events is real, the frame times are not. A phone on a real network has not been measured.

**Cost.** The preloads name three baked files by hand; a renamed file would be downloaded twice and Chrome would warn of
an unused preload. A page that never loads the kit (`?tier=none`, `?pass=probes`) downloads 600 kB it does not use. On
the preview server, which has no request priorities, first text came 0.15 to 0.25 s later because the kit shares the
line with the script; a server that honors `fetchpriority` should not show that. Where the live line wraps to fewer rows
than it has room for, there is a gap above the button.

**Alternatives.**

- _A still image in the hero until the scene draws._ The right still depends on the tier, which is not known until the
  renderer has started. The fade is enough for now.
- _Paint the gallery before three arrives_, by importing `gfx` and `kit` lazily from `main.ts`. It would bring first
  text forward by the time three takes to download (224 kB compressed), and is the largest remaining gain. Not done
  here: it moves the app's boot around, and deserves its own change.
- _Load the tour's crowd and tile tree together._ `buildHorizonWorld` needs the scene the crowd kit builds, so it means
  changing its interface for one caller.

**Reopen when.** A phone on a cellular connection still shows a slow or jumpy first load, or a baked file is renamed.

---

## D67. One set of link-preview tags, in `index.html`; the script keeps the live document in step

**Decision.** `apps/lab/index.html` carries the whole of what a link preview reads: a canonical link, the Open Graph
tags (type, site name, address, title, description, and a 1200 by 630 card with its size and alt text), and
`twitter:card`, with every address absolute and naming <https://cutaway.eddie.land>. The title and description are the
same words as the page's own. As the route changes, `createPageMeta` in shell rewrites the title, the description, the
canonical link and the matching Open Graph tags: an exhibit is "E2.2 The Frozen Frustum · Cutaway" with the catalog's
`teaches` line, a written piece takes its own heading, and the gallery goes back to what the file said. The canonical
address keeps only `?x=` or `?read=`, so a link with a Lens, a tier or a seed in it is the same page. The build writes
`sitemap.xml` from the catalog, and `robots.txt` names it. `npm run og` draws the card and the iOS home-screen icon.

**Why.** A shared link showed a bare address: there were no Open Graph tags and no image. Every route had the gallery's
title, so tabs, history and bookmarks could not be told apart. The file stays the single source: the script reads the
gallery's values from it and never repeats them.

**Alternatives.**

- _A preview of its own for each exhibit._ Preview crawlers run no script, and the site is one file whose routes are
  query strings, so every link previews as the gallery. A card per exhibit needs an address per exhibit that the host
  can answer with its own HTML: paths (`/x/frozen-frustum/`) written at build time, or a function at the edge. That
  changes the routing (D11's static host, `base: './'`) and was not asked for.
- _Separate `twitter:title`, `twitter:description` and `twitter:image`._ X falls back to the Open Graph ones; repeating
  them is three more places to keep in step.
- _A web app manifest._ Nothing installs the site yet; the touch icon covers a home-screen bookmark.

**Cost.** Two committed pictures (about 145 KB, fetched only by crawlers and by iOS), and a card that shows E2.2's
thumbnail as it was when `npm run og` last ran.

**Not verified.** How the card looks in any real client (iMessage, Slack, X, LinkedIn), which needs the deployed site,
and whether a search engine indexes the `?x=` pages separately.

**Reopen when.** Someone wants a link to an exhibit to preview as that exhibit.

---

## D68. One reference phone

**Decision.** The gallery is measured on one phone, the iPhone 18 Pro Max that ran the device pass on 2026-12-02. There
is no second reference phone and none is planned. Every "both phones", "each phone" and "second phone" in the roadmap,
the exhibit catalog, the exhibits' notes and the site now reads as that one phone, and the empty "Reference phone 2"
rows are gone from the Measurements tables.

**Why.** The human's call: a second phone is not going to be bought to benchmark on, and a plan that waits for a device
that is not coming never closes its checklists.

**What it costs.** The plan wanted a mid-range Android to set the performance floor. The phone we have is a fast one, so
its numbers say what a good phone does, not what a slow one does, and the gallery has never run on Android or on any
WebGPU implementation but WebKit's. The site and the docs say so wherever they quote a number. The budgets in
ARCHITECTURE stand as written; nothing measured argues for loosening them, and nothing measures how a slower phone sits
inside them.

**Supersedes.** The waits on a second phone in earlier entries: D12 and D42's "both phones", D56's quote of it, and in
D64 the advice that the directions, and C in particular, should follow the second phone's pass. Those conditions are
met, or not, by the one phone.

**Alternatives.**

- _Keep the second phone as an open item._ Honest about the gap, but it leaves Phase 0 and a row in ten notes files open
  for good.
- _Emulate a slow phone._ CPU throttling in desktop Chrome slows script and nothing else; it says little about a
  mid-range GPU, a different driver or heat. Not a measurement.

**Reopen when.** A second device turns up anyway. The device pass is one link (`/?pass`), and anyone's phone can run it
and send back the Markdown.

---

## D69. A light probe holds two bands of spherical harmonics: twelve floats

**Decision.** E5.4's probes store bands 0 and 1 (four coefficients a color channel, twelve floats a probe), in
`core/sh.ts`. On the GPU that is three RGBA texels a probe, so a pixel's eight probes are 24 exact texture reads.

**Why.** A matte surface blurs away nearly everything above band 1, and the lesson is the bounce, not the basis. Twelve
floats fit three texels with nothing left over, and the device pass says texture reads per pixel are what this phone
pays for. The cost is contrast, and the tests measure it: a single hard light comes back about an eighth too dim head on
and never quite black from behind, and a sky that stops dead at the horizon comes back 4% over.

**Alternatives.**

- _Three bands (27 floats)._ The usual choice, and sharper. Seven texels a probe, 56 reads a pixel, for a difference the
  town's flat walls do not show.
- _An ambient cube (six colors)._ Simpler to explain, 18 floats, and cannot be rotated or evaluated for an arbitrary
  normal without a second idea.
- _One color a probe._ No direction: the red would land on the back of a house as brightly as on its front.

**Reopen when.** An exhibit needs glossy or sharply directional indirect light; or a phone shows the 24 reads are too
many, in which case packing the twelve floats into two texels at lower precision is the first thing to try.

---

## D70. The light bake traces boxes on the CPU, in Node, on every build; probes see only what they can see

**Decision.** `tools/bake/src/probes.ts` gathers E5.4's probes with `core/probe-gather.ts`: 192 rays a probe against
every object's bounding box in one color (the kit's palette averaged over the model, D15), a shadow ray to the sun from
each surface hit, two passes so that the sun's light bounces twice. It runs on every bake, for three spacings:

| Spacing | Probes (inside a building) | Rays cast | Bake time | File   |
| ------- | -------------------------- | --------- | --------- | ------ |
| 3 m     | 504 (26)                   | 0.28 M    | 0.35 s    | 87 kB  |
| 2 m     | 1,080 (67)                 | 0.60 M    | 0.76 s    | 187 kB |
| 1.5 m   | 2,392 (158)                | 1.33 M    | 1.44 s    | 413 kB |

Times are Node on the machine that built this, one thread. Each probe also stores how far it sees in 64 directions (an 8
x 8 octahedral picture: mean distance and mean square, a byte each in the file, four fifths of its size), and the blend
gives a probe a say over a point only as far as it can see it (Chebyshev's inequality, as variance shadow maps use it,
with a weight for which side of the surface the probe is on). A probe more than a quarter of whose rays start inside a
box is marked solid and holds nothing.

**Why.** The same function gathers a probe in the bake and in the browser, which is what makes the stale-probe fix
something the exhibit can do live: move the wall, gather the probes near it again. Boxes are enough because bounced
light is blurry; they are also all the art kit's buildings are. Two seconds on every build is cheaper than a cache to
get wrong.

**The grid is placed so that the wall stands half way between two rows of probes.** That is the worst case for a thin
wall and the honest one to show: centered on a row instead, the leak nearly vanished at 2 m and showed as a dark band at
1.5 m, and the Visibility switch would have taught nothing.

**Alternatives.**

- _Trace the real triangles._ A bounding-volume hierarchy over the kit's meshes; E2.3 has one. More code, a slower bake,
  and no visible difference at two meters a probe.
- _Bake on the GPU._ D64 names it as the later step. It would make every probe live every frame, and would need a scene
  the GPU can trace or rasterize six ways a probe; nothing here needs it yet.
- _No visibility data; mark solid probes only._ A third of the file's size. It fixes the dark bands round buildings and
  not the leak through the wall, which is the failure the exhibit promises to show and fix.
- _Relight in a worker._ Four probes a frame on the main thread is about 2 ms on the capture machine. A worker would
  hide that cost; the HUD showing it is part of the lesson. Reopen if a phone cannot afford it.

**Reopen when.** A phone's script time while the wall moves is over budget (move relighting to a worker, or to the GPU);
or an exhibit needs probes in a scene that boxes do not describe.

---

## D71. E5.4 runs on the `basic` tier, with its own shadow map drawn only when the wall moves

**Decision.** E5.4 needs nothing a WebGL 2 device lacks: two data textures, texture reads, and a depth target. It is
`basic`, and its captures run on WebGL 2 with one shot repeated on WebGPU. The sun's shadows are a shadow map of the
exhibit's own (2048 texels square, four taps blended), as E5.1's are; three's lights and shadows are not used. The sun
does not move, so the shadow pass is drawn only on a frame where the wall has.

**Why.** Phones without WebGPU are still most phones. The two backends differ in clip depth (0 to 1, or -1 to 1) and in
which way up a target's rows are; the shader takes the first as a flag and three turns the read over for the second, and
the WebGPU shot and the WebGL shot come out the same picture.

**Alternatives.**

- _`full` only._ Less to check; a smaller audience for the exhibit most likely to be shown to a stranger.
- _No shadow map: ask the box tracer per pixel._ Not on a GPU without the scene in a texture.
- _Bake the sun's shadow into the probes._ Then the wall's own shadow would be as blurry as the bounce, and "every
  shadow goes flat black" would have no edge to it.

**Reopen when.** The device pass shows the shadow pass or the 32 reads a pixel over budget on the phone.

---

## D72. E5.5's raw WebGPU pass draws into a texture three made, and three puts the two pictures side by side

**Decision.** E5.5 No Engine draws E2.2's town twice a frame. three draws it into a render target; the exhibit's own
renderer (`exhibits/no-engine/src/raw.ts`, WGSL in `raw.wgsl.ts`) draws it with `renderer.backend.device` into the GPU
texture behind a second render target, which it gets from three's backend (`backend.get(texture).texture`: D1's escape
hatch, and the one place the exhibit reaches past three's API). Kit's own render is then one full-screen quad: three's
picture left of a line, the raw picture right of it. The raw side borrows three things from three: the device, that
texture, and the art kit's palette texture.

Every town draw is an indexed indirect draw whose own numbers come from a uniform buffer at a dynamic offset. So the
commands of a frame never change, only two buffers do, and the same commands can be recorded once into a render bundle
and replayed: Bundle is a Play control, and roadmap step "render bundles" is this exhibit's, not a separate one.

E5.5 joins "The frame" wing. (It was E60 when this was written, the next free ten after the Worlds wing's; D85.)

**Why.** It is the same path on a screen and in a capture, so what the headless run checks is what a phone runs. And it
makes the exhibit's own check possible: both pictures are textures, so they can be read back and compared. In the
captures they differ on about 400 of 518,400 pixels (by more than 3 levels of 255), all on edges.

**Alternatives.**

- _Draw straight into the canvas's texture after three has._ No composite pass. It cannot run off screen, where there is
  no canvas texture (D52), so no capture could see it; and the canvas's context belongs to three.
- _A second canvas beside the first._ Honest about "no engine", but two swap chains on a phone, and nothing to prove the
  two pictures agree.
- _Share three's depth and draw both into one target._ The halves would occlude each other; side by side wants two
  pictures.

**What it costs.** Three full-screen color targets where E2.2 has one, two of them multisampled: fill rate, which the
device pass says is what this phone pays for. And the type library this repository checks against declares WebGPU's
interfaces but not its constant tables (`GPUBufferUsage` and the rest), so `raw.ts` spells out the handful of flag
values it uses, from the specification.

**Reopen when.** three changes or closes `backend.get` (the exhibit fails loudly at mount: it throws if it cannot find
the textures); or a second exhibit wants raw WebGPU, when the helper moves to `gfx` (rule 10).

---

## D73. A capture can keep an exhibit's own off-screen pictures

**Decision.** `ExhibitInstance` gains `shotPictures()`: when a capture holds its frame, kit asks the exhibit for named
pictures (RGBA bytes read back from its own targets) and paints each into a hidden canvas; the harness saves each as
`<exhibit>-<shot>.<name>.png`, fails the shot if one is blank, and fails it if a picture that `shots.ts` lists under
`pictures` was not handed over. E5.5 hands over `three` and `raw`.

**Why.** D52's read-back sees kit's output target and nothing else. E5.5's raw pass never draws there: it draws into a
texture, and the screenshot shows only the half right of the line. D64 named this gap.

**Alternatives.**

- _Compare in the harness only._ E5.5 also counts the differing pixels itself, in the HUD, because that number is part
  of what it shows; the saved pictures are for whoever has to look.
- _Let the harness reach into the page for a target._ The exhibit knows what its targets are; the harness should not.

**Reopen when.** A second exhibit needs it and the shape does not fit.

---

## D74. The Worlds wing gets a second set, E6.10 to E6.19

**Status.** Growing the wing is the human's decision: on 2026-12-03 they said the Worlds exhibits were the ones they
liked, and asked for more to be planned, novel ones. Which ten, and in what order, is an agent's proposal, and nothing
is built. The human strikes, reorders or replaces entries; an entry is settled when its brief has a Prediction.

**Decision.** Ten exhibits join the catalog in the Worlds wing, eight on the main line and two as stretch. Their entries
are in EXHIBITS.md, and their order and spikes are in ROADMAP.md under Track W2. No brief is written yet. The first
Worlds plan left one for E6.1, but an exhibit's folder is now how the build's sitemap knows an exhibit is built, so a
brief arrives with its build.

| Exhibit                           | Starts from       | The idea                                                       | The mistake its break-it shows                             |
| --------------------------------- | ----------------- | -------------------------------------------------------------- | ---------------------------------------------------------- |
| E6.10 Elbow Room                  | E6.1's scatter    | Spacing that is still a function of position                   | Clumps; a park that has moved when you come back           |
| E6.11 Downhill                    | E6.2's island     | Rivers as counts down a drainage graph, once hollows are full  | Rivers that end in a dip                                   |
| E6.12 Switchbacks                 | E6.11's island    | A road is the cheapest path over a priced field                | Roads straight over a cliff; a road for every pair         |
| E6.13 Keys Before Locks           | E6.5's dungeon    | Locks where there is no way round, keys in what is open        | A key behind its own door; a lock that can be walked round |
| E6.14 A Thousand Dungeons         | E6.5's generator  | Tune a generator on everything it makes, and test each result  | Levels nobody looked at                                    |
| E6.15 Torchlight                  | E6.8's hill       | Light is a flood fill that redoes only what a change can reach | Relighting the world; light left behind by a removed torch |
| E6.16 Bigger Than a Chunk         | E3.6's world      | What is larger than a chunk is decided on a coarser grid       | Buildings sliced at chunk edges                            |
| E6.17 Only What Changed           | E3.6 and E6.3     | A save is the difference from the function                     | A megabyte save; a save broken by a generator update       |
| E6.18 Round the Corners (stretch) | E6.8's density    | Surface nets: one vertex in every cell the surface crosses     | Stairs                                                     |
| E6.19 Small Planet (stretch)      | `core`'s 3D noise | A sphere from a cube's six faces, with the noise asked in 3D   | A seam, and pinched poles                                  |

**What "novel" was taken to mean.** The word was the brief, so it was given three tests.

1. _Not a retelling._ No entry teaches what E6.1 to E6.9 teach with a new coat. Three of the parking lot's four Worlds
   candidates are here, each changed by this test. Poisson-disk scattering is done one point after another, so it breaks
   E6.1's promise that a place can be made again from any direction; E6.10 teaches the version that keeps the promise.
   Marching cubes needs a table of 256 cases that no learner can read in a `technique.ts`; surface nets (E6.18) needs
   none. "A save as a delta" (E6.17) gains the failure that makes it a lesson: a generator that changed under the save.
2. _A mistake that has shipped._ Each break-it is one that real generators have made in public: a key behind its own
   door, a building cut at a chunk edge, a glow left behind by a torch that is gone, a river that stops in a field, a
   save spoiled by an update. That such things are seldom shown interactively is the agent's recollection. No survey of
   what exists on the web was made for this plan, and the research report's survey covered teaching tools, not these
   topics.
3. _No new world._ Each starts from a generator that is built and tested, so the build is the idea and not its setting.

**Why these, in three groups.** Land (E6.10 to E6.12) takes E6.2's island from noise to a place with rivers and roads.
Levels (E6.13, E6.14) are the two content-design techniques, the direction D17 said was the intent: E6.5 proved every
room can be reached, E6.13 asks in what order, and E6.14 asks about a thousand levels at once, which is how this
repository already tests its generators. A voxel world to live in (E6.15 to E6.17) is what E3.6 lacks to be a place:
light, landmarks, and a way to keep what you did there.

**What was run first.** Throwaway scripts in Node against the committed generators (`core/hash.ts`, `core/dungeon.ts`,
and E6.2's and E6.8's `technique.ts`), to find out whether each break-it has a number worth showing before the plan
leaned on it. The scripts are not kept; each exhibit's tests replace them. Node 26 on the agent's machine: no browser,
no phone.

| For   | Asked                                                | Answer                                                                                                                                                                                                                                            |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E6.10 | Does ranking candidates give spacing, and how dense? | 256 by 256 cells, one candidate each, radius 2 m, seeds 1 to 3. Kept after passes 1, 2 and 3: about 10,900, 15,800 and 16,700. Closest kept pair 2.000 m. A plain threshold at the same count: closest pair 3 to 8 cm, 77% with a neighbor inside |
| E6.11 | Do hollows strand enough water to see?               | E6.2's defaults, seeds 1 to 6. By steepest descent 25% to 75% of land cells reach the sea or the grid's edge; all of them after a priority flood, which raised 99 to 1,540 cells and took 5 to 17 ms                                              |
| E6.13 | How often do keys placed anywhere strand the player? | E6.5's defaults, 1,000 seeds, 3 locks: 660 stuck (824 at loop chance 0, 417 at 0.5), and none with the rule at any loop chance tried. Locks that found a bridge, of 3: 3.00, 2.40, 1.35 and 0.01 at loop chance 0, 0.25, 0.5 and 1                |
| E6.14 | Is a thousand dungeons cheap, and is there a spread? | 1,024 with their graphs in 34 ms, 28 ms of it generation. Dead ends 0 to 8 a dungeon, most often 3; the farthest room 4 to 12 corridors away, most often 6; loops 0 to 7                                                                          |
| E6.15 | How much of the hill does one torch touch?           | E6.8's default hill, 200 torches on cave floors. At level 15 a median of 859 cells lit and at most 2,542, of 196,608; at level 8 a median of 201. One of twelve removed: 757 cells change                                                         |
| E6.17 | How large is a save that holds only the edits?       | 120 edits: 362 bytes as a tunnel, 570 scattered over 400 m, and the same 570 when moved 300 km from the start                                                                                                                                     |

One answer changed the plan. E6.13's first rule put its locks on corridors of the route from the entrance to the far
room. At E6.5's default loop chance at least one of the three can be walked round in 806 dungeons of 1,000, so the rule
became bridges, the corridors whose closing cuts the far room off, and what that costs is in the exhibit: with loops
there are fewer places a lock can go. Locking every corridor of a cut with one key would place all three; it is a second
idea, and is left out.

Not run: E6.12, E6.16, E6.18, E6.19, and E6.10's dart method. Their numbers in EXHIBITS.md are targets.

**Numbers.** The set is E6.10 to E6.19. When this was written it took the eighties, E80 to E89: the fifties had one
number left, 60 was No Engine, and the seventies were held for the Rays track the roadmap proposes. Phase 10 and that
track both reached `main` while this plan was being written, and the set was renumbered each time. D85 ended that.

**Cost.**

- The gallery gains ten "Coming soon" cards where it has two, all in one wing, until they are built. The catalog test
  makes a card of everything in EXHIBITS.md, as it did when the wing was first planned.
- Every one is `basic`, and nearly all of the work is script, the budget the phone is shortest of (D64). Each entry says
  where its work runs: once per change, sliced over frames, or in the worker pool. Only E6.15's lantern adds work to
  every frame, which is why E6.15's "done when" is a script number.
- Phase 9, also proposed, argues that a guess, an early break-it and a goal should reach the exhibits that exist before
  any new one, and that an exhibit built first is built to the watch-only template and reworked. This plan does not
  answer that. If Phase 9 is accepted first, these ten are built to its template; if not, they join the rework.
- The shared visual language will need rows nobody has agreed: a light level, a key and its lock, a block the player
  changed. They are proposed in each brief when the exhibit is built, and they wait on the four questions Phase 9 leaves
  with the human.
- E6.18 is a third look for the wing. D17 allows flat-shaded blocks; faceted rock needs a line in EXHIBITS' art
  direction before it is built.
- Ten more Predictions and Explanations for the human, on top of those open for the exhibits already built.

**Alternatives.** Considered and left out; the roadmap's parking lot lists them.

- _Hydraulic erosion by raindrops._ The best hook left out. E4.5 already shows the slumping half of erosion; this half
  is a simulation over the whole island and not a function of position, it takes seconds of script to look right, and
  E6.11 teaches what a river is in one pass. The first to bring back, after E6.11.
- _Streets grown by rule, or traced through a field of directions._ The second is the prettiest thing considered. E6.12
  gets a network from one cost rule and a search `sim` already has the shape of; either street method is several times
  the code, for a town the kit's own grid city already supplies.
- _A shape grammar for buildings._ Buildings are what the kit is. Generated ones would stand beside it as a third look.
- _Trees by L-system or space colonization._ The kit has no tree and E2.1 made do with bushes, so this fills a real gap.
  It is also new geometry, and no break-it was found for it that is more than "fewer branches".
- _Ambient occlusion for blocks._ Small and exact (three neighbors a corner), and it costs greedy meshing some of its
  merges, which is a good trade to show. Left out because E6.15 is the stronger lighting lesson and D23 already bakes
  occlusion.
- _Chunks stored as a palette and runs._ A memory lesson for E3.6. E6.17 is the storage lesson with a break-it a visitor
  can cause.
- _Tectonic plates._ They explain mountain ranges, which noise cannot make. Few games use them, and it is a simulation
  more than a technique.
- _A second finale that combines the set,_ as E3.6 closed the first. E6.16 and E6.17 both extend E3.6's world, which is
  combination enough, and Phase 8 built the gallery's capstone. Nothing is planned for the sake of a later exhibit (rule
  10).
- _The plan as a proposal in this file only,_ with no catalog entries, as D64 was until it was decided. D64 offered
  directions to choose between. Here the direction was given, and the first Worlds plan (D17, pull request 4) put its
  exhibits straight into the catalog.

**Reopen when.** The human strikes or adds entries; a spike or a brief contradicts an entry (AGENTS.md: stop and ask);
Phase 9 is accepted and changes what an exhibit's lesson holds; or the phone shows one of these over its script budget.

---

## D75. The wings' films: filmed again at 960 by 540, with the encoder held to finer quantizers

**Decision.** Three choices, after the human found the films that open the wings slightly too low in quality.

1. **A wing's film is its own file.** The exhibit that opens a wing is filmed twice: for its card at 640 by 360, as
   before, and for the wing at 960 by 540, into `apps/lab/public/clips/wing/`. `WingIntro.clip` names the second.
   `npm run clips` makes both, and `npm run clips -- --wings` only the wings'.
2. **It is drawn at twice the page's size and scaled down.** The page is filmed at a device pixel ratio of 2, so each
   frame arrives at 1280 by 720, and the encoder's canvas scales it to 960 by 540. Kit now draws a clip at the page's
   own pixel ratio for this; a shot is still drawn at 1.
3. **Its encoder is given the content hint `detail`,** which holds the quantizer between 26 and 35. Without the hint the
   range is 12 to 42. The cards' films are encoded as before.

**Why.** Two faults, both measured.

- _Stretched._ A wing's film plays up to 616 CSS pixels wide: 1,232 device pixels on a 2x laptop, 1,044 on a phone at
  3x. It was playing the card's film, 640 pixels wide, at up to 1.9 times its size. The still under it is 960 by 540, so
  the picture lost sharpness at the moment it began to move.
- _Coarse._ `ffmpeg -debug qp` on the committed films: in E2.2's and E3.5's, 95% of macroblocks are at quantizer 42, of
  H.264's 51. In E1.1's a third are: every frame from the one where the Lens opens, at 2.5 s, to the next beat at 5 s.

**What D60 got wrong.** D60 says the encoder "holds its own quality" and that size cannot be set. It does follow a bit
rate, inside a band of quantizers, and the band is what was missed. Asked for 30 Mbit/s, E1.1 comes out at 12.5 on
average; asked for 150 kbit/s, E2.2 comes out at 42. So:

- A dense film needs more than 150 kbit/s even at 42 (E2.2 at 640 by 360: 398 kbit/s). It sits at the ceiling and is as
  large as that makes it, whatever is asked below it: the "422 kB whether asked for 320, 200 or 180 kbit/s" of D60.
- A sparse film is held to the rate. E1.1's card film is 131,927 bytes, which is 150 kbit/s for 7 s to the kilobyte. It
  pays for each beat: the frame where the Lens opens is large, and the rate control spends the seconds after it at 42 to
  pay it back, so the reveal is the worst-looking part of the film. Asking for more softens this and does not cure it:
  E1.1 at 1280 by 720 and 800 kbit/s averaged 31, and still had 35 frames at 41 or 42 after that beat.

With `contentHint: 'detail'` the band is 26 to 35 (asked for 30 Mbit/s, E1.1 averages 26.0). A bit rate below what a
film needs at 35 therefore gives 35 in every frame: one quality from the first frame to the last, and a size that
follows the picture. That is what the wings' films ask for, with the same 150 kbit/s.

**Measured.** E2.2, the densest of the seven. The first row is the committed card film; the others are encoded from one
set of 168 frames, without the caption:

| Picture                        | Hint     | Quantizer | Size     |
| ------------------------------ | -------- | --------- | -------- |
| 640 by 360, the card's film    | none     | 42 in 95% | 342 kB   |
| 1280 by 720                    | none     | 42 in 97% | 1,137 kB |
| 1280 by 720                    | `detail` | 35        | 4,091 kB |
| 960 by 540, drawn at that size | `detail` | 35        | 2,764 kB |
| 960 by 540, scaled from 1280   | `detail` | 35        | 1,555 kB |

Side by side at the size the wing shows them, the last row is cleaner than 1280 by 720 at 42: lines hold where the
larger picture smears them. Scaling down is worth 44% of the bytes for E2.2 and E7.2 and 31% for E1.1, because an
averaged edge is cheaper to encode than a hard one, and it looks better.

**As built.** Seven films, every frame of each at quantizer 35: 7,074,111 bytes in all, where the same seven as cards
are 1,789,229. Filming them took six minutes.

| Wing        | Exhibit | Card's film | Wing's film |
| ----------- | ------- | ----------- | ----------- |
| Foundations | E1.1    | 129 kB      | 303 kB      |
| Culling     | E2.2    | 342 kB      | 1,624 kB    |
| Streaming   | E3.5    | 396 kB      | 1,633 kB    |
| Scale       | E4.2    | 259 kB      | 1,189 kB    |
| Frame       | E5.1    | 238 kB      | 654 kB      |
| Worlds      | E3.6    | 132 kB      | 406 kB      |
| Capstone    | E7.2    | 251 kB      | 1,100 kB    |

A visitor downloads a wing's film only when it plays: under the pointer with a mouse, or in the middle of a touch
screen, where reduced motion or Save-Data stops it (D60).

**Cost.** 7.1 MB more of committed films, and two to five times the bytes for a visitor who watches a wing's film: 1.6
MB for E2.2's or E3.5's. A wing's exhibit is filmed twice, and a wing given a different exhibit needs its film made
(`-- --wings`). Lines in a wing's film are thinner than in the card's, as they are on any 2x screen. And E5.1's headline
is a time, so its two films disagree: the software renderer takes 75,113 GPU microseconds to draw the card's frame and
280,452 to draw the wing's, four times the pixels. Neither is a phone's number.

The cards' films are not refilmed. They have the same coarse quantizer, which reads less at a card's size, and the same
hint would cure it at a cost in bytes that has not been measured.

**Alternatives.**

- _1280 by 720 with the hint._ The best picture, at 2.6 times the bytes: 4.1 MB for E2.2.
- _1280 by 720 as the cards are encoded._ A quarter smaller than what was built (1,137 kB for E2.2), and at 42: the
  larger picture smears the lines that the smaller one keeps.
- _A higher bit rate and no hint._ The quantizer swings between the twenties and 42 around every beat, as above.
- _The `quantizer` bit-rate mode,_ a constant chosen by us. Chromium's software H.264 encoder still refuses it.
- _No bit rate._ A constant 26: 2.3 MB for E1.1 at 1280 by 720.
- _Main or High profile._ Accepted, and written into the stream, but E2.2 came out within 1% of Baseline's size.
- _ffmpeg's x264._ Better at every size, and not a dependency, for D60's reasons.

**Reopen when.** The cards' films look coarse too, or the wings' films cost too much of a phone's data, or Chromium's
encoder takes a quantizer for H.264.

---

## D76. Spike SW2: a light level reaches the pixel through one 3D texture, read at the fragment's own cell

**Decision.** E6.15's levels are a `Data3DTexture`, one byte a cell (64 by 64 by 48, 196,608 bytes), read in the
fragment shader with `texture3DLoad` at the air cell half a block in front of the face. A solid cell's byte is 255, so
the same texture tells the Lens's cut where the rock is. A changed light costs the picture one pack of the levels and
one upload. No mesh is built again, and E6.4's greedy quads stay merged.

**What was run.** A throwaway script drove the exhibit in headless Chromium for 25 s on each backend, the lantern
stepping four times a second, and timed both ways on the same hill (seed 1). Chromium's timer is coarsened to 0.1 ms.
The agent's cloud machine, software renderers: none of this is a phone's number.

| Way                                                  | What one changed light costs                                                                               |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 3D texture, WebGL 2 (`?gl=1`)                        | Pack 0.7 ms median, 1.2 ms at the 95th percentile; the frame that carries the upload renders 0.2 ms slower |
| 3D texture, WebGPU off screen (`?offscreen=1`)       | Pack 0.7 ms median, 1.4 ms at the 95th percentile; the frame that carries the upload renders 0.3 ms slower |
| Vertex levels, one quad a face (32,494 quads)        | 25 ms to mesh the hill's eight chunks again and read a level a vertex: about 3 ms a chunk, before upload   |
| Vertex levels, greedy quads (12,546), which is wrong | 17 ms for the eight chunks: about 2 ms a chunk, before upload                                              |

**Answers to the spike's questions.**

- _Does the capture's software renderer draw the first?_ Yes. r187's WebGL 2 fallback writes `texelFetch` on a
  `sampler3D` for `texture3DLoad`, and the capture draws it with no warning; so does the software WebGPU adapter off
  screen. A red, unsigned-byte `Data3DTexture` with nearest filtering and `unpackAlignment` 1.
- _What does one changed torch cost each way?_ Under a millisecond and a half against 2 to 25 ms. A torch at 15 reaches
  14 cells, so in this hill of 32-block chunks it touches between one and all eight of them; the lantern crosses a chunk
  border every few steps.

**Why.** The numbers, and three things they do not show. A vertex's level is shared by a whole merged quad, so the
vertex way must either stop merging faces of different light, which undoes E6.4 wherever a torch stands, or be wrong.
The texture way keeps the light out of the mesher altogether, so a flood can be shown a ring a tick with nothing
rebuilt. And the cut under the Lens needs the levels of air that has no face.

**Cost.** One more texture and one dependent read a fragment. The whole texture is sent for any change, 192 kB, though a
torch changes about a thousand of its bytes; three r187 has no partial update for a 3D texture that both backends take.
Packing visits every cell, 0.7 ms here; if the phone shows that on the frame-time strip while the lantern rides, pack
only the box the change reached. Light is flat across a cell, which is the lesson's look and not a smooth one.

**Alternatives.**

- _Vertex colors, re-meshed._ Measured above. It is what a world too large for one texture would do, chunk by chunk in
  E3.6's workers; that is E6.17's or a later exhibit's problem, not this one's.
- _A 2D texture laid out as an atlas of layers._ What WebGL 1 would need. Both backends here have 3D textures.
- _Linear filtering,_ for smooth light. It reads rock's 255 into the air beside it unless the solid mark moves to a
  second channel, and smooth light hides the steps the exhibit is about.

**Reopen when.** The device pass shows the pack or the upload on the phone's frame-time strip, or a voxel world with no
edge (E3.6, E6.16, E6.17) wants light.

## D77. The second Worlds set as built: what moved down a layer, and where the briefs were not followed

**Decision.** E6.10 to E6.16 are built in the order the roadmap's Track W2 gives them, except that E6.12 was built
straight after E6.11, whose rivers it prices. Each exhibit's own choices are in its `NOTES.md`, under "Things the brief
did not say". The ones that reach past one exhibit are here.

**Moved down a layer, each when a second exhibit needed it.**

- `core`: block light (`block-light.ts`) and E6.8's hill (`hill.ts`) for E6.15; a binary min-heap (`heap.ts`) for E6.11
  and E6.12; the island's heights and drainage (`drainage.ts`) when E6.12 needed E6.11's rivers; E6.13's level design
  (`level-design.ts`) when E6.14 measured it; E3.6's `generateColumn` (`column.ts`) when E6.16 built in it, with one new
  argument, a function called between the terrain and the mesher. One block kind was added, `MASONRY`.
- `stream`: `parseColumn`, the reader of what `generateColumn` writes. It returns the streamer's own chunk type, which
  `core` cannot name.
- `gfx`: `screenRay` (a pick ray from a tap), `Ribbon`, `HeightTerrain` and `LakeSurface`, and the island's water and
  ribbon materials, shared by E6.11 and E6.12.

**Not moved.** E6.16's worker plumbing is a second copy of E3.6's, about 250 lines, with the structures' settings added
to the request. Two users would justify one generic pool wrapper in `kit`; it was left because E6.17 is the third and
will say what the request has to carry (edits), which two cannot.

**Where a brief's number or rule did not hold.**

- _E6.12, "steepest stretch under 10%"._ The road's steepest five-step stretch is 16% on seed 1, against 48% with the
  slope free. A hard limit was tried at 10% and 15% and made worse roads: the search then takes any detour, however
  long, to avoid one steep step. The price stayed a price. The search runs on ground averaged over three cells, because
  single cells of the raw terrain are rougher than any road is.
- _E6.12, lengths._ The island is 129 cells; roads are hundreds of meters, not kilometers, and sharing roads saves a
  quarter of the length, not "several times".
- _E6.14, instancing._ One mesh of 1,024 quads with two positions a corner, not 1,024 instances. Still one draw.
- _E6.15, the torches are not in the link._ A link carries the seed, the controls and the camera; torches placed by hand
  are lost on reload. A list of cells in the URL was left until someone wants to share a lit cave.
- _E6.16, the count._ "Cut 0 of 7" counts the structures with a chunk loaded now, not a fixed 212, and a longer viaduct
  does not measurably slow the generator (3.3 ms a column with or without, in Node).

**Alternatives.**

- _Leave the shared code in the first exhibit and import it from the second._ Exhibits do not import exhibits: each is
  one lazy chunk, and a learner reading one should not need another's folder.
- _Move E6.16's plumbing to `kit` now._ See above.

**Reopen when.** E6.17 is designed: it is the third generated world, and the first whose chunks are not a pure function
of position.

## D78. The Rays track's spikes, the agent's half: where the walk lives, and what a capture may spend

**Status.** Track R is still proposed. Its spikes decide it, and this is their agent-side half; no Track R exhibit is
built, and nothing here accepts the track.

**Decision.**

- _The walk is in `core` and `gfx` now, ahead of E5.7._ The track's fifth rule gives each piece to the exhibit that
  first needs it. The spikes need the walk first: SR2 is a probe in `gfx/probes.ts` and SR1 a page, and both have to
  compare the shader with script. So `core/ray-walk.ts` holds the tree with a miss link (E2.3's `buildBvh` with one
  object a leaf, laid out parent first), the walk, and the three things traced for a pixel; `gfx/ray-walk.tsl.ts` holds
  the same in TSL. If the track is refused they go, with their two probes.
- _Script rounds as the shader does._ Every sum and product in the script walk goes through `Math.fround`, in the
  shader's order, and neither side normalizes a direction. That is why the count of disagreeing pixels is 0 and not "a
  few at the edges": what is left to disagree is the GPU's arithmetic, which is what a phone is being asked about.
- _SR1 rides in the device pass._ The page exists, as the roadmap asked, but the pass runs the same probes, and on a
  WebGPU device it makes a second, WebGL 2 renderer on a canvas of its own for them, so one visit fills both phone
  columns.
- _SR2's town is E2.2's placement with nominal boxes._ The probes run before the art kit loads, and in `?pass=probes` it
  never loads. Each kind gets a rough half-width and height in `ray-walk.ts`. The walk's cost follows the town's shape,
  which this keeps; it is not the kit's own boxes, and E5.7 should use those.
- _SR3: what a capture may spend._ A shot of a path traced exhibit traces 240 by 135 at 8 samples a pixel (`spp=8` in
  its URL); a shot of first rays only, 480 by 270; a clip, 240 by 135 at one sample a frame, accumulated.

**What was run.** `npm run pass-check` on the agent's cloud machine: four cores, Chromium's software WebGL 2 and
software WebGPU. The table is in ROADMAP.md under Track R. In short: all three of SR1's shaders compile on both backends
and agree with script on 57,600 of 57,600 pixels; compiling costs 50 to 140 ms; a million first rays into 50,001 boxes
take 500 ms on WebGL 2 and 780 ms on WebGPU.

**Why these sizes for SR3.** The slower backend walks 1.3 million rays a second here. Path tracing spends about four
rays a pixel a sample. 240 by 135 is 32,400 pixels, so a sample of the whole target is 130,000 rays and a tenth of a
second; eight are under a second, which is what a heavy shot of an existing exhibit takes. `npm run capture` has about
150 shots, so five traced exhibits of three shots each add under half a minute.

**Alternatives.**

- _Keep the walk in a throwaway page again._ The first check did, and its numbers could not be rerun. A probe that the
  pass runs has to be committed.
- _Compare with a tolerance and doubles in script._ Simpler script, and a number that would hide a wrong walk behind
  "rounding".
- _A capture at the canvas's own size with fewer samples._ 960 by 540 at one sample is half a second and all grain; the
  smaller target at eight samples is the picture a phone would show.

**On the phone.** Both came back from the iPhone on 2026-12-04, and neither changes anything above. SR1: all three walks
agree with script on all 57,600 pixels on WebGPU and on WebGL 2, and compile in 130 to 460 ms. SR2: a million first rays
in 3.8 to 5.4 ms by the GPU's clock, 184,000 to 262,000 rays a millisecond, about 150 times the software adapter. The
track is still proposed; the numbers are in ROADMAP.md under Track R.

**Reopen when.** The track is accepted or refused, or E5.7 is built and brings the kit's own boxes.

## D79. The Worlds wing's stretch pair as built: E6.18's surface nets and E6.19's planet, and the wing's second look

**Decision.** E6.18 Round the Corners and E6.19 Small Planet are built. E6.17 Only What Changed is not: spike SW3 has no
answer, and the roadmap puts E6.17 after it. The wing has a second look, faceted rock, written into EXHIBITS' art
direction beside the blocks of D17: flat-shaded triangles, one palette color each, for a surface that is not made of
blocks.

**Moved down a layer.** `core/cube-sphere.ts`: the cube-to-sphere mapping, the flat map's, and the area measure. It is
there from the start because the build asked for the mapping and its two properties to be tested in `core`. E6.18's
surface nets stay in the exhibit: nothing else uses them.

**Where the briefs were not followed, and what was measured instead.**

- _E6.19, the flat map's ratio._ The catalog said the largest cell to the smallest goes "from about 1.4 to 1 to hundreds
  to 1". With the cube planet's 13,824 cells, as 192 by 72, the flat map measures 46 to 1. The cube measures 1.39 with
  the grid lines spaced by angle and 4.97 spaced by distance, as the catalog expected. The exhibit shows what was
  measured, as a percentage (139, 497, 4,584), because the HUD's headline is a whole number.
- _E6.19, the seam's own number._ "No height differs across the seam" became a counter as well as a test: the largest
  step in ground height between grid points that are in the same place. It is exactly 0 for the cube, because `core`
  makes a shared edge's points the same to the last bit from both faces: the edge parameter is `(2i - n) / n`, which is
  exactly negated when counted from the other end, and the three squares under the square root are added smallest first,
  so their order does not depend on the face.
- _E6.18, the gap._ The catalog's "worst gap to the true surface, a tenth of a block to half a block" is a mean in the
  exhibit, 0.012 to 0.32: the worst is set by a few cells where the field is nearly flat and reads over a block with the
  vertices slid or not.
- _E6.18, the closed-mesh test._ "Every edge is shared by two triangles" is false of surface nets on a field with thin
  walls: a cell crossed twice has one vertex for both sheets, and four quads share an edge there. The test asserts that
  no edge is open, and that a ball has no such edges.
- _E6.18, the count._ About 30,000 vertices at the default seed, where the catalog guessed 41,000. Against E6.4: 59,632
  triangles smooth, 25,092 as greedy blocks, 64,988 as unmerged blocks.

**Alternatives.**

- _Six faces sharing one vertex buffer (E6.19)._ The brief's words. Each face has to turn on its own hinge to unfold,
  and flat shading wants three vertices a triangle anyway; shared arithmetic gives the same guarantee and is what a test
  can hold.
- _Marching cubes (E6.18)._ Sharper where two sheets pass through one cell, at the price of a table of 256 cases that
  `technique.ts` could not explain on its page. The catalog had already chosen.
- _One mesh for the hill (E6.18)._ Simpler, and every brush stroke would mesh 200,000 cells: 40 to 50 ms here. Chunks of
  16 keep a stroke to eight chunks, about a millisecond each here.
- _Smooth normals (the second look)._ Shared vertices and averaged normals would read as a different game from the
  blocks. Facets keep the wing in one material.

**On the phone.** SW3 was answered on the iPhone on 2026-12-04: yes, one thumb can steer and dig with the walk stopping
only for a moment, and the digs landed where aimed. The counter adds what the answer does not: all 29 digs were made
with the stick let go, so steering and digging take turns. E6.17 can start. E6.18 and E6.19 held 60 fps there,
untouched; E6.18's brush was not tried.

**Reopen when.** E6.17 is designed; the phone says a brush stroke misses its 5 ms; or a third exhibit wants surface nets
or the cube sphere's cells for something else.

## D80. Track R is accepted, and its rays are budgeted from the iPhone's warm number

**Status.** Decided by the human on 2026-12-05: Track R, Rays, is accepted as proposed. The budget and the trace sizes
below are an agent's working of the track's own arithmetic from spike SR2, as the human asked. The track stays `basic`,
since SR1 passed on both backends.

**Decision.**

- _The rate._ R is 185,000 rays a millisecond: SR2's warm run on the iPhone (184,374, after the exhibits were measured),
  the slowest of its three and the one a visitor's phone is in. The run after the soak was faster (262,269), so heat
  does not lower it.
- _The share._ G is 4 ms of the frame for rays, the track's own figure. The frame is 16.7 ms hard and 12 on average, the
  timed GPU frames of whole exhibits are a few milliseconds (D64), and a traced exhibit draws little else.
- _The budget._ R times G: 740,000 rays a frame. It is `RAYS_PER_FRAME` in `core/ray-budget.ts`, and `traceSize` there
  turns it into a trace target for a canvas: as many pixels as the budget allows at an exhibit's rays a pixel, in the
  canvas's shape, and never more than the canvas has.
- _What that gives each exhibit._ The iPhone's canvas is 880 by 1,532, which is 1,348,160 pixels.

| Exhibit                 | Rays a pixel a frame                    | Pixels traced a frame | On the iPhone, portrait | Of each side |
| ----------------------- | --------------------------------------- | --------------------- | ----------------------- | ------------ |
| E5.6 One Ray            | 1                                       | 740,000               | 651 by 1,135            | 0.74         |
| E5.7 Twenty Questions   | 1                                       | 740,000               | 651 by 1,135            | 0.74         |
| E5.8 Line of Sight      | 1 and 4 towards the sun: 5              | 148,000               | 291 by 507              | 0.33         |
| E5.8, one shadow ray    | 2                                       | 370,000               | 461 by 802              | 0.52         |
| E5.9 A Thousand Guesses | 4 (first hit, sun, one bounce, the sun) | 185,000               | 325 by 567              | 0.37         |

On a desktop canvas of 960 by 540, 518,400 pixels, E5.6 and E5.7 trace every pixel and E5.8 at four shadow rays traces
512 by 288.

- _The size is a ceiling, and it is what gives way_ (the track's first rule). SR2 timed first rays, which leave the
  camera together. Shadow rays start from scattered points and bounce rays go anywhere; nobody has timed those. So an
  exhibit shows its rays this frame and its trace size on the HUD, the human reads the GPU time beside them on the
  phone, and the budget, one number, is what changes if the phone says so.
- _A capture does not use the phone's budget._ D78's sizes stand: a shot of first rays traces 480 by 270 and a path
  traced one 240 by 135, by `budget=` in the shot's URL, because the software renderer walks about 1.3 million rays a
  second.
- _The exhibits join "The frame"._ The track asked whether they are a wing of their own. That is a decision of the kind
  D17 records, and the human has not made it; until they do, E5.6 to E5.10 stand in the wing where E5.4 and E5.5 went,
  and their catalog entries are in EXHIBITS.md there.

**Why 185,000 and not 262,000.** A visitor arrives with a warm phone from the gallery and other exhibits, which is what
the warm run measures. A budget from the fastest run would be missed by a phone in its ordinary state.

**Alternatives.**

- _Size the target from the canvas and let the governor shrink it._ The governor (E5.3) reacts to frames that were
  already slow. A tracer's cost is known before the frame: rays times the rate. Sizing from the budget means the first
  frame is in budget, and rule 2 means most frames trace nothing at all.
- _A larger share, 8 ms._ It doubles every size above, and leaves no room if scattered rays are half as fast. The budget
  can be raised when the phone has timed E5.8 and E5.9.
- _Accumulate E5.8's shadow rays over frames,_ one a pixel a frame, at a larger size. That is E5.9's lesson, and the
  track's fifth rule keeps it there.

**Reopen when.** The device pass has timed E5.8's shadow rays or E5.9's bounces; the human makes Rays a wing; or a
second phone joins the plan (D68).

## D81. E6.17 Only What Changed as built: a tap between steps, a save in the link, and no pool wrapper yet

**Decision.**

- _Digs happen between steps._ Spike SW3 said one thumb takes turns: all 29 digs on the iPhone were made with the stick
  let go. So E6.17 has one input scheme: the stick steers, and a tap on the world digs or places where it lands. There
  is no second touch area, no dig button, and nothing that needs the walk and the tap at once. The first tap also ends
  the autopilot.
- _The save is three variable-length integers an edit, in the link._ Edits are sorted by x, then z, then y, and each is
  stored as its steps from the one before, the block's kind in the low three bits of the last number, after one byte for
  the version. 120 blocks of tunnel are 362 bytes, the catalog's own figure. The link carries it as `save=`, in
  base64url, through a new `text` kind of URL parameter in `core/url-state.ts` (letters, digits, `-` and `_` only, with
  a longest length). Past 2,000 characters the save is no longer written into the address bar.
- _A chunk is made again outside the streamer._ `ChunkStreamer` makes a chunk once. E6.17 asks the workers for an edited
  chunk directly and swaps its meshes within one frame, so no hole shows; the streamer is unchanged.
- _The terrain update moves the roughness from 0.5 to 0.6._ `generateColumn` in `core` takes the roughness as one more
  argument. At 0.52, which is nearer the catalog's "small change", one column in ten moves and the failure cannot be
  seen.
- _`applyEdits` moved to `core/voxel.ts`_ from E6.3, now that E6.17 lays edits over a generated column.
- _No pool wrapper in `kit`._ D77 named E6.17 as the moment to make one of E3.6's and E6.16's worker plumbing. It is a
  third copy instead. The three requests are now known (nothing; two numbers; a number and a list of edits), and the
  wrapper they want is about sixty lines generic over the request. It was left because this session's headline was Track
  R, and moving two measured exhibits onto new plumbing wants its own pull request and its own capture run.

**Alternatives.**

- _A dig button, or a second thumb's half of the screen._ What SW3 was run to rule in or out. The phone said neither is
  needed, and the human said not to build one.
- _A linear key for each block, stored as one difference._ One number an edit instead of three, but x and z each need
  about 21 bits to reach a few thousand kilometers, so scattered edits cost five bytes and more, and the arithmetic
  passes 32 bits.
- _Teach the streamer to refresh a live chunk._ The right home if a second exhibit edits a streamed world. One user does
  not justify a new state in a class four exhibits depend on (rule 10).
- _Store the save in `localStorage`._ Nothing to copy, and nothing to send: the brief's point is the link.

**Reopen when.** The phone shows a tap's swap on the frame-time strip; a second exhibit edits a streamed world; or the
`kit` wrapper is made, which should be before a fourth generated world.

## D82. One tracer for E5.7 and E5.8, checked on both backends, and the observer's view is traced too

**Status.** An agent's decision, made while building E5.7 and E5.8 on 2026-12-05.

**Why.** E5.6 asks every box and keeps its own small shader. E5.7 walks E2.3's tree with miss links, and E5.8 sends a
second ray from each hit towards the sun: the same walk, started somewhere else and stopped at anything. Track R's
fourth rule wants one reference in script that a capture compares the shader with pixel by pixel, and its fifth wants
`core` and `gfx` to get each piece from the exhibit that first needs it. E5.7 and E5.8 were built one after the other on
one branch.

**Decision.**

- **One reference and one shader.** `core/ray-light.ts` traces a pixel: the first walk, the wall it landed on, and up to
  eight rays to hashed points of a square sun, with the tests, the walks cut off and what a capture needs to compare.
  `gfx/ray-town.tsl.ts` is the same arithmetic in the fragment stage, in the same order. E5.7 sets the rays to the sun
  to 0; E5.8 sets them. `walkRay` gained an optional log of the nodes it asked and what each answered, which the
  observer draws. Each exhibit's `technique.ts` is still its own plain version for a learner, held to `core` by a test.
- **The sun is a square, not a disk.** A point of it is the sun's direction plus two hashed offsets along two fixed
  directions: sums and products only, which script and shader round alike. A disk needs a square root or a sine, and
  those are where two backends may differ in the last bit.
- **A capture runs the check on WebGPU as well as WebGL 2** (a `webgpu` shot for each): 0 pixels differ on both.
- **The observer's view is a second trace,** `overview` in `gfx/trace-view.ts`, on a backdrop behind the debug lines.
  The camera's own screen stays in the world as a small rectangle with its picture on it. No triangle of the town is
  drawn in either view.
- **A traced target is shown with v turned over,** as `ScaledFrame` does: a target's first row is its top.

**Alternatives.**

- _A shader for each exhibit._ Rule 5 read strictly. E5.8's would be E5.7's plus forty lines, and two copies of a walk
  that must match script bit for bit are two places to break.
- _Draw the town with triangles for the observer,_ as E5.6 does with 26 boxes. For 50,000 objects that is E2.2's
  break-it state as the backdrop of a reveal, and for E5.8 the shadows would be missing from the view that explains
  them.
- _A disk for the sun._ What the roadmap says. Kept back for the reason above; from the ground a square and a disk of
  the same width give the same soft edge.

**Reopen when.** The phone's check (`budget` and the HUD's "pixels unlike script" in a capture, or SR1 run again) shows
the two rays to the sun disagreeing where the first ray does not; or E5.9 needs directions over a hemisphere, which is
when a square root has to be faced anyway.

## D83. Every probe live: the gather as four draws, the wall beside the tree, and script's bake as the check

**Context.** Track R's item after E5.8, and Phase 10's open one: E5.4's gather on the GPU, so that its second failure
(probes holding old light after the wall moves) is gone as fast as the wall moves. Script gathers four probes a frame.
The track is `basic` (D80), so there is no compute stage to do it in.

**Decision.**

- **A switch in E5.4, "Every probe live", off by default.** Off, E5.4 is the exhibit it was: the baked probes, the stale
  set, four probes a frame in script. On, `gfx/live-probes.ts` gathers every probe of the grid on show in the frame the
  wall moves, and none in a frame it does not (rule 2: "rays cast this frame" is 0 at rest).
- **Four draws, because a fragment writes one texel.** Script adds each ray into its probe's twelve floats and 64 view
  distances as it goes. Turned round: (1) every ray of every probe walked, one texel a ray, holding how far, which box,
  which face and whether the sun reached it; (2) each probe's light from the sun alone, summed from its row of rays; (3)
  each probe's view distances, from the same row; (4) the light again, each surface now also lit by (2)'s probes seen
  through (3). That is `bakeProbes` with two passes, and the walks are done once for both.
- **The targets are laid out as `ProbeField`'s own textures,** and `ProbeField.show` points every material at them: no
  material is rebuilt, and switching back is one call. They are half floats.
- **The wall is not in the tree.** The tree is built once from everything that stands still, with the ground as a slab
  under it; the wall is two uniforms, tested beside the tree on every walk. Nothing is rebuilt when it moves.
- **Script reads the light back** (twelve floats and 64 distances a probe, one read in flight at a time), so that the
  HUD's readings and a return to script start from what the screen shows.
- **The check is script's bake.** In a capture the whole two-pass bake is run again in script for where the wall is, and
  every probe compared: 0 of 1,080 further off than 0.005 on WebGL 2 and on WebGPU (the furthest measured is 0.004; the
  targets are half floats and the sums run in another order, so this is a tolerance, not bit for bit as E5.6 to E5.8
  are).

**Alternatives.**

- _A compute stage,_ which adds a ray into its probe directly. `full` only; the track is `basic`.
- _The wall in the tree, rebuilt or refitted each frame._ Rebuilding 1,500 boxes in script is small (not measured), but
  the texture upload is the cost E5.4's notes already flag, and one moving box does not need it.
- _Gather a share of the probes each frame,_ nearest the wall first, as script does. It keeps a stale set, and the point
  of the switch is that there is none.
- _One pass, reading last frame's probes for the bounce._ Cheaper by a draw and converges over frames, but the light
  then depends on how the wall got there, and a capture could not hold it to the bake.

**What it costs.** One gather at 2 m is 1,080 probes by 192 walks and up to as many rays to the sun: at most 414,720,
inside D80's 740,000. At 1.5 m (2,392 probes) the bound is 918,528, over it; script's count of the same work is about
665,000, since a wall that faces away from the sun asks nothing. The HUD shows the bound. A walk here is not cut off at
a step limit shown on screen, as rule 3 asks of a traced picture: the limit is `WALK_MAX_STEPS`, and no probe of this
town reaches it, or the check would fail.

**Reopen when.** The phone says four draws in a frame the wall moves break the frame (then: a share of the probes a
frame, or one pass); or a second box has to move.

## D84. E5.9 A Thousand Guesses as built: a table of directions, two averages, and the noise between them

**Context.** E5.9 is the first exhibit whose rays go where a random number sends them, and rule 4 of Track R still asks
that the paths drawn in the world for a pixel are that pixel's paths, checked by a capture. D82 put off the square root:
"E5.9 needs directions over a hemisphere, which is when a square root has to be faced".

**Decision.**

- **A path leaves a surface in one of 4,096 directions read from a table.** `createGuesses` in `core/ray-path.ts` works
  the usual formula out once (a point spread evenly on a disk, lifted onto the dome: more directions near the normal, in
  proportion to the cosine) for 64 by 64 pairs, and script and shader read the same 32-bit floats. Every wall is a
  box's, so turning the table's +z onto the wall is a choice of which number goes where. The hash of the pixel, the
  guess's number and the bounce picks the entry. The paths agree to the bit: a capture compares the first two landings
  of every pixel's first path, and 0 differ on WebGL 2 and on WebGPU.
- **The light is not compared bit for bit.** It is summed in 32-bit floats and kept in half floats; script sums in 64.
  The check is on where the paths went.
- **Two averages, the even-numbered guesses and the odd-numbered** (`gfx/path-tracer.ts`), each a pair of half-float
  targets written new into old. Shown, they are one picture. Their mean difference in shown brightness, over a 64 by 64
  grid of pixels read back from the GPU, is the HUD's noise number: it needs no finished picture, and a headless test
  holds it to halving from 16 guesses to 64 and from 64 to 256.
- **The light is E5.4's:** a matte surface sends back its color times what arrives, over pi; the sun and the sky are
  `BOUNCE_LIGHT`; a path that leaves the town ends with the sky's color. The picture is shown at an exposure of pi,
  which puts a sunlit wall where E5.8 shows it.
- **It stops** at 1,024 guesses a pixel (rule 2), and starts again when the view or a control changes.

**Alternatives.**

- _The formula at each bounce, in the shader and in script._ A sine, a cosine and a square root, each allowed to differ
  in the last bit between script, WebGL 2 and WebGPU; a path that grazes a box's edge then lands elsewhere, and the
  check becomes "nearly all pixels agree".
- _A direction with no formula at all,_ such as the normal plus a hashed point in a cube. Exact, but not weighted by the
  cosine, so every guess would need a weight that has the square root in it, and `technique.ts` would be about that.
- _One average, and noise against a long reference render._ The brief's own choice was two averages; a reference would
  cost a second of tracing nobody sees.
- _Jitter the first ray inside its pixel_ for smooth edges. Then each guess of a pixel lands somewhere else first, and
  the reveal's fan of paths has no one place to start from.

**Reopen when.** 4,096 directions show as a pattern in a settled picture; or the phone's rays a millisecond for
scattered rays is far under SR2's number for first rays, in which case the budget (D80) wants a second number.

## D85. Exhibits are numbered by section, and an id is a name with no number

**Context.** Numbers were two digits with a ten held for each wing: E00, E01 to E07, E10 to E16. The tens ran out. The
frame's exhibits were E30 to E33, then E60, then E70 to E74; the Worlds wing was E50 to E58 and E80 to E89; D74's set
was renumbered twice while it was being planned. And the number was in every folder, package name, link, clip and object
name (`exhibits/02-frozen-frustum`, `?x=02-frozen-frustum`, `e02-frustum-volume`), so it could not move.

**Decision.**

1. A number is the section's place in the catalog, then the exhibit's place in the section, both from 1: **E2.2**. The
   sections are the wings in `WINGS`' order: 1 Foundations, 2 Culling, 3 Streaming, 4 Scale, 5 The frame, 6 Worlds, 7
   Capstone. A new exhibit takes the next number at the end of its section. A test in `kit` holds the catalog to it: no
   gap, no number out of order.
2. The number is a label: the catalog, the gallery, and prose. Nothing else carries it. An id is the short name alone
   (`frozen-frustum`), and the folder, the package (`@cutaway/exhibit-frozen-frustum`), the link (`?x=frozen-frustum`),
   the clip, the thumbnail and the prefix of an exhibit's object names all follow the id.
3. A link from before this (`?x=02-frozen-frustum`, `?hero=`) is rewritten in place when the page loads, by dropping the
   two digits (`currentId` in `kit`).
4. `--only` and `&only=` still match a piece of the id, which is now a word: `--only frustum`.
5. The numbers in this log, the roadmap, the notes and the research reports were rewritten to the new ones, so that a
   reference still finds its exhibit. Planned exhibits moved with their sections: E17 is E3.8, E75 to E78 are E5.11 to
   E5.14. Where an old entry's point was the old number itself (D74's "Numbers"), it says so.

| Was        | Is             | Section     |
| ---------- | -------------- | ----------- |
| E00        | E1.1           | Foundations |
| E01 to E07 | E2.1 to E2.7   | Culling     |
| E10 to E16 | E3.1 to E3.7   | Streaming   |
| E20 to E24 | E4.1 to E4.5   | Scale       |
| E30 to E33 | E5.1 to E5.4   | The frame   |
| E60        | E5.5           | The frame   |
| E70 to E74 | E5.6 to E5.10  | The frame   |
| E50 to E58 | E6.1 to E6.9   | Worlds      |
| E80 to E89 | E6.10 to E6.19 | Worlds      |
| E40, E41   | E7.1, E7.2     | Capstone    |

**Why.** (1) A section can grow without borrowing another's numbers, and a number says where an exhibit sits. (2) is
what makes (1) cheap: the next renumbering, if there is one, edits the catalog and prose and renames no file.

**Alternatives.**

- _The number in the id_ (`2.2-frozen-frustum`). Visible in the tree, but `6.10` sorts before `6.2`, and every reorder
  renames folders, packages and links again.
- _New numbers on screen, old ids underneath._ The smallest change, and `60-no-engine` would be exhibit 5.5 for good.
- _No E, as in "2.2"._ In prose "2.2's town" reads as a measurement and cannot be searched for.

**Cost.** Folders sort by name, not by section; the catalog is the order. A link shared before this costs one
`replaceState`. Clip and thumbnail files were renamed, not filmed again. E3.6 Infinite is the Worlds wing's finale and
is numbered with Streaming, where its entry is. Gallery search drops punctuation, so "e51" finds both E5.1 and E5.10.

**Reopen when.** An exhibit has to go into the middle of a section, or a section splits (the Rays track becoming a wing
of its own, D80): both are a renumbering of prose only, and worth doing rather than leaving a gap.

## D86. A pull request captures the exhibits it can reach, and the capture runs in six jobs

**Context.** The `capture` job ran every shot, one after another, on every pull request: 265 shots, 48 of them again on
a phone, and 48 lifecycle checks took 81 minutes on a hosted runner on 2026-12-05, beside a `verify` job of 50 seconds.
A change to one exhibit waited for the other 47, and a change to a document waited for all 48. Five exhibits (E7.1,
E3.5, E5.4, E5.3, E2.6) were a third of the time.

**Decision.**

1. `npm run capture -- --since <ref>` captures only the exhibits that the changes since `<ref>` can reach
   (`tools/capture/src/affected.ts`, with tests). Reach is read from the imports as text: an exhibit's own folder; a
   shared file its code imports, by the names it asks of a package's `index.ts`, type-only imports left out; and
   everything, for a file the app's boot, the bake or the harness loads, or a file the selection does not recognize.
   `shots.ts`, the catalog and the lockfile are compared with the base entry by entry.
2. `--shard n/m` splits the exhibits into `m` groups of about equal time. CI runs six, side by side.
3. A pull request runs both; a push to `main` runs every shot, in the same six jobs. So everything is still captured for
   every change, after the merge at the latest.

Measured against the log of that 81-minute run: the six groups come to between 12.7 and 14.1 minutes each. Of the last
fourteen merges, four would have captured nothing, one four exhibits, one twelve, and eight everything.

**Why.** The shots of an exhibit that a change cannot reach say nothing about the change. Reading imports is cheap (a
tenth of a second, no build) and errs toward running: an import it misreads takes a whole index, and an unknown file
takes everything. Splitting is needed as well because a change to `mount.ts` or the renderer really does reach every
exhibit, and a software renderer does not get faster by sharing a machine.

**Alternatives.**

- _Only split._ Every pull request still pays for 48 exhibits, six times over in runner minutes.
- _A smoke set on pull requests_ (each exhibit's first shot). A third of the time, but it is the break-it and Lens shots
  that catch a wrong counter, and which shots matter would be a guess.
- _Select by package dependencies._ Every exhibit depends on `core` and `gfx`, so nearly every change selects all.
- _Several pages at once in one job._ The software renderer already uses the runner's cores, and the pass times in the
  log would mean less.

**Cost.** The selection is a text reader, not a compiler: it relies on the conventions the lint holds (named exports,
one index a package, `.ts` in relative imports). A dependency that is not an import is invisible to it: a baked file, a
query string. The bake is covered by treating all of its code as reaching everything; the rest is caught on `main`. The
table of slow exhibits in `capture.ts` goes stale, and all that costs is one group running longer.

**Reopen when.** A break reaches `main` that the pull request's capture skipped; or the job becomes blocking, and "a
push to `main` runs everything" is too late to find out.

## D87. The capture is planned, run in slices by shot, and merged

**Context.** D86 split the capture into six jobs by exhibit. Its first run took 20 minutes, not the 14 estimated: one
job drew E4.1's four shots at 95 s each. Splitting by exhibit also put a floor under the time, the slowest exhibit (nine
minutes for E7.1), so more runners could not help; a change to a document still started six jobs to find nothing to do;
and the result was six artifacts and six checks to read.

**Decision.** Three jobs.

1. **Plan.** `capture --plan <most>` prints how many slices the selected work is worth: its estimated time over four
   minutes a slice, at most `<most>`. CI passes `MAX_SLICES`, 16, and starts that many jobs: none for a document, one
   for a small exhibit, sixteen for everything.
2. **Slices.** `--shard n/m` now splits by shot. A shot keeps its phone run, and a shot compared with an earlier one
   keeps that one; each exhibit's lifecycle check and the gallery check are pieces of their own. Each slice writes
   `slice-n-of-m.json`: every check's name, seconds and problems.
3. **Merge.** `tools/capture/src/merge.ts` reads the slices' files and gives one answer: every problem, minutes a slice,
   the slowest checks. A slice that left no file is a failure, as is a check that ran twice. The `capture` job puts the
   report on the run's summary page and every screenshot in one `captures` artifact.

**Why.** By shot, the floor is the slowest single shot (about three minutes), so runners turn into time until then. The
plan makes the cost follow the change. The merge is what makes many slices safe to read: without it "no red job" could
mean a job that never ran, and `capture` is one check to make required when the job stops being non-blocking.

**Alternatives.**

- _A fixed matrix of sixteen._ No plan job, and sixteen runners install a browser for a one-line change.
- _Merge artifacts only, no report._ Then nothing checks that every slice ran.
- _Balance from measured times._ The merge prints them; feeding them back needs a file that every run rewrites. The
  table of slow exhibits in `capture.ts` is corrected by hand from the report instead.

**Cost.** Every slice pays about 90 s to install and bake before its first shot, so sixteen slices spend about 24
runner-minutes on setup. Screenshots are uploaded twice (the slices' artifacts are kept a day). An exhibit's shots are
spread over jobs, so its screenshots are only together in the merged artifact.

**Reopen when.** The slowest shot is most of a slice (then the shots, not the split, are what to fix); or runner minutes
start to cost, which argues for fewer, longer slices.

## D88. Every probe live: the probes' light on a ray's surface is a draw of its own

**Context.** D83 gathered in four draws, and the fourth did two things in one loop: for each of a probe's 192 rays it
blended the eight probes round the surface the ray met (24 reads of the light, 8 samples of the view distances), and
added the ray into the probe. The `bounce-live` shot never passed on a hosted runner, on `main` or on a pull request,
and passed on every machine it was written on. The runner's browser is the one Playwright pins, Chromium 153; the others
had 158. On 153 the software renderer's GPU process grew by about 75 MB a second while it built that shader, reached 13
GB and was ended; the page saw a lost WebGL context and waited for a read-back that could not come. Two of the eight
probes in the loop built; eight did not. Sampling the view distances at a set level, and adding up into shader
variables, changed nothing.

**Decision.** The blend is stage 4, a draw of its own into a target laid out as stage 1's is, one texel a ray: the light
the probes of stage 2 send to the surface that ray met. Stage 5, D83's fourth, reads that texel where it used to blend.
No shader now holds the blend inside the loop. Five draws in a frame the wall moves; the work is the same reads, done
once a ray as before.

**Alternatives rejected.**

- _A newer Playwright, for a newer Chromium._ It moves the capture's browser for every exhibit to hide what one shader
  does on a browser people still have, and nothing says which later build is the first that is free of it.
- _Skip the shot on WebGL 2._ The shot is the check that the GPU's gather agrees with script's bake (rule 6).
- _Fewer rays or fewer probes in the loop._ That changes the answer, and the check would rightly fail.

**Cost.** One more half-float target, 192 texels by the number of probes, and one more draw in a frame the wall moves.
The stored light passes through a half float once more than before; all 1,080 probes still agree with script's bake on
both backends, on Chromium 153 and 158.

**Reopen when.** The phone says the fifth draw is what breaks the frame.

## D89. E2.8 Near and Far as built: an island, groups of eight, a measured error, and a rule with no walk

**Context.** The human asked for an exhibit of virtual geometry and what it buys over LOD (2026-12-14). E2.7 has
clusters and E2.6 has a chain of levels; neither has a hierarchy. A spike asked first whether one can be baked with what
is installed (the meshoptimizer clusterizer and simplifier in three r187's addons, which have no `partitionClusters`)
and whether its cut is free of cracks: yes to both, with our own grouping, over 1,664 cuts on five models. Three critics
then read the brief before a scene existed, and two refuters went at the bake after it was written. What each changed is
below, because most of this decision is what they found.

**Decision.**

- **The model is an island, not E2.7's moon.** 512 by 512 cells of 0.3 m, 524,288 triangles, 153.6 m across, seen from a
  low hill. From its orbit the whole moon is at nearly one distance: the cut holds two levels there, and a chain made in
  one piece draws fewer triangles (5,120 against 14,486 in the spike). On the island one view runs from the ground under
  the camera to the far shore, five to eight levels in a frame. And a heightfield's error can be measured exactly.
- **Groups of about eight clusters, chosen again at every level, with only the vertices a group shares with another
  group locked.** A lock array, not the simplifier's `LockBorder`, which would also lock the island's rim at full detail
  all the way up. Groups of four fell short of half in 159 of 4,552 groups, and the island seen whole drew twice the
  triangles (21,525 against 10,080). A group that sheds under 15% waits for the next level's grouping; a result that
  folds over a neighbor is refused (`tools/bake/src/cluster-groups.ts`; tested, not proven).
- **An error is measured, and it is a bound.** The simplifier's own figure, summed up the levels, came out under the
  truth at the first two levels and at over twice it at the root. The bake now holds every cluster against the island
  itself: no point of the ground under it, at a vertex or between vertices, is further from its triangles than its group
  records (`tools/bake/src/heightfield-error.ts`). The first version measured at vertices only, and a refuter found the
  cut 1.32 px off for 1 px allowed from the exhibit's own default pose on a phone. It also found that a group whose
  error equaled an error it consumed could, in 32-bit floats, fit while the cluster beneath it did not: one patch drawn
  twice. So a measured error is raised 8 floats for the rule's own rounding, and a group is kept 12 floats above what it
  consumed, in error and in radius. A second refuter could not break either.
- **The rule is asked of each cluster by itself, with no tree to walk and no state kept:** draw it when its own group's
  error fits from here and its parent group's does not, in 32-bit floats in `technique.ts` and in the compute pass, both
  questions through one copy of the shader's code. The proof on a device is a count: the open edges in the GPU's own
  lists.
- **E2.6's rule is the baseline, twice.** The break-it switch draws one level for the whole island. A HUD row gives what
  a plain LOD chain of the island would draw: 14 levels simplified in one piece, baked as a table of counts and errors
  measured with the same ruler, never drawn.
- **One file, gzipped by the bake** (4.8 MB of 10.6), because the host sends a binary file as it is stored (D46), and
  inflated by the browser's own `DecompressionStream`.
- **E2.7's drawing moved into gfx** (`cluster-draw.ts`, `cluster-draw.tsl.ts`) when it got its second user.
- **The title is "Near and Far".** The brief's first title was "The Cut"; a critic reading as a stranger could not say
  what was cut. It is the human's to change back. The id `near-and-far` was taken from it, and the folder, the package
  and the link follow the id (D85).
- **The far end of the distance follows the canvas's height:** 0.7 m for each CSS pixel of it, and never nearer than
  half again past the whole island in view. The last caption asks the visitor to back away until one simpler model of
  the whole island draws no more than the clusters do, and an error is judged in pixels of the canvas's height, so a
  taller canvas has to back away further. By the screen's shape alone, the first build's rule, the step could not be
  finished at 1,920 by 1,080 from any of 24 sides. Counted in Node on the baked island, and held for six screens by
  `far-end.test.ts`: at 0.5 m a pixel the clusters are ahead again at the far end from 12 sides of 24 at 1,080 px of
  height; at 0.7 the model has caught up at the far end from every side on 28 canvases, and on 304 more.
- **A phone held upright stands 54 m back and looks down 15 degrees;** a landscape screen stands 25 m back. Nearer and
  steeper (41.8 m and 18.9 degrees at 390 by 844) the far shore fitted the frame, and a third of the way round one
  level's color held 91% of the island's pixels on the Lens's side. From 54 m the most is 65%, and at each of 48 yaws
  two colors or more hold 8% each.
- **In the lesson a tear is mended by the visitor, not by a clock.** The fourth gate is met when "Groups switch
  together" has been switched off and on again. On a phone the switch is in the sheet, which covers the ground, and the
  first build's six seconds were over before the sheet was closed.

**Alternatives rejected.**

- _Drawing the plain chain as a second model._ It would be the fair picture of "LOD" and it would download the island a
  second time, to show on a terrain what E2.6 shows on an object. The chain is a table of fourteen counts and errors in
  the manifest, and a number beside the headline.
- _A tree of tiles, or a clipmap, as the baseline._ That is what a terrain is really drawn with, and on a heightfield it
  is the better tool: a clipmap needs the island's 263,169 heights, about 1 MB, where this hierarchy is 10.6 MB. The
  exhibit is about a mesh, any mesh; the island is a heightfield only so that the error can be measured. E3.5 has the
  tile tree, and the exhibit's notes say what it is not compared with.
- _Walking the hierarchy from the root on the CPU_, as the first papers do and as a system that streams its clusters
  must, to know what to fetch. The rule needs no order and no stack, so it is one thread a cluster in the pass E2.7
  already runs. Every one of the 17,617 clusters is asked every frame, which a walk would not do.
- _The simplifier's own error, a measure at the island's vertices, or a sample of points._ The first was under the truth
  low down and over twice it at the root; the second let the cut go 1.32 px wrong for 1 px allowed; the third bounds
  nothing.
- _Hysteresis, or a fade between levels._ Neither. By the bound a swap at 1 px moves the surface less than a pixel, and
  a state kept for each cluster would make the count depend on the way the camera came. The row "with Level per part
  off" does carry E2.6's hysteresis, because it is E2.6's rule, and that number does depend on the way.
- _A newer meshoptimizer, which groups clusters itself (`partitionClusters`)._ A dependency (rule 1). The grouping is
  300 lines of our own, `tools/bake/src/cluster-groups.ts`.
- _Brotli_, 3.85 MB against gzip's 4.87 in the spike. The browser's `DecompressionStream` has no brotli, and a decoder
  would be a dependency.

**What it does not show.**

- Most of what a shipping virtual-geometry system is: clusters streamed by view (all 10.6 MB is in memory here), a
  software rasterizer for triangles the size of a pixel, culling against last frame's depth, a visibility buffer. Track
  M in the roadmap proposes exhibits for some of these.
- That it wins everywhere. Seen whole from far off, one simpler model of the island draws no more than the clusters do
  (2,048 against 2,673 at the far end on a phone), and the last caption sends the visitor there. At every allowed error
  but 1 px the cut can draw more triangles than one level would: in more than half of the poses counted at 8 px and
  coarser, from far off or from above, where both counts are small (3,468 against 124 at 16 px, looking down from 110 m
  on a 960 by 540 canvas), and now and then at 2 px and finer (2,673 against 2,000 at 2 px from 283 m; 16,337 against
  15,146 at a quarter of a pixel from 24.5 m on a phone). At 1 px it did in no pose counted: 360 yaws from the hill, and
  420 poses over the whole distance, on each of three canvases.
- An error that is exact. It is a bound from above, and loose where errors are centimeters (a group records up to 1.52
  times the furthest distance found), so the cut is finer than it was asked to be: asked for 1 px, it measured 0.79 px
  at worst on a phone, from the hill the brief began with.
- A proof that no two sheets lie on each other. The fold guard is tested, on five models and on this island; an open
  edge is one a single triangle uses, so the count that proves "no crack" cannot see a patch drawn twice.
- An island with ground no cluster is over. The bake counts the island's vertices under a cluster a group consumed and
  under none it made, and refuses to bake an island that has any. This one has none; of the islands tried, 160 cells
  with seed 15 has three.

**Found on the way.**

- three r187 already returns from a compute thread past the count (`ComputeNode.js`, the first statement of every kernel
  without a workgroup barrier), so the guard the plan asked for was not written. E2.7's new `padded` shot, 3,363
  clusters and 29 threads over, fails if a later three stops.
- An `Fn` without a layout is pasted in at every call. With a layout it is one shader function, and its body may read
  only its inputs and constants: a uniform read inside it drew correctly on the first visit and failed on the second
  ("struct member nodeUniform0 not found"). The shaders skill said otherwise and is corrected.
- `compileAsync` makes pipelines for the target a frame is drawn into, unless a render target is set, and a capture's
  off-screen output is one: every pipeline was made twice. The exhibit sets the target aside for the compile. gfx's
  `Uploader.warm` has the same miss, left as it is.
- A storage buffer belongs to no geometry, so nothing frees it but the code that made it. gfx's cluster draw and E2.7's
  bounds were never freed; both are now. Measured the same way and left: on each visit the-sieve leaves 4 storage
  buffers and an indirect one (40 MB), hide-and-seek 8 and 2 (13 MB), swarm 2 (32 MB), and the-tour, which is also the
  gallery's hero, 5 and 1 (1 MB). kit's leak check counts geometries and textures, and does not see them.
- E2.7's frozen camera keeps turning: its counts change while frozen. Left as it is.
- The Freeze glide never turns the camera on the way: it slides, then snaps to the observer's heading on the last frame.
  `OrbitRig.apply` in gfx calls `camera.quaternion.slerpQuaternions(from, camera.quaternion, t)`, which in three r187 is
  `this.copy(from).slerp(to, t)`; with `to` being `this`, the copy overwrites the target and the result is always the
  starting heading. Every exhibit with a Freeze has it, and here the turn is 43 degrees, so in the card's film the
  island leaves the frame for a third of a second. Left as it is: the fix is one line, it changes the glide in every
  exhibit, and the committed films that show a glide would want filming again.
- Under an indirect draw kit's own "draw calls" and "triangles" rows read 1, below a headline of thousands (3 and 2 when
  frozen, 2 and 3 when torn; D53's note; E2.7 has it too). Left as it is.
- Leaving while an exhibit mounts cancels nothing. The context's abort signal is aborted by the dispose of a finished
  mount, and the app disposes a mount it no longer wants only once it has resolved (`apps/lab/src/main.ts`, kit's
  `mount.ts`): the island's download, its inflate, the upload and the compile all run for a view already left. A
  reviewer saw the abandoned compile log three's pipeline errors when the leave came within 60 ms of the entry, on the
  software adapter. Left as it is: the abort is kit's and the app's.
- Two faults in the shell that this lesson ran into, fixed for every exhibit: a pill that is on lost its dark glass, so
  its label could not be read over pale ground; and on an upright phone the stick lay over the open sheet and took the
  touches meant for the right end of its sliders.

**What was run.** Headless Chromium's software WebGPU adapter, off screen (D52): nine shots at 960 by 540 and the hook
at 390 by 844. In every one the GPU's counts are `technique.ts`'s for the same camera, and the open edges in the GPU's
own lists are 0 except in the shot that tears the surface on purpose. From the hill: 21,412 of 524,288 triangles on the
desktop canvas and 12,903 on the phone's, against 164,989 and 97,199 with "Level per part" off. In Node, no open edge in
419,706 cuts with groups switching together. The device pass driven headless passes. Nothing has run on a phone or on
any real GPU: frame times, and whether a GPU's rounding ever moves a count, are the device pass's to say.

**Cost.** A 4.8 MB download before the first frame, and 10.6 MB held in memory. Every cluster is asked every frame. 19
values read from storage for every corner of every pulled triangle, 20 with the level's tint, which three r187 writes as
27 to 32 loads: the corner's own vertex is read twice, the two offsets twice, and the level once for each color of the
ramp it is held against. Whether a phone's compiler folds them is not known. The far end is a number counted on this
island, held by a test that bakes it (about six seconds of the unit tests), and it has to be counted again if the bake
changes. That test and `technique.test.ts` import `tools/bake/src` by relative path, the first exhibit to reach into a
tool, and no lint rule covers it.

**Reopen when.** The device pass counts an open edge on a phone's GPU with "Groups switch together" on; or a swap can be
seen at 1 px of allowed error; or the frozen view with "Level per part" off, 638,528 pulled triangles on a phone, is
more than a phone can draw.

## D90. E1.2 From Scratch: five games in one hall, each with its world beside its screen

**Context.** Every exhibit so far assumes the visitor knows what a triangle, a draw call and a shader are. The ask was
for the missing first room of the gallery: computer graphics from nothing, for someone who writes software. A first
build was a hall of five rooms on the pieces of a renderer (pixels, triangles, hardware, shaders, eras). The human
judged the content right and the vibe wrong, and named what was missing: the software side. What is a game engine doing
when it shows you a 2D platformer, an isometric game, a 2.5D game, a block world, a big 3D shooter?

**Decision.**

- **One exhibit, five games, one bay each.** Each game asks the same three questions every frame (what is on screen, in
  what order, what crosses to the card) and answers them its own way: a camera rectangle and back-to-front layers; a
  diamond window and column plus row; a frustum test and no sorting at all; chunks of faces that touch air, remade only
  when they change; distance, frustum and occlusion tests, a simpler shape for far people, and a frame in passes. The
  contrast between bays is the lesson, so the one-idea rule is broken on purpose, as E7.1 does.
- **The world stands on a plinth in front of its screen**, made of the very boxes the game holds, lit by the hall's
  lamps. What the engine skipped this frame loses its color and is hatched in the shared color of the reason. The game's
  camera is drawn over it. A conveyor from the plinth to a box under the screen carries a crate for each request to the
  card and a big yellow crate for each upload.
- **Slow motion instead of a break-it switch.** Taking one frame apart in the engine's order shows what a switch could
  only assert: the depth pass before color in the shooter, the diagonals of the isometric town, the posts in the 2.5D
  street that stay in front although drawn first. The human said the switch, the Lens and the counter strip need not be
  forced here; the HUD stays, as numbers that move.
- **Every screen is still drawn by script** (`technique.ts`), so what is taught is never three's version of it (rule 4).
  The 3D games add one thing to it, cutting a triangle at the near plane (`raster.ts`), because a game's camera walks up
  to walls. The shooter's occlusion test draws the walls into a 32 by 24 depth picture with the same function, which is
  how engines that test on the CPU do it.
- **Generic games, original art.** The block world is a block world, not any one game's; sprites are written out as
  letters in the source.

**Alternatives.**

- _Keep the five rooms and add a sixth for engines._ The rooms teach the machine; the games teach why the machine is
  used the way it is, and the human found the second the more interesting.
- _One machine walked through as a set (desk, conveyor, hall of workers)._ Pitched; kept as the conveyor and the box
  under each screen. A full set would cost a camera on rails and leave less of each game on screen.
- _Draw the games with three and show the engine beside them._ Cheaper, and then a visitor cannot watch a frame be made
  in order.

**Reopen when.** The phone's script time over the 5 ms budget (each game costs 0.2 to 1.5 ms a frame in Node on the
build machine, and the visited bay draws every frame with one other in turn): then the bays not visited draw less often,
or the pictures shrink.

## D91. An experiment: two exhibits on learning, and PyTorch beside the page

**Context.** The human asked whether a wing could teach machine learning with one small world, cars seen from above that
learn to drive, on the visitor's GPU and with PyTorch if possible. The answer wanted was a prototype, honest numbers and
a plan to accept or refuse. The plan is [LEARNING.md](./LEARNING.md). This entry records what the prototype chose, and
it settles nothing about the wing.

**Decision.**

- **A wing "Learning" with two exhibits marked "experiment"**, E8.1 (evolution) and E8.2 (imitation), at the end of the
  catalog, so that no number moves whatever is decided.
- **One world, one network.** The network (90 weights), the road and the car are in `sim`; the kernel that steps cars,
  the drawing and the camera are in `gfx`. An exhibit holds only its own way of learning. The road is a grid of
  distances, which the sensors walk, the shaders read and the ground is drawn from: what you see is what they feel.
- **Our own code trains, in the page.** No new dependency there. PyTorch is a development tool in `tools/referee`, a uv
  project of its own: it writes fixtures that the unit tests hold `technique.ts` to, and trains one driver beforehand
  whose 90 numbers are committed as text.
- **Evolution on the GPU, imitation in script.** A crowd of thousands is a GPU's job. Backpropagation for 90 weights is
  not, and the exhibit says so instead of pretending.
- **E8.2 opens with its break-it off.** Every other exhibit starts healthy. Here the failure is what is taught, and the
  switch is its cure.
- **The car gives the visitor no help.** Easing off in bends for them taught the copies to recover, and hid the lesson.

**Alternatives.**

- _PyTorch in the page._ ExecuTorch's WebGPU runtime is experimental, about 1.4 MB, and its JavaScript interface has no
  training.
- _jax-js, which trains on WebGPU in about 100 kB._ It would hide the gradients the exhibit is about. The one to ask for
  if networks outgrow a hand-written backward pass.
- _One exhibit for both._ Two ideas, two switches and seven captions. The one-idea rule holds.
- _A steering wheel and pedals._ Seen from above, "left" turns round with the car. A push means the same on every bend.

**Verified.** Forward pass, gradients, Adam and evolution's children against PyTorch 2.16.0; the driving kernel against
script (0 of 512 cars apart after 60 steps) on Chromium's software WebGPU, which the device pass repeats. The breeding
kernels against script were compared once by hand, and again by the reviewer; no test holds them. Nothing has run on a
phone or a real GPU.

**Reopen when.** The human answers. If it is no, both exhibits, `tools/referee`, the wing and the `sim` and `gfx` files
named after drivers go in one pull request, and nothing else in the gallery depends on them.

## D92. The Oval Champion: overfitting shown by an exam, and breeding moves to `sim`

**Context.** The human said yes to the third lesson of [LEARNING.md](./LEARNING.md). A crowd bred on an oval drives the
oval perfectly and nothing else.

**Decision.**

- **Practice and exam on one board, all the time.** The champion of every generation drives twelve roads it never saw,
  beside the crowd that is practicing. The headline is the exam; the practice score stands under it at 100%.
- **Every driver drives every practice road and is marked on all of them**, one lap at most on each. With four roads all
  eight seeds tried end at 11 or 12 of 12, and at 51 to 60 of 60 roads that nothing was tuned on.
- **Tap a road and it is driven at the speed of life**, over and over, while the school goes on. For a champion that
  wrecks at once the exam is over in a fifth of a second.
- **Opens with the failure**, as E8.2 does and for the same reason. Turning the cure off starts a new crowd, because a
  driver that knows many roads does not unlearn them on an oval.
- **In script, by an amount of work and not of time**: 1,536 car-steps an update.
- **The breeding rule is now `packages/sim/src/breeding.ts`**, with a second exhibit using it. E8.1's `technique.ts`
  still opens the lesson and points there.
- **`LandCamera` can show a board** instead of the one land, and `gfx` exports the land's paint and slab, so that the
  wall of small roads is the same land.

**Alternatives.**

- _A new practice road every generation, which costs nothing extra._ After 30 generations the exam still stood anywhere
  from 10 to 23 of 24, by seed.
- _A slider for the number of roads._ With two or three the exam swung from 10 to 23 by seed: noise, not a lesson.
- _The crowd on the GPU, with a road number for each car._ It would let thousands practice. 192 are enough for the
  lesson, and E8.1 shows the GPU doing it. Come back to this if a phone's script is over its budget.
- _Too many weights, the textbook's overfitting._ This network cannot learn a road by heart. What it lacks is other
  kinds of example, so this is as much practice that does not represent the exam.

**Reopen when.** A phone's script time is over 5 ms, or the human wants a fourth lesson.

---

## D93. Previews on request

Supersedes the previews in D11. The rest of D11 stands.

**Decision.** Vercel builds a preview only when a pull request is given the label `preview`
(`.github/workflows/preview.yml`). `main` deploys as before.

**Why.** Every push to a pull request was built, each build is charged by the minute begun, however short it is, and
hardly any of the previews were opened. The label gives one when somebody is meant to look, a minute later.

**Reopen when.** Most pull requests ask for a preview anyway.

---

## D94. Give Sunloop a separate rendering budget

**Decision.** For the standalone Sunloop prototype Eddie prioritises the quality of the water, the hands and the
few objects within reach. Its draw count, triangles, texture memory, passes and initial load may exceed the gallery
budgets. Aim for smooth motion on a good computer and roughly 30 frames a second on a recent phone. Keep a simpler
setting for slower hardware. The simulation still advances in fixed ticks, independently of the cost of drawing.

**Why.** One small bay occupies the entire swim. The player can approach a surface until it fills the frame.
Compare the same moment on both screens after each change. Report the cost with those pictures and measure on real
hardware before making performance claims. This exception applies only to Sunloop.

**Reopen when.** Device measurements show that swimming or looking around suffers, even on the simpler setting.
