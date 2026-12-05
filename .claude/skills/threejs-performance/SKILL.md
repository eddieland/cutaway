---
name: threejs-performance
description:
    'Measuring and cutting frame cost in three.js r187 under WebGPURenderer: renderer.info counters, draw calls, GPU
    memory, fill rate and pixel ratio, CPU work per frame, pipeline compile stalls, and GPU compute on the full tier.
    Use when a counter or frame time is over budget, when adding a draw, or when reading capture output.'
---

# three.js performance (r187, WebGPURenderer)

Vendored and trimmed from cloudai-x/threejs-skills; see `../README.md` for the source commit and what was cut. Checked
against the installed `three@0.187.0`.

The budgets are in `docs/ARCHITECTURE.md`: 16.7 ms a frame, 5 ms of main-thread script, 150 draw calls, pixel ratio
capped at 2, zero allocations in per-frame loops. An agent cannot measure a phone. Assert on counts, report CPU-side
timings as what they are, and leave frame time to the device pass.

## Measure first

`renderer.info` under WebGPURenderer has its own field names. They differ from WebGLRenderer's, which is what most
examples online show.

| Field                                                 | Meaning                                                   |
| ----------------------------------------------------- | --------------------------------------------------------- |
| `info.render.drawCalls`                               | Draw calls this frame. **The number to watch**            |
| `info.render.triangles`, `lines`, `points`            | Primitives this frame                                     |
| `info.render.frameCalls`                              | `render()` calls this frame                               |
| `info.render.calls`                                   | Render passes since the app started. Not draw calls       |
| `info.compute.frameCalls`                             | Compute dispatches this frame                             |
| `info.memory.geometries`, `textures`                  | Live counts; they drop when the matching `dispose()` runs |
| `info.memory.total`, `texturesSize`, `attributesSize` | Byte estimates. Compressed textures are under-reported    |

In this repo `renderer.info.autoReset` is false and kit calls `renderer.info.reset()` once per frame, because a frame is
several `render()` calls (main view, observer, inset). The HUD counters `drawCalls` and `triangles` are these fields,
and `npm run capture` prints and range-checks them per shot. Do not reset the counters yourself.

Time CPU work with the frame-budget meter from `@cutaway/core` and show it on the HUD strip. GPU time comes from
`gfx.gpuMs` where timestamp queries exist.

## Draw calls

One visible mesh is one draw. The count multiplies with every extra view (observer, inset) and every overlay drawn over
the same objects (Lens wire, ghosts).

- Many copies of a model: one draw through the slot list (`InstanceSet`), not one mesh each. E1.1's break-it switch is
  exactly "one mesh each".
- Debug lines, boxes and frusta: `DebugDraw` batches each of its three layers into one draw. Do not add a `LineSegments`
  per box.
- An overlay that is not visible should not draw. Toggle `visible` with the Lens or the observer.
- A transparent `DoubleSide` material draws twice. Prefer opaque.

## GPU memory

Budgets: 256 MB on `full`, 128 MB on `basic`. An RGBA8 texture with mipmaps costs about `width * height * 5.33` bytes.
Geometry and textures upload once and are shared by everything that references them, so share, do not clone. Dispose
everything at unmount; kit's leak check compares the counts.

## Fill rate

Fragment cost scales with the pixel ratio squared: a 3× phone shades 9× the pixels of 1×. The cap of 2 and the
resolution governor in `packages/gfx/src/governor.ts` own this. Do not call `setPixelRatio` elsewhere.

Overdraw does not show in `renderer.info`: calls and triangles stay the same while frame time climbs. Keep transparent
and full-screen layers few. The Lens is one uniform and a `mix` inside each material, not a second render, for this
reason.

## CPU work in the loop

- **No allocations per frame.** No `new Vector3()`, no `map`, `filter`, spread or closures on hot paths. Preallocate
  typed arrays and scratch objects.
- **Static transforms.** `scene.updateMatrixWorld()` visits every object every render. Set `matrixAutoUpdate = false` on
  things that never move and call `updateMatrix()` once. Better still, keep the object count low: 50,000 props are 21
  meshes here, not 50,000.
- **Uploads.** A rewritten `DataTexture` re-uploads whole. Keep per-frame uploads small (the slot list is 4 bytes per
  object) and skip the upload when nothing changed.

## Compile stalls

Pipelines build lazily: the first frame a material is drawn stalls while its shader compiles. A break-it switch or Lens
mode that swaps in a new material hitches on first use.

```ts
import type { Camera, Scene } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

export async function warmUp(renderer: WebGPURenderer, scene: Scene, camera: Camera): Promise<void> {
    // Objects must be in the scene and visible to be compiled.
    await renderer.compileAsync(scene, camera)
}
```

Prefer building both variants up front and toggling `visible`. Pipeline warm-up as a system is a Phase 3 roadmap item;
do not build it early.

## GPU compute (`full` tier only)

Not used before Phase 4. The shape, confirmed in the installed package:

```ts
import { Fn, deltaTime, instanceIndex, instancedArray } from 'three/tsl'
import type { WebGPURenderer } from 'three/webgpu'

declare const renderer: WebGPURenderer
const COUNT = 100_000
// storage buffer that lives on the GPU
const positions = instancedArray(COUNT, 'vec3')
const velocities = instancedArray(COUNT, 'vec3')

const step = Fn(() => {
    const p = positions.element(instanceIndex)
    p.addAssign(velocities.element(instanceIndex).mul(deltaTime))
    p.y.assign(p.y.max(0))
})().compute(COUNT)

// computeAsync is deprecated; the r187 types still return a promise here, so mark it void
void renderer.compute(step)
// A material reads the buffer with positions.toAttribute() or positions.element(instanceIndex).
```

- For compaction: `atomicAdd` on an atomic storage buffer, `IndirectStorageBufferAttribute` and
  `geometry.setIndirect()`. The layout is drawn in ARCHITECTURE, "The GPU-driven path".
- `deltaTime` above is three's wall-clock node. In an exhibit feed the fixed step through a uniform instead, to stay
  deterministic.
- Storage buffers are emulated on WebGL 2 and compute does not exist in WebGPU compatibility mode. An exhibit that needs
  them declares `needs: "full"`.
- Headless Chromium without a GPU loses the WebGPU device when a canvas presents (D13), so compute exhibits cannot be
  captured in this container.

## Common mistakes

- `renderer.info.render.calls` as the draw-call count → `renderer.info.render.drawCalls`; `calls` is cumulative render
  passes.
- Reading the counters before the frame's renders, or resetting them yourself → kit owns the reset.
- `scene.traverse((o) => (o.frustumCulled = true))` to "fix" performance → never; three's culling is off on purpose and
  ours is the lesson.
- `new InstancedMesh(...)` or `new LOD()` or `BatchedMesh` in an exhibit that teaches batching, LOD or culling →
  AGENTS.md rule 4.
- `await renderer.computeAsync(node)` → `renderer.compute(node)`.
- `renderer.compile(scene, camera)` then render at once → `await renderer.compileAsync(scene, camera)`.
- Asserting on milliseconds in a test → assert on counts. A software renderer is not a phone.
- Adding `stats-gl`, `stats.js` or `lil-gui` → the HUD and panel in `shell` already do this, built for a thumb (D6).
