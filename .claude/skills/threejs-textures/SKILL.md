---
name: threejs-textures
description: "three.js r187 textures for this repo: DataTexture as a GPU data store, integer and float formats, textureLoad versus texture in TSL, color space, filtering and mipmaps, render targets, and texture memory. Use when packing data into textures, sampling in TSL, rendering to a target, or tracking down a texture leak."
---

# three.js textures (r187, WebGPURenderer)

Vendored and trimmed from cloudai-x/threejs-skills; see `../README.md` for the source commit and what was cut. Checked against the installed `three@0.187.0`.

## DataTexture as a data store

This is the repo's main use of textures: per-instance data and slot lists live in them (D12).

```ts
import {
  DataTexture,
  FloatType,
  NearestFilter,
  RGBAFormat,
  RedIntegerFormat,
  UnsignedIntType,
} from "three";

const WIDTH = 256;
const HEIGHT = 256;

// RGBA32F: four floats per texel
const data = new DataTexture(
  new Float32Array(WIDTH * HEIGHT * 4),
  WIDTH,
  HEIGHT,
  RGBAFormat,
  FloatType,
);
data.name = "e99-instance-data";
data.needsUpdate = true; // nothing uploads until this is set

// R32UI: one unsigned integer per texel
const slots = new DataTexture(
  new Uint32Array(WIDTH * HEIGHT),
  WIDTH,
  HEIGHT,
  RedIntegerFormat,
  UnsignedIntType,
);
slots.minFilter = NearestFilter; // integer textures cannot be filtered
slots.magFilter = NearestFilter;
slots.needsUpdate = true;
```

- `DataTexture` defaults: `NearestFilter` both ways, `flipY` false, no mipmaps. Good defaults for data; leave them.
- After writing into `texture.image.data` in place, set `needsUpdate = true`. The whole texture re-uploads, so keep rewritten textures small (the slot list is 4 bytes per object).
- Data stays at `NoColorSpace`. Only colour images get `SRGBColorSpace`.

## Reading in TSL

```ts
import type { DataTexture, Texture } from "three";
import { instanceIndex, ivec2, texture, textureLoad, uint, uv } from "three/tsl";

declare const data: DataTexture;
declare const palette: Texture;
const WIDTH = 256;

// Exact texel, integer coordinates, no filtering. Works in the vertex stage on both backends.
const w = uint(WIDTH);
const texel = textureLoad(data, ivec2(instanceIndex.mod(w).toInt(), instanceIndex.div(w).toInt()));

// Filtered sample at a UV
const albedo = texture(palette, uv()).rgb;
```

- `textureLoad` for data, `texture` for images. `texture(map)` alone uses the mesh UVs.
- A value read from an integer texture needs `.toUint()` before integer maths; see `instanceLookup` in `packages/gfx/src/instances.tsl.ts`.
- `textureSize(node)` gives the dimensions; `texture(map).sample(uvNode)` re-samples (it was `.uv()` before r172).

## Colour images, filtering, mipmaps

```ts
import { LinearFilter, SRGBColorSpace, type Texture } from "three";

declare const map: Texture;
map.colorSpace = SRGBColorSpace; // colour images only; otherwise they render washed out
map.generateMipmaps = false; // mipmaps are generated whenever this is true, whatever the filter
map.minFilter = LinearFilter; // and do not ask for a mipmap filter without mipmaps
```

- Anisotropy: `map.anisotropy = renderer.getMaxAnisotropy()`.
- A mipmapped RGBA8 texture costs about `width * height * 4 * 1.33` bytes. A 2048 square is about 22 MB; the whole `basic` budget is 128 MB.
- The art kit colours everything from one small palette texture. Keep it that way outside the texture-streaming exhibit.

## Render targets

```ts
import { DepthTexture, RenderTarget, type Camera, type Scene } from "three";
import type { WebGPURenderer } from "three/webgpu";

declare const renderer: WebGPURenderer;
declare const scene: Scene;
declare const camera: Camera;

const target = new RenderTarget(512, 512, { samples: 1 });
target.depthTexture = new DepthTexture(512, 512);

renderer.setRenderTarget(target);
renderer.render(scene, camera);
renderer.setRenderTarget(null); // back to the canvas
// target.texture is now a texture like any other
target.dispose();
```

Use `RenderTarget`, not `WebGLRenderTarget`, and `CubeRenderTarget` from `three/webgpu`, not `WebGLCubeRenderTarget` (which `three/webgpu` does not export). The Lens deliberately does not use a second render; read ARCHITECTURE before adding one.

## Compressed textures

Not used yet. Phase 5 brings KTX2 through `KTX2Loader` from `three/addons/loaders/KTX2Loader.js`: call `detectSupport(renderer)` after `await renderer.init()`, and note that compressed textures cannot be flipped or mipmapped at upload. The three info counters under-report compressed textures.

## Memory and disposal

- `texture.dispose()` frees the GPU copy. `material.dispose()` does not do it for you.
- `renderer.info.memory.textures` is a count; `texturesSize` and `total` are byte estimates.
- kit's leak check compares the texture count before mount and after dispose.

## Common mistakes

- Forgetting `needsUpdate = true` after creating or rewriting a `DataTexture` → the GPU keeps the old or empty contents.
- `texture.encoding = sRGBEncoding` → `texture.colorSpace = SRGBColorSpace`.
- Tagging a data texture `SRGBColorSpace` → values are decoded as colour and come out wrong.
- A linear or mipmap filter on an integer texture → invalid; use `NearestFilter`.
- `texture(dataTex, uv)` for data → filtered and off by half a texel; use `textureLoad` with integer coordinates.
- `renderer.capabilities.maxTextureSize` → no `capabilities` here; `InstanceSet` caps its widths at 1024 instead.
- `new WebGLRenderTarget(...)` → `new RenderTarget(...)`.
