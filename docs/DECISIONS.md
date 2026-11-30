# Decisions

A short log of choices that shape the project, with the alternatives that were weighed and the conditions under which each should be reopened. Add an entry whenever a decision would surprise someone reading the code later. Never edit an old entry to change its meaning; add a new one that supersedes it.

Facts about tools were checked on 2026-11-30.

---

## D1. three.js is the single runtime dependency

**Decision.** Build on three r187 with its WebGPU renderer and TSL. Ship nothing else to the browser.

**Why.** The lessons here are about scene management: what to draw, what to load, when. Those sit above the graphics API. three supplies the parts that are necessary but are not the lesson: glTF loading, skinned animation, materials, a WebGL 2 fallback, and bundled decoders for meshopt and Basis. TSL shaders are ordinary TypeScript, so the linter and type checker see them, which matters when agents write them.

**The rule that keeps this honest.** three is the canvas, not the lesson. Whatever an exhibit teaches, we implement ourselves and switch three's version off: `frustumCulled = false`, no `LOD` object, no `BatchedMesh` culling. three's own Inspector addon is a fine desktop development aid, but it is not the teaching HUD.

**Alternatives.**

- _Raw WebGPU._ The most to learn, and no dependency at all. But months of loader, animation and material work would come before the first lesson on culling, and there would be no fallback. Kept as an escape hatch: `renderer.backend.device` is the raw device.
- _Babylon.js._ More built in, including the very culling and LOD systems the exhibits exist to build by hand, and typically a larger download.
- _PlayCanvas._ A capable engine that can be used code-only and has indirect drawing built in. Passed over because three's shaders-as-TypeScript and its far larger body of examples suit agent-written code better.
- _Godot or Unity web export._ Heavy WebAssembly payloads and slow starts on phones. Godot's web export is limited to WebGL 2.

**Reopen when.** Two or more exhibits end up fighting the renderer rather than using it, for example if the depth pyramid in "Hide and Seek" cannot be built inside three's pipeline. Then build that exhibit on the raw device and reconsider for the rest.

---

## D2. npm workspaces, with no task runner

**Decision.** Use npm's built-in workspaces. Run tasks with plain npm scripts.

**Why.** The project has one runtime dependency and a handful of dev tools, and its entire static check takes about half a second. npm is already installed everywhere, every agent knows it, and since 11.10 it has the release-age cooldown that used to be a reason to switch.

**Alternatives.**

- _pnpm._ The usual recommendation for monorepos: faster installs and strict isolation, so a package cannot import something it did not declare. npm hoists everything into one `node_modules`, which allows such "phantom" imports. With one runtime dependency the lint layer rules cover that gap. pnpm is the natural upgrade if the dependency list ever grows.
- _Turborepo or Nx._ They add a task graph and caching. There is nothing here slow enough to cache.
- _Vite+._ A single `vp` command that bundles Vite, Vitest, oxlint, oxfmt and a caching task runner; open source, and at 1.0 since October 2026. It wraps the same tools chosen here, so moving later is cheap. Not chosen now because it only reached 1.0 in October 2026, it manages the runtime and package manager itself, and it hides tools this project wants agents and the human to understand individually.
- _Bun._ Fast, but a second runtime to reason about, and Node's test runner and type stripping already cover the need.

**Reopen when.** `npm run check` takes longer than about ten seconds, a phantom import slips past the linter, or the dev-dependency count passes roughly fifteen.

---

## D3. Source-only packages

**Decision.** Workspace packages export TypeScript source directly. There is no per-package build, no `dist`, no project references.

**Why.** Vite bundles the source for the browser. Node runs the same source for tests and tools by stripping types. So nothing needs compiling ahead of time, no watcher has to keep outputs fresh, and "is the build stale?" is never the answer to a bug.

**Cost.** Code must stick to erasable TypeScript: no enums, no namespaces, no parameter properties. Imports must spell out the `.ts` extension. The packages could not be published as they are, which is fine because they never will be.

**Reopen when.** A package needs to be consumed outside this repository.

---

## D4. oxlint is the static gate; oxfmt formats

**Decision.** `oxlint --type-aware --type-check` is the single command for lint rules, type-aware rules and TypeScript compiler errors. oxfmt formats code, JSON and Markdown.

**Why.** Type-aware linting in oxlint went stable in July 2026 on top of the native TypeScript 7 compiler, and it shares one type-checking pass between linting and error reporting. Strict type-aware rules are worth more here than in a hand-written codebase: floating promises, unsafe assertions and non-exhaustive switches are exactly the mistakes generated code makes quietly. The linter also enforces the package layering, which turns architecture from a document into a failing check.

**Caveat.** oxfmt is still 0.x. It is pinned exactly; expect a formatting diff when upgrading.

