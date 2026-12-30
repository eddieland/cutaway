# Cutaway

[![CI][ci-badge]][ci] [![Live site][live-badge]][live] [![License: MIT][license-badge]](./LICENSE)
[![three.js r187][three-badge]][three] [![WebGPU][webgpu-badge]][webgpu] [![TypeScript][ts-badge]][ts]
[![Node 22.18+][node-badge]][node] [![Runtime deps: 1][deps-badge]](./package.json)
[![Assets: CC0][cc0-badge]](./docs/DECISIONS.md) [![Last commit][commit-badge]][commits]

[ci]: https://github.com/eddieland/cutaway/actions/workflows/ci.yml
[ci-badge]: https://github.com/eddieland/cutaway/actions/workflows/ci.yml/badge.svg?branch=main
[live]: https://cutaway.eddie.land
[live-badge]: https://img.shields.io/website?url=https%3A%2F%2Fcutaway.eddie.land&label=cutaway.eddie.land
[license-badge]: https://img.shields.io/github/license/eddieland/cutaway
[three]: https://threejs.org
[three-badge]: https://img.shields.io/badge/three.js-r187-049ef4?logo=threedotjs
[webgpu]: https://www.w3.org/TR/webgpu/
[webgpu-badge]: https://img.shields.io/badge/WebGPU-WebGL_2_fallback-005a9c
[ts]: https://www.typescriptlang.org
[ts-badge]: https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white
[node]: https://nodejs.org
[node-badge]: https://img.shields.io/badge/node-%E2%89%A522.18-5fa04e?logo=nodedotjs&logoColor=white
[deps-badge]: https://img.shields.io/badge/runtime_deps-1-brightgreen
[cc0-badge]: https://img.shields.io/badge/assets-CC0-lightgrey
[commit-badge]: https://img.shields.io/github/last-commit/eddieland/cutaway
[commits]: https://github.com/eddieland/cutaway/commits/main

