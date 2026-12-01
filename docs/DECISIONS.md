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

**Decision.** The repository contains only assets under CC0 or an equally permissive licence. Start with a CC0 low-poly
pack: Kenney, Quaternius and KayKit all publish them. Anything bought goes in `assets-src/`, which git ignores.

**Why.** A public repository is redistribution. Paid packs commonly forbid sharing their source files; Synty's licence,
for one, says source files must not be shared outside your team, and asset authors on itch.io routinely say the same
about public repositories. CC0 keeps the repo fully reproducible by anyone who clones it.

**If a paid pack is bought later.** Keep its files out of git, bake locally, and read the licence for whether baked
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
index), so E04 replaces "the CPU writes the list" with "a compute pass writes the list" and little else. It works on
both tiers: vertex-stage `textureLoad` exists in WebGL 2 and WebGPU. And it uses no instanced vertex buffers, which the
risks table says to avoid on iOS.

**Alternatives.**

- _`InstancedMesh` with a compacted `instanceMatrix`._ The obvious three way. Rewrites 64 bytes per visible object per
  frame and relies on instanced vertex buffers.
- _Storage buffers (`instancedArray`)._ The natural WebGPU form, and where E04 goes. On the WebGL 2 backend three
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

**Decision.** Cutaway teaches real-time graphics and game techniques, not only rendering. A Worlds wing (E50 to E58,
with E15 as its finale) covers procedural generation: seeded placement, noise terrain, voxel worlds, generated dungeons.
Exhibits there may teach a content or design technique, as long as they keep the five beats.

**Why.** The human asked for it, on 2026-11-30, and said drifting toward game design is the intent. It was already half
true: E21 Flow is pathfinding and E41 Siege is a playable slice. The wing also pays rendering back: voxel meshing (E52,
E53) and portal culling (E55) are rendering techniques that need a generated world to stand on.

**What stays fixed.** One idea per exhibit, a break-it switch, a number on screen, determinism (D9), headless logic with
tests on counts. A generator that cannot be switched off or shown is a tech demo, not an exhibit.

**Voxels are a second look.** EXHIBITS says one art kit. Voxel terrain is allowed in this wing only: flat-shaded blocks
coloured from the kit's palette, no per-block textures. That keeps it visually next to the kit and keeps it our own look
instead of a copy of an existing game's.

**Alternatives.**

- Keep generation as the single side quest E15. Too small for what the human wants to learn.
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
maths' guard and canopy's reason for refusing it is JSX. `technique.ts` keeps its `!` and the notes beside its lines,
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
link. That is why E12's concurrency switch behaves as it does (D21), and why decode would be too cheap to demonstrate in
E13 without the occlusion bake (D23).

**Cost.** A chunk can only contain kit models. Terrain, or anything unique to one place, needs a geometry section added
to the chunk layout.

**Reopen when.** A world needs unique geometry per chunk, or the phone column shows expansion to be slow.

---

## D21. The simulated network, and what the concurrency cap is for

**Decision.** The simulated transport gives every request a latency, then bytes at a rate shared equally by all
transferring requests, and a seeded chance of failing part-way. Presets: 4G is 165 ms and 1,125 kB/s; 3G is 560 ms and
200 kB/s; slow 3G is 2,000 ms and 50 kB/s. E12 keeps the cap at six, the per-host limit of HTTP/1.1.

**Where the presets come from.** They are modelled on Chrome DevTools' throttling presets as the agent remembers them.
They were not checked against DevTools, and they are nominal: use them to compare settings, not as claims about a
network.

**Finding.** The catalogue says of E12's third break-it switch: "No concurrency cap: everything arrives late." The
journey simulations say that is true only when bandwidth is the limit. With chunk recipes (D20) it never is on the
presets: each request is one round trip, so six at a time is the bottleneck, and removing the cap makes every preset
_better_ (slow 3G at 8 m/s: 2,743 hole-ticks with the cap, 0 without). On a link thin enough to be bandwidth-bound (6
kB/s) the catalogue's sentence holds: 2,172 hole-ticks with the cap, 23,822 without. Both are asserted in
`packages/stream/src/journey.test.ts`.

