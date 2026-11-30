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