[![A city culled to one camera's view](./apps/lab/public/og.jpg)](https://cutaway.eddie.land)

WebGPU demos that teach real-time rendering, and how games build their worlds, by showing their own insides. Built for
desktop and phone browsers alike.

Cutaway is a gallery of small 3D **exhibits**. Each one makes a single technique visible and playable inside the scene
itself. Freeze the culling camera and fly out to see that only a wedge of the world is being drawn. Throttle the network
and watch a world arrive chunk by chunk. Switch a technique off and watch the frame-time graph pay for it.

It is also a learning project. Coding agents write most of the code; the human predicts, measures on real phones, and
explains.

## Principles

1. **Phones are first-class.** Every exhibit holds 60 fps on the reference phone and works with one thumb. On desktop it
   takes advantage of the mouse, the keyboard and the bigger screen.
2. **Show the machinery.** No system ships without a way to see it working. If it cannot be seen, it does not teach.
3. **One runtime dependency.** three.js. Everything else is written here, because writing it is the point.
4. **Deterministic and linkable.** Seeded, fixed-step, and every state is a URL. That makes demos shareable and makes
   agent work checkable.
5. **Predict, build, measure, explain.** The learning loop every exhibit goes through.

## Status

Phases 0 to 8 are built as far as they can be without a phone: the frame (Phase 7) and the capstone (Phase 8) landed
last, and the Worlds track has all but its stretch goals. The first device pass ran on an iPhone 18 Pro Max on
2026-12-02: every exhibit held 60 fps in its first shot, the five-minute soak did not drift, and the GPU spikes (S1, S4,
S5) passed. A second pass the same day added E5.1 and E7.1, both at 60 fps, and the first per-pass GPU times from a
phone. Passes on 2026-12-04 measured everything built since, E2.7, E5.2, E5.4, E5.5 and E6.10 to E6.19, all at 60 fps,
and answered the phone's half of four spikes: no main-thread fallback for voxel meshing (SW1), one thumb can walk and
dig by taking turns (SW3), and the Rays track's walk draws on both backends (SR1) at about 185,000 to 262,000 first rays
a millisecond (SR2). A whole pass on 2026-12-17, on Chrome 159, measured all fifty exhibits again, E1.2, E2.8, E5.6 to
E5.9 and E6.17 for the first time: all at 60 fps, the traced ones while tracing about 739,000 rays a frame, though E5.7
and E5.9 spend more than their 4 ms of GPU on rays (5.4 and 7.4 ms), and E3.2 ended over its texture budget (43.85 of 40
MB). Running it on another phone is one tap: open [`/?pass`](https://cutaway.eddie.land/?pass) on the phone (see "The
device pass" in [docs/TOOLING.md](./docs/TOOLING.md)).

Live at <https://cutaway.eddie.land>. A pull request with the label `preview` gets a Vercel preview.

- The gallery is the front page: a live hero (E7.1's tour on a device with WebGPU compute, E2.2 playing its own reveal
  elsewhere), each wing opened by its best exhibit's clip, a card for every exhibit (its clip plays on hover, or when it
  is the card in the middle of a phone's screen), and a short "how this was made" with the device pass's numbers. Each
  wing has a written piece (`?read=culling`).
- Two stretch exhibits: **E2.7 Meshlets** culls a 327,680-triangle moon cluster by cluster on the GPU, by the frustum
  and by which way each cluster faces; **E5.2 Many Lights** explains three's own clustered lighting addon by reading its
  cell lists back and showing them as a heat map.
- **E2.8 Near and Far** is virtual geometry: an island of 524,288 triangles baked into a hierarchy of clusters and drawn
  at five to eight levels of detail in one frame, with no seam where two levels meet, beside what one level for the
  whole island would cost. It has not been measured on a phone yet.
- **E7.1 The Tour** is the capstone: one city that streams to the horizon as a tile tree, with ten thousand walkers on a
  flow field, culled on the GPU by view, size and the city's own depth, and a guided flight through it in eight
  chapters, each linking to the exhibit that taught its system. Every system has its own switch.
- The frame is live: tap the frame meter in any exhibit for its milliseconds pass by pass (GPU timestamp queries where
  the device has them). **E5.1 Where the Milliseconds Go** explodes a frame into its passes, each as far from the next
  as its GPU time.
- **E1.1 Hello, X-ray**, **E2.2 The Frozen Frustum**, **E3.3 The Conveyor** and **E3.4 Hitch Hunter** are live. The last
  two share a streamed world of 1,024 chunks that wraps.
- The GPU-driven wing is live, on devices with WebGPU compute: **E4.1 Swarm** steps half a million particles in a
  compute pass, **E2.4 The Sieve** culls a million objects on the GPU and draws the survivors with indirect draws, and
  **E2.5 Hide and Seek** culls a city by occlusion against a depth pyramid, in two phases. E4.2 Flow can step its crowd
  on the GPU too.
- Detail is live: **E2.6 Far Enough** picks a level for each of 50,000 objects by its error in pixels, **E3.5 Horizon**
  draws the streamed world to three kilometers as a tree of tiles, and **E5.3 Fewer Pixels** puts the resolution
  governor on a plot.
- Scale is live, on the CPU: **E4.2 Flow** routes 20,000 agents with one flow field and shows it re-solve as a ripple
  when you drop a wall, and **E4.3 Crowd** animates 3,000 skeletons in one draw from poses baked into a texture. **E7.2
  Siege** is a small tower defense made from the two, in the streamed city: playable in a couple of minutes.
- The Worlds wing is live: **E6.1 Seed**, **E6.2 Octaves**, **E6.3 Blocks**, **E6.5 Rooms** and **E6.6 Doorways**. A
  world as a function of seed and position, noise terrain in layers, a voxel surface meshed in workers, a generated
  dungeon, and portal culling through it.
- Phase 10 (D64, decided) has its two exhibits: **E5.4 Bounce** lights a town at dusk with the sun, the sky and a grid
  of baked light probes, and shows light leaking through a thin wall and probes going stale when the wall moves, each
  with its fix; **E5.5 No Engine** draws E2.2's town twice in one frame, by three and by a few hundred lines of raw
  WebGPU, and lists every pipeline, bind group and buffer the raw side made. Both hold 60 fps on the phone, measured
  untouched, and E5.5's raw side draws on iOS.
- The Worlds wing's second set, **E6.10 Elbow Room** to **E6.19 Small Planet**, is built but for one: spacing, rivers,
  roads, keys and locks, a thousand dungeons at once, torchlight in the caves, structures larger than a chunk, faceted
  rock from the caves' density field, and a planet with no seam. **E6.17 Only What Changed**, the save, is next: spike
  SW3, which it waited for, was answered on the phone. See Track W2 in [docs/ROADMAP.md](./docs/ROADMAP.md) and D74, D77
  and D79 in [docs/DECISIONS.md](./docs/DECISIONS.md).
- Everything has been verified in headless Chromium on a software renderer (WebGL 2, and WebGPU drawn off screen for the
  compute exhibits), and measured untouched by the device pass on one phone. **No device checklist has been worked
  through by hand on a phone yet.** The device checklist is in each exhibit's `NOTES.md` and the open items in
  [docs/ROADMAP.md](./docs/ROADMAP.md).

Reference devices. One phone, a fast one, so its numbers are not a floor (D68). The desktop browser is still to be
chosen.

| Fact          | iPhone 18 Pro Max (device passes 2026-12-02, 2026-12-04 and 2026-12-17)                                                                                                                                                                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OS, browser   | iOS 27.2.1, Chrome 158, and Chrome 159 on 2026-12-17 (CriOS, so WebKit underneath)                                                                                                                                                                                                                                                                                                                                             |
| Backend, tier | webgpu, full                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Adapter       | apple (vendor, architecture, device and description all read "apple")                                                                                                                                                                                                                                                                                                                                                          |
| Screen        | 440 x 956 CSS px at 3x; canvas 440 x 766 CSS px (772 on 2026-12-17), drawn at 2x                                                                                                                                                                                                                                                                                                                                               |
| Refresh       | 59 Hz                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Cores, memory | 4, not reported                                                                                                                                                                                                                                                                                                                                                                                                                |
| GPU timing    | timestamp queries                                                                                                                                                                                                                                                                                                                                                                                                              |
| Features      | bgra8unorm-storage, clip-distances, core-features-and-limits, depth-clip-control, depth32float-stencil8, float32-blendable, float32-filterable, indirect-first-instance, rg11b10ufloat-renderable, shader-f16, texture-compression-astc, texture-compression-astc-sliced-3d, texture-compression-bc, texture-compression-bc-sliced-3d, texture-compression-etc2, texture-formats-tier1, texture-formats-tier2, timestamp-query |
| Limits        | maxTextureDimension2D 8,192, maxBufferSize 268,435,456, maxStorageBufferBindingSize 134,217,728, maxStorageBuffersPerShaderStage 8, maxSampledTexturesPerShaderStage 16, maxComputeInvocationsPerWorkgroup 256, maxComputeWorkgroupsPerDimension 65,535, maxColorAttachments 8                                                                                                                                                 |

Its user agent:

```text
Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0.8127.86 Mobile/15E148 Safari/604.1
```

On 2026-12-17 it read the same with `CriOS/159.0.8154.57`.

## Getting started

```sh
pnpm install
git config core.hooksPath .githooks
pnpm dev           # bake the kit and the world, then the dev server on the local network
pnpm check         # format check, lint + type check, unit tests
pnpm verify        # check + production build
pnpm capture       # screenshots and counter checks in headless Chromium
```

`pnpm capture` needs a Chromium for Playwright: `pnpm exec playwright install chromium`.

Needs Node 22.18 or newer; Node 26 LTS is the target. To open the dev server on a phone you need an HTTPS tunnel,
because WebGPU only exists on secure origins. See "The phone loop" in the tooling doc.

## Documents

| File                                           | What it answers                                               |
| ---------------------------------------------- | ------------------------------------------------------------- |
| [docs/ROADMAP.md](./docs/ROADMAP.md)           | What gets built, in what order, and how each phase ends       |
| [docs/EXHIBITS.md](./docs/EXHIBITS.md)         | The catalog of demos and what makes one good                  |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Workspace layout, packages, the frame, the exhibit contract   |
| [docs/TOOLING.md](./docs/TOOLING.md)           | pnpm, TypeScript, oxlint, Vite, tests, CI, testing on a phone |
| [docs/DECISIONS.md](./docs/DECISIONS.md)       | Why each choice was made and when to reopen it                |
| [AGENTS.md](./AGENTS.md)                       | Rules for coding agents                                       |

## License

Code: [MIT](./LICENSE). Assets keep their own licenses; only CC0 assets are committed (see decision D8). The art kit is
a subset of KayKit City Builder Bits by Kay Lousberg (CC0), in `assets/kaykit-city-builder-bits/`; the animated
character is one skeleton from his KayKit Character Pack: Skeletons (CC0), in `assets/kaykit-skeletons/`.