**What was done.** The switch does what its label says, the bandwidth slider goes down to 4 kB/s so the regime where the
cap matters can be reached, and the result is written up in the exhibit's notes.

**Proposal, for the human to decide.** Either reword the catalogue line to "No concurrency cap: on a thin link,
everything arrives late", or raise the default cap (twelve would roughly halve the wait on 3G). The first is the honest
lesson: a cap trades round trips against dilution, and which one hurts depends on what is scarce. Nothing in EXHIBITS.md
was reworded.

**Not modelled.** Per-request overhead (headers are a real fraction of a 600-byte file), connection setup, HTTP/2
prioritisation, and the browser's own six-connection limit over HTTP/1.1, which would cap the real requests behind the
simulated ones.

**Reopen when.** Chunks get heavy enough to be bandwidth-bound on a real preset, or a phone on a real mobile network
disagrees with the model.

---

## D22. The streamed world is 32 by 32 chunks and wraps

**Decision.** The world E12 and E13 share is 32 x 32 chunks of 24 m (768 m across), generated per chunk from a seed, and
it wraps at its edges. Chunk coordinates are unbounded integers; the catalogue maps them onto the baked world modulo 32.

**Why wrap.** "Five minutes without reaching an edge" at the top speed of 40 m/s is 12 km. A world that size is 250,000
chunks. Wrapping gives travel without end from 1,024 chunk files (443 kB) and a 19 kB manifest, and it needs nothing
special at the seam: every chunk has half a street along each edge, so any chunk fits beside any other, and the district
noise is built to tile.

**Cost.** The world repeats every 768 m: after 96 seconds in a straight line at the default 8 m/s, and after 19 seconds
at 40 m/s. A viewer flying straight will recognise a block. The districts make the repeat less obvious, not invisible.

**Alternatives.** A bigger finite world (4,096 chunks would be 1.8 MB and repeat half as often). Hashing coordinates
onto a library of chunk files, which never repeats as a whole but loses the districts and stops being "a world that was
baked".

**Reopen when.** The repeat is noticed in practice, or E15 Infinite arrives and generates chunks at run time from the
same generator.

---

## D23. The decode worker bakes ambient occlusion

**Decision.** After expanding a recipe, the worker bakes per-vertex ambient occlusion: for each vertex, twelve fixed
directions are tested against the ground and against the bounding boxes of up to ten neighbouring objects within 2.2 m.
The result is stored as the length of the vertex normal, so the vertex layout does not change.

**Why.** Two reasons, and the second is the honest one.

1. The stage has no shadow maps, and merged low-poly geometry with no contact shading floats. Baked occlusion grounds
   buildings and darkens the gaps between them, at no cost per frame.
2. Without it, decoding a chunk takes 0.3 ms (D20) and E13's first lesson, "decode belongs in a worker", could not be
   shown: moving 0.3 ms onto the main thread hitches nothing. With the bake a typical chunk is 6.4 ms in a worker in
   desktop Chromium, which is a real stage of work with a real reason to be off the main thread.

**Cost.** Chunks arrive later by the decode time (a typical chunk, 6 ms here; unknown on a phone, probably several times
that). Self-occlusion is ignored: an object is shaded by the ground and its neighbours, not by its own overhangs.

**Alternative.** Leave decode cheap and accept that E13 has two demonstrable causes, not three. That is the choice if
the phones show the bake making chunks arrive late.

**Reopen when.** The phone column of D20 shows the bake costing more than about 30 ms a chunk, or a real shadow
technique arrives.

---

## D24. Uploads are forced, timed, and sliced by mesh

