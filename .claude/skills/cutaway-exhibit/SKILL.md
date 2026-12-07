---
name: cutaway-exhibit
description:
    'How to build a new Cutaway exhibit (demo) end to end: where each file goes, how the exhibit shows its technique on
    screen (Lens, observer view, debug draw, HUD counters, break-it switch), the phone performance budget, capture
    shots, and the checks to run before reporting done. Use when adding an exhibit, or adding a view, control, counter
    or shot to an existing one.'
---

# Building a Cutaway exhibit

An exhibit teaches one rendering technique by making it visible inside the scene. If the technique cannot be seen,
switched off and measured on screen, it is a tech demo and is not finished.

Read first, in this order: the exhibit's entry in `docs/EXHIBITS.md`, `docs/ARCHITECTURE.md` ("What an exhibit is", "The
X-ray kit", "Performance budgets"), then an existing exhibit. `exhibits/hello-xray` is the smallest complete one;
`exhibits/frozen-frustum` is the fullest.

## Where files go

```text
exhibits/short-name/
├─ package.json          name "@cutaway/exhibit-short-name"; copy hello-xray's
├─ NOTES.md              brief at the top (template in docs/EXHIBITS.md), then the notes template
└─ src/
   ├─ index.ts           defineExhibit({ meta, shots, lensDefault, mount }); wiring only
   ├─ technique.ts       the algorithm being taught: plain typed arrays, no three, about 300 lines
   ├─ technique.test.ts  node:test, asserts on counts
   ├─ scene.ts           builds the world, returns handles and a dispose()
   ├─ xray.ts            what the Lens and the observer show
   ├─ lesson.ts          at most five captions of twelve words or fewer, with gates
   └─ *.tsl.ts           shader graphs, if the exhibit needs its own
```

Wiring outside the folder, all of it required:

1. `apps/lab/src/registry.ts`: one lazy import line.
2. `apps/lab/package.json`: the exhibit as a dependency (`"*"`), then `npm install` to link the workspace.
3. `packages/kit/src/catalog.ts`: the entry already exists for every exhibit in EXHIBITS.md; a test keeps the two in
   step. Use `catalogEntry("short-name")`. The id is the short name alone. The number (`E2.2`) is the section's, then
   the exhibit's place in it; a new exhibit goes at the end of its section in both files and takes the next number
   (D85). Never put the number in a folder, package, id or object name.
4. `tools/capture/src/shots.ts`: one check per shot, with counter ranges.
5. `docs/ROADMAP.md`: tick the item when the exhibit is done.

Reusable logic goes down a layer only when a second exhibit needs it (YAGNI): math to `core`, GPU code to `gfx`. Until
then it stays in the exhibit.

## Order of work

1. Draft the brief in `NOTES.md`. Leave **Prediction** and **Explanation** empty; they are the human's.
2. Run any spike the brief lists and write the answer down.
3. `technique.ts` and its tests, green, before any scene code.
4. `scene.ts`, then `xray.ts`, then `lesson.ts`.
5. Shots and capture checks.
6. Hand over for the device pass.

## Showing the technique on screen

Everything comes from `ctx` (`packages/kit/src/types.ts`). Do not add a GUI or stats library; these are built for a
thumb.

| Beat                  | What to use                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headline number       | `ctx.hud.headline("draw calls")`. One number that would be absurd without the technique, always on screen                                              |
| Other counters        | `ctx.hud.counter("tested", "tests per frame")`. The id is what capture checks read                                                                     |
| Draw calls, triangles | Already on every HUD: kit reads `renderer.info.render.drawCalls` and `.triangles` each frame as `drawCalls`, `triangles`                               |
| Frame time            | The HUD strip, CPU always and GPU where timestamp queries exist. Time your own loop with the meter from `core`                                         |
| Break-it switch       | `ctx.panel.toggle({ id, label, value: true, primary: true, breakIt: true })`. Off must make a counter jump                                             |
| Play                  | `ctx.panel.slider(...)`, `ctx.panel.choice(...)`. One or two, bound to the URL by their `id`                                                           |
| The Lens              | `ctx.lens` plus `lensMask(stage)` in a material: a `mix` to the diagnostic color, never a second render                                                |
| Observer view         | `gfx.cameras.frozen = true` detaches the culling camera; the observer becomes the main view with an inset                                              |
| Debug overlays        | `gfx.debug` (all views), `gfx.debugLens` (inside the Lens), `gfx.debugObserver` (observer only): `line`, `box`, `sphere`, `circle`, `frustum`, `label` |
| Captions              | `ctx.lesson.setSteps(createLesson(probe))`, with a `gate` where the viewer must do something                                                           |

Rules that make it a lesson:

- **Use the shared color language** in `docs/EXHIBITS.md` through `PALETTE` from `@cutaway/core`: green is drawn, red
  wire is rejected by the frustum, and so on. Never invent a color for a meaning that has one, and never let color be
  the only signal: pair it with solid, wire or hatched.
- **Show the failure modes**: pop-in, false positives, latency. E2.2 hatches sphere-test false positives yellow and
  counts them.
- **three's own version of the technique is off.** `frustumCulled = false` on every object; no `LOD`, no `BatchedMesh`
  culling, no `InstancedMesh` where batching is the lesson.
