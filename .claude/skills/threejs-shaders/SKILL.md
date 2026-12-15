---
name: threejs-shaders
description:
    'Writing shaders in TSL for three.js r187 node materials: material slots, uniforms and per-object updates, textures,
    Fn, varyings, control flow, discard and masks, and debugging generated code. Use when writing or editing any
    *.tsl.ts file, a custom material, or a diagnostic (Lens) branch.'
---

# Shaders in TSL (r187)

Vendored and trimmed from cloudai-x/threejs-skills; see `../README.md` for the source commit and what was cut. The
upstream GLSL half (`ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile`, shader chunks) is gone: none of it runs
under `WebGPURenderer`. Checked against the installed `three@0.187.0`.

Shader graphs live in `*.tsl.ts` files. TSL is ordinary TypeScript that builds a node graph, and three compiles that
graph to WGSL on WebGPU and GLSL on WebGL 2. One code path covers both tiers.

**Before you use a TSL function, find it** in `node_modules/three/src/nodes/TSL.js` or
`node_modules/@types/three/src/nodes/TSL.d.ts`. Names are renamed between releases and the type checker will not always
save you.

## A node material

```ts
import { color, mix, sin, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import type { StageUniforms } from './stage.tsl.ts'

export function createStripeMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const wave = sin(uv().x.mul(20).add(stage.timeS)).mul(0.5).add(0.5)
    material.colorNode = vec4(mix(color(0x004466), color(0x66ddff), wave), 1)
    // fog is ours: see fogged() in stage.tsl.ts
    material.fog = false
    return material
}
```

- The repo lights and fogs in TSL itself (`lit`, `fogged`, `lensMask` in `packages/gfx/src/stage.tsl.ts`) on
  `MeshBasicNodeMaterial`. `MeshStandardNodeMaterial` is lit by three and renders black without lights; it is not used
  here.
- Time comes from `stage.timeS`, a uniform fed by the fixed-step clock, so captures are deterministic. Do not use TSL's
  built-in `time` or `deltaTime` in an exhibit.

Slots on every node material (r187): `colorNode`, `opacityNode`, `positionNode`, `normalNode`, `maskNode`,
`alphaTestNode`, `depthNode`, `fragmentNode`, `vertexNode`, `outputNode`, `geometryNode`.

