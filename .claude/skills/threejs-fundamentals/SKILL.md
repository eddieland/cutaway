---
name: threejs-fundamentals
description:
    'three.js r187 basics as this repo uses them: the WebGPURenderer and its WebGL 2 fallback, cameras and clip space,
    Object3D transforms, names and layers, scratch math objects, and disposal. Use when touching the renderer bootstrap,
    a camera, the scene graph, or cleanup code in gfx, kit or an exhibit.'
---

# three.js fundamentals (r187, WebGPURenderer)

Vendored and trimmed from cloudai-x/threejs-skills; see `../README.md` for the source commit and what was cut. Every
name below was checked against the installed `three@0.187.0`. Check again after an upgrade.

## Imports

```ts
// classes and constants
import { PerspectiveCamera, Scene, Vector3 } from 'three'
// shader nodes
import { uniform, vec3 } from 'three/tsl'
// renderer, node materials
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
```

Never `three/examples/jsm/...` (use `three/addons/...`), never `three/nodes`. Only `gfx`, `kit` and exhibits may import
three at all.

## The renderer

There is one renderer and `createGfx` in `packages/gfx/src/renderer.ts` owns it. Do not construct another. What that
file relies on:

```ts
import { WebGPURenderer } from 'three/webgpu'

declare const canvas: HTMLCanvasElement
const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: false })
// must finish before any other call; the backend is chosen in here
await renderer.init()
// kit resets the counters once per frame
renderer.info.autoReset = false
```

- `init()` picks WebGPU, or WebGL 2 when WebGPU is missing or `forceWebGL` is set. Afterwards
  `"isWebGPUBackend" in renderer.backend` tells which. The repo maps this to the `full` and `basic` tiers; `?gl=1`
  forces WebGL 2.
- `render()` is synchronous. `renderAsync`, `computeAsync`, `clearAsync` and `hasFeatureAsync` are deprecated since r181
  and warn.
- There is no `renderer.capabilities`. Use `renderer.hasFeature("timestamp-query")` and `renderer.getMaxAnisotropy()`.
- The raw `GPUDevice` is `renderer.backend.device` on the WebGPU backend. Reaching for it is a stop-and-ask in
  AGENTS.md.
- `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile` do not work here. Write a node material (see
  `threejs-shaders`).
- kit drives the frame with its own `requestAnimationFrame` loop and fixed-step clock. Do not add `setAnimationLoop`,
  `Timer` or `Clock`.

## Cameras and clip space

```ts
import { PerspectiveCamera } from 'three'

// fov in degrees, aspect, near, far
const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 150)
camera.name = 'view-camera'
camera.fov = 45
// required after changing fov, aspect, near or far
camera.updateProjectionMatrix()
// a camera that is not in the scene graph is not updated for you
camera.updateMatrixWorld()
```

- Right-handed, +Y up. A camera looks down its own −Z.
- Clip-space depth is 0..1 on WebGPU and −1..1 on WebGL 2. Anything that extracts planes from a projection matrix must
  branch on `gfx.clipZeroToOne`; E2.2's `technique.ts` shows both near planes.
- The view camera and the culling camera are separate objects (`Cameras` in gfx). Never assume they are the same.

## Object3D

```ts
import { BoxGeometry, Group, Mesh } from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'

const group = new Group()
// AGENTS.md rule 9: everything added to the scene has a name
group.name = 'short-name-props'

const crate = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicNodeMaterial())
crate.name = 'short-name-crate'
// AGENTS.md rule 4: culling is ours, never three's
crate.frustumCulled = false
// static: compose once, not every frame
crate.matrixAutoUpdate = false
crate.position.set(2, 0.5, 0)
crate.updateMatrix()
group.add(crate)
```

- `visible = false` hides a whole subtree and costs nothing; prefer it to `add`/`remove` for things that toggle.
- `layers.enable(n)` adds a layer; `layers.set(n)` replaces the mask and takes the object off layer 0.
- `add()` keeps the child's local transform; `attach()` keeps its world transform.
- World-space getters take a target: `obj.getWorldPosition(scratch)`.

## Math without garbage

Vector, matrix and quaternion methods mutate in place. Allocate scratch objects once at module or instance scope and
reuse them; nothing allocates inside a per-frame loop.

```ts
import { Matrix4, Vector3 } from 'three'

const scratchV = new Vector3()
const scratchM = new Matrix4()

export function viewProjection(camera: { projectionMatrix: Matrix4; matrixWorldInverse: Matrix4 }) {
    // multiplyMatrices(a, b) = a * b, written into the receiver
    return scratchM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
}

export function aheadOf(position: Vector3, direction: Vector3, distanceM: number): Vector3 {
    return scratchV.copy(direction).multiplyScalar(distanceM).add(position)
}
```

Headless packages (`core`, `sim`, `stream`) cannot import three. They use plain typed arrays and
`packages/core/src/mat4.ts`.

## Cleanup

kit compares `renderer.info.memory` before `mount()` and after `dispose()` and warns when an exhibit leaves anything
behind. Dispose everything you create:

```ts
import type { Mesh } from 'three'

export function disposeMesh(mesh: Mesh): void {
    mesh.removeFromParent()
    // frees GPU buffers now, even if another mesh shares them
    mesh.geometry.dispose()
    const material = mesh.material
    // does not dispose the textures it reads
    if (!Array.isArray(material)) {
        material.dispose()
    }
}
```

- `material.dispose()` never frees textures; call `texture.dispose()` on each one you created.
- `Object3D` has no recursive dispose. Traverse, or keep your own list as `InstanceSet` does.

## Common mistakes

- `new WebGLRenderer()` → not in this repo; the one `WebGPURenderer` covers both backends.
- `renderer.render()` before `await renderer.init()` → throws.
- `await renderer.renderAsync(scene, camera)` → `renderer.render(scene, camera)`; deprecated in r181.
- `new Clock()` → deprecated in r183; and here time comes from `ctx.clock` anyway.
- `renderer.capabilities.getMaxAnisotropy()` → `renderer.getMaxAnisotropy()`.
- `mesh.layers.set(1)` when you meant to add a layer → `mesh.layers.enable(1)`.
- Changing `camera.fov` or `far` without `updateProjectionMatrix()` → nothing changes on screen, and extracted planes
  are stale.
- `new Vector3()` inside `update()` or `frame()` → hoist it; allocations in the loop are a rule violation.