- **Three modes.** `ctx.mode` is `exhibit`, `hero` (gallery front page: no chrome, must play itself) or `shot` (capture:
  no surprises, snap instead of glide). Handle all three.
- **Everything is in the URL.** Panel controls are bound by `id`; camera poses through `ctx.bindPose`. Reopening the
  link must reproduce the view.
- **Deterministic.** Randomness from `ctx.rng`, time from `ctx.clock` and `stage.timeS`. No `Math.random()`,
  `Date.now()` or `performance.now()` in simulation.

## Scene rules

```ts
import { Mesh } from 'three'
import type { BufferGeometry, Scene } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

export function addGround(scene: Scene, geometry: BufferGeometry, material: MeshBasicNodeMaterial): Mesh {
    const ground = new Mesh(geometry, material)
    // every object gets a name: scene dumps and inspectors read it
    ground.name = 'short-name-ground'
    // culling is ours
    ground.frustumCulled = false
    // static
    ground.matrixAutoUpdate = false
    ground.updateMatrix()
    scene.add(ground)
    return ground
}
```

- Many objects go through `InstanceSet` from `@cutaway/gfx` (the slot list, D12), not one mesh each.
- Materials are node materials built on `stage` (`lit`, `fogged`, `lensMask` in `packages/gfx/src/stage.tsl.ts`), so
  every exhibit shares one light rig, fog and Lens.
- `dispose()` removes and disposes everything `mount()` created. kit compares `renderer.info.memory` before and after
  and warns with the exhibit's name.
- A portrait phone sees a narrow slice. Scale camera distance and field of view by `gfx.aspect`, as E1.1 does.

## Phone budget

Phones are the floor; desktop gets the extra screen. Starting values from `docs/ARCHITECTURE.md`, to be replaced by the
human's measurements:

| Budget                         | Value                                   |
| ------------------------------ | --------------------------------------- |
| Frame                          | 16.7 ms hard, 12 ms average             |
| Main-thread script per frame   | 5 ms                                    |
| Draw calls                     | 150                                     |
| Pixel ratio                    | capped at 2; the governor may drop to 1 |
| Code per exhibit               | 60 kB gzip, one lazy chunk              |
| GPU memory                     | 256 MB `full`, 128 MB `basic`           |
| Allocations in per-frame loops | zero                                    |

Interaction: one thumb, portrait and landscape, nothing that needs hover, touch targets at least 44 CSS pixels, readable
in daylight. Mouse and keyboard must work too, and nothing important is desktop-only.

You cannot measure a phone. Report counts and CPU-side loop times from the capture run, labeled as software-rendered,
and list what the human must measure.

## Capture shots

A shot is a named, reproducible state: a query string and a frame count, declared in the exhibit and checked in
`tools/capture/src/shots.ts`.

```ts
// exhibits/short-name/src/index.ts
shots: {
  // first shot: also captured at the phone viewport
  hook: { query: "lens=off", frames: 12 },
  // the break-it state
  broken: { query: "cull=0&lens=off", frames: 12 },
},
```

```ts
// tools/capture/src/shots.ts
{
  exhibit: "short-name",
  shot: "hook",
  thumb: true,
  expect: { headline: [1500, 9000], drawCalls: [10, 22] },
  // portrait sees less
  phone: { headline: [400, 4000], drawCalls: [10, 22] },
},
{ exhibit: "short-name", shot: "broken", expect: { headline: [50_000, 50_000] } },
```

- At minimum: the hook, the reveal, and the break-it state, with ranges that would fail if the technique stopped
  working.
- Ranges, not exact values, where the count depends on the screen's shape. The first shot of each exhibit also runs in
  portrait at 390×844 with touch on. It always gets the blank-canvas and console checks; counters are checked only
  against the `phone` ranges you write, because counts change with the screen's shape.
- Keep frame counts near a dozen: the software renderer needs most of a second per frame for a big scene.

## Before you say it is done

Run these and read the output; do not report from memory.

```sh
npm run check                     # format, lint + types, unit tests
npm run verify                    # check + production build
npm run capture -- --only short-name   # this exhibit: desktop and phone screenshots, counters, leak check
npm run capture -- --since origin/main   # every exhibit your changes can reach, before the PR
```

Then:

1. **Look at the screenshots.** Open `.lab/captures/short-name-*.png` with the Read tool, desktop and phone. Is the
   technique visible? Does the HUD fit in portrait? Is anything clipped, black, or drawn over the controls?
2. Capture printed `ok` for every shot: canvas not blank, no console warnings or errors, counters in range,
   `dispose leaves nothing behind`.
3. The break-it shot's counter really differs from the hook's, by the amount the brief predicted.
4. Every scene object has a `.name`; every `Mesh` and `LineSegments` has `frustumCulled = false`.
5. `technique.ts` reads top to bottom, with comments that say why.
6. Docs: roadmap ticked, a decision added if you chose between real alternatives, agent-side numbers in the Measurements
   table of `NOTES.md`.
7. Walk the checklist in `docs/EXHIBITS.md` and list, in your report and the PR, each item only a phone can confirm: 60
   fps after a two-minute warm-up, a five-minute soak, one-thumb feel in both orientations, anything WebGPU (captures
   run on WebGL 2).

Say plainly what you verified and how, and what you could not.
