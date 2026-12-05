---
name: threejs-geometry
description:
    'three.js r187 geometry for this repo: custom BufferGeometry and typed attributes, updating buffers, wire and line
    geometry, points under WebGPU, per-instance data, and disposal. Use when building or editing vertex data, debug-draw
    lines, or anything drawn many times.'
---

# three.js geometry (r187, WebGPURenderer)

Vendored and trimmed from cloudai-x/threejs-skills; see `../README.md` for the source commit and what was cut. Checked
against the installed `three@0.187.0`.

## Custom BufferGeometry

```ts
import { BufferAttribute, BufferGeometry } from 'three'

const geometry = new BufferGeometry()
// Four vertices, three floats each
const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
geometry.setAttribute('position', new BufferAttribute(positions, 3))
// Uint16 indices address up to 65,535 vertices; the baked kit uses them
geometry.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1))
geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
```

- Byte colors need the normalized flag: `new BufferAttribute(new Uint8Array(n * 3), 3, true)`.
- Materials read `position`, `normal` and `uv` by default. Any other attribute is read in TSL with
  `attribute("name", "vec3")`.
- We set `frustumCulled = false` on everything, so three never needs `boundingSphere`. If you do compute bounds, they
  are for our own culling code.

## Updating a buffer

```ts
import { BufferAttribute, BufferGeometry } from 'three'

const MAX_VERTICES = 4096
const geometry = new BufferGeometry()
const position = new BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3)
geometry.setAttribute('position', position)

export function writeLines(vertexCount: number): void {
    // ...fill position.array in place, no new arrays...
    // re-upload
    position.needsUpdate = true
    // draw only what was written
    geometry.setDrawRange(0, vertexCount)
}
```

A buffer cannot grow after its first render. Allocate the maximum once and move the draw range; this is how `DebugDraw`
batches its lines.

## Lines and wireframes

```ts
import { BoxGeometry, EdgesGeometry, LineSegments } from 'three'
import { LineBasicNodeMaterial } from 'three/webgpu'

const box = new BoxGeometry(1, 1, 1)
const edges = new LineSegments(new EdgesGeometry(box), new LineBasicNodeMaterial())
edges.name = 'short-name-box-edges'
edges.frustumCulled = false
```

- `LineSegments` draws independent pairs; `Line` connects points in order.
- `LineLoop` is not supported by WebGPURenderer: it logs an error and draws nothing. Repeat the first point and use
  `Line`.
- Lines are one pixel wide on both backends whatever `linewidth` says. Thick lines need `Line2` from
  `three/addons/lines/webgpu/Line2.js` with `Line2NodeMaterial`; ask before reaching for it.
- `material.wireframe = true` on a mesh material draws its triangles as lines. The Lens wire overlay does this.

## Points

The WebGPU backend draws `Points` at one pixel whatever the size. Sized points are a `Sprite` drawn once per position:

```ts
import { InstancedBufferAttribute, Sprite } from 'three'
import { instancedBufferAttribute } from 'three/tsl'
import { PointsNodeMaterial } from 'three/webgpu'

const COUNT = 1000
// fill from the seeded rng, never Math.random()
const positions = new Float32Array(COUNT * 3)
const material = new PointsNodeMaterial({ size: 0.5 })
material.positionNode = instancedBufferAttribute(new InstancedBufferAttribute(positions, 3))
const points = new Sprite(material)
points.name = 'short-name-points'
// instances the sprite draws
points.count = COUNT
points.frustumCulled = false
```

## Drawing many copies

The repo's way is the slot list (decision D12, `packages/gfx/src/instances.ts`): per-instance data in a float
`DataTexture`, a second integer texture listing which instances to draw, and one draw per model whose vertex stage looks
both up with `textureLoad` and `instanceIndex`. Culling writes a shorter list. Use `InstanceSet` before inventing
anything.

What three offers, and where it stands here:

| three feature                       | Status in this repo                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| `InstancedMesh`                     | Works, but rewrites 64 bytes per object and uses instanced vertex buffers, which D12 avoids on iOS  |
| `instancedBufferAttribute(attr)`    | Fine for small per-instance data read in TSL                                                        |
| `instancedArray(count, type)`       | Storage buffer, `full` tier. Where E2.4 and E4.1 go. Emulated on WebGL 2                            |
| `BatchedMesh` culling, `LOD` object | Never in an exhibit that teaches culling or LOD (AGENTS.md rule 4). One draw per instance on WebGPU |
| `geometry.setIndirect(attr)`        | Indirect draws from an `IndirectStorageBufferAttribute`; WebGPU backend only                        |

`mesh.count = n` on a plain `Mesh` sets how many instances it draws.

## Disposal

`geometry.dispose()` frees its GPU buffers at once. Every geometry an exhibit creates is disposed in its `dispose()`, or
kit's leak check names the exhibit.

## Common mistakes

- `new BoxBufferGeometry()` → `new BoxGeometry()`; the aliases are gone.
- `new LineLoop(...)` → `new Line(...)` with the first point repeated.
- `new Points(geometry, new PointsMaterial({ size: 10 }))` → the instanced `Sprite` above.
- `new BufferAttribute(new Uint8Array(rgb), 3)` → add `true`, or bytes reach the shader as 0..255.
- Growing `attribute.array` after the first render → allocate the maximum, then `setDrawRange`.
- `positionGeometry` versus `positionLocal` in TSL: `positionLocal` already includes three's own instancing, skinning
  and morphs; `positionGeometry` is the raw attribute, which is what the slot-list materials want.