**Decision.** A decoded chunk is cut by the worker into parts of at most 8,192 vertices (16,384 in E12). Each part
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

**Cost.** One mesh, and so one draw call, per part: a chunk is one to three draws. E12's observer view shows every live
chunk in two views and reaches 140 to 190 draw calls, around the budget of 150. An extra, empty render pass per slice.
Meshes are pooled and reused, because three keeps a render object per mesh for as long as the mesh exists. And three
keeps the CPU copy of each buffer, so memory in use is about twice what the budget counts.

**Not verified.** Everything above was run on the WebGL 2 backend on a software renderer (D13), where one slice costs 5
to 13 ms: more than E13's whole 4 ms allowance. On a real GPU it should be a small fraction of that. It has not been
measured on one, and it has not run on the WebGPU backend at all.

**Related.** A pipeline's compile time cannot be forced or timed the same way: three compiles inside its render call.
E13 infers it as the render call's excess on a frame that draws a material for the first time. Warm-up is three's own
`compileAsync`.

**Reopen when.** A phone shows one slice over budget (make parts smaller, or move to pooled buffers), or the draw-call
count in the observer view hurts.

---

## D25. Geometry we generate is coloured from the kit's palette, not built from kit pieces

**Decision.** Noise terrain (E51), voxel blocks (E52) and dungeon walls and floors (E54, E55) are meshes we build, with
their UVs pointed at swatches of the kit's one palette texture. `KIT_SWATCH` in `core` names the swatches. Kit pieces
furnish them: a town on the terrain, boxes and benches in the rooms.

**Why.** The catalogue says of E54 "walls and floors are kit pieces". The kit is a city kit (D15): it has no wall, floor
or terrain piece. D17 already allows voxel terrain "coloured from the kit's palette"; this applies the same rule to
everything else the Worlds wing has to generate, so it sits beside the kit's own models under the same light.

**Alternatives.**

- _A second CC0 kit with dungeon pieces._ It would look better indoors. It is a second art style, more bytes before
  first frame, and a bake step for it; and a portal-culled dungeon wants its geometry grouped by room, which a kit of
  tiles does not give for free.
- _Scaled kit boxes as walls._ Instances take one uniform scale, so a wall would be thousands of small boxes.

**Cost.** Dungeons look plain. Colours are picked by eye from a picture of the texture; if the kit's texture is
replaced, the table has to be redone.

**Reopen when.** A dungeon exhibit needs to look like a place, not a diagram.

---

## D26. A dungeon is one mesh drawn by index list, and its corridors are straight by construction

**Decision.** Two choices that E55 forced on E54.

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
decide whether E52 can ship before the worker pool exists". The pool was built in Phase 3, before E52.

**Decision.** E52 meshes every chunk in workers and has no code that meshes on the main thread. `stream`'s decode pool
became a general `WorkerPool` (a queue, one job per worker, cancellation, transferable results); decoding is one job
type on it and E52's meshing is another, with its own worker file inside the exhibit. SW1 now asks whether a main-thread
fallback is ever needed, and its phone measurement is still open.

**Why.** A chunk takes 2 to 6 ms to fill and mesh on the agent's machine, and phones are several times slower: on the
main thread that is a missed frame per chunk, 128 times over at load and once per edit. A worker makes the question of
how long it takes one of latency, not of hitches. And a chunk needs nothing from its neighbours (its border is computed
from the terrain function), so the job is a few numbers in and four buffers out.

**Alternatives.**

- _Mesh on the main thread, sliced across frames._ No workers to start; the slicing is its own scheduler.
- _A separate pool class for meshing._ Less change to `stream`, and two copies of the queue and cancellation logic.

**Cost.** An edit shows a frame or two late, when the worker replies. A browser where module workers do not start shows
nothing. The mesher runs from an exhibit's own worker file, so E15 will have to move it to a package to reuse it.

**Reopen when.** SW1's phone numbers come back, or E53 and E15 need the mesher outside this exhibit.

