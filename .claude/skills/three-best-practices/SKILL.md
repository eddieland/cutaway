---
name: three-best-practices
description: "Quick reference for three.js r187 under WebGPURenderer: TSL types, built-in nodes, texture and control-flow functions, compute and atomics, a phone checklist matched to this repo's budgets, and the API renames between r168 and r187. Use for a fast lookup while writing TSL or reviewing three.js code for mobile cost."
license: MIT
---

# three.js quick reference (r187)

Vendored and heavily trimmed from the `three-best-practices` skill in zebbern/claude-code-guide; see `../README.md` for the source commit and what was cut. Upstream targets r182 and WebGLRenderer first, and several of its rules contradict this repo (enable frustum culling, use `LOD`, add lil-gui and stats-gl). What is left is the reference material, with every name checked against the installed `three@0.187.0`.

The source of truth is still the installed package: `node_modules/three/src/nodes/TSL.js` lists every TSL export.

## TSL types and conversion

```ts
import {
  bool,
  color,
  float,
  int,
  ivec2,
  mat3,
  mat4,
  uint,
  uvec2,
  vec2,
  vec3,
  vec4,
} from "three/tsl";

const a = float(1.5);
const b = vec3(1, 0, 0);
const c = color(0x66ddff); // sRGB hex, converted to linear
const index = uint(7);
const texel = ivec2(index.toInt(), int(0));
const asFloat = index.toFloat(); // also toInt(), toUint(), toVec3(), toColor(), toVar(), toVarying()
```

## Built-in nodes

| Group      | Nodes                                                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Position   | `positionGeometry` (raw), `positionLocal`, `positionWorld`, `positionView`, `positionWorldDirection`, `positionViewDirection`                                         |
| Normal     | `normalGeometry`, `normalLocal`, `normalWorld`, `normalView`, `normalWorldGeometry`, `normalViewGeometry`                                                             |
| Indices    | `instanceIndex`, `vertexIndex`, `drawIndex`                                                                                                                           |
| Camera     | `cameraPosition`, `cameraNear`, `cameraFar`, `cameraViewMatrix`, `cameraWorldMatrix`, `cameraProjectionMatrix`, `cameraProjectionMatrixInverse`, `cameraNormalMatrix` |
| Model      | `modelWorldMatrix`, `modelViewMatrix`                                                                                                                                 |
| Screen     | `screenUV` (0..1), `screenCoordinate` and `screenSize` (physical pixels), `screenDPR`                                                                                 |
| Viewport   | `viewportUV`, `viewportCoordinate`, `viewportSize`, `viewport`, `viewportLinearDepth`                                                                                 |
| Time       | `time`, `deltaTime`: wall clock. Exhibits use `stage.timeS` instead                                                                                                   |
| Attributes | `uv()`, `uv(1)`, `attribute("name", "vec3")`, `instancedBufferAttribute(attr)`                                                                                        |

## Textures

| Function                                            | Use                                                    |
| --------------------------------------------------- | ------------------------------------------------------ |
| `texture(tex, uvNode?, level?)`                     | Filtered sample                                        |
| `textureLoad(tex, ivec2, level?)`                   | Exact texel, integer coordinates, any stage            |
| `textureSize(texNode, level?)`                      | Dimensions as `ivec2`                                  |
| `textureStore(tex, uvec2, value)`                   | Write to a `StorageTexture` from compute (`full` tier) |
| `cubeTexture`, `texture3D`                          | Cube and 3D sampling                                   |
| `viewportDepthTexture()`, `viewportSharedTexture()` | What is already rendered behind this fragment          |

## Control flow and data