- `positionNode`: local-space position, replacing the transformed vertex. Build it on `positionGeometry` (raw attribute)
  or `positionLocal` (after three's own instancing, skinning, morphs).
- `maskNode`: a boolean; false discards the fragment. The Lens overlays use it.
- `fragmentNode`: replaces the whole fragment output, skipping lighting, fog and tone mapping.

## Uniforms

```ts
import { Color } from 'three'
import { uniform } from 'three/tsl'

// float
const radiusM = uniform(4)
// color
const tint = uniform(new Color(0x66ddff))
// explicit type
const firstSlot = uniform(0, 'uint')

// update from JS; the graph is not rebuilt
radiusM.value = 6

// A different value per object drawn with the same material:
const perObject = uniform(0, 'uint').onObjectUpdate(({ object }) => {
    const value: unknown = object?.userData['firstSlot']
    return typeof value === 'number' ? value : 0
})
```

Also `onRenderUpdate` (once per render call) and `onFrameUpdate` (once per frame). Name a uniform for debugging with
`.setName("radius")`; `.label()` is the deprecated spelling.

## Functions, variables, varyings

```ts
import { Fn, cos, sin, vec3 } from 'three/tsl'
import type { Node } from 'three/webgpu'

// A plain TypeScript function that returns nodes is inlined wherever it is called.
function rotateY(v: Node<'vec3'>, yaw: Node<'float'>): Node<'vec3'> {
    const c = cos(yaw)
    const s = sin(yaw)
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

// Fn gives the body a stack of its own. Needed for If, Loop, assign and discard. Its code is still pasted in at
// every call (r187).
const stripes = Fn(([x]: [Node<'float'>]) => sin(x.mul(20)).mul(0.5).add(0.5))

// With a layout as its second argument, Fn is written once as a real shader function and every call calls it.
const stripesOnce = Fn(([x]: [Node<'float'>]) => sin(x.mul(20)).mul(0.5).add(0.5), {
    name: 'stripesOnce',
    type: 'float',
    inputs: [{ name: 'x', type: 'float' }],
})
```

- A function with a layout is shared between shaders, so its body may read only its inputs and constants: no uniform,
  attribute or buffer. Pass those in. Use one when two places must run the very same arithmetic (E2.8's `fits`: a group
  and the clusters made from it must get the same answer), and check the generated code for one `fn` and its calls (see
  "Debugging").
- `.toVar()` stores a value in a local variable so it is computed once. Without it a node used three times is emitted
  three times.
- `.toVarying()` computes in the vertex stage and interpolates to the fragment stage. Anything derived from
  `instanceIndex`, `positionGeometry` or a vertex-stage `textureLoad` must be passed this way to be used in `colorNode`.
  There is no free function `toVarying`; the free function is `varying(node, "vName")`.
- Arithmetic is method calls: `a.add(b)`, `a.mul(b)`, `a.sub(b)`, `a.div(b)`, `a.mod(b)`. Comparisons: `lessThan`,
  `greaterThan`, `equal`. Integers: `bitAnd`, `shiftRight`, `toUint()`, `toInt()`, `toFloat()`.
- Swizzles work: `v.xyz`, `v.rgb`, `v.x`.

## Control flow

```ts
import { Discard, Fn, If, Loop, float, select, uv, vec4 } from 'three/tsl'

// Inline choice, no branch needed:
const brightness = select(uv().x.greaterThan(0.5), 1, 0.25)

// Statements need an Fn. Note the capitals: If, Loop, Discard.
const fragment = Fn(() => {
    const sum = float(0).toVar()
    Loop(4, ({ i }) => {
        sum.addAssign(float(i).mul(0.1))
    })
    If(uv().y.lessThan(0.1), () => {
        Discard()
    })
    return vec4(sum, sum, sum, 1)
})
```

`condition.discard()` is the short form. `Break()` and `Continue()` work inside `Loop`.
`Switch(x).Case(0, fn).Default(fn)` exists.

## Built-in inputs worth knowing

| Need                   | Node                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| Vertex position        | `positionGeometry`, `positionLocal`, `positionWorld`, `positionView`                      |
| Normal                 | `normalGeometry`, `normalLocal`, `normalWorld`, `normalView`                              |
| Which instance, vertex | `instanceIndex`, `vertexIndex`                                                            |
| Camera                 | `cameraPosition`, `cameraNear`, `cameraFar`, `cameraViewMatrix`, `cameraProjectionMatrix` |
| Screen                 | `screenUV` (0..1), `screenCoordinate` (physical pixels), `screenSize`                     |
| Custom attribute       | `attribute("aName", "vec3")`                                                              |

The fuller table is in the `three-best-practices` skill.

## Portability

- `wgslFn` runs only on the WebGPU backend and `glslFn` only on WebGL 2. Do not use either in a `basic` exhibit; write
  an `Fn`.
- Compute (`Fn(...)().compute(count)`, `instancedArray`, atomics) is `full` tier only. See `threejs-performance`.
- Vertex-stage `textureLoad` works on both backends; the slot list depends on it.

## Lint notes for `*.tsl.ts`

- `typescript/no-unsafe-class-instance-assignment` is off in these files and nowhere else, because node chains such as
  `buffer.element(i).assign(x)` trip it.
- `as` casts are still flagged. Use `.toUint()`, `.toFloat()` and friends, or a typed helper, to tell the checker what a
  node is.
- Type nodes as `Node<"vec3">`, `Node<"float">`, `Node<"uint">` from `three/webgpu`.

## Debugging

```ts
import type { Camera, Object3D, Scene } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

export async function dumpShader(
    renderer: WebGPURenderer,
    scene: Scene,
    camera: Camera,
    mesh: Object3D,
): Promise<void> {
    const { vertexShader, fragmentShader } = await renderer.debug.getShaderAsync(scene, camera, mesh)
    // WGSL or GLSL, whichever backend is running
    console.warn(vertexShader, fragmentShader)
}
```

Debug visually by writing the value under test to `colorNode`: `vec4(normalVarying.mul(0.5).add(0.5), 1)`. That is also
how a Lens diagnostic branch starts. A shader that fails to compile shows up as a console error, which `npm run capture`
turns into a failure.

## Common mistakes

- `new ShaderMaterial({...})` → a node material; under `WebGPURenderer` it logs "not compatible" and falls back to a
  plain material.
- `import { time } from "three/nodes"` → `three/tsl`; and in an exhibit use `stage.timeS`.
- `import { uniforms, PI2 } from "three/tsl"` → `uniformArray`, `TWO_PI` (renamed r168, r181).
- `texture(map).uv(node)` → `texture(map).sample(node)` (r172).
- `node.label("x")` → `node.setName("x")` (r179).
- `viewportTopLeft` → `viewportUV`; `rangeFog(c, n, f)` → `fog(c, rangeFogFactor(n, f))`.
- `new PostProcessing(renderer)` → `new RenderPipeline(renderer)` (renamed r183); not used in this repo yet.
- Using a vertex-stage value in `colorNode` without `.toVarying()` → wrong or constant color.
- `if (cond) { ... }` on a node → that is JavaScript, evaluated once while building the graph. Use `If` or `select`.
- `a + b` on nodes → string concatenation or `NaN`. Use `a.add(b)`.
