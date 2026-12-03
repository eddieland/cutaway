# Skills

Skills for Claude Code, kept in the repository so every session and every contributor gets the same ones. Nothing here
is installed globally. Claude Code loads a skill when a task matches its `description`.

| Skill                  | Origin                    | Use it for                                                      |
| ---------------------- | ------------------------- | --------------------------------------------------------------- |
| `cutaway-exhibit`      | Written here              | Building an exhibit: files, X-ray views, budgets, done checks   |
| `threejs-fundamentals` | cloudai-x/threejs-skills  | Renderer, cameras, Object3D, scratch math, disposal             |
| `threejs-geometry`     | cloudai-x/threejs-skills  | BufferGeometry, lines, points, drawing many copies              |
| `threejs-textures`     | cloudai-x/threejs-skills  | Data textures, `textureLoad`, render targets, texture memory    |
| `threejs-shaders`      | cloudai-x/threejs-skills  | TSL node materials                                              |
| `threejs-performance`  | cloudai-x/threejs-skills  | `renderer.info`, draw calls, fill rate, compile stalls, compute |
| `three-best-practices` | zebbern/claude-code-guide | TSL and compute lookup tables, phone checklist, API renames     |

## Provenance

| Source                                                                         | Commit                                     | Commit date | License | Copied on  |
| ------------------------------------------------------------------------------ | ------------------------------------------ | ----------- | ------- | ---------- |
| <https://github.com/cloudai-x/threejs-skills>, `skills/`                       | `0e181866f095b5f06d005133876e926515390d95` | 2026-10-19  | MIT     | 2026-11-30 |
| <https://github.com/zebbern/claude-code-guide>, `skills/three-best-practices/` | `5646e347228cfc4fbeec516fa9c0a4f7eb750d2d` | 2026-11-26  | MIT     | 2026-11-30 |

Each vendored folder carries its upstream `LICENSE`. These are not verbatim copies: every file was read, cut down to
what this repository uses, and rewritten for the installed three r187 with `WebGPURenderer` and TSL, in this
repository's TypeScript style. Upstream targets r186 (cloudai-x) and r182 (zebbern), both with `WebGLRenderer` examples
first.

## What was cut, and why

From **cloudai-x/threejs-skills** (13 skills, 5 kept in part):

| Cut                                                                                                                                       | Why                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `threejs-react-three-fiber`                                                                                                               | No React here; no UI framework at all (D6)                                                                |
| `threejs-loaders`, `threejs-asset-pipeline`                                                                                               | No runtime loaders: the kit is baked to our own binary (D16). gltf-transform would be a dependency        |
| `threejs-postprocessing`                                                                                                                  | No post-processing yet; the Lens is a `mix` inside each material, not a pass                              |
| `threejs-animation`                                                                                                                       | No `AnimationMixer`; crowds will use baked animation textures (Phase 6)                                   |
| `threejs-interaction`                                                                                                                     | Input is `shell`'s intents and our own rigs; no OrbitControls, no raycasting                              |
| `threejs-lighting`                                                                                                                        | One light rig computed in TSL (`lit()`); no three lights, shadows or environment maps                     |
| `threejs-materials`                                                                                                                       | Only `MeshBasicNodeMaterial` and `LineBasicNodeMaterial` are used; slots are covered in `threejs-shaders` |
| All `WebGLRenderer` examples, GLSL, `ShaderMaterial`, `onBeforeCompile`, shader chunks                                                    | None of it runs under `WebGPURenderer`                                                                    |
| Import maps and CDN setup                                                                                                                 | Vite bundles the pinned package                                                                           |
| `Timer`, `setAnimationLoop`, resize handling                                                                                              | kit owns the frame loop, the fixed-step clock and resizing                                                |
| `InstancedMesh`, `BatchedMesh`, `LOD`, merge-geometry recipes, "leave frustum culling on"                                                 | AGENTS.md rule 4: we implement these so they can be shown. Kept only as a status table                    |
| Built-in shapes list, text geometry, morph targets, cube cameras, environment maps, video and canvas textures, texture atlases, PBR slots | Not used                                                                                                  |
| Raycasting and shadow performance advice                                                                                                  | Neither exists here                                                                                       |
| `stats-gl`, `three-mesh-bvh` suggestions                                                                                                  | Dependencies; the HUD already shows the numbers                                                           |

From **zebbern `three-best-practices`** (a `SKILL.md` index and 28 rule files, folded into one file):

| Cut                                                                                          | Why                                                                                                               |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `webxr-setup`, `physics-integration`, `audio-spatial`, `animation-system`                    | Not used; WebXR, physics and audio are in the roadmap's parking lot                                               |
| `gltf-loading-optimization`, `asset-compression`                                             | No runtime loaders (D16)                                                                                          |
| `postprocessing-optimization`, `tsl-post-processing`                                         | No post-processing; the first recommends the pmndrs library                                                       |
| `debug-devtools`                                                                             | Recommends stats-gl, lil-gui, Spector.js and three-mesh-bvh: four dependencies (D6)                               |
| `setup-use-import-maps`, `core-web-vitals`                                                   | CDN and page-embedding advice; this is a Vite app whose page is the canvas                                        |
| `geometry-instanced-mesh`, `draw-call-optimization`, `render-frustum-culling`, the LOD rules | They say to use three's own instancing, culling and LOD, which rule 4 forbids in exhibits                         |
| `lighting-shadows-advanced`, `raycasting-optimization`                                       | No shadows, no raycasting                                                                                         |
| `shader-mobile` and the GLSL rules                                                           | GLSL only; shaders here are TSL                                                                                   |
| `render-delta-time`, `object-pooling`, `memory-dispose-geometry`, `error-handling-recovery`  | Already covered, more strictly, by AGENTS.md, the fixed-step clock, kit's leak check and `gfx.lost`               |
| `mobile-optimization`                                                                        | Rewritten as the phone checklist. Dropped its user-agent sniffing, `mediump`, Lambert-over-Phong and `LOD` advice |
| `webgpu-renderer`: `renderAsync`, manual `requestAnimationFrame`, browser version table      | Deprecated in r181, or stale                                                                                      |
| `migration-checklist`: everything before r168                                                | Ancient history for an r187 codebase; the kept table points at the Migration Guide                                |

Errors found upstream and corrected rather than copied: `barrier()` is listed as a TSL function but does not exist in
r187; `renderAsync` and `computeAsync` are recommended but deprecated; `renderer.info.render.calls` is given as the
draw-call count, which under `WebGPURenderer` is `drawCalls`.

## Keeping them honest

- Every TypeScript example in these files passed `oxlint --type-aware --type-check` against `three@0.187.0` and
  `@types/three@0.187.0` when they were written, and every TSL name was checked against the package's exports.
- **When three is upgraded** ("Upgrading three" in `docs/TOOLING.md`), re-check the skills: each one says which release
  it was verified against. A skill that describes a renamed API is worse than no skill.
- The installed package and the official docs (<https://threejs.org/docs/llms.txt>) outrank anything written here.
- To pull a newer upstream version, diff upstream between the commit above and its head, and port only what applies. Do
  not copy files over these.