| Need          | TSL                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| Inline choice | `select(cond, a, b)`                                                                                           |
| Branch        | `If(cond, () => {...}).ElseIf(cond, () => {...}).Else(() => {...})`, inside `Fn`                               |
| Loop          | `Loop(count, ({ i }) => {...})`, `Break()`, `Continue()`                                                       |
| Switch        | `Switch(x).Case(0, fn).Default(fn)`                                                                            |
| Discard       | `Discard()`, or `cond.discard()`, or `material.maskNode = cond`                                                |
| Assign        | `v.assign(x)`, `v.addAssign(x)`, on a `.toVar()`                                                               |
| Arrays        | `array([a, b])`, `arr.element(i)`, `uniformArray([...], "color")`                                              |
| Structs       | `const Box = struct({ min: "vec3", max: "vec3" }); Box(a, b).get("min")`                                       |
| Fog           | `fog(color, rangeFogFactor(near, far))`, `densityFogFactor(density)`. The repo fogs through `fogged()` instead |

## Compute (`full` tier, WebGPU backend)

| Piece          | TSL or class                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Storage buffer | `instancedArray(count, "vec3")`, `.element(i)`, `.toAttribute()`, `.toReadOnly()`                                     |
| Kernel         | `Fn(() => {...})().compute(count)`, run with `renderer.compute(node)`                                                 |
| Invocation ids | `instanceIndex`, `globalId`, `localId`, `workgroupId`, `numWorkgroups`                                                |
| Atomics        | `atomicAdd`, `atomicSub`, `atomicMax`, `atomicMin`, `atomicAnd`, `atomicOr`, `atomicXor`, `atomicStore`, `atomicLoad` |
| Barriers       | `workgroupBarrier()`, `storageBarrier()`, `textureBarrier()`                                                          |
| Shared memory  | `workgroupArray("float", 256)`                                                                                        |
| Indirect draw  | `IndirectStorageBufferAttribute`, `geometry.setIndirect(attr)`                                                        |
| Feature check  | `renderer.hasFeature("timestamp-query")` after `await renderer.init()`                                                |

Upstream lists a `barrier()` function; it does not exist in r187. Upstream also recommends `renderAsync` and `computeAsync`; both are deprecated since r181.

## Phone checklist

Upstream's list, rewritten against this repo's budgets and rules.

- [ ] Pixel ratio capped at 2, and only the resolution governor changes it.
- [ ] 150 draw calls or fewer, read from `renderer.info.render.drawCalls` (the HUD's `drawCalls`).
- [ ] Unlit `MeshBasicNodeMaterial` with the shared `lit()` helper; no PBR, no shadows, no post-processing unless the exhibit teaches it.
- [ ] One palette texture; data textures use `NearestFilter` and no mipmaps.
- [ ] No allocation inside `update()` or `frame()`; scratch objects and typed arrays are preallocated.
- [ ] Everything created in `mount()` is disposed in `dispose()`; the leak check is clean.
- [ ] No user-agent sniffing. Capability comes from the tier (`full` or `basic`), and layout from the canvas aspect.
- [ ] Works with one thumb in portrait; touch targets at least 44 CSS pixels; nothing needs hover.
- [ ] Device-lost is handled by gfx (`gfx.lost`); do not add a second handler.

## Renames to watch for (r168 to r187)

Your memory of three is probably older than r187. These bit the upstream skills.

| Old                                                            | Now                                                  | Since |
| -------------------------------------------------------------- | ---------------------------------------------------- | ----- |
| `uniforms()`, `viewportTopLeft`                                | `uniformArray()`, `viewportUV`                       | r168  |
| `three/addons/renderers/webgpu/...`, `three/nodes`             | `three/webgpu`, `three/tsl`                          | r170  |
| `texture(map).uv(n)`                                           | `texture(map).sample(n)`                             | r172  |
| `node.label("x")`                                              | `node.setName("x")`                                  | r179  |
| `PI2`                                                          | `TWO_PI`                                             | r181  |
| `renderAsync`, `computeAsync`, `clearAsync`, `hasFeatureAsync` | the synchronous method after `await renderer.init()` | r181  |
| `colorBufferType`                                              | `outputBufferType`                                   | r182  |
| `PostProcessing`                                               | `RenderPipeline`                                     | r183  |
| `Clock`                                                        | `Timer` (and here, `ctx.clock`)                      | r183  |

This table is not complete. Before an upgrade, and whenever an API is missing from the installed package, read the [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) for every release in between, and <https://threejs.org/docs/llms.txt> for current usage.
