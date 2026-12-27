# What a browser actually loads

2026-12-27 UTC. The network permits the npm registry and selected Git, so I read the maintainers' published package
pages (README, license, versions and dates from the registry) and the corresponding shipped source. I could not check
live product sites or upstream issue queues. Follow the package links below or inspect the pinned files after `npm ci`
here. Release count means non-prerelease versions in the npm `time` map since Sep 28, including patches to older lines.
It measures shipping activity. Support quality requires different evidence.

[The probes](./sizes.ts) boot a box, camera and renderer from code with default materials or unlit equivalents. Vite
production builds, HTML plus JS, gzip level 9, decimal kB, separate loads. Each got a nonblank Chromium screenshot. No
editor, remote assets, sample packs, GPU compiler downloads or hosted service. A shipping comparison for a small GL
page, **not** library download sizes, a theoretical minimum or WebGPU payloads. React uses Canvas with React DOM, not
the smaller custom-root route. Babylon uses direct imports and PlayCanvas the full Application. Different initialization
paths matter as much as version numbers.

| Stack and publisher page                                                              | Latest tested, release date in 2026, releases |                                                                         kB | WebGPU / GL 2                                                             | License                                        | What code alone buys                                                                                                                                                                   |
| ------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------: | ------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Three](https://www.npmjs.com/package/three/v/0.188.0) alone                          | 0.188.0 Dec 21, 2                             |                                                     130.9 GL or 223.5 dual | Yes with WebGPURenderer, auto GL 2 fallback. GL renderer alone is GL only | MIT                                            | Scene, buffers and materials. The owner supplies the loop, DOM and game rules. Cutaway and our actual slice stay on r187.                                                              |
| Three plus [Koota](https://www.npmjs.com/package/koota/v/0.6.6)                       | 0.6.6 Apr 9, 0                                |                                                                      140.6 | Same                                                                      | ISC plus MIT                                   | Traits and queries without React. The probe spawns one entity and queries it. No asset or input system.                                                                                |
| Add [Rapier compat](https://www.npmjs.com/package/@dimforge/rapier3d-compat/v/0.21.0) | 0.21.0 Sep 25, 0                              |                                  1,783.4 together or 1,773.6 without Koota | Renderer independent                                                      | Apache-2.0 plus above                          | A real dynamic body, step and free. Inline WASM dominates. Standard separate WASM can be cached or deferred. Neither package knows how to ride a moving lip.                           |
| [PlayCanvas Engine](https://www.npmjs.com/package/playcanvas/v/2.25.0)                | 2.25.0 Dec 17, 12                             |                                                                      533.7 | Yes / yes, explicitly request GPU first                                   | MIT engine                                     | Entities, components, assets, audio and update loop work standalone. Editor and hosting optional. Rigid bodies need Ammo.                                                              |
| [Babylon.js core](https://www.npmjs.com/package/@babylonjs/core/v/9.40.0)             | 9.40.0 Dec 14, 22                             |                                                                      355.3 | Yes with async WebGPUEngine / yes with Engine                             | Apache-2.0                                     | Camera, scene, input observables, meshes, animation and audio without an editor. Import only used modules. Check registrations, shader compilers and plugin URLs before going offline. |
| [React Three Fiber](https://www.npmjs.com/package/@react-three/fiber/v/9.8.2)         | 9.8.2 Oct 14, 1                               |                                                                      306.6 | Async renderer factory for GPU / GL 2 default                             | MIT                                            | JSX scene, pointer events, lifecycle and frame hooks. React and DOM 19.3.1, three r187. Still need simulation, sound and saves. Worth a look for an existing React site.               |
| [Galacean](https://www.npmjs.com/package/@galacean/engine/v/1.6.14)                   | 1.6.14 Nov 20, 1                              |                                                                      292.4 | No WebGPU backend found in this distribution / GL 2 with GL 1 fallback    | MIT                                            | Mobile-oriented alternative. Code-first entities, scripts, renderers and loaders. Smaller here than either other full engine.                                                          |
| Keep today's choices                                                                  | Current games in [audit](./audit.md)          | See A for real three costs. Brasswake pays zero third-party renderer bytes | Depends on game. Brasswake GL 2 only                                      | [Cutaway](../../LICENSE) plus three where used | Existing tools and art survive. Browser fixes keep arriving separately. No basis here for a family-wide transfer average.                                                              |

## How often did the agent guess wrong?

One author, two small tasks. I wrote the launch snippets before checking the candidates' examples, then built and ran
them. Three had already been checked against the repository skills and installed declarations. No invented launch call
surfaced for any of them. The first harness used file URLs which this browser disallows. Switching all to localhost
fixed that. The Fiber stack logged a Three Clock deprecation even with correct application code.

Then I predicted [shutdown calls](./lifecycle.ts) before looking up teardowns, after the earlier reading and C port. All
nine builds returned without an exception. Three disposed both renderers. Koota destroyed the queried entity and world.
Rapier removed a body and freed the world. PlayCanvas destroyed the entity and application. Babylon stopped the loop and
disposed the mesh, scene and engine. Fiber unmounted its React root. Galacean paused, destroyed the entity and destroyed
the engine. The launch payloads above exclude this second test. Passing means the calls exist and ran. It says little
about resource leaks, correct use in a larger app or another agent. This small test gave no reason to prefer a library
on recall alone. Here is where I would check calls before trusting the next edit.

- Three r188 README 11–44 and src/renderers/webgpu/WebGPURenderer.js 22–24. Basic GL is familiar. For node materials,
  the local [errata](../../.claude/skills/README.md) already document a nonexistent barrier and stale timing calls.
- Koota README 22–52 and dist/index.d.ts, Rapier README 41–55 and dist. Check entity accessors and await initialization.
  The compat build and the deterministic build solve different problems.
- PlayCanvas README 31–92 and build/playcanvas/src/framework/application.js 57–88. The default device is GL. See
  platform/graphics/graphics-device-create.js 6–23 under the same src for fallback. Prefer render over old model
  component examples. An editor script's lifecycle is a poor starting point for a standalone page.
- Babylon readme 24–46, Engines/thinEngine.pure.js 252–254 and Engines/webgpuEngine.pure.js 255,586–614. The familiar
  namespace example disguises module paths and side effects. C needed an explicit scene pipeline registration and the
  vector-array setter for palette uniforms. Check deep imports by drawing the actual material.
- Fiber readme 47–52, peerDependencies and dist/events-e51d7528.esm.js 1082–1098. Canvas is easy. Check the React major
  and renderer ownership before changing it. Galacean README 27–43 and engine-rhi-webgl/types/WebGLGraphicDevice.d.ts
  13–18. Check the async factory and component types. One successful box tells little about a custom shader.

## Pick before porting

C gets Babylon. Require both backends for a candidate to replace the family renderer, a code-only path and a working
box. Among full engines clearing those bars it sent 178 kB less and shipped frequently. That is a reason to try it. The
real test is whether its scene and event model save work on a game whose physics and shading already exist.