---

## D28. The voxel world and the greedy mesher live in `core`

Answers the "reopen when" of D27.

**Decision.** `packages/core/src/voxel.ts` holds the block world: the terrain function, the block kinds and their
colours, and `fillChunk`. It moved out of E52's `technique.ts` when E53 needed the same chunks. The greedy mesher,
`packages/core/src/greedy.ts`, was written there from the start, not in E53's `technique.ts`, because E15 was built in
the same change and meshes every chunk with it. Each exhibit still has its own worker file: E52's builds faces, E53's
builds quads with the data its Lens outline needs, E15's builds whole columns in upload slices.

**Why.** Exhibits do not import each other, so anything two of them share goes down a layer (AGENTS.md). It is the same
move E02's plane tests made when E55 arrived, and the exhibit's `technique.ts` keeps what is its own and points at the
rest.

**Alternatives.**

- _One shared voxel worker in `stream`._ One worker file for three exhibits. The three want different outputs (faces
  with edits, quads with outline data, columns in slices), so it would be one worker with three modes.
- _Write the mesher in E53 and move it when E15 lands._ The letter of "move it when a second exhibit needs it", and a
  file written to be moved a commit later.

**Cost.** E52's and E53's `technique.ts` are no longer the whole page: each opens by sending the reader to `core`. And
`core` code may not use `!` on typed-array reads, so the shared half reads a little heavier than the exhibit half.

**Also decided here.** The terrain gained patches of moss, so that flat ground is not one block kind and E53's "merge
across colours" has something to show. E52's face counts did not change.

**Reopen when.** A voxel exhibit needs something the shared chunk cannot hold: caves (E57) want a density field, not a
height.

---

## D29. A generated world streams through a generator transport, in a frame around a movable origin

**Decision.** Three choices that E15 Infinite forced.

1. The generator is a `Transport` (`packages/stream/src/generator.ts`). Its `fetch` reads a chunk's coordinates out of
   the URL and returns the generated bytes. A transport may declare `generates`, and the streamer then counts its bytes
   as generated, not downloaded. Nothing else in the streamer changed.
2. The concurrency cap is the number of workers.
3. The scene lives in a small frame around an origin measured in chunks. Only the generator adds the origin to a chunk's
   coordinates. The origin is in the link (`at`), and a link far from it is re-centred when it opens.

**Why.** (1) is the lesson: the same scheduler, another source. Putting the generator at the transport stage, and not at
the decode stage behind a transport that returns nothing, means the cap, the priority order and cancellation all act on
generation, which is the expensive step. (2) follows: a job beyond the workers would wait in the pool's first-come
queue, where the streamer can no longer put a nearer chunk ahead of it. (3) was found by a capture 300 km from the
origin, which tore: three r187 multiplies the view and model matrices on the GPU in 32-bit floats.

**Alternatives.**

- _A new "source" interface for the streamer, with fetch-and-decode as one implementation and generate as another._
  Cleaner types, and a rewrite of the class E12 and E13 are tested against.
- _`renderer.highPrecision = true`._ three's own answer: it multiplies the two matrices on the CPU. It is a setting of
  the shared renderer, it changes every exhibit's shaders, and world positions in the fragment stage (fog, the island
  fade) would still be 32-bit.
- _Rebase the origin while travelling._ Truly unbounded in one sitting. Every record in the streamer would need new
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

**Why.** E53's catalogue entry is done "when the two meshes are pixel-identical in a capture". The comparison showed
they are not: 2,057 of 518,400 pixels differ visibly between the merged mesh and one quad per face, single pixels along
edges, while the same mesh drawn twice differs by none. That is greedy meshing's T-junction cracks, counted. The check
asserts the picture stays the same but for that many pixels.

**Alternative.** Hold E53 to zero differing pixels, by adding vertices at T-junctions. It would give back a good part of
what merging saves, to hide an artefact the exhibit is meant to show.