**Alternatives.** ESLint with typescript-eslint (slower, many more packages). Biome (one tool for both jobs; a reasonable choice, passed over to stay in the same toolchain as Vite's parser and bundler).

**Reopen when.** oxfmt churn becomes annoying, or a needed rule exists only as an ESLint plugin.

---

## D5. node:test for logic, Playwright for pixels, no test framework

**Decision.** Headless logic is tested with Node's built-in runner. From Phase 1, Playwright drives a real browser to capture screenshots and counters. Nothing else.

**Why.** The architecture pushes logic into packages that need no browser, so most tests need no framework. What remains is the question "does it look right and report the right numbers", which only a real browser can answer. Playwright is the one extra dev dependency this project accepts, because without it an agent is working blind.

**Alternatives.** Vitest, including its browser mode. Good, but a second test runner and its dependency tree for features not needed yet.

**Reopen when.** Tests need module mocking, DOM unit tests, or coverage reports.

---

## D6. No UI framework, no widget libraries

**Decision.** The HUD, control panel, captions and gallery are plain DOM and CSS. In-world labels are text drawn to a canvas and used as a texture.

**Why.** The interface is a handful of sliders, toggles and counters. Writing them so they work under a thumb and a mouse alike, bound to URL state, is a few hundred lines and produces something no generic panel library offers on a phone. Common helpers such as lil-gui and stats.js are built for a desktop mouse.

**Reopen when.** The gallery grows into something with real navigation and state.

---

## D7. GitHub Pages, without cross-origin isolation

_Superseded by D11._

**Decision.** Deploy the static build to GitHub Pages on every push to `main`.

**Why.** Free, HTTPS, tied to the repository. HTTPS is not optional: WebGPU does not exist on insecure origins.

**Cost.** Pages cannot set custom response headers, so the site cannot be cross-origin isolated, so `SharedArrayBuffer` and WebAssembly threads are unavailable. Workers therefore pass transferable buffers. This is a mild constraint and a good teaching one.

**Reopen when.** Something needs shared memory, or files need cache headers Pages will not send. A static host that reads a headers file is a small move.

---

## D8. Only CC0 assets are committed

**Decision.** The repository contains only assets under CC0 or an equally permissive licence. Start with a CC0 low-poly pack: Kenney, Quaternius and KayKit all publish them. Anything bought goes in `assets-src/`, which git ignores.

**Why.** A public repository is redistribution. Paid packs commonly forbid sharing their source files; Synty's licence, for one, says source files must not be shared outside your team, and asset authors on itch.io routinely say the same about public repositories. CC0 keeps the repo fully reproducible by anyone who clones it.

**If a paid pack is bought later.** Keep its files out of git, bake locally, and read the licence for whether baked files may be served from a public site. This log is not legal advice.

**Reopen when.** A specific paid pack is chosen; record its terms here.

---

## D9. Deterministic by default, addressable by URL

**Decision.** Fixed-step simulation, seeded randomness, and every control serialized to the URL.

**Why.** Shareable demos, reproducible captures, and bug reports that are a link. For agent-driven work it is the difference between "it looked wrong on my phone" and a state an agent can open and inspect.

**Cost.** Discipline: no `Math.random()`, no wall-clock time inside simulation, no hidden state.

---

## D10. Two capability tiers

**Decision.** `full` is WebGPU with core features. `basic` is everything else: WebGPU compatibility mode or the WebGL 2 fallback. Exhibits declare which they need.

**Why.** WebGPU now ships in Chrome, Edge, Firefox and Safari, including iOS 26 and Android 12+ on common GPUs, so compute-based exhibits can target phones directly. A second tier costs little, lets the CPU-side exhibits run almost anywhere, and gives unsupported devices an explanation instead of a blank canvas.

**Reopen when.** A third distinct class of device shows up in practice.

---

## D11. Vercel at cutaway.eddie.land

Supersedes D7.

**Decision.** Vercel hosts the static build. `main` deploys to production at `cutaway.eddie.land`; every pull request gets a preview deployment. GitHub Actions still runs `npm run verify` on every pull request.

**Why.** All work lands through pull requests, and a preview URL per PR means each change can be opened on a real phone, over HTTPS, before it merges. Vercel also serves the site on its own domain and reads response headers from `vercel.json`, which GitHub Pages could not do.

**Cross-origin isolation stays off.** Isolation would make `SharedArrayBuffer` and WebAssembly threads available, but its embedder policy also blocks every cross-origin file that is not served with permission headers. Nothing needs shared memory yet, so workers keep passing transferable buffers. Turn isolation on with a new decision when an exhibit needs it.

**Cost.** A hosting account to manage. The build is a plain static folder, so moving hosts again is cheap.

**Reopen when.** Preview deployments stop being useful, or the free tier's limits start to bite.