**Cost.** The catalogue's sentence is not met as written. Nothing in EXHIBITS.md was reworded; the proposal is "the two
meshes differ only by T-junction cracks, counted in a capture".

**Reopen when.** A real GPU gives a different count, which it will: rasterisers differ in how they round.

---

## D31. E10's staged load is a recorded replay of the real files' sizes

**Decision.** Four choices in E10 First Frame.

1. The load the viewer watches is a replay. A loader (`StagedLoad`) runs to the end on the simulated transport when a
   setting changes; the exhibit plays the record back on the simulation clock.
2. The manifest's sizes are the real files' sizes where a page can know them (layout, models, palette), and constants
   measured from the production build where it cannot (the page's own script, the decode worker).
3. "First frame" is the first pixels: the stage and its streets, which need the page's code and nothing else.
4. The catalogue's fifth stage, light, is the decode worker's script.

**Why.** (1) The site has already loaded by the time anyone opens an exhibit, so a staged load can only be shown again,
not shown. A record makes it repeatable for a seed, lets pause and single step work, and keeps the loader itself honest:
it is ordinary code against a `Transport`, tested headless. (2) The lesson is about this site's own startup, so the
numbers should be its own. (3) is the catalogue's question read literally: "what has to arrive before the first pixel?".
(4) Nothing the site downloads is light; the worker that bakes occlusion (D23) is the nearest true thing, and it makes
"the exhibit's own code split into stages" real.

**Alternatives.**

- _Throttle the real fetches._ What E12 does, with the simulated transport in front of the real one. The page's script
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

## D32. E03 culls through a list of visible objects, and the slot list is only as long as what can be seen

**Decision.** Three choices in E03 Divide the World.

1. `cullGrid` and `cullBvh` write the numbers of the visible objects to a list, in the order they are found. A counting
   sort by kind then packs them into the slot list, one stretch per model.
2. `InstanceSet` takes a `slotCapacity`. E03's is 65,536 for 500,000 objects.
3. Both structures are in one file, `core/hierarchy.ts`, built on the same three-way test and the same "order" list
   where a group is a contiguous stretch.

**Why.** (1) E02 keeps each model's objects in one run and culls run by run, which works because it visits every object.
A hierarchy visits regions, and a region holds every kind. Sorting what survives costs time in proportion to what is
visible, which is the point of the exhibit. (2) The slot list is a texture uploaded whole every frame. Sized for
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

## D34. E01 draws the same instances in pieces, and plots the tax in the world

**Decision.** Two choices in E01 The Draw Call Tax.

1. The comparison path is `InstanceSet.setPerDraw`: the run of one model is drawn by several meshes, each given its own
   stretch of the slot list, up to a cap of 1,700 pieces a model. Nothing else about the draw changes.
2. The plot of renderer time against draw calls is drawn in the scene with debug lines, facing the camera.

**Why.** (1) To show that a draw call has a price, everything but the number of calls has to stay the same: the same
shader, the same textures, the same triangles. Cutting one instanced draw into pieces changes only the count. (2) Rule
11: the lesson is in the world. A chart in the HUD would be text beside the canvas.

**Alternatives.**

- _One ordinary mesh per object, each with its own matrix._ What "no instancing" usually means, and what E00's break-it
  switch does for 56 objects. For 20,000 it also changes the shader and how transforms reach the GPU, so the line would
  measure more than calls.
- _A plot widget in `shell`,_ beside the seismograph. Easier to read on a small screen; not in the world.

**Cost.** The price measured is three's own per-call work plus the driver's, on whatever backend is running. On the
software renderer it is about 0.3 ms a call, which no phone will reproduce. A piece is a mesh, and three keeps a render
object per mesh, so 2,000 of them stay allocated once the slider has been to the far end.

**Reopen when.** The phones show the plot is not a line (then something other than calls is being measured), or the
chart cannot be read in portrait.
